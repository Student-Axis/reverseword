"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { listWords } from "@/lib/storage";
import { subscribe } from "@/lib/store-events";

const EMPTY_WORDS: ReturnType<typeof listWords> = [];

export default function MemorizePage() {
  const { bookId } = useParams<{ bookId: string }>();
  const bookWords = useSyncExternalStore(
    subscribe,
    () => listWords(bookId),
    () => EMPTY_WORDS,
  );
  const words = useMemo(() => bookWords.filter((w) => !w.mastered), [bookWords]);

  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const total = words.length;
  const current = words[index];

  const progressLabel = useMemo(
    () => (total > 0 ? `${index + 1} / ${total}` : ""),
    [index, total],
  );

  function goTo(nextIndex: number) {
    if (nextIndex < 0 || nextIndex >= total) return;
    setIndex(nextIndex);
    setRevealed(false);
  }

  if (total === 0) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-10 sm:px-6 sm:py-16">
        <Link href={`/books/${bookId}`} className="btn-ghost self-start text-sm">
          ← 단어장으로
        </Link>
        <p className="text-[color:var(--muted)]">
          {bookWords.length === 0
            ? "외울 단어가 없습니다. 먼저 단어를 추가해 주세요."
            : "모든 단어를 암기완료로 표시했습니다. 단어장 설정에서 초기화할 수 있어요."}
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6 sm:py-16">
      <header className="flex items-center justify-between">
        <Link href={`/books/${bookId}`} className="btn-ghost text-sm">
          ← 그만보기
        </Link>
        <span className="text-sm text-[color:var(--muted)]">{progressLabel}</span>
      </header>

      <button
        onClick={() => setRevealed((r) => !r)}
        className={`flip-card text-left ${revealed ? "is-flipped" : ""}`}
      >
        <div className="flip-card-inner">
          <div className="flip-card-face card flex flex-col items-center justify-center gap-3 p-10 text-center">
            <p className="text-3xl font-bold text-[color:var(--foreground)]">
              {current.headword}
            </p>
            <p className="text-sm text-[color:var(--muted)]">눌러서 뜻 보기</p>
          </div>
          <div className="flip-card-face flip-card-back card flex flex-col items-center justify-center gap-4 overflow-y-auto p-10 text-center">
            <ul className="list-inside list-disc text-xl">
              {current.definitions.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
            {current.synonyms.length > 0 && (
              <p className="text-base text-[color:var(--muted)]">
                유의어: {current.synonyms.join(", ")}
              </p>
            )}
          </div>
        </div>
      </button>

      <div className="flex gap-2">
        <button
          onClick={() => goTo(index - 1)}
          disabled={index === 0}
          className="btn-outline flex-1 px-4 py-3"
        >
          이전
        </button>
        <button
          onClick={() => goTo(index + 1)}
          disabled={index === total - 1}
          className="btn-primary flex-1 px-4 py-3"
        >
          다음
        </button>
      </div>
    </main>
  );
}
