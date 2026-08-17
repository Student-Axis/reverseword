"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { searchWord, viewByTargetCode } from "@/lib/dictionary";
import { addWord, getBook, listWords } from "@/lib/storage";
import { subscribe } from "@/lib/store-events";
import type { DictionaryRelation, DictionarySearchResult, WordEntry } from "@/lib/types";

const EMPTY_WORDS: ReturnType<typeof listWords> = [];

function normalizeHeadword(s: string): string {
  return s.trim().toLowerCase();
}

/** 순서와 무관하게 두 뜻풀이 목록이 같은 집합인지 (진짜 중복 재저장인지 판단용) */
function sameDefinitions(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((d, i) => d === sortedB[i]);
}

/** 같은 표제어로 이미 저장된 모든 뜻풀이 (동음이의어의 다른 뜻인지 구분하는 용도) */
function savedDefinitionsFor(existingWords: WordEntry[], headword: string): Set<string> {
  const key = normalizeHeadword(headword);
  const defs = new Set<string>();
  existingWords.forEach((w) => {
    if (normalizeHeadword(w.headword) === key) w.definitions.forEach((d) => defs.add(d));
  });
  return defs;
}

function ClassicAddForm({
  bookId,
  existingWords,
}: {
  bookId: string;
  existingWords: WordEntry[];
}) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<DictionarySearchResult[]>([]);

  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [selectedSenses, setSelectedSenses] = useState<Map<string, { definition: string }>>(
    new Map(),
  );

  const [synonymFetch, setSynonymFetch] = useState<{
    key: string;
    candidates: DictionaryRelation[];
  } | null>(null);
  const [selectedSynonyms, setSelectedSynonyms] = useState<Set<string>>(new Set());
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    if (!savedFlash) return;
    const timer = setTimeout(() => setSavedFlash(false), 2000);
    return () => clearTimeout(timer);
  }, [savedFlash]);

  async function handleSearch() {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setSearchError(null);
    setResults([]);
    setSelectedWord(null);
    setSelectedSenses(new Map());
    setSynonymFetch(null);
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
    const next = new Map(selectedSenses);
    if (next.has(targetCode)) {
      next.delete(targetCode);
    } else {
      next.set(targetCode, { definition });
    }
    setSelectedSenses(next);
    if (next.size === 0) {
      setSynonymFetch(null);
      setSelectedSynonyms(new Set());
    }
  }

  const senseCodesKey = [...selectedSenses.keys()].sort().join(",");
  const loadingSynonyms = selectedSenses.size > 0 && synonymFetch?.key !== senseCodesKey;
  const synonymCandidates = synonymFetch?.key === senseCodesKey ? synonymFetch.candidates : [];

  // 뜻을 선택하면 유의어를 자동으로 불러와 채점 비교 대상에 기본 포함시킨다.
  useEffect(() => {
    if (selectedSenses.size === 0) return;
    let cancelled = false;
    Promise.all([...selectedSenses.keys()].map((code) => viewByTargetCode(code)))
      .then((views) => {
        if (cancelled) return;
        const relations = views.flatMap((v) => v.senses.flatMap((s) => s.relations));
        const dedup = new Map<string, DictionaryRelation>();
        relations.forEach((r) => dedup.set(r.word, r));
        const candidates = [...dedup.values()];
        setSynonymFetch({ key: senseCodesKey, candidates });
        setSelectedSynonyms(new Set(candidates.map((r) => r.word)));
      })
      .catch((e) => {
        if (!cancelled) setSearchError((e as Error).message);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [senseCodesKey]);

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

  // 정확히 같은 표제어 + 같은 뜻풀이 조합을 가진 항목이 이미 있을 때만 진짜 중복으로 본다.
  // 동음이의어의 다른 뜻(표제어는 같지만 뜻이 다름)은 별개 항목으로 추가할 수 있어야 한다.
  const selectedDefinitionTexts = [...selectedSenses.values()].map((s) => s.definition);
  const isDuplicate =
    !!selectedWord &&
    selectedDefinitionTexts.length > 0 &&
    existingWords.some(
      (w) =>
        normalizeHeadword(w.headword) === normalizeHeadword(selectedWord) &&
        sameDefinitions(w.definitions, selectedDefinitionTexts),
    );

  async function handleSave() {
    if (!selectedWord || selectedSenses.size === 0 || isDuplicate) return;
    await addWord(bookId, {
      headword: selectedWord,
      definitions: [...selectedSenses.values()].map((s) => s.definition),
      synonyms: [...selectedSynonyms],
    });
    setQuery("");
    setResults([]);
    setSelectedWord(null);
    setSelectedSenses(new Map());
    setSynonymFetch(null);
    setSelectedSynonyms(new Set());
    setSavedFlash(true);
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
        {results.map((result, resultIndex) => {
          const disabled = selectedWord !== null && selectedWord !== result.word;
          const savedDefinitions = savedDefinitionsFor(existingWords, result.word);
          return (
            // 동음이의어는 result.word가 여러 항목에 걸쳐 똑같은 문자열이라 그것만으로는
            // key가 겹친다 (예: "경"이 6개 결과에 그대로 반복). 검색 한 번의 결과 안에서는
            // 순서가 안정적이므로 인덱스를 더해 유일하게 만든다.
            <div
              key={`${result.word}-${resultIndex}`}
              className={`card px-5 py-4 ${disabled ? "opacity-40" : ""}`}
            >
              <p className="font-semibold">{result.word}</p>
              <ul className="mt-1 flex flex-col gap-1">
                {result.senses.map((sense) => {
                  const alreadySaved = savedDefinitions.has(sense.definition);
                  return (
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
                        {alreadySaved && (
                          <span className="ml-1 text-xs text-[color:var(--muted)]">
                            (이 뜻은 이미 추가됨)
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </section>

      {selectedSenses.size > 0 && (
        <section className="card flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">유의어 (자동으로 불러옴)</h2>
            {loadingSynonyms && (
              <span className="flex items-center gap-2 text-sm text-[color:var(--muted)]">
                <span className="spinner" aria-hidden="true" />
                불러오는 중…
              </span>
            )}
          </div>
          {synonymCandidates.length === 0 ? (
            <p className="text-sm text-[color:var(--muted)]">
              {loadingSynonyms
                ? ""
                : "이 뜻에 대한 유의어가 없습니다. 채점 시 사전 뜻풀이만 비교 기준으로 사용됩니다."}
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

      <div className="fixed inset-x-0 bottom-0 z-40 flex flex-col items-center gap-2 border-t border-[color:var(--card-border)] bg-[color:var(--background)] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="w-full max-w-2xl px-1">
          {isDuplicate && (
            <p className="mb-2 text-center text-sm text-red-500">이미 추가된 단어예요.</p>
          )}
          <button
            onClick={handleSave}
            disabled={!selectedWord || selectedSenses.size === 0 || isDuplicate}
            className="btn-primary w-full px-4 py-3"
          >
            단어장에 저장
          </button>
          {savedFlash && (
            <p className="mt-2 text-center text-sm text-[color:var(--muted)]">
              저장했어요. 이어서 다음 단어를 검색하세요.
            </p>
          )}
        </div>
      </div>
    </>
  );
}

function EnglishAddForm({
  bookId,
  existingWords,
}: {
  bookId: string;
  existingWords: WordEntry[];
}) {
  const [headword, setHeadword] = useState("");
  const [definitions, setDefinitions] = useState("");
  const [synonyms, setSynonyms] = useState("");
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    if (!savedFlash) return;
    const timer = setTimeout(() => setSavedFlash(false), 2000);
    return () => clearTimeout(timer);
  }, [savedFlash]);

  const definitionList = definitions
    .split("\n")
    .map((d) => d.trim())
    .filter(Boolean);
  const synonymList = synonyms
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  // 정확히 같은 단어 + 같은 뜻풀이 조합을 가진 항목이 이미 있을 때만 진짜 중복으로 본다.
  const isDuplicate =
    headword.trim().length > 0 &&
    definitionList.length > 0 &&
    existingWords.some(
      (w) =>
        normalizeHeadword(w.headword) === normalizeHeadword(headword) &&
        sameDefinitions(w.definitions, definitionList),
    );
  const canSave = headword.trim().length > 0 && definitionList.length > 0 && !isDuplicate;

  async function handleSave() {
    if (!canSave) return;
    await addWord(bookId, {
      headword: headword.trim(),
      definitions: definitionList,
      synonyms: synonymList,
    });
    setHeadword("");
    setDefinitions("");
    setSynonyms("");
    setSavedFlash(true);
  }

  return (
    <>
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
      </section>

      <div className="fixed inset-x-0 bottom-0 z-40 flex flex-col items-center gap-2 border-t border-[color:var(--card-border)] bg-[color:var(--background)] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="w-full max-w-2xl px-1">
          {isDuplicate && (
            <p className="mb-2 text-center text-sm text-red-500">이미 추가된 단어예요.</p>
          )}
          <button onClick={handleSave} disabled={!canSave} className="btn-primary w-full px-4 py-3">
            단어장에 저장
          </button>
          {savedFlash && (
            <p className="mt-2 text-center text-sm text-[color:var(--muted)]">
              저장했어요. 이어서 다음 단어를 입력하세요.
            </p>
          )}
        </div>
      </div>
    </>
  );
}

export default function AddWordPage() {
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

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10 pb-28 sm:px-6 sm:py-16">
      <Link href={`/books/${bookId}`} className="btn-ghost self-start text-sm">
        ← 단어장으로
      </Link>
      <h1 className="text-2xl font-bold text-[color:var(--foreground)]">단어 추가하기</h1>

      {book?.kind === "english" ? (
        <EnglishAddForm bookId={bookId} existingWords={words} />
      ) : (
        <ClassicAddForm bookId={bookId} existingWords={words} />
      )}
    </main>
  );
}
