"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { createBook, listBooks, listWords } from "@/lib/storage";
import { subscribe } from "@/lib/store-events";

const EMPTY_BOOKS: ReturnType<typeof listBooks> = [];

export default function HomePage() {
  const books = useSyncExternalStore(subscribe, listBooks, () => EMPTY_BOOKS);
  const [name, setName] = useState("");

  function handleCreate() {
    const trimmed = name.trim();
    if (!trimmed) return;
    createBook(trimmed);
    setName("");
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-16">
      <header>
        <h1 className="text-4xl font-bold text-[color:var(--accent)]">역단어장</h1>
        <p className="mt-2 text-[color:var(--muted)]">
          단어를 보면 뜻을 떠올려 적는, 거꾸로 된 단어 시험장.
        </p>
      </header>

      <section className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleCreate()}
          placeholder="새 단어장 이름 (예: 고전 단어)"
          className="field flex-1 px-4 py-2"
        />
        <button onClick={handleCreate} className="btn-primary px-5 py-2">
          만들기
        </button>
      </section>

      <section className="flex flex-col gap-3">
        {books.length === 0 && (
          <p className="text-sm text-[color:var(--muted)]">아직 단어장이 없습니다.</p>
        )}
        {books.map((book) => {
          const count = listWords(book.id).length;
          return (
            <Link
              key={book.id}
              href={`/books/${book.id}`}
              className="card flex items-center justify-between px-5 py-4 hover:border-[color:var(--accent)]"
            >
              <span className="font-semibold">{book.name}</span>
              <span className="text-sm text-[color:var(--muted)]">단어 {count}개</span>
            </Link>
          );
        })}
      </section>
    </main>
  );
}
