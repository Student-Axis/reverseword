// 국립국어원 우리말샘 오픈API 응답 파싱 헬퍼
// https://opendict.korean.go.kr/service/openApiInfo

export const OPENDICT_BASE = "https://opendict.korean.go.kr/api";

/** XML->JSON 변환 특성상 항목이 1개면 배열이 아닌 단일 객체로 오는 경우가 있어 항상 배열로 정규화한다 */
export function toArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

export interface OpenDictErrorBody {
  error?: {
    error_code: string;
    message: string;
  };
}

/**
 * 우리말샘 API는 req_type=json을 요청해도 에러 응답은 XML로 내려오는 경우가 있어
 * 먼저 텍스트로 받은 뒤 JSON 파싱을 시도하고, 실패하면 XML 에러 형식을 직접 파싱한다.
 */
export async function fetchOpendict<T>(url: URL): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    const code = text.match(/<error_code>(.*?)<\/error_code>/)?.[1];
    const message = text.match(/<message>(.*?)<\/message>/)?.[1];
    if (code) {
      return { error: { error_code: code, message: message ?? "" } } as T;
    }
    throw new Error("우리말샘 API 응답을 해석할 수 없습니다.");
  }
}

export function getApiKey(): string {
  const key = process.env.OPENDICT_API_KEY;
  if (!key) {
    throw new Error(
      "OPENDICT_API_KEY 환경변수가 설정되지 않았습니다. .env.local에 우리말샘 오픈API 인증키를 설정하세요.",
    );
  }
  return key;
}
