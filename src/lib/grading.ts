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
  const breakdown = await Promise.all(
    references.map(async (ref) => ({
      text: ref.text,
      type: ref.type,
      score: curveScore(cosineSimilarity(answerVec, await embed(ref.text))),
    })),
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
