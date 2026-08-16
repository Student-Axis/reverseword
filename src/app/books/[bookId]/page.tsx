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
import { useParams } from "next/navigation";
import { SortableItem } from "@/lib/sortable-item";
import { deleteWord, getBook, listWords, reorderWords, updateWord } from "@/lib/storage";
import { subscribe } from "@/lib/store-events";
import type { WordEntry } from "@/lib/types";

const EMPTY_WORDS: ReturnType<typeof listWords> = [];

function WordCard({
  bookId,
  word,
  onDelete,
}: {
  bookId: string;
  word: WordEntry;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [headword, setHeadword] = useState(word.headword);
  const [definitions, setDefinitions] = useState(word.definitions.join("\n"));
  const [synonyms, setSynonyms] = useState(word.synonyms.join(", "));

  function startEdit() {
    setHeadword(word.headword);
    setDefinitions(word.definitions.join("\n"));
    setSynonyms(word.synonyms.join(", "));
    setEditing(true);
  }

  async function handleSave() {
    const definitionList = definitions
      .split("\n")
      .map((d) => d.trim())
      .filter(Boolean);
    const synonymList = synonyms
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!headword.trim() || definitionList.length === 0) return;
    await updateWord(bookId, word.id, {
      headword: headword.trim(),
      definitions: definitionList,
      synonyms: synonymList,
    });
    setEditing(false);
  }

  if (editing) {
    return (
      <div className="card flex flex-col gap-2 px-5 py-4">
        <input
          value={headword}
          onChange={(e) => setHeadword(e.target.value)}
          className="field px-3 py-2 font-semibold"
        />
        <textarea
          value={definitions}
          onChange={(e) => setDefinitions(e.target.value)}
          rows={3}
          placeholder="뜻 (한 줄에 하나씩)"
          className="field px-3 py-2 text-sm"
        />
        <input
          value={synonyms}
          onChange={(e) => setSynonyms(e.target.value)}
          placeholder="유의어 (쉼표로 구분)"
          className="field px-3 py-2 text-sm"
        />
        <div className="flex gap-2">
          <button
            onClick={() => setEditing(false)}
            className="btn-outline flex-1 px-3 py-2 text-sm"
          >
            취소
          </button>
          <button onClick={handleSave} className="btn-primary flex-1 px-3 py-2 text-sm">
            저장
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`card px-5 py-4 ${word.mastered ? "opacity-50" : ""}`}>
      <div className="flex items-start justify-between gap-4">
        <span className="font-semibold">
          {word.headword}
          {word.mastered && (
            <span className="ml-2 text-xs font-normal text-[color:var(--muted)]">✓ 암기완료</span>
          )}
        </span>
        <div className="flex shrink-0 gap-3">
          <button
            onClick={startEdit}
            className="text-xs text-[color:var(--muted)] hover:text-[color:var(--foreground)]"
          >
            수정
          </button>
          <button onClick={onDelete} className="text-xs text-[color:var(--muted)] hover:text-red-500">
            삭제
          </button>
        </div>
      </div>
      <ul className="mt-1 list-inside list-disc text-sm">
        {word.definitions.map((d, i) => (
          <li key={i}>{d}</li>
        ))}
      </ul>
      {word.synonyms.length > 0 && (
        <p className="mt-1 text-xs text-[color:var(--muted)]">유의어: {word.synonyms.join(", ")}</p>
      )}
    </div>
  );
}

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
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  function handleDeleteWord(wordId: string, headword: string) {
    if (!window.confirm(`"${headword}" 단어를 삭제하겠습니까?`)) return;
    deleteWord(bookId, wordId).catch((e) => console.error(e));
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = words.findIndex((w) => w.id === active.id);
    const newIndex = words.findIndex((w) => w.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = arrayMove(words, oldIndex, newIndex);
    reorderWords(
      bookId,
      reordered.map((w) => w.id),
    ).catch((e) => console.error(e));
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-10 pb-24 sm:px-6 sm:py-16">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link href="/" className="btn-ghost text-sm">
            ← 역단어장
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-[color:var(--foreground)]">
            {book?.name ?? "단어장"}
          </h1>
        </div>
        <div className="hidden gap-2 sm:flex">
          <Link href={`/books/${bookId}/add`} className="btn-outline px-4 py-2 text-sm">
            단어 추가하기
          </Link>
          <Link href={`/books/${bookId}/memorize`} className="btn-outline px-4 py-2 text-sm">
            단어 외우기
          </Link>
          <Link href={`/books/${bookId}/quiz`} className="btn-primary px-4 py-2 text-sm">
            시험보기
          </Link>
        </div>
      </header>

      <div className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-[color:var(--card-border)] bg-[color:var(--background)] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:hidden">
        <Link href={`/books/${bookId}/add`} className="btn-outline flex-1 px-3 py-2 text-center text-sm">
          단어 추가하기
        </Link>
        <Link href={`/books/${bookId}/memorize`} className="btn-outline flex-1 px-3 py-2 text-center text-sm">
          단어 외우기
        </Link>
        <Link href={`/books/${bookId}/quiz`} className="btn-primary flex-1 px-3 py-2 text-center text-sm">
          시험보기
        </Link>
      </div>

      <div className="flex items-center justify-between">
        <Link href={`/books/${bookId}/results`} className="btn-ghost text-sm">
          지난 시험 결과 보기 →
        </Link>
        <Link href={`/books/${bookId}/settings`} className="btn-ghost text-sm">
          단어장 설정
        </Link>
      </div>

      <section className="flex flex-col gap-3">
        {words.length === 0 && (
          <p className="text-sm text-[color:var(--muted)]">
            아직 추가된 단어가 없습니다. &quot;단어 추가하기&quot;로 시작하세요.
          </p>
        )}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={words.map((w) => w.id)} strategy={verticalListSortingStrategy}>
            {words.map((word) => (
              <SortableItem key={word.id} id={word.id}>
                <WordCard
                  bookId={bookId}
                  word={word}
                  onDelete={() => handleDeleteWord(word.id, word.headword)}
                />
              </SortableItem>
            ))}
          </SortableContext>
        </DndContext>
      </section>
    </main>
  );
}
