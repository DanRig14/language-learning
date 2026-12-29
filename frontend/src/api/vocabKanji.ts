import { API_BASE as API_BASE_URL } from "./base";

export interface CategorySummary {
  category: string;
  title: string;
  description: string;
  total: number;
  learned: number;
  due: number;
}

export interface VocabOverviewResponse {
  total: number;
  learned: number;
  due: number;
  categories: CategorySummary[];
  jlpt_levels: CategorySummary[];
}

export interface VocabItemWithProgress {
  id: number;
  word: string;
  reading: string;
  meaning: string;
  part_of_speech: string;
  category: string;
  jlpt_level: number;
  frequency_rank: number;
  srs_state: string;
  repetitions: number;
  is_due: boolean;
}

export interface VocabQuizQuestion {
  vocab_id: number;
  word: string;
  reading: string;
  meaning: string;
  part_of_speech?: string;
  jlpt_level?: number;
  example_ja?: string;
  example_en?: string;
  direction: "word_to_meaning" | "meaning_to_word";
  prompt: string;
  correct_answer: string;
  options: string[];
}

export interface VocabSessionResponse {
  mode: "learn" | "test";
  questions: VocabQuizQuestion[];
}

export interface KanjiOverviewResponse {
  total_radicals: number;
  learned_radicals: number;
  total_kanji: number;
  learned_kanji: number;
  due: number;
  categories: CategorySummary[];
  jlpt_levels: CategorySummary[];
}

export interface KanjiItemWithProgress {
  id: number;
  item_type: string;
  category: string;
  jlpt_level: number;
  character: string;
  meaning: string;
  onyomi: string;
  kunyomi: string;
  radicals: string[];
  mnemonic: string;
  stroke_count: number;
  sort_order: number;
  srs_state: string;
  repetitions: number;
  is_due: boolean;
}

export interface KanjiQuizQuestion {
  kanji_id: number;
  item_type: string;
  character: string;
  meaning: string;
  onyomi: string;
  kunyomi: string;
  mnemonic: string;
  radicals?: string[];
  stroke_count?: number;
  jlpt_level?: number;
  example_words?: string[];
  direction: "char_to_meaning" | "meaning_to_char";
  prompt: string;
  correct_answer: string;
  options: string[];
}

export interface KanjiSessionResponse {
  mode: "learn" | "test";
  questions: KanjiQuizQuestion[];
}

function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem("learning_app_token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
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
      // Keep default error
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export interface UnlockedWord {
  word: string;
  reading: string;
  meaning: string;
}

export interface SentenceToken {
  text: string;
  reading: string;
  meaning: string;
  pos: string;
  is_particle: boolean;
  particle_note: string;
}

export interface SentenceExample {
  id: number;
  japanese: string;
  english: string;
  tokens: SentenceToken[];
}

export interface SentencePageResponse {
  learned_kana_count: number;
  kana_milestone_target: number;
  learned_vocab_count: number;
  unlocked_words: UnlockedWord[];
  sentences: SentenceExample[];
}

export function fetchSentencesOverview(): Promise<SentencePageResponse> {
  return apiRequest<SentencePageResponse>("/sentences/overview");
}

export interface VocabSkillDimension {
  key: string;
  label: string;
  score_pct: number;
  items_practiced: number;
  accent: "blue" | "green" | "pink" | "teal" | "yellow" | "purple";
  description: string;
}

export interface VocabWeakWord {
  vocab_id: number;
  word: string;
  reading: string;
  meaning: string;
  jlpt_level: number;
  reason: string;
  route: string;
}

export interface VocabIntelligenceResponse {
  tracked_words: number;
  active_vocab_mistakes: number;
  dimensions: VocabSkillDimension[];
  weak_words: VocabWeakWord[];
}

export function fetchVocabIntelligence(): Promise<VocabIntelligenceResponse> {
  return apiRequest<VocabIntelligenceResponse>("/vocab/intelligence");
}

export function fetchVocabOverview(): Promise<VocabOverviewResponse> {
  return apiRequest<VocabOverviewResponse>("/vocab/overview");
}

export function fetchVocabItems(
  category: string,
  offset = 0,
  limit = 100,
  q = ""
): Promise<VocabItemWithProgress[]> {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
    ...(q ? { q } : {}),
  });
  return apiRequest<VocabItemWithProgress[]>(`/vocab/items/${category}?${params}`);
}

export function createVocabSession(
  mode: "learn" | "test",
  params: { category?: string; vocabIds?: number[]; limit?: number }
): Promise<VocabSessionResponse> {
  return apiRequest<VocabSessionResponse>(`/vocab/${mode}/session`, {
    method: "POST",
    body: JSON.stringify({
      category: params.category,
      vocab_ids: params.vocabIds,
      limit: params.limit,
      option_count: 4,
    }),
  });
}

export type VocabSkillKey =
  | "recognition"
  | "meaning"
  | "reading"
  | "listening"
  | "recall"
  | "application";

export function submitVocabReview(
  vocabId: number,
  isCorrect: boolean,
  skill?: VocabSkillKey
): Promise<void> {
  return apiRequest<void>("/vocab/review", {
    method: "POST",
    body: JSON.stringify({
      vocab_id: vocabId,
      is_correct: isCorrect,
      ...(skill ? { skill } : {}),
    }),
  });
}

export function fetchKanjiOverview(): Promise<KanjiOverviewResponse> {
  return apiRequest<KanjiOverviewResponse>("/kanji/overview");
}

export function fetchKanjiItems(
  category: string,
  offset = 0,
  limit = 100,
  q = ""
): Promise<KanjiItemWithProgress[]> {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
    ...(q ? { q } : {}),
  });
  return apiRequest<KanjiItemWithProgress[]>(`/kanji/items/${category}?${params}`);
}

export function createKanjiSession(
  mode: "learn" | "test",
  params: {
    category?: string;
    itemType?: "radical" | "kanji";
    kanjiIds?: number[];
    limit?: number;
  }
): Promise<KanjiSessionResponse> {
  return apiRequest<KanjiSessionResponse>(`/kanji/${mode}/session`, {
    method: "POST",
    body: JSON.stringify({
      category: params.category,
      item_type: params.itemType,
      kanji_ids: params.kanjiIds,
      limit: params.limit,
      option_count: 4,
    }),
  });
}

export function submitKanjiReview(kanjiId: number, isCorrect: boolean): Promise<void> {
  return apiRequest<void>("/kanji/review", {
    method: "POST",
    body: JSON.stringify({ kanji_id: kanjiId, is_correct: isCorrect }),
  });
}
