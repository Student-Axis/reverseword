// 역단어장 도메인 타입

export type BookKind = "english" | "classic";

export interface WordBook {
  id: string;
  name: string;
  kind: BookKind;
  /** 드래그로 정렬한 순서 (낮을수록 위). 아직 한 번도 정렬한 적 없으면 없음 */
  order?: number;
  createdAt: number;
}

export interface WordEntry {
  id: string;
  headword: string;
  /** 선택된 사전 정의(뜻풀이) 목록 */
  definitions: string[];
  /** 선택된 유의어 목록 (단어/구) */
  synonyms: string[];
  /** 드래그로 정렬한 순서 (낮을수록 위). 아직 한 번도 정렬한 적 없으면 없음 */
  order?: number;
  /** 완벽히 암기해서 시험/외우기에서 더 이상 보고 싶지 않은 단어 */
  mastered?: boolean;
  createdAt: number;
}

export type MatchType = "definition" | "synonym";

export interface QuizAttempt {
  id: string;
  wordEntryId: string;
  headword: string;
  userAnswer: string;
  /** 0~1 사이의 최고 코사인 유사도 */
  score: number;
  passed: boolean;
  /** 가장 유사했던 참조 텍스트 */
  bestMatchText: string;
  bestMatchType: MatchType;
  createdAt: number;
}

// --- 우리말샘 오픈API 응답을 정규화한 타입 ---

export interface DictionarySense {
  senseNo: string;
  definition: string;
  pos?: string;
  type: string;
  targetCode: string;
}

export interface DictionarySearchResult {
  word: string;
  senses: DictionarySense[];
}

export interface DictionaryRelation {
  word: string;
  type: string;
  linkTargetCode: string;
}

export interface DictionaryViewSense {
  senseNo: string;
  definition: string;
  relations: DictionaryRelation[];
}

export interface DictionaryViewResult {
  targetCode: string;
  word: string;
  senses: DictionaryViewSense[];
}
