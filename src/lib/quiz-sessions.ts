import type { QuizAttempt } from "./types";

/** 이 시간 안에 이어서 채점한 것들은 같은 시험(세션)으로 본다 */
const SESSION_GAP_MS = 15 * 60 * 1000;

export interface QuizSession {
  id: string;
  startedAt: number;
  attempts: QuizAttempt[];
}

export function groupIntoSessions(attempts: QuizAttempt[]): QuizSession[] {
  const ascending = [...attempts].sort((a, b) => a.createdAt - b.createdAt);
  const sessions: QuizAttempt[][] = [];
  for (const a of ascending) {
    const last = sessions[sessions.length - 1];
    if (last && a.createdAt - last[last.length - 1].createdAt <= SESSION_GAP_MS) {
      last.push(a);
    } else {
      sessions.push([a]);
    }
  }
  return sessions
    .map((s) => ({ id: s[0].id, startedAt: s[0].createdAt, attempts: s }))
    .reverse();
}

export function formatSessionLabel(ms: number): string {
  const d = new Date(ms);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}시 ${min}분`;
}
