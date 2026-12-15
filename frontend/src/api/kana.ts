const API_BASE_URL =
  import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1";

export type KanaScript = "hiragana" | "katakana";
export type QuizDirection = "char_to_romaji" | "romaji_to_char";

export interface KanaDeckSummary {
  script: KanaScript;
  total: number;
  learned: number;
  due: number;
}

export interface KanaCharacterWithProgress {
  id: number;
  script: KanaScript;
  character: string;
  romaji: string;
  batch_number: number;
  sort_order: number;
  srs_state: string;
  repetitions: number;
  interval_days: number;
  due_at: string | null;
  is_due: boolean;
}

export interface KanaDeckResponse {
  summary: KanaDeckSummary;
  characters: KanaCharacterWithProgress[];
}

export interface KanaQuizQuestion {
  kana_id: number;
  character: string;
  romaji: string;
  direction: QuizDirection;
  prompt: string;
  correct_answer: string;
  options: string[];
}

export interface KanaSessionResponse {
  script: KanaScript;
  mode: "learn" | "test";
  questions: KanaQuizQuestion[];
}

export interface KanaReviewResponse {
  kana_id: number;
  state: string;
  interval_days: number;
  repetitions: number;
  ease_factor: number;
  due_at: string;
}

function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem("learning_app_token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function kanaRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...options.headers,
    },
  });

  if (!response.ok) {
    let message = "Request failed";
    try {
      const data = (await response.json()) as { detail?: string };
      if (data.detail) message = data.detail;
    } catch {
      // Keep default error message
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export function fetchKanaSummaries(): Promise<KanaDeckSummary[]> {
  return kanaRequest<KanaDeckSummary[]>("/kana/summary");
}

export function fetchKanaDeck(script: KanaScript): Promise<KanaDeckResponse> {
  return kanaRequest<KanaDeckResponse>(`/kana/${script}`);
}

export function createLearnSession(params: {
  script: KanaScript;
  kanaIds?: number[];
  batchNumber?: number;
  optionCount?: number;
}): Promise<KanaSessionResponse> {
  return kanaRequest<KanaSessionResponse>("/kana/learn/session", {
    method: "POST",
    body: JSON.stringify({
      script: params.script,
      kana_ids: params.kanaIds,
      batch_number: params.batchNumber,
      option_count: params.optionCount ?? 4,
    }),
  });
}

export function createTestSession(params: {
  script: KanaScript;
  optionCount?: number;
}): Promise<KanaSessionResponse> {
  return kanaRequest<KanaSessionResponse>("/kana/test/session", {
    method: "POST",
    body: JSON.stringify({
      script: params.script,
      option_count: params.optionCount ?? 4,
    }),
  });
}

export function submitKanaReview(params: {
  kanaId: number;
  isCorrect: boolean;
}): Promise<KanaReviewResponse> {
  return kanaRequest<KanaReviewResponse>("/kana/review", {
    method: "POST",
    body: JSON.stringify({
      kana_id: params.kanaId,
      is_correct: params.isCorrect,
    }),
  });
}
