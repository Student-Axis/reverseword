"use client";

import { cosineSimilarity, embed } from "./embedding";
import type { MatchType, WordEntry } from "./types";

/** 이 값 이상이면 정답으로 처리 (40%, 보정된 점수 기준) */
export const PASS_THRESHOLD = 0.4;

/** 원점수(코사인 유사도) 중 이 값까지는 완만하게, 이후로는 빠르게 올려주는 기준점 */
const CURVE_FLOOR = 0.3;

/**
 * 다국어 임베딩 모델 특성상 원점수(코사인 유사도)가 대체로 0.2~0.6 사이의 좁은 구간에
 * 몰려 있어, 실제로 비슷하게 답해도 체감 정확도가 낮아 보인다.
 * CURVE_FLOOR 이하는 완만하게 눌러주고, 그 이상은 지수적으로(ease-out) 빠르게 끌어올려
 * 체감 정확도를 보정한다. (단조 증가 함수라 순위는 바뀌지 않는다)
 */
function curveScore(raw: number): number {
  if (raw <= CURVE_FLOOR) return (raw / CURVE_FLOOR) * 0.2;
  const t = (raw - CURVE_FLOOR) / (1 - CURVE_FLOOR);
  const eased = 1 - Math.pow(1 - t, 3);
  return 0.2 + eased * 0.8;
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
