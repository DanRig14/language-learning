/** API client for Tulumi Speaking Studio. */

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
    let message = "Speaking request failed";
    try {
      const data = (await response.json()) as { detail?: string };
      if (data.detail) message = data.detail;
    } catch {
      // Ignore parse failure
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export type SpeakingMode =
  | "pronunciation"
  | "conversation"
  | "roleplay"
  | "picture"
  | "qa"
  | "shadowing";

export type SpeakingLevel = "beginner" | "n5" | "n4" | "n3";

export interface SpeakingVocabRef {
  word: string;
  reading: string;
  meaning: string;
  jlpt: number;
  saved_to_srs: boolean;
}

export interface PronunciationItem {
  id: string;
  level: SpeakingLevel;
  japanese: string;
  reading: string;
  english: string;
  focus: string;
  expected_particles: string[];
  from_studied_vocab: boolean;
}

export interface ConversationScenario {
  slug: string;
  title: string;
  jp_title: string;
  level: SpeakingLevel;
  register: string;
  description: string;
  opening_japanese: string;
  opening_reading: string;
  opening_english: string;
  key_vocab: SpeakingVocabRef[];
  total_turns: number;
  completed: boolean;
  best_score: number;
}

export interface RoleplayCharacter {
  id: string;
  name: string;
  jp_name: string;
  role: string;
  register: string;
  level: SpeakingLevel;
  avatar_emoji: string;
  description: string;
  opening_japanese: string;
  opening_reading: string;
  opening_english: string;
  total_turns: number;
  completed: boolean;
  best_score: number;
}

export interface PicturePrompt {
  slug: string;
  scene_id: string;
  title: string;
  jp_title: string;
  level: SpeakingLevel;
  prompt: string;
  target_vocab: string[];
  grammar_hint: string;
  model_japanese: string;
  model_reading: string;
  model_english: string;
  completed: boolean;
  best_score: number;
}

export interface QaPrompt {
  id: string;
  level: SpeakingLevel;
  question_japanese: string;
  question_reading: string;
  question_english: string;
  expected_keywords: string[];
  sample_answer_japanese: string;
  sample_answer_english: string;
}

export interface ShadowingDrill {
  id: string;
  level: SpeakingLevel;
  japanese: string;
  reading: string;
  english: string;
  segments: string[];
  tip: string;
}

export interface SpeakingStats {
  total_sessions: number;
  total_speaking_seconds: number;
  avg_match_score: number;
  completed_scenarios: number;
  spoken_items_mastered: number;
}

export interface SpeakingOverviewResponse {
  pronunciation_items: PronunciationItem[];
  conversation_scenarios: ConversationScenario[];
  roleplay_characters: RoleplayCharacter[];
  picture_prompts: PicturePrompt[];
  qa_prompts: QaPrompt[];
  shadowing_drills: ShadowingDrill[];
  stats: SpeakingStats;
}

export interface SpeakingFeedback {
  grammar: string;
  vocabulary: string;
  word_choice: string;
  sentence_structure: string;
  pronunciation: string;
  fluency: string;
  limitation_note: string;
}

export interface SpeakingEvaluateResponse {
  match_score: number;
  passed: boolean;
  recognized_text: string;
  matched_keywords: string[];
  missed_keywords: string[];
  feedback: SpeakingFeedback;
  xp_awarded: number;
  total_xp: number;
  current_streak: number;
}

export interface ConversationTurnResponse {
  reply_japanese: string;
  reply_reading: string;
  reply_english: string;
  hint: string | null;
  is_final_turn: boolean;
  turn_score: number;
  feedback: SpeakingFeedback;
  suggested_vocab: SpeakingVocabRef[];
  xp_awarded: number;
  total_xp: number;
  current_streak: number;
}

export function getSpeakingOverview(): Promise<SpeakingOverviewResponse> {
  return apiRequest<SpeakingOverviewResponse>("/speaking/overview");
}

export function evaluateSpeakingAttempt(payload: {
  mode: SpeakingMode;
  item_id: string;
  level: SpeakingLevel;
  recognized_text: string;
  target_japanese?: string;
  target_reading?: string;
  expected_keywords?: string[];
  expected_particles?: string[];
  expected_register?: "casual" | "polite" | "keigo";
  speaking_seconds?: number;
}): Promise<SpeakingEvaluateResponse> {
  return apiRequest<SpeakingEvaluateResponse>("/speaking/evaluate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function sendConversationTurn(payload: {
  mode: "conversation" | "roleplay";
  slug_or_character_id: string;
  turn_index: number;
  user_transcript: string;
  speaking_seconds?: number;
}): Promise<ConversationTurnResponse> {
  return apiRequest<ConversationTurnResponse>("/speaking/conversation/turn", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
