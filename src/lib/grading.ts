"use client";

import { cosineSimilarity, embed } from "./embedding";
import type { MatchType, WordEntry } from "./types";

/** 이 값 이상이면 정답으로 처리 (75%) */
export const PASS_THRESHOLD = 0.75;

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
      score: cosineSimilarity(answerVec, await embed(ref.text)),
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
