/** API client for Tulumi Writing Studio. */

const API_BASE =
  import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1";

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("learning_app_token");
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    let message = "Writing request failed";
    try {
      const data = (await response.json()) as { detail?: string };
      if (data.detail) message = data.detail;
    } catch {
      // Ignore parse failure
    }
    throw new Error(message);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export type WritingLevel = "beginner" | "n5" | "n4" | "n3";

export interface WritingVocabDrillItem {
  vocab_id: number;
  word: string;
  reading: string;
  meaning: string;
  jlpt_level: number;
}

export interface SentenceConstructionItem {
  id: string;
  kind: "arrange" | "fill_blank" | "free_construct";
  level: WritingLevel;
  english: string;
  tokens: string[];
  sentence_template: string | null;
  options: string[];
  correct_japanese: string;
  accepted_answers: string[];
  grammar_explanation: string;
}

export interface GuidedVocabSuggestion {
  word: string;
  reading: string;
  meaning: string;
  jlpt: number;
}

export interface GuidedWritingPrompt {
  slug: string;
  title: string;
  jp_title: string;
  level: WritingLevel;
  instruction: string;
  suggested_vocab: GuidedVocabSuggestion[];
  grammar_patterns: string[];
  natural_alternatives: string[];
}

export interface JournalDailyPrompt {
  slug: string;
  title: string;
  jp_prompt: string;
  en_prompt: string;
  level: string;
}

export interface WritingStats {
  handwriting_mastered: number;
  handwriting_attempts: number;
  spelling_accuracy_pct: number;
  spelling_attempts: number;
  sentence_accuracy_pct: number;
  sentence_attempts: number;
  journal_entries_count: number;
  recommended_stage: string;
}

export interface WritingOverviewResponse {
  vocab_drills: WritingVocabDrillItem[];
  sentence_items: SentenceConstructionItem[];
  guided_prompts: GuidedWritingPrompt[];
  journal_prompts: JournalDailyPrompt[];
  stats: WritingStats;
}

export interface HandwritingSubmitResponse {
  character: string;
  score_pct: number;
  passed: boolean;
  feedback: string;
  xp_awarded: number;
  total_xp: number;
  current_streak: number;
}

export interface VocabSpellingSubmitResponse {
  correct: boolean;
  expected_word: string;
  expected_reading: string;
  feedback: string;
  reinforced_in_srs: boolean;
  xp_awarded: number;
  total_xp: number;
}

export interface SentenceCheckResponse {
  correct: boolean;
  expected_japanese: string;
  grammar_explanation: string;
  xp_awarded: number;
  total_xp: number;
}

export interface WritingCorrectionMistake {
  issue: string;
  explanation: string;
}

export interface GuidedWritingEvaluateResponse {
  original_sentence: string;
  corrected_sentence: string;
  has_corrections: boolean;
  mistakes: WritingCorrectionMistake[];
  natural_alternatives: string[];
  vocab_suggestions: GuidedVocabSuggestion[];
  encouragement: string;
  xp_awarded: number;
  total_xp: number;
}

export interface JournalEntry {
  id: string;
  title: string;
  prompt_slug: string | null;
  level: string;
  content_japanese: string;
  corrected_japanese: string | null;
  feedback_json: {
    mistakes?: WritingCorrectionMistake[];
    natural_alternatives?: string[];
    vocab_suggestions?: GuidedVocabSuggestion[];
    encouragement?: string;
  };
  character_count: number;
  created_at: string;
  updated_at: string;
}

export function getWritingOverview(): Promise<WritingOverviewResponse> {
  return apiRequest<WritingOverviewResponse>("/writing/overview");
}

export function submitHandwriting(payload: {
  character: string;
  script_type: "hiragana" | "katakana" | "kanji";
  mode: "guided" | "independent";
  stroke_count: number;
  correct_strokes: number;
  wrong_order_count: number;
  level: WritingLevel;
}): Promise<HandwritingSubmitResponse> {
  return apiRequest<HandwritingSubmitResponse>("/writing/handwriting/submit", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function checkVocabSpelling(payload: {
  vocab_id: number;
  mode: "audio_dictation" | "meaning_to_jp";
  user_input: string;
}): Promise<VocabSpellingSubmitResponse> {
  return apiRequest<VocabSpellingSubmitResponse>("/writing/vocab/check", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function checkSentenceConstruction(payload: {
  item_id: string;
  user_answer: string;
}): Promise<SentenceCheckResponse> {
  return apiRequest<SentenceCheckResponse>("/writing/sentences/check", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function evaluateGuidedWriting(payload: {
  prompt_slug?: string | null;
  level: WritingLevel;
  text_japanese: string;
}): Promise<GuidedWritingEvaluateResponse> {
  return apiRequest<GuidedWritingEvaluateResponse>("/writing/guided/evaluate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listJournalEntries(): Promise<JournalEntry[]> {
  return apiRequest<JournalEntry[]>("/writing/journal");
}

export function createJournalEntry(payload: {
  title: string;
  prompt_slug?: string | null;
  level: WritingLevel;
  content_japanese: string;
}): Promise<JournalEntry> {
  return apiRequest<JournalEntry>("/writing/journal", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteJournalEntry(entryId: string): Promise<void> {
  return apiRequest<void>(`/writing/journal/${encodeURIComponent(entryId)}`, {
    method: "DELETE",
  });
}
