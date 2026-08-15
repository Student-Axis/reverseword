"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { formatSessionLabel, groupIntoSessions } from "@/lib/quiz-sessions";
import { clearAttempts, listAttempts } from "@/lib/storage";
import { subscribe } from "@/lib/store-events";

const EMPTY_ATTEMPTS: ReturnType<typeof listAttempts> = [];

export default function ResultsPage() {
  const { bookId } = useParams<{ bookId: string }>();
  const attempts = useSyncExternalStore(
    subscribe,
    () => listAttempts(bookId),
    () => EMPTY_ATTEMPTS,
  );

  const total = attempts.length;
  const avgScore = total > 0 ? attempts.reduce((s, a) => s + a.score, 0) / total : 0;
  const passRate = total > 0 ? attempts.filter((a) => a.passed).length / total : 0;
  const sessions = groupIntoSessions(attempts);

  function handleClearAll() {
    if (!window.confirm("이 단어장의 시험 기록을 전부 삭제하겠습니까?")) return;
    clearAttempts(bookId).catch((e) => console.error(e));
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6 sm:py-16">
      <Link href={`/books/${bookId}`} className="btn-ghost self-start text-sm">
        ← 단어장으로
      </Link>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-[color:var(--foreground)]">시험 결과</h1>
        {total > 0 && (
          <button onClick={handleClearAll} className="text-xs text-[color:var(--muted)] hover:text-red-500">
            전체 삭제
          </button>
        )}
      </div>

      {total === 0 ? (
        <p className="text-[color:var(--muted)]">아직 시험 기록이 없습니다.</p>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3">
            <div className="card p-5">
              <p className="text-sm text-[color:var(--muted)]">평균 정확도</p>
              <p className="text-2xl font-bold text-[color:var(--foreground)]">
                {Math.round(avgScore * 100)}%
              </p>
            </div>
            <div className="card p-5">
              <p className="text-sm text-[color:var(--muted)]">정답률</p>
              <p className="text-2xl font-bold text-[color:var(--foreground)]">
                {Math.round(passRate * 100)}%{" "}
                <span className="text-sm font-normal text-[color:var(--muted)]">
                  ({attempts.filter((a) => a.passed).length}/{total})
                </span>
              </p>
            </div>
          </section>

          <section className="flex flex-col gap-2">
            {sessions.map((session) => {
              const passedCount = session.attempts.filter((a) => a.passed).length;
              return (
                <div
                  key={session.id}
                  className="card flex items-center justify-between px-4 py-3 text-sm"
                >
                  <div>
                    <span className="font-semibold">{formatSessionLabel(session.startedAt)}</span>
                    <span className="ml-2 text-[color:var(--muted)]">
                      {passedCount}/{session.attempts.length} 정답
                    </span>
                  </div>
                  <Link href={`/books/${bookId}/results/${session.id}`} className="btn-ghost text-sm">
                    자세히보기
                  </Link>
                </div>
              );
            })}
          </section>
        </>
      )}
    </main>
  );
}
