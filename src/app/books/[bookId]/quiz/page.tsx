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
import { addAttempt, listWords } from "@/lib/storage";
import { subscribe } from "@/lib/store-events";

const EMPTY_WORDS: ReturnType<typeof listWords> = [];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function QuizPage() {
  const { bookId } = useParams<{ bookId: string }>();
  const router = useRouter();

  // Firestore에서 단어 목록이 처음 도착하는 순간 한 번만 섞어서 고정한다.
  // (진행 중에 단어장이 바뀌어도 문제 순서·인덱스가 흔들리지 않도록)
  const bookWords = useSyncExternalStore(
    subscribe,
    () => listWords(bookId),
    () => EMPTY_WORDS,
  );
  const [priorBookWords, setPriorBookWords] = useState(bookWords);
  const [words, setWords] = useState(bookWords);
  if (bookWords !== priorBookWords && words.length === 0 && bookWords.length > 0) {
    setPriorBookWords(bookWords);
    setWords(shuffle(bookWords));
  }

  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [grading, setGrading] = useState(false);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [modelStatus, setModelStatus] = useState<LoadStatus>(getEmbeddingStatus());

  useEffect(() => {
    preloadEmbeddingModel();
    return onEmbeddingStatusChange(setModelStatus);
  }, []);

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

  function handleNext() {
    setAnswer("");
    setResult(null);
    if (index + 1 >= total) {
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
          시험볼 단어가 없습니다. 먼저 단어를 추가해 주세요.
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
        <button
          onClick={handleGrade}
          disabled={grading || !answer.trim()}
          className="btn-primary px-4 py-3"
        >
          {grading ? "채점 중…" : "채점하기"}
        </button>
      ) : (
        <div className="flex flex-col gap-3">
          <div className={`px-4 py-3 ${result.passed ? "result-pass" : "result-fail"}`}>
            <p className="font-semibold">{result.passed ? "정답이에요" : "아쉬워요"}</p>
            <p className="mt-1 text-sm opacity-80">
              가장 비슷한 {result.bestMatchType === "definition" ? "사전 뜻풀이" : "유의어"}:{" "}
              {result.bestMatchText}
            </p>
          </div>
          <button onClick={handleNext} className="btn-primary px-4 py-3">
            {index + 1 >= total ? "결과 보기" : "다음"}
          </button>
        </div>
      )}
    </main>
  );
}
