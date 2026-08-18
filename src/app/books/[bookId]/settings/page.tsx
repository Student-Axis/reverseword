"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { searchWord, viewByTargetCode } from "@/lib/dictionary";
import { deleteBook, getBook, listWords, resetMastery, updateBook, updateWord } from "@/lib/storage";
import { subscribe } from "@/lib/store-events";
import type { BookKind, WordEntry } from "@/lib/types";

/** 국어 단어장: 저장된 뜻풀이와 정확히 일치하는 사전 뜻을 찾아 그 유의어 관계를 가져온다 */
async function fetchClassicSynonyms(word: WordEntry): Promise<string[]> {
  const results = await searchWord(word.headword);
  const matchingSenses = results
    .flatMap((r) => r.senses)
    .filter((s) => word.definitions.includes(s.definition));
  if (matchingSenses.length === 0) return [];

  const views = await Promise.all(matchingSenses.map((s) => viewByTargetCode(s.targetCode)));
  const dedup = new Set<string>();
  views.forEach((v) => v.senses.forEach((s) => s.relations.forEach((r) => dedup.add(r.word))));
  return [...dedup];
}

/** 영어 단어장: Datamuse(무료, 키 불필요)의 유의어 관계(rel_syn)를 가져온다 */
async function fetchEnglishSynonyms(word: WordEntry): Promise<string[]> {
  const url = `https://api.datamuse.com/words?rel_syn=${encodeURIComponent(word.headword)}&max=8`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Datamuse 요청 실패 (${res.status})`);
  const data: { word: string }[] = await res.json();
  return data
    .map((d) => d.word)
    .filter((w) => w.toLowerCase() !== word.headword.trim().toLowerCase());
}

const KIND_OPTIONS: { kind: BookKind; label: string }[] = [
  { kind: "english", label: "영어" },
  { kind: "classic", label: "국어" },
];

const EMPTY_WORDS: ReturnType<typeof listWords> = [];

export default function BookSettingsPage() {
  const { bookId } = useParams<{ bookId: string }>();
  const router = useRouter();
  const book = useSyncExternalStore(
    subscribe,
    () => getBook(bookId),
    () => undefined,
  );

  const [priorBook, setPriorBook] = useState(book);
  const [name, setName] = useState(book?.name ?? "");
  const [kind, setKind] = useState<BookKind>(book?.kind ?? "classic");
  const [saved, setSaved] = useState(false);
  const [resetting, setResetting] = useState(false);

  const words = useSyncExternalStore(
    subscribe,
    () => listWords(bookId),
    () => EMPTY_WORDS,
  );
  const masteredCount = words.filter((w) => w.mastered).length;
  const missingSynonymWords = words.filter((w) => w.synonyms.length === 0);

  const [fillingSynonyms, setFillingSynonyms] = useState(false);
  const [fillResult, setFillResult] = useState<{
    done: number;
    total: number;
    failed: string[];
  } | null>(null);

  if (book !== priorBook) {
    setPriorBook(book);
    if (book) {
      setName(book.name);
      setKind(book.kind);
    }
  }

  async function handleSave() {
    const trimmed = name.trim();
    if (!trimmed) return;
    await updateBook(bookId, { name: trimmed, kind });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  function handleResetMastery() {
    if (masteredCount === 0) return;
    if (!window.confirm(`암기완료 처리한 단어 ${masteredCount}개를 다시 시험/외우기 대상으로 되돌리겠습니까?`))
      return;
    setResetting(true);
    resetMastery(bookId)
      .catch((e) => console.error(e))
      .finally(() => setResetting(false));
  }

  /**
   * 유의어가 비어있는 기존 단어들을 대상으로, 단어장 종류에 맞는 외부 사전에서 유의어를
   * 찾아 채워 넣는다. (임시 백필 유틸리티: 국어=우리말샘, 영어=Datamuse)
   */
  async function handleFillSynonyms() {
    if (!book || missingSynonymWords.length === 0) return;
    const source = book.kind === "classic" ? "사전" : "Datamuse";
    if (
      !window.confirm(
        `유의어가 비어있는 단어 ${missingSynonymWords.length}개에 대해 ${source}에서 유의어를 찾아 채우겠습니까?`,
      )
    )
      return;

    setFillingSynonyms(true);
    setFillResult(null);
    const failed: string[] = [];
    let done = 0;

    for (const word of missingSynonymWords) {
      try {
        const synonyms =
          book.kind === "classic"
            ? await fetchClassicSynonyms(word)
            : await fetchEnglishSynonyms(word);
        if (synonyms.length > 0) {
          await updateWord(bookId, word.id, {
            headword: word.headword,
            definitions: word.definitions,
            synonyms,
          });
        } else {
          failed.push(word.headword);
        }
      } catch (e) {
        console.error(e);
        failed.push(word.headword);
      }
      done++;
      setFillResult({ done, total: missingSynonymWords.length, failed: [...failed] });
    }
    setFillingSynonyms(false);
  }

  function handleDelete() {
    if (!book) return;
    if (!window.confirm(`"${book.name}" 단어장을 삭제하겠습니까? 안에 있는 단어도 모두 사라집니다.`))
      return;
    deleteBook(bookId)
      .then(() => router.push("/"))
      .catch((e) => console.error(e));
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6 sm:py-16">
      <Link href={`/books/${bookId}`} className="btn-ghost self-start text-sm">
        ← 단어장으로
      </Link>
      <h1 className="text-2xl font-bold text-[color:var(--foreground)]">단어장 설정</h1>

      <section className="card flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium">이름</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="field px-4 py-2"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium">종류</label>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as BookKind)}
            className="field px-4 py-2"
          >
            {KIND_OPTIONS.map((option) => (
              <option key={option.kind} value={option.kind}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <button onClick={handleSave} disabled={!name.trim()} className="btn-primary px-4 py-3">
          {saved ? "저장됨" : "저장"}
        </button>
      </section>

      <section className="card flex flex-col gap-3 p-5">
        <h2 className="font-semibold">암기완료 초기화</h2>
        <p className="text-sm text-[color:var(--muted)]">
          &quot;다시 보지 않기&quot;로 표시한 단어가 {masteredCount}개 있습니다. 초기화하면 다시
          외우기 대상에 포함됩니다. (시험에는 항상 모든 단어가 나와요)
        </p>
        <button
          onClick={handleResetMastery}
          disabled={masteredCount === 0 || resetting}
          className="btn-outline px-4 py-3"
        >
          {resetting ? "초기화 중…" : "암기완료 초기화"}
        </button>
      </section>

      {book && (
        <section className="card flex flex-col gap-3 p-5">
          <h2 className="font-semibold">유의어 채우기 (임시)</h2>
          <p className="text-sm text-[color:var(--muted)]">
            {book.kind === "classic"
              ? `유의어가 비어있는 단어 ${missingSynonymWords.length}개를 대상으로, 저장된 뜻풀이와 정확히 일치하는 사전 뜻을 찾아 유의어를 채웁니다. 일치하는 뜻을 찾지 못하면 건너뜁니다.`
              : `유의어가 비어있는 단어 ${missingSynonymWords.length}개를 대상으로, Datamuse에서 유의어를 찾아 채웁니다. 결과가 없으면 건너뜁니다.`}
          </p>
          <button
            onClick={handleFillSynonyms}
            disabled={missingSynonymWords.length === 0 || fillingSynonyms}
            className="btn-outline px-4 py-3"
          >
            {fillingSynonyms
              ? `채우는 중… (${fillResult?.done ?? 0}/${missingSynonymWords.length})`
              : "유의어 채우기"}
          </button>
          {fillResult && !fillingSynonyms && (
            <p className="text-sm text-[color:var(--muted)]">
              {fillResult.total - fillResult.failed.length}개 채움, {fillResult.failed.length}개
              실패
              {fillResult.failed.length > 0 && `: ${fillResult.failed.join(", ")}`}
            </p>
          )}
        </section>
      )}

      <section className="card flex flex-col gap-3 p-5">
        <h2 className="font-semibold">위험 구역</h2>
        <p className="text-sm text-[color:var(--muted)]">
          단어장을 삭제하면 안에 있는 단어와 시험 기록이 모두 함께 사라지고 되돌릴 수 없습니다.
        </p>
        <button
          onClick={handleDelete}
          className="btn-outline border-red-300 px-4 py-3 text-red-600 hover:bg-red-50"
        >
          단어장 삭제
        </button>
      </section>
    </main>
  );
}
