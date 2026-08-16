"use client";

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";
import { bumpVersion } from "./store-events";
import type { BookKind, MatchType, QuizAttempt, WordBook, WordEntry } from "./types";

// Firestore 경로: users/{uid}/books/{bookId}/(words|attempts)/{docId}
// onSnapshot으로 받은 최신 데이터를 메모리 캐시에 두고, useSyncExternalStore가 그 캐시를
// 동기적으로 읽는다. 캐시가 바뀔 때마다 store-events로 버전을 올려 구독자를 다시 그리게 한다.

let currentUid: string | null = null;

const EMPTY_BOOKS: WordBook[] = [];
const EMPTY_WORDS: WordEntry[] = [];
const EMPTY_ATTEMPTS: QuizAttempt[] = [];

let booksCache: WordBook[] = EMPTY_BOOKS;
let booksUnsub: Unsubscribe | null = null;

const wordsCache = new Map<string, WordEntry[]>();
const wordsUnsub = new Map<string, Unsubscribe>();

const attemptsCache = new Map<string, QuizAttempt[]>();
const attemptsUnsub = new Map<string, Unsubscribe>();

function teardown() {
  booksUnsub?.();
  booksUnsub = null;
  wordsUnsub.forEach((unsub) => unsub());
  wordsUnsub.clear();
  attemptsUnsub.forEach((unsub) => unsub());
  attemptsUnsub.clear();
  booksCache = EMPTY_BOOKS;
  wordsCache.clear();
  attemptsCache.clear();
}

/** AuthProvider가 로그인/로그아웃 시 호출한다 */
export function setCurrentUser(uid: string | null) {
  if (uid === currentUid) return;
  teardown();
  currentUid = uid;
  bumpVersion();
  if (!uid) return;

  const booksQuery = query(collection(db, "users", uid, "books"), orderBy("createdAt", "desc"));
  booksUnsub = onSnapshot(booksQuery, (snap) => {
    booksCache = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as WordBook);
    bumpVersion();
  });
}

function ensureWordsListener(uid: string, bookId: string) {
  if (wordsUnsub.has(bookId)) return;
  const wordsQuery = query(
    collection(db, "users", uid, "books", bookId, "words"),
    orderBy("createdAt", "desc"),
  );
  wordsUnsub.set(
    bookId,
    onSnapshot(wordsQuery, (snap) => {
      wordsCache.set(bookId, snap.docs.map((d) => ({ id: d.id, ...d.data() }) as WordEntry));
      bumpVersion();
    }),
  );
}

function ensureAttemptsListener(uid: string, bookId: string) {
  if (attemptsUnsub.has(bookId)) return;
  const attemptsQuery = query(
    collection(db, "users", uid, "books", bookId, "attempts"),
    orderBy("createdAt", "desc"),
  );
  attemptsUnsub.set(
    bookId,
    onSnapshot(attemptsQuery, (snap) => {
      attemptsCache.set(
        bookId,
        snap.docs.map((d) => ({ id: d.id, ...d.data() }) as QuizAttempt),
      );
      bumpVersion();
    }),
  );
}

function requireUid(): string {
  if (!currentUid) throw new Error("로그인이 필요합니다.");
  return currentUid;
}

// useSyncExternalStore는 getSnapshot이 매번 같은 참조를 반환하길 기대하므로,
// 원본 배열(items) 참조가 그대로면 새로 정렬하지 않고 캐시된 결과를 재사용한다.
const sortCache = new WeakMap<object, unknown>();

/**
 * order가 있는 항목은 그 값으로, 없는 항목(아직 드래그해 본 적 없는 카테고리 등)은 뒤로 밀어
 * 원래 순서(최신순)를 그대로 유지한다. list 전체에 order가 하나도 없으면 정렬하지 않는다.
 */
function sortByOrder<T extends { order?: number }>(items: T[]): T[] {
  if (!items.some((item) => item.order !== undefined)) return items;
  const cached = sortCache.get(items);
  if (cached) return cached as T[];
  const sorted = [...items].sort(
    (a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER),
  );
  sortCache.set(items, sorted);
  return sorted;
}

// --- WordBook ---

export function listBooks(): WordBook[] {
  return sortByOrder(booksCache);
}

export function getBook(bookId: string): WordBook | undefined {
  return booksCache.find((b) => b.id === bookId);
}

export async function createBook(name: string, kind: BookKind): Promise<void> {
  const uid = requireUid();
  const order = booksCache.filter((b) => b.kind === kind).length;
  await addDoc(collection(db, "users", uid, "books"), { name, kind, order, createdAt: Date.now() });
}

export async function updateBook(
  bookId: string,
  input: { name: string; kind: BookKind },
): Promise<void> {
  const uid = requireUid();
  await updateDoc(doc(db, "users", uid, "books", bookId), { ...input });
}

/** 드래그로 바뀐 순서를 저장한다 (index를 그대로 order로 기록) */
export async function reorderBooks(orderedBookIds: string[]): Promise<void> {
  const uid = requireUid();

  // Firestore 응답을 기다리는 동안 화면이 원래 자리로 튀었다가 다시 바뀌지 않도록
  // 로컬 캐시를 먼저 낙관적으로 갱신한다.
  const orderMap = new Map(orderedBookIds.map((id, index) => [id, index]));
  booksCache = booksCache.map((b) => (orderMap.has(b.id) ? { ...b, order: orderMap.get(b.id) } : b));
  bumpVersion();

  const batch = writeBatch(db);
  orderedBookIds.forEach((bookId, index) => {
    batch.update(doc(db, "users", uid, "books", bookId), { order: index });
  });
  await batch.commit();
}

/** 하위 words/attempts 서브컬렉션은 자동으로 삭제되지 않으므로 먼저 직접 지운다 */
export async function deleteBook(bookId: string): Promise<void> {
  const uid = requireUid();
  const bookRef = doc(db, "users", uid, "books", bookId);

  const [wordDocs, attemptDocs] = await Promise.all([
    getDocs(collection(db, "users", uid, "books", bookId, "words")),
    getDocs(collection(db, "users", uid, "books", bookId, "attempts")),
  ]);

  const batch = writeBatch(db);
  wordDocs.forEach((d) => batch.delete(d.ref));
  attemptDocs.forEach((d) => batch.delete(d.ref));
  batch.delete(bookRef);
  await batch.commit();
}

// --- WordEntry ---

export function listWords(bookId: string): WordEntry[] {
  if (!currentUid) return EMPTY_WORDS;
  ensureWordsListener(currentUid, bookId);
  return sortByOrder(wordsCache.get(bookId) ?? EMPTY_WORDS);
}

export async function addWord(
  bookId: string,
  input: { headword: string; definitions: string[]; synonyms: string[] },
): Promise<void> {
  const uid = requireUid();
  const order = (wordsCache.get(bookId) ?? EMPTY_WORDS).length;
  await addDoc(collection(db, "users", uid, "books", bookId, "words"), {
    ...input,
    order,
    createdAt: Date.now(),
  });
}

export async function updateWord(
  bookId: string,
  wordId: string,
  input: { headword: string; definitions: string[]; synonyms: string[] },
): Promise<void> {
  const uid = requireUid();
  await updateDoc(doc(db, "users", uid, "books", bookId, "words", wordId), { ...input });
}

/** 드래그로 바뀐 단어 순서를 저장한다 */
export async function reorderWords(bookId: string, orderedWordIds: string[]): Promise<void> {
  const uid = requireUid();

  const orderMap = new Map(orderedWordIds.map((id, index) => [id, index]));
  const current = wordsCache.get(bookId) ?? EMPTY_WORDS;
  wordsCache.set(
    bookId,
    current.map((w) => (orderMap.has(w.id) ? { ...w, order: orderMap.get(w.id) } : w)),
  );
  bumpVersion();

  const batch = writeBatch(db);
  orderedWordIds.forEach((wordId, index) => {
    batch.update(doc(db, "users", uid, "books", bookId, "words", wordId), { order: index });
  });
  await batch.commit();
}

/** 암기완료("다시 보지 않기") 상태를 낙관적으로 갱신하고 저장한다 */
export async function setWordMastered(
  bookId: string,
  wordId: string,
  mastered: boolean,
): Promise<void> {
  const uid = requireUid();

  const current = wordsCache.get(bookId) ?? EMPTY_WORDS;
  wordsCache.set(
    bookId,
    current.map((w) => (w.id === wordId ? { ...w, mastered } : w)),
  );
  bumpVersion();

  await updateDoc(doc(db, "users", uid, "books", bookId, "words", wordId), { mastered });
}

/** 이 단어장에서 암기완료 처리된 단어를 전부 되돌린다 */
export async function resetMastery(bookId: string): Promise<void> {
  const uid = requireUid();
  const words = wordsCache.get(bookId) ?? EMPTY_WORDS;
  const masteredIds = words.filter((w) => w.mastered).map((w) => w.id);
  if (masteredIds.length === 0) return;

  wordsCache.set(
    bookId,
    words.map((w) => (w.mastered ? { ...w, mastered: false } : w)),
  );
  bumpVersion();

  const batch = writeBatch(db);
  masteredIds.forEach((wordId) => {
    batch.update(doc(db, "users", uid, "books", bookId, "words", wordId), { mastered: false });
  });
  await batch.commit();
}

export async function deleteWord(bookId: string, wordId: string): Promise<void> {
  const uid = requireUid();
  await deleteDoc(doc(db, "users", uid, "books", bookId, "words", wordId));
}

// --- QuizAttempt ---

export function listAttempts(bookId: string): QuizAttempt[] {
  if (!currentUid) return EMPTY_ATTEMPTS;
  ensureAttemptsListener(currentUid, bookId);
  return attemptsCache.get(bookId) ?? EMPTY_ATTEMPTS;
}

export async function addAttempt(
  bookId: string,
  input: {
    wordEntryId: string;
    headword: string;
    userAnswer: string;
    score: number;
    passed: boolean;
    bestMatchText: string;
    bestMatchType: MatchType;
  },
): Promise<void> {
  const uid = requireUid();
  await addDoc(collection(db, "users", uid, "books", bookId, "attempts"), {
    ...input,
    createdAt: Date.now(),
  });
}

export async function deleteAttempt(bookId: string, attemptId: string): Promise<void> {
  const uid = requireUid();
  await deleteDoc(doc(db, "users", uid, "books", bookId, "attempts", attemptId));
}

/** 이 단어장의 시험 기록을 전부 지운다 */
export async function clearAttempts(bookId: string): Promise<void> {
  const uid = requireUid();
  const attemptDocs = await getDocs(collection(db, "users", uid, "books", bookId, "attempts"));
  const batch = writeBatch(db);
  attemptDocs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
}
