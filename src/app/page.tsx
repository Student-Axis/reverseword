"use client";

import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { SortableItem } from "@/lib/sortable-item";
import { createBook, listBooks, listWords, reorderBooks } from "@/lib/storage";
import { subscribe } from "@/lib/store-events";
import type { BookKind } from "@/lib/types";

const EMPTY_BOOKS: ReturnType<typeof listBooks> = [];

const TABS: { kind: BookKind; label: string; placeholder: string }[] = [
  { kind: "english", label: "영단어장", placeholder: "새 영단어장 이름 (예: 토익 필수어휘)" },
  { kind: "classic", label: "고전단어장", placeholder: "새 고전단어장 이름 (예: 고전 시가)" },
];

function BookSection({
  kind,
  label,
  placeholder,
  books,
}: {
  kind: BookKind;
  label: string;
  placeholder: string;
  books: ReturnType<typeof listBooks>;
}) {
  const [name, setName] = useState("");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  function handleCreate() {
    const trimmed = name.trim();
    if (!trimmed) return;
    createBook(trimmed, kind).catch((e) => console.error(e));
    setName("");
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = books.findIndex((b) => b.id === active.id);
    const newIndex = books.findIndex((b) => b.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = arrayMove(books, oldIndex, newIndex);
    reorderBooks(reordered.map((b) => b.id)).catch((e) => console.error(e));
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="hidden gap-2 sm:flex">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleCreate()}
          placeholder={placeholder}
          className="field flex-1 px-4 py-2"
        />
        <button onClick={handleCreate} className="btn-primary px-5 py-2">
          만들기
        </button>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-[color:var(--card-border)] bg-[color:var(--background)] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:hidden">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleCreate()}
          placeholder={placeholder}
          className="field flex-1 px-4 py-2"
        />
        <button onClick={handleCreate} className="btn-primary px-5 py-2">
          만들기
        </button>
      </div>

      <div className="flex flex-col gap-3">
        {books.length === 0 && (
          <p className="text-sm text-[color:var(--muted)]">아직 {label}이 없습니다.</p>
        )}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext
            items={books.map((b) => b.id)}
            strategy={verticalListSortingStrategy}
          >
            {books.map((book) => {
              const count = listWords(book.id).length;
              return (
                <SortableItem key={book.id} id={book.id}>
                  <Link
                    href={`/books/${book.id}`}
                    className="card flex items-center justify-between px-5 py-4 hover:border-[color:var(--accent)]"
                  >
                    <span className="font-semibold">{book.name}</span>
                    <span className="text-sm text-[color:var(--muted)]">단어 {count}개</span>
                  </Link>
                </SortableItem>
              );
            })}
          </SortableContext>
        </DndContext>
      </div>
    </section>
  );
}

export default function HomePage() {
  const { user, signOutUser } = useAuth();
  const allBooks = useSyncExternalStore(subscribe, listBooks, () => EMPTY_BOOKS);
  const [activeKind, setActiveKind] = useState<BookKind>("english");
  const activeTab = TABS.find((t) => t.kind === activeKind)!;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-10 pb-24 sm:px-6 sm:py-16 sm:pb-16">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-[color:var(--foreground)] sm:text-4xl">
            역단어장
          </h1>
          <p className="mt-2 text-[color:var(--muted)]">
            단어를 보면 뜻을 떠올려 적는, 거꾸로 된 단어 시험장.
          </p>
        </div>
        <div className="flex items-center justify-between gap-3 text-sm sm:flex-col sm:items-end sm:gap-1">
          <span className="text-[color:var(--muted)]">{user?.displayName ?? user?.email}</span>
          <button onClick={() => signOutUser()} className="btn-ghost">
            로그아웃
          </button>
        </div>
      </header>

      <div className="flex gap-2 border-b border-[color:var(--card-border)]">
        {TABS.map((tab) => (
          <button
            key={tab.kind}
            onClick={() => setActiveKind(tab.kind)}
            className={`px-4 py-2 text-sm font-bold ${
              activeKind === tab.kind
                ? "border-b-2 border-[color:var(--accent)] text-[color:var(--foreground)]"
                : "text-[color:var(--muted)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <BookSection
        key={activeTab.kind}
        kind={activeTab.kind}
        label={activeTab.label}
        placeholder={activeTab.placeholder}
        books={allBooks.filter((b) => b.kind === activeTab.kind)}
      />
    </main>
  );
}
