"use client";

import { addDoc, collection, getDocs } from "firebase/firestore";
import { db } from "./firebase";
import type { MatchType } from "./types";

const OLD_KEYS = {
  books: "reverseword:books",
  words: "reverseword:words",
  attempts: "reverseword:attempts",
} as const;

const MIGRATED_FLAG = "reverseword:migrated";

interface OldBook {
  id: string;
  name: string;
  createdAt: number;
}

interface OldWord {
  id: string;
  bookId: string;
  headword: string;
  definitions: string[];
  synonyms: string[];
  createdAt: number;
}

interface OldAttempt {
  id: string;
  bookId: string;
  wordEntryId: string;
  headword: string;
  userAnswer: string;
  score: number;
  passed: boolean;
  bestMatchText: string;
  bestMatchType: MatchType;
  createdAt: number;
}

/**
 * 로그인 도입 이전에 브라우저 localStorage에 저장돼 있던 단어장 데이터를
 * 로그인한 사용자의 Firestore 문서로 한 번만 옮긴다.
 */
export async function migrateLocalDataIfNeeded(uid: string): Promise<void> {
  if (typeof window === "undefined") return;
  if (window.localStorage.getItem(MIGRATED_FLAG) === "1") return;

  const rawBooks = window.localStorage.getItem(OLD_KEYS.books);
  if (!rawBooks) {
    window.localStorage.setItem(MIGRATED_FLAG, "1");
    return;
  }

  const existing = await getDocs(collection(db, "users", uid, "books"));
  if (!existing.empty) {
    window.localStorage.setItem(MIGRATED_FLAG, "1");
    return;
  }

  const oldBooks: OldBook[] = JSON.parse(rawBooks);
  const oldWords: OldWord[] = JSON.parse(window.localStorage.getItem(OLD_KEYS.words) ?? "[]");
  const oldAttempts: OldAttempt[] = JSON.parse(
    window.localStorage.getItem(OLD_KEYS.attempts) ?? "[]",
  );

  for (const book of oldBooks) {
    const bookRef = await addDoc(collection(db, "users", uid, "books"), {
      name: book.name,
      kind: "classic",
      createdAt: book.createdAt,
    });

    const wordIdMap = new Map<string, string>();
    for (const word of oldWords.filter((w) => w.bookId === book.id)) {
      const wordRef = await addDoc(collection(db, "users", uid, "books", bookRef.id, "words"), {
        headword: word.headword,
        definitions: word.definitions,
        synonyms: word.synonyms,
        createdAt: word.createdAt,
      });
      wordIdMap.set(word.id, wordRef.id);
    }

    for (const attempt of oldAttempts.filter((a) => a.bookId === book.id)) {
      await addDoc(collection(db, "users", uid, "books", bookRef.id, "attempts"), {
        wordEntryId: wordIdMap.get(attempt.wordEntryId) ?? attempt.wordEntryId,
        headword: attempt.headword,
        userAnswer: attempt.userAnswer,
        score: attempt.score,
        passed: attempt.passed,
        bestMatchText: attempt.bestMatchText,
        bestMatchType: attempt.bestMatchType,
        createdAt: attempt.createdAt,
      });
    }
  }

  window.localStorage.removeItem(OLD_KEYS.books);
  window.localStorage.removeItem(OLD_KEYS.words);
  window.localStorage.removeItem(OLD_KEYS.attempts);
  window.localStorage.setItem(MIGRATED_FLAG, "1");
}
