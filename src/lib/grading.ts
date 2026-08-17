"use client";

import { cosineSimilarity, embed } from "./embedding";
import type { MatchType, WordEntry } from "./types";

/**
 * 이 값 이상이면 정답으로 처리 (보정된 점수 기준).
 * 실측 결과 문장 단위 비교에서 진짜 정답은 원점수(코사인 유사도) 0.90 이상, 무관한 오답은
 * 대체로 0.8 이하에 분포해서, 그 경계를 기준으로 잡았다.
 */
export const PASS_THRESHOLD = 0.6;

/** 원점수 중 이 값까지는 완만하게 눌러주고, 이후로는 선형으로 끌어올리는 기준점 */
const CURVE_FLOOR = 0.8;

/**
 * 다국어 임베딩 모델은 아주 짧은 단어 단위 비교에서는 무관한 텍스트끼리도 원점수가 높게
 * 나오는 경향(anisotropy)이 있지만, 실제 서비스처럼 문장 단위(뜻풀이 vs 뜻풀이)로 비교하면
 * 진짜 정답은 0.90~0.99, 무관한 오답은 0.25~0.8 사이에 분포한다(직접 측정 확인).
 * CURVE_FLOOR 이하는 완만하게 눌러주고, 그 이상은 선형으로 올려 정답 구간에서만 점수가
 * PASS_THRESHOLD를 넘도록 한다. (단조 증가 함수라 순위는 바뀌지 않는다)
 */
function curveScore(raw: number): number {
  if (raw <= CURVE_FLOOR) return (raw / CURVE_FLOOR) * 0.2;
  const t = (raw - CURVE_FLOOR) / (1 - CURVE_FLOOR);
  return 0.2 + t * 0.8;
}

/**
 * 임베딩만으로는 짧은 뜻풀이/답변에서 순위 자체가 뒤집히는 경우가 실측으로 확인됐다
 * (예: "위엄하다"의 정답 원점수 0.72 < 무관한 오답 0.81). 곡선을 아무리 조정해도 단조
 * 함수라 이런 역전은 못 고치므로, 글자 2-그램 겹침 비율을 별도의 독립 신호로 함께 보고
 * 최종 점수는 두 신호 중 더 높은 쪽을 쓴다. 형태소 분석 없이도 어미/조사 변화에 어느 정도
 * 강건하고, 답이 뜻풀이보다 훨씬 짧은 경우(흔한 케이스)에도 짧은 쪽 기준으로 나눠서
 * 불리하지 않다.
 */
function charBigrams(text: string): Set<string> {
  const clean = text.replace(/[^가-힣a-zA-Z0-9]/g, "");
  const grams = new Set<string>();
  for (let i = 0; i < clean.length - 1; i++) grams.add(clean.slice(i, i + 2));
  if (grams.size === 0 && clean.length > 0) grams.add(clean);
  return grams;
}

/** 두 글자-2그램 집합이 얼마나 겹치는지, 더 짧은 쪽을 기준으로 (포함 계수) */
function overlapCoefficient(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const gram of a) if (b.has(gram)) intersection++;
  return intersection / Math.min(a.size, b.size);
}

/**
 * 겹침 비율(0~1)을 점수(0~1)로 보정한다. 실측 스팟체크 기준: 무관한 답은 0, 짧지만 정확한
 * 답변은 0.6대, 유의어를 그대로 답하면 1.0 근처로 나와서 그 분포에 맞춰 구간을 나눴다.
 */
function lexicalCurve(overlap: number): number {
  if (overlap <= 0.25) return overlap * 0.8;
  if (overlap <= 0.6) return 0.2 + ((overlap - 0.25) / 0.35) * 0.4;
  return 0.6 + ((overlap - 0.6) / 0.4) * 0.4;
}

/**
 * 완성되지 않은 한글 자모(초성/모음만 나열, 예: "ㄱㄴㄷ")만으로 이루어진 답.
 * 임베딩 모델이 이런 입력을 의미 있는 텍스트와 구분하지 못해 높은 유사도를 주는 경우가
 * 있어(모델 종류와 무관하게 나타나는 한계), 임베딩 계산 전에 별도로 걸러 0점 처리한다.
 */
const JAMO_ONLY = /^[ㄱ-ㆎ\s]+$/;

function isGibberish(text: string): boolean {
  return JAMO_ONLY.test(text);
}

export interface GradeResult {
  score: number;
  passed: boolean;
  bestMatchText: string;
  bestMatchType: MatchType;
  breakdown: { text: string; type: MatchType; score: number }[];
}

/**
 * 사용자가 입력한 뜻풀이를, 저장된 사전 정의들 및 유의어들과 임베딩 유사도로 비교한다.
 * 정의/유의어 각각에 대해 유사도를 구하고 가장 높은 값을 최종 점수로 사용한다.
 */
export async function gradeAnswer(
  userAnswer: string,
  entry: Pick<WordEntry, "definitions" | "synonyms">,
): Promise<GradeResult> {
  const references: { text: string; type: MatchType }[] = [
    ...entry.definitions.map((text) => ({ text, type: "definition" as const })),
    ...entry.synonyms.map((text) => ({ text, type: "synonym" as const })),
  ];

  if (isGibberish(userAnswer)) {
    return {
      score: 0,
      passed: false,
      bestMatchText: references[0]?.text ?? "",
      bestMatchType: references[0]?.type ?? "definition",
      breakdown: references.map((ref) => ({ ...ref, score: 0 })),
    };
  }

  const answerVec = await embed(userAnswer);
  const answerGrams = charBigrams(userAnswer);
  const breakdown = await Promise.all(
    references.map(async (ref) => {
      const semanticScore = curveScore(cosineSimilarity(answerVec, await embed(ref.text)));
      const lexicalScore = lexicalCurve(overlapCoefficient(answerGrams, charBigrams(ref.text)));
      return { text: ref.text, type: ref.type, score: Math.max(semanticScore, lexicalScore) };
    }),
  );

  const best = breakdown.reduce(
    (max, cur) => (cur.score > max.score ? cur : max),
    { text: "", type: "definition" as MatchType, score: -1 },
  );

  return {
    score: Math.max(best.score, 0),
    passed: best.score >= PASS_THRESHOLD,
    bestMatchText: best.text,
    bestMatchType: best.type,
    breakdown: breakdown.sort((a, b) => b.score - a.score),
  };
}
