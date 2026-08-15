import type { WordBook, WordEntry, QuizAttempt } from "./types";
import { bumpVersion, getVersion } from "./store-events";

const KEYS = {
  books: "reverseword:books",
  words: "reverseword:words",
  attempts: "reverseword:attempts",
} as const;

function read<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(key);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as T[];
  } catch {
    return [];
  }
}

function write<T>(key: string, items: T[]) {
  window.localStorage.setItem(key, JSON.stringify(items));
  bumpVersion();
}

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// list/get 함수들은 useSyncExternalStore와 함께 쓰이므로, 데이터가 바뀌지 않았다면
// 항상 같은 참조를 반환해야 한다 (버전이 바뀔 때만 다시 계산).
const memo = new Map<string, { version: number; value: unknown }>();

function memoized<T>(key: string, compute: () => T): T {
  const v = getVersion();
  const hit = memo.get(key);
  if (hit && hit.version === v) return hit.value as T;
  const value = compute();
  memo.set(key, { version: v, value });
  return value;
}

// --- WordBook ---

export function listBooks(): WordBook[] {
  return memoized("books", () =>
    read<WordBook>(KEYS.books).sort((a, b) => b.createdAt - a.createdAt),
  );
}

export function getBook(bookId: string): WordBook | undefined {
  return memoized(`book:${bookId}`, () =>
    read<WordBook>(KEYS.books).find((b) => b.id === bookId),
  );
}

export function createBook(name: string): WordBook {
  const book: WordBook = { id: newId(), name, createdAt: Date.now() };
  write(KEYS.books, [...read<WordBook>(KEYS.books), book]);
  return book;
}

export function deleteBook(bookId: string) {
  write(
    KEYS.books,
    read<WordBook>(KEYS.books).filter((b) => b.id !== bookId),
  );
  write(
    KEYS.words,
    read<WordEntry>(KEYS.words).filter((w) => w.bookId !== bookId),
  );
  write(
    KEYS.attempts,
    read<QuizAttempt>(KEYS.attempts).filter((a) => a.bookId !== bookId),
  );
}

// --- WordEntry ---

export function listWords(bookId: string): WordEntry[] {
  return memoized(`words:${bookId}`, () =>
    read<WordEntry>(KEYS.words)
      .filter((w) => w.bookId === bookId)
      .sort((a, b) => b.createdAt - a.createdAt),
  );
}

export function getWord(wordId: string): WordEntry | undefined {
  return memoized(`word:${wordId}`, () =>
    read<WordEntry>(KEYS.words).find((w) => w.id === wordId),
  );
}

export function addWord(
  input: Omit<WordEntry, "id" | "createdAt">,
): WordEntry {
  const entry: WordEntry = { ...input, id: newId(), createdAt: Date.now() };
  write(KEYS.words, [...read<WordEntry>(KEYS.words), entry]);
  return entry;
}

export function deleteWord(wordId: string) {
  write(
    KEYS.words,
    read<WordEntry>(KEYS.words).filter((w) => w.id !== wordId),
  );
  write(
    KEYS.attempts,
    read<QuizAttempt>(KEYS.attempts).filter((a) => a.wordEntryId !== wordId),
  );
}

// --- QuizAttempt ---

export function addAttempt(
  input: Omit<QuizAttempt, "id" | "createdAt">,
): QuizAttempt {
  const attempt: QuizAttempt = {
    ...input,
    id: newId(),
    createdAt: Date.now(),
  };
  write(KEYS.attempts, [...read<QuizAttempt>(KEYS.attempts), attempt]);
  return attempt;
}

export function listAttempts(bookId: string): QuizAttempt[] {
  return memoized(`attempts:${bookId}`, () =>
    read<QuizAttempt>(KEYS.attempts)
      .filter((a) => a.bookId === bookId)
      .sort((a, b) => b.createdAt - a.createdAt),
  );
}
