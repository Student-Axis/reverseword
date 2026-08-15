"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { deleteWord, getBook, listWords } from "@/lib/storage";
import { subscribe } from "@/lib/store-events";

const EMPTY_WORDS: ReturnType<typeof listWords> = [];

export default function BookPage() {
  const { bookId } = useParams<{ bookId: string }>();
  const book = useSyncExternalStore(
    subscribe,
    () => getBook(bookId),
    () => undefined,
  );
  const words = useSyncExternalStore(
    subscribe,
    () => listWords(bookId),
    () => EMPTY_WORDS,
  );

  function handleDelete(wordId: string) {
    deleteWord(wordId);
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-16">
      <header className="flex items-center justify-between">
        <div>
          <Link href="/" className="btn-ghost text-sm">
            ← 역단어장
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-[color:var(--accent)]">
            {book?.name ?? "단어장"}
          </h1>
        </div>
        <div className="flex gap-2">
          <Link href={`/books/${bookId}/add`} className="btn-outline px-4 py-2 text-sm">
            단어 추가하기
          </Link>
          <Link href={`/books/${bookId}/quiz`} className="btn-primary px-4 py-2 text-sm">
            시험보기
          </Link>
        </div>
      </header>

      <Link href={`/books/${bookId}/results`} className="btn-ghost self-start text-sm">
        지난 시험 결과 보기 →
      </Link>

      <section className="flex flex-col gap-3">
        {words.length === 0 && (
          <p className="text-sm text-[color:var(--muted)]">
            아직 추가된 단어가 없습니다. &quot;단어 추가하기&quot;로 시작하세요.
          </p>
        )}
        {words.map((word) => (
          <div key={word.id} className="card px-5 py-4">
            <div className="flex items-start justify-between gap-4">
              <span className="font-semibold">{word.headword}</span>
              <button
                onClick={() => handleDelete(word.id)}
                className="text-xs text-[color:var(--muted)] hover:text-red-500"
              >
                삭제
              </button>
            </div>
            <ul className="mt-1 list-inside list-disc text-sm">
              {word.definitions.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
            {word.synonyms.length > 0 && (
              <p className="mt-1 text-xs text-[color:var(--muted)]">
                유의어: {word.synonyms.join(", ")}
              </p>
            )}
          </div>
        ))}
      </section>
    </main>
  );
}
