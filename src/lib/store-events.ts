"use client";

// localStorage 기반 데이터가 바뀔 때 구독 중인 컴포넌트에 알리기 위한 최소한의 pub-sub.
// useSyncExternalStore와 함께 사용한다.

type Listener = () => void;

const listeners = new Set<Listener>();
let version = 0;

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function bumpVersion() {
  version++;
  listeners.forEach((l) => l());
}

export function getVersion(): number {
  return version;
}
