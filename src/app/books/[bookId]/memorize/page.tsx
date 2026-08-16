"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { listWords } from "@/lib/storage";
import { subscribe } from "@/lib/store-events";
import type { WordEntry } from "@/lib/types";

const EMPTY_WORDS: ReturnType<typeof listWords> = [];

export default function MemorizePage() {
  const { bookId } = useParams<{ bookId: string }>();
  const bookWords = useSyncExternalStore(
    subscribe,
    () => listWords(bookId),
    () => EMPTY_WORDS,
  );

  // 이번 회차에서 아직 "아는 단어"로 통과하지 못한 단어들의 대기열.
  // "모르는 단어"를 누르면 맨 뒤로 보내 다시 나오게 하고, "아는 단어"를 누르면 대기열에서
  // 완전히 뺀다 (영구 암기완료와는 무관한, 이번 회차에만 유효한 상태).
  const [initialized, setInitialized] = useState(false);
  const [sessionTotal, setSessionTotal] = useState(0);
  const [queue, setQueue] = useState<WordEntry[]>([]);
  const [revealed, setRevealed] = useState(false);

  if (!initialized && bookWords.length > 0) {
    setInitialized(true);
    const startingWords = bookWords.filter((w) => !w.mastered);
    setQueue(startingWords);
    setSessionTotal(startingWords.length);
  }

  const current = queue[0];
  const cleared = sessionTotal - queue.length;

  function startSession(fromWords: WordEntry[]) {
    setQueue(fromWords);
    setSessionTotal(fromWords.length);
    setRevealed(false);
  }

  function handleKnown() {
    if (!current) return;
    setQueue((prev) => prev.slice(1));
    setRevealed(false);
  }

  function handleUnknown() {
    if (!current) return;
    setQueue((prev) => [...prev.slice(1), prev[0]]);
    setRevealed(false);
  }

  if (bookWords.length === 0) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-10 sm:px-6 sm:py-16">
        <Link href={`/books/${bookId}`} className="btn-ghost self-start text-sm">
          ← 단어장으로
        </Link>
        <p className="text-[color:var(--muted)]">
          외울 단어가 없습니다. 먼저 단어를 추가해 주세요.
        </p>
      </main>
    );
  }

  if (sessionTotal === 0) {
    const masteredWords = bookWords.filter((w) => w.mastered);
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-10 sm:px-6 sm:py-16">
        <Link href={`/books/${bookId}`} className="btn-ghost self-start text-sm">
          ← 단어장으로
        </Link>
        <p className="text-[color:var(--muted)]">
          단어 {bookWords.length}개 중 {masteredWords.length}개가 암기완료로 표시되어 있어요.
          단어장 설정에서 초기화할 수 있어요.
        </p>
        {masteredWords.length > 0 && (
          <p className="text-sm text-[color:var(--muted)]">
            암기완료: {masteredWords.map((w) => w.headword).join(", ")}
          </p>
        )}
      </main>
    );
  }

  if (!current) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-4 px-4 py-10 text-center sm:px-6 sm:py-16">
        <p className="text-xl font-semibold text-[color:var(--foreground)]">
          이번 회차 단어를 모두 외웠어요!
        </p>
        <p className="text-sm text-[color:var(--muted)]">{sessionTotal}개 완료</p>
        <div className="flex w-full gap-2">
          <Link href={`/books/${bookId}`} className="btn-outline flex-1 px-4 py-3 text-center">
            단어장으로
          </Link>
          <button
            onClick={() => startSession(bookWords.filter((w) => !w.mastered))}
            className="btn-primary flex-1 px-4 py-3"
          >
            다시 시작하기
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6 sm:py-16">
      <header className="flex items-center justify-between">
        <Link href={`/books/${bookId}`} className="btn-ghost text-sm">
          ← 그만보기
        </Link>
        <span className="text-sm text-[color:var(--muted)]">
          {cleared} / {sessionTotal}
        </span>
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
        <button onClick={handleUnknown} className="btn-outline flex-1 px-4 py-3">
          모르는 단어
        </button>
        <button onClick={handleKnown} className="btn-primary flex-1 px-4 py-3">
          아는 단어
        </button>
      </div>
    </main>
  );
}
