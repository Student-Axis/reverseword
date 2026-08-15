import type { DictionarySearchResult, DictionaryViewResult } from "./types";

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body.error ?? `요청 실패 (${res.status})`);
  }
  return body as T;
}

export async function searchWord(q: string): Promise<DictionarySearchResult[]> {
  const { results } = await fetchJson<{ results: DictionarySearchResult[] }>(
    `/api/dictionary/search?q=${encodeURIComponent(q)}`,
  );
  return results;
}

export async function viewByTargetCode(targetCode: string): Promise<DictionaryViewResult> {
  return fetchJson<DictionaryViewResult>(
    `/api/dictionary/view?targetCode=${encodeURIComponent(targetCode)}`,
  );
}
