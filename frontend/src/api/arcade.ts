/** Practice Arcade, Per-Skill Mastery, and Weekly Challenges API client. */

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
    let message = "Request failed";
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

export type ArcadeGameId =
  | "kana_rush"
  | "kana_typing"
  | "vocab_match"
  | "vocab_recall"
  | "kanji_builder"
  | "sentence_scramble"
  | "listening_challenge"
  | "memory_match"
  | "mixed_practice";

export type DifficultyTier = "beginner" | "easy" | "medium" | "hard" | "challenge";
export type SkillType = "recognition" | "recall" | "typing" | "listening" | "grammar";
export type ArcadeQuestionFormat =
  | "multiple_choice"
  | "type_kana"
  | "match_pairs"
  | "sentence_order"
  | "listen_choice"
  | "listen_type"
  | "memory_board";

export interface ArcadePairItem {
  left: string;
  right: string;
  item_type: string;
  item_id: string;
  reading: string;
}

export interface ArcadeQuestion {
  id: string;
  format: ArcadeQuestionFormat;
  item_type: string;
  item_id: string;
  skill: SkillType;
  prompt: string;
  prompt_jp: string;
  reading_hint: string;
  audio_text: string;
  input_mode: "hiragana" | "katakana" | "romaji";
  script_strict: boolean;
  options: string[];
  accepted_answers: string[];
  correct_answer: string;
  pairs: ArcadePairItem[];
  tiles: string[];
  explanation: string;
  context_sentence: string;
  context_translation: string;
  jlpt_level: number | null;
  in_srs: boolean;
}

export interface ArcadeGameSummary {
  game_id: ArcadeGameId;
  title: string;
  subtitle: string;
  learning_goal: string;
  category: string;
  supports_timed: boolean;
  unlocked_tier: number;
  unlocked_difficulty: DifficultyTier;
  games_played: number;
  best_score: number;
  best_accuracy: number;
  best_streak: number;
  best_speed_ms: number | null;
}

export interface SkillMasterySummary {
  skill: SkillType;
  label: string;
  practiced_items: number;
  mastered_items: number;
  avg_mastery_pct: number;
}

export interface WeeklyChallengeOut {
  code: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  completed: boolean;
  xp_reward: number;
}

export interface ArcadeOverviewResponse {
  games: ArcadeGameSummary[];
  weekly_challenges: WeeklyChallengeOut[];
  skill_mastery: SkillMasterySummary[];
  total_mastered_items: number;
  total_practiced_items: number;
  arcade_xp_today: number;
  arcade_xp_daily_cap: number;
}

export interface ArcadeSessionResponse {
  game_id: ArcadeGameId;
  title: string;
  difficulty: DifficultyTier;
  timed: boolean;
  time_limit_seconds: number | null;
  questions: ArcadeQuestion[];
}

export interface ArcadeAnswerRecord {
  item_type: string;
  item_id: string;
  skill: SkillType;
  is_correct: boolean;
  user_answer: string;
  expected_answer: string;
  prompt: string;
  japanese: string;
  reading: string;
  explanation: string;
  jlpt_level: number | null;
  response_ms?: number | null;
}

export interface ArcadeSubmitResponse {
  game_id: ArcadeGameId;
  difficulty: DifficultyTier;
  total_questions: number;
  correct_count: number;
  accuracy_pct: number;
  score: number;
  best_streak: number;
  avg_response_ms: number | null;
  xp_awarded: number;
  xp_note: string;
  new_personal_best: boolean;
  unlocked_new_difficulty: DifficultyTier | null;
  unlocked_tier: number;
  srs_due_updated: number;
  mistakes_logged: number;
  weekly_challenges_completed: string[];
  total_xp: number;
  level: number;
}

export function fetchArcadeOverview(): Promise<ArcadeOverviewResponse> {
  return apiRequest<ArcadeOverviewResponse>("/arcade/overview");
}

export function startArcadeSession(payload: {
  game_id: ArcadeGameId;
  difficulty: DifficultyTier;
  script?: "hiragana" | "katakana" | "both";
  timed?: boolean;
  question_count?: number;
  jlpt_level?: number | null;
}): Promise<ArcadeSessionResponse> {
  return apiRequest<ArcadeSessionResponse>("/arcade/session", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function submitArcadeSession(payload: {
  game_id: ArcadeGameId;
  difficulty: DifficultyTier;
  timed: boolean;
  score: number;
  best_streak: number;
  answers: ArcadeAnswerRecord[];
}): Promise<ArcadeSubmitResponse> {
  return apiRequest<ArcadeSubmitResponse>("/arcade/submit", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function saveItemToSrs(
  itemType: "vocab" | "kanji" | "kana",
  itemId: number
): Promise<{ item_type: string; item_id: number; already_in_srs: boolean; message: string }> {
  return apiRequest("/arcade/save-to-srs", {
    method: "POST",
    body: JSON.stringify({ item_type: itemType, item_id: itemId }),
  });
}
