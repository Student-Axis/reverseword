// 브라우저에서 로컬로 실행되는 문장 임베딩 (transformers.js)
// 다국어 모델을 사용해 한국어 문장 간 의미 유사도를 계산한다.
"use client";

import { pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";

const MODEL_ID = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";

let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;

export type LoadStatus = "idle" | "loading" | "ready" | "error";

let status: LoadStatus = "idle";
const listeners = new Set<(s: LoadStatus) => void>();

function setStatus(s: LoadStatus) {
  status = s;
  listeners.forEach((fn) => fn(s));
}

export function getEmbeddingStatus(): LoadStatus {
  return status;
}

export function onEmbeddingStatusChange(fn: (s: LoadStatus) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function getExtractor(): Promise<FeatureExtractionPipeline> {
  if (!extractorPromise) {
    setStatus("loading");
    extractorPromise = pipeline("feature-extraction", MODEL_ID, {
      dtype: "q8",
    }).then(
      (extractor) => {
        setStatus("ready");
        return extractor;
      },
      (err) => {
        setStatus("error");
        extractorPromise = null;
        throw err;
      },
    );
  }
  return extractorPromise;
}

/** 모델을 미리 로드해 둔다 (선택적으로 화면 진입 시 호출) */
export function preloadEmbeddingModel() {
  void getExtractor();
}

/** 문장을 정규화된 임베딩 벡터로 변환한다 */
export async function embed(text: string): Promise<Float32Array> {
  const extractor = await getExtractor();
  const output = await extractor(text, { pooling: "mean", normalize: true });
  return output.data as Float32Array;
}

/** 두 벡터가 이미 정규화되어 있다는 가정 하의 코사인 유사도 (내적) */
export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}
