"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { formatSessionLabel, groupIntoSessions } from "@/lib/quiz-sessions";
import { deleteAttempt, listAttempts } from "@/lib/storage";
import { subscribe } from "@/lib/store-events";

const EMPTY_ATTEMPTS: ReturnType<typeof listAttempts> = [];

export default function SessionDetailPage() {
  const { bookId, sessionId } = useParams<{ bookId: string; sessionId: string }>();
  const attempts = useSyncExternalStore(
    subscribe,
    () => listAttempts(bookId),
    () => EMPTY_ATTEMPTS,
  );
  const session = groupIntoSessions(attempts).find((s) => s.id === sessionId);

  function handleDeleteAttempt(attemptId: string) {
    if (!window.confirm("이 기록을 삭제하겠습니까?")) return;
    deleteAttempt(bookId, attemptId).catch((e) => console.error(e));
  }

  if (!session) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-10 sm:px-6 sm:py-16">
        <Link href={`/books/${bookId}/results`} className="btn-ghost self-start text-sm">
          ← 시험 결과로
        </Link>
        <p className="text-[color:var(--muted)]">이 시험 기록을 찾을 수 없습니다.</p>
      </main>
    );
  }

  const passedCount = session.attempts.filter((a) => a.passed).length;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6 sm:py-16">
      <Link href={`/books/${bookId}/results`} className="btn-ghost self-start text-sm">
        ← 시험 결과로
      </Link>
      <div>
        <h1 className="text-2xl font-bold text-[color:var(--foreground)]">
          {formatSessionLabel(session.startedAt)}
        </h1>
        <p className="mt-1 text-sm text-[color:var(--muted)]">
          {passedCount}/{session.attempts.length} 정답
        </p>
      </div>

      <section className="flex flex-col gap-2">
        {session.attempts.map((a) => (
          <div key={a.id} className="card flex flex-col gap-2 px-5 py-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="font-medium">{a.headword}</span>
                <span className="ml-2 text-[color:var(--muted)]">{a.userAnswer}</span>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="text-xs text-[color:var(--muted)]">
                  {Math.round(a.score * 100)}%
                </span>
                <span className={`font-bold ${a.passed ? "text-green-600" : "text-red-500"}`}>
                  {a.passed ? "○" : "✕"}
                </span>
                <button
                  onClick={() => handleDeleteAttempt(a.id)}
                  className="text-xs text-[color:var(--muted)] hover:text-red-500"
                  aria-label="삭제"
                >
                  ×
                </button>
              </div>
            </div>
            <p className="text-xs text-[color:var(--muted)]">
              {a.bestMatchType === "definition" ? "뜻" : "유의어"}: {a.bestMatchText}
            </p>
          </div>
        ))}
      </section>
    </main>
  );
}
