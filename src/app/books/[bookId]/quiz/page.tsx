"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  getEmbeddingStatus,
  onEmbeddingStatusChange,
  preloadEmbeddingModel,
  type LoadStatus,
} from "@/lib/embedding";
import { gradeAnswer, type GradeResult } from "@/lib/grading";
import { addAttempt, listWords, setWordMastered } from "@/lib/storage";
import { subscribe } from "@/lib/store-events";
import type { WordEntry } from "@/lib/types";

const EMPTY_WORDS: ReturnType<typeof listWords> = [];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function progressKey(bookId: string): string {
  return `quiz-progress:${bookId}`;
}

interface StoredProgress {
  wordIds: string[];
  index: number;
}

function loadProgress(bookId: string): StoredProgress | null {
  try {
    const raw = window.localStorage.getItem(progressKey(bookId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredProgress;
    if (!Array.isArray(parsed.wordIds) || typeof parsed.index !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveProgress(bookId: string, progress: StoredProgress) {
  window.localStorage.setItem(progressKey(bookId), JSON.stringify(progress));
}

function clearProgress(bookId: string) {
  window.localStorage.removeItem(progressKey(bookId));
}

/**
 * 저장된 진행 상태(문제 순서·인덱스)가 있고 그 단어들이 지금도 유효하면(암기완료/삭제되지
 * 않았으면) 그대로 이어서 사용하고, 없거나 어긋나면 새로 섞는다.
 */
function resumeOrShuffle(bookId: string, available: WordEntry[]): { words: WordEntry[]; index: number } {
  const stored = loadProgress(bookId);
  if (stored) {
    const byId = new Map(available.map((w) => [w.id, w]));
    const resumedWords = stored.wordIds.map((id) => byId.get(id)).filter((w): w is WordEntry => !!w);
    if (resumedWords.length > 0) {
      return { words: resumedWords, index: Math.min(stored.index, resumedWords.length - 1) };
    }
  }
  return { words: shuffle(available), index: 0 };
}

export default function QuizPage() {
  const { bookId } = useParams<{ bookId: string }>();
  const router = useRouter();

  // Firestore에서 단어 목록이 처음 도착하는 순간, 암기완료 단어를 뺀 뒤 저장된 진행 상태가
  // 있으면 이어서, 없으면 새로 섞어서 고정한다.
  // (진행 중에 단어장이 바뀌어도 문제 순서·인덱스가 흔들리지 않도록)
  const bookWords = useSyncExternalStore(
    subscribe,
    () => listWords(bookId),
    () => EMPTY_WORDS,
  );
  const [priorBookWords, setPriorBookWords] = useState(bookWords);
  const [words, setWords] = useState<WordEntry[]>([]);
  const [index, setIndex] = useState(0);
  if (bookWords !== priorBookWords && words.length === 0 && bookWords.length > 0) {
    setPriorBookWords(bookWords);
    const available = bookWords.filter((w) => !w.mastered);
    const resumed = resumeOrShuffle(bookId, available);
    setWords(resumed.words);
    setIndex(resumed.index);
  }

  const [answer, setAnswer] = useState("");
  const [grading, setGrading] = useState(false);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [modelStatus, setModelStatus] = useState<LoadStatus>(getEmbeddingStatus());

  useEffect(() => {
    preloadEmbeddingModel();
    return onEmbeddingStatusChange(setModelStatus);
  }, []);

  useEffect(() => {
    if (words.length === 0) return;
    saveProgress(bookId, { wordIds: words.map((w) => w.id), index });
  }, [bookId, words, index]);

  const current = words[index];
  const total = words.length;

  async function handleGrade() {
    if (!current || !answer.trim()) return;
    setGrading(true);
    try {
      const graded = await gradeAnswer(answer.trim(), current);
      setResult(graded);
      await addAttempt(bookId, {
        wordEntryId: current.id,
        headword: current.headword,
        userAnswer: answer.trim(),
        score: graded.score,
        passed: graded.passed,
        bestMatchText: graded.bestMatchText,
        bestMatchType: graded.bestMatchType,
      });
    } finally {
      setGrading(false);
    }
  }

  async function handleDontKnow() {
    if (!current || result || grading) return;
    setGrading(true);
    try {
      const revealed = current.definitions[0] ?? current.synonyms[0] ?? "";
      setResult({ score: 0, passed: false, bestMatchText: revealed, bestMatchType: "definition", breakdown: [] });
      await addAttempt(bookId, {
        wordEntryId: current.id,
        headword: current.headword,
        userAnswer: "(모름)",
        score: 0,
        passed: false,
        bestMatchText: revealed,
        bestMatchType: "definition",
      });
    } finally {
      setGrading(false);
    }
  }

  function handleMastered() {
    if (!current) return;
    if (!window.confirm(`"${current.headword}"을(를) 암기완료로 표시할까요? 앞으로 시험/외우기에서 제외됩니다.`))
      return;
    setWordMastered(bookId, current.id, true).catch((e) => console.error(e));
    handleNext();
  }

  function handleNext() {
    setAnswer("");
    setResult(null);
    if (index + 1 >= total) {
      clearProgress(bookId);
      router.push(`/books/${bookId}/results`);
    } else {
      setIndex(index + 1);
    }
  }

  const progressLabel = useMemo(
    () => (total > 0 ? `${index + 1} / ${total}` : ""),
    [index, total],
  );

  if (words.length === 0) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-10 sm:px-6 sm:py-16">
        <Link href={`/books/${bookId}`} className="btn-ghost self-start text-sm">
          ← 단어장으로
        </Link>
        <p className="text-[color:var(--muted)]">
          {bookWords.length === 0
            ? "시험볼 단어가 없습니다. 먼저 단어를 추가해 주세요."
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

      {modelStatus === "loading" && (
        <p className="notice">
          AI 채점 모델을 처음 한 번 불러오는 중입니다 (몇십 초 정도 걸릴 수 있어요)…
        </p>
      )}

      <section className="card relative p-10 text-center">
        {result && (
          <span
            className={`absolute right-4 top-4 text-4xl font-bold ${
              result.passed ? "text-green-600" : "text-red-500"
            }`}
          >
            {result.passed ? "○" : "✕"}
          </span>
        )}
        <p className="text-sm text-[color:var(--muted)]">이 단어의 뜻은?</p>
        <p className="mt-2 text-3xl font-bold text-[color:var(--foreground)]">
          {current?.headword}
        </p>
      </section>

      <textarea
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        disabled={!!result}
        rows={3}
        placeholder="뜻을 입력하세요"
        className="field px-4 py-3 disabled:opacity-60"
      />

      {!result ? (
        <div className="flex gap-2">
          <button
            onClick={handleDontKnow}
            disabled={grading}
            className="btn-outline flex-1 px-4 py-3"
          >
            모르겠어요
          </button>
          <button
            onClick={handleGrade}
            disabled={grading || !answer.trim()}
            className="btn-primary flex-[2] flex items-center justify-center gap-2 px-4 py-3"
          >
            {grading && <span className="spinner" aria-hidden="true" />}
            {grading ? "채점 중…" : "채점하기"}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className={`px-4 py-3 ${result.passed ? "result-pass" : "result-fail"}`}>
            <p className="font-semibold">
              {result.passed ? "정답이에요" : "아쉬워요"} ({Math.round(result.score * 100)}% 유사)
            </p>
            <p className="mt-1 text-sm opacity-80">
              가장 비슷한 {result.bestMatchType === "definition" ? "사전 뜻풀이" : "유의어"}:{" "}
              {result.bestMatchText}
            </p>
          </div>
          <div className="flex gap-2">
            <button onClick={handleMastered} className="btn-outline flex-1 px-4 py-3">
              다시 보지 않기
            </button>
            <button onClick={handleNext} className="btn-primary flex-[2] px-4 py-3">
              {index + 1 >= total ? "결과 보기" : "다음"}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
