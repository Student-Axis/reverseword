"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { searchWord, viewByTargetCode } from "@/lib/dictionary";
import { addWord, getBook } from "@/lib/storage";
import { subscribe } from "@/lib/store-events";
import type { DictionaryRelation, DictionarySearchResult } from "@/lib/types";

function ClassicAddForm({ bookId }: { bookId: string }) {
  const router = useRouter();

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<DictionarySearchResult[]>([]);

  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [selectedSenses, setSelectedSenses] = useState<Map<string, { definition: string }>>(
    new Map(),
  );

  const [loadingSynonyms, setLoadingSynonyms] = useState(false);
  const [synonymCandidates, setSynonymCandidates] = useState<DictionaryRelation[]>([]);
  const [selectedSynonyms, setSelectedSynonyms] = useState<Set<string>>(new Set());

  async function handleSearch() {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setSearchError(null);
    setSelectedWord(null);
    setSelectedSenses(new Map());
    setSynonymCandidates([]);
    setSelectedSynonyms(new Set());
    try {
      setResults(await searchWord(q));
    } catch (e) {
      setSearchError((e as Error).message);
    } finally {
      setSearching(false);
    }
  }

  function toggleSense(word: string, targetCode: string, definition: string) {
    setSelectedWord(word);
    setSelectedSenses((prev) => {
      const next = new Map(prev);
      if (next.has(targetCode)) {
        next.delete(targetCode);
      } else {
        next.set(targetCode, { definition });
      }
      return next;
    });
  }

  async function handleLoadSynonyms() {
    if (selectedSenses.size === 0) return;
    setLoadingSynonyms(true);
    try {
      const views = await Promise.all(
        [...selectedSenses.keys()].map((code) => viewByTargetCode(code)),
      );
      const relations = views.flatMap((v) => v.senses.flatMap((s) => s.relations));
      const dedup = new Map<string, DictionaryRelation>();
      relations.forEach((r) => dedup.set(r.word, r));
      setSynonymCandidates([...dedup.values()]);
    } catch (e) {
      setSearchError((e as Error).message);
    } finally {
      setLoadingSynonyms(false);
    }
  }

  function toggleSynonym(word: string) {
    setSelectedSynonyms((prev) => {
      const next = new Set(prev);
      if (next.has(word)) {
        next.delete(word);
      } else {
        next.add(word);
      }
      return next;
    });
  }

  async function handleSave() {
    if (!selectedWord || selectedSenses.size === 0) return;
    await addWord(bookId, {
      headword: selectedWord,
      definitions: [...selectedSenses.values()].map((s) => s.definition),
      synonyms: [...selectedSynonyms],
    });
    router.push(`/books/${bookId}`);
  }

  return (
    <>
      <section className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSearch()}
          placeholder="예: 위엄하다"
          className="field flex-1 px-4 py-2"
        />
        <button onClick={handleSearch} disabled={searching} className="btn-primary px-5 py-2">
          {searching ? "검색 중…" : "검색"}
        </button>
      </section>

      {searchError && <p className="text-sm text-red-500">{searchError}</p>}

      <section className="flex flex-col gap-3">
        {results.map((result) => {
          const disabled = selectedWord !== null && selectedWord !== result.word;
          return (
            <div key={result.word} className={`card px-5 py-4 ${disabled ? "opacity-40" : ""}`}>
              <p className="font-semibold">{result.word}</p>
              <ul className="mt-1 flex flex-col gap-1">
                {result.senses.map((sense) => (
                  <li key={sense.targetCode} className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      disabled={disabled}
                      checked={selectedSenses.has(sense.targetCode)}
                      onChange={() =>
                        toggleSense(result.word, sense.targetCode, sense.definition)
                      }
                      className="mt-1 accent-[var(--accent)]"
                    />
                    <span>
                      {sense.pos && (
                        <span className="text-[color:var(--muted)]">[{sense.pos}] </span>
                      )}
                      {sense.definition}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      {selectedSenses.size > 0 && (
        <section className="card flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">유의어 선택 (선택)</h2>
            <button
              onClick={handleLoadSynonyms}
              disabled={loadingSynonyms}
              className="btn-ghost text-sm disabled:opacity-50"
            >
              {loadingSynonyms ? "불러오는 중…" : "유의어 불러오기"}
            </button>
          </div>
          {synonymCandidates.length === 0 ? (
            <p className="text-sm text-[color:var(--muted)]">
              유의어를 불러오면 채점 시 함께 비교 기준으로 사용됩니다.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {synonymCandidates.map((rel) => (
                <li key={rel.word}>
                  <button
                    onClick={() => toggleSynonym(rel.word)}
                    className={selectedSynonyms.has(rel.word) ? "chip-on" : "chip-off"}
                  >
                    {rel.word}
                    <span className="ml-1 text-xs opacity-70">({rel.type})</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <button
        onClick={handleSave}
        disabled={!selectedWord || selectedSenses.size === 0}
        className="btn-primary px-4 py-3"
      >
        단어장에 저장
      </button>
    </>
  );
}

function EnglishAddForm({ bookId }: { bookId: string }) {
  const router = useRouter();
  const [headword, setHeadword] = useState("");
  const [definitions, setDefinitions] = useState("");
  const [synonyms, setSynonyms] = useState("");

  const definitionList = definitions
    .split("\n")
    .map((d) => d.trim())
    .filter(Boolean);
  const synonymList = synonyms
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const canSave = headword.trim().length > 0 && definitionList.length > 0;

  async function handleSave() {
    if (!canSave) return;
    await addWord(bookId, {
      headword: headword.trim(),
      definitions: definitionList,
      synonyms: synonymList,
    });
    router.push(`/books/${bookId}`);
  }

  return (
    <section className="card flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium">단어</label>
        <input
          value={headword}
          onChange={(e) => setHeadword(e.target.value)}
          placeholder="예: ubiquitous"
          className="field px-4 py-2"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium">뜻 (한 줄에 하나씩)</label>
        <textarea
          value={definitions}
          onChange={(e) => setDefinitions(e.target.value)}
          rows={3}
          placeholder={"어디에나 있는\n아주 흔한"}
          className="field px-4 py-2"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium">유의어 (쉼표로 구분, 선택)</label>
        <input
          value={synonyms}
          onChange={(e) => setSynonyms(e.target.value)}
          placeholder="예: common, universal"
          className="field px-4 py-2"
        />
      </div>
      <button onClick={handleSave} disabled={!canSave} className="btn-primary px-4 py-3">
        단어장에 저장
      </button>
    </section>
  );
}

export default function AddWordPage() {
  const { bookId } = useParams<{ bookId: string }>();
  const book = useSyncExternalStore(
    subscribe,
    () => getBook(bookId),
    () => undefined,
  );

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6 sm:py-16">
      <Link href={`/books/${bookId}`} className="btn-ghost self-start text-sm">
        ← 단어장으로
      </Link>
      <h1 className="text-2xl font-bold text-[color:var(--foreground)]">단어 추가하기</h1>

      {book?.kind === "english" ? (
        <EnglishAddForm bookId={bookId} />
      ) : (
        <ClassicAddForm bookId={bookId} />
      )}
    </main>
  );
}
