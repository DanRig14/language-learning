import { API_BASE as API_BASE_URL } from "./base";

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
    if (response.status === 401 && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("tulumi:unauthorized"));
    }
    let message =
      response.status === 401
        ? "Your session has expired. Please sign in again."
        : "Request failed";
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

// ---------------------------------------------------------------------------
// Structured Kana Course (Teach -> Practice -> Test >=85% -> 2-3 Vocab)
// ---------------------------------------------------------------------------

export type KanaExerciseKind =
  | "kana_to_sound"
  | "audio_to_kana"
  | "sound_to_kana"
  | "lookalike_pick"
  | "recall_type"
  | "vocab_read";

export type KanaLessonStatus = "locked" | "current" | "completed";

export interface KanaPreference {
  show_kana_romaji: boolean;
}

export interface KanaCourseCharacter {
  kana: string;
  romaji: string;
  sound_tip: string;
  mnemonic: string;
  lookalikes: string[];
  attempts: number;
  correct: number;
  accuracy_pct: number;
  is_mastered: boolean;
}

export interface KanaCourseVocab {
  word: string;
  romaji: string;
  meaning: string;
  breakdown: string;
}

export interface KanaExercise {
  id: string;
  kind: KanaExerciseKind;
  prompt: string;
  prompt_without_romaji: string;
  target_kana: string;
  audio_text: string;
  options: string[];
  is_cumulative: boolean;
  is_vocab: boolean;
}

export interface KanaCourseLessonSummary {
  lesson_number: number;
  slug: string;
  title: string;
  subtitle: string;
  is_vocab_unit: boolean;
  passing_score: number;
  xp_reward: number;
  status: KanaLessonStatus;
  completed: boolean;
  best_score: number | null;
  character_count: number;
  vocab_count: number;
}

export interface KanaCourseOverview {
  script: KanaScript;
  show_kana_romaji: boolean;
  completed_lessons: number;
  total_lessons: number;
  mastered_characters: number;
  total_characters: number;
  lessons: KanaCourseLessonSummary[];
}

export interface KanaCharacterStep {
  character: KanaCourseCharacter;
  questions: KanaExercise[];
}

export interface KanaCourseLessonDetail {
  script: KanaScript;
  lesson_number: number;
  slug: string;
  title: string;
  subtitle: string;
  is_vocab_unit: boolean;
  passing_score: number;
  xp_reward: number;
  status: KanaLessonStatus;
  completed: boolean;
  best_score: number | null;
  show_kana_romaji: boolean;
  vowel_review?: KanaCourseCharacter[];
  prev_review_questions?: KanaExercise[];
  char_steps?: KanaCharacterStep[];
  characters: KanaCourseCharacter[];
  group1_practice?: KanaExercise[];
  group2_practice?: KanaExercise[];
  practice_exercises: KanaExercise[];
  assessment_questions: KanaExercise[];
  vocab: KanaCourseVocab[];
  vocab_exercises: KanaExercise[];
  next_lesson_slug: string | null;
}

export interface KanaPracticeCheckResult {
  is_correct: boolean;
  expected_answer: string;
  target_kana: string;
  romaji: string;
  explanation: string;
}

export interface KanaAssessmentAnswer {
  exercise_id: string;
  kind: KanaExerciseKind;
  target_kana: string;
  user_answer: string;
}

export interface KanaAssessmentResultItem {
  exercise_id: string;
  target_kana: string;
  user_answer: string;
  expected_answer: string;
  romaji: string;
  is_correct: boolean;
}

export interface KanaWeakCharacter {
  kana: string;
  romaji: string;
  sound_tip: string;
  mnemonic: string;
}

export interface KanaAssessmentSubmitResult {
  score: number;
  passing_score: number;
  passed: boolean;
  correct_count: number;
  total_count: number;
  best_score: number | null;
  unlocked_next_slug: string | null;
  xp_gained: number;
  results: KanaAssessmentResultItem[];
  weak_characters: KanaWeakCharacter[];
}

export function fetchKanaPreferences(): Promise<KanaPreference> {
  return kanaRequest<KanaPreference>("/kana/preferences");
}

export function updateKanaPreferences(
  showKanaRomaji: boolean
): Promise<KanaPreference> {
  return kanaRequest<KanaPreference>("/kana/preferences", {
    method: "PUT",
    body: JSON.stringify({ show_kana_romaji: showKanaRomaji }),
  });
}

export function fetchKanaCourse(
  script: KanaScript
): Promise<KanaCourseOverview> {
  return kanaRequest<KanaCourseOverview>(`/kana/course/${script}`);
}

export function fetchKanaCourseLesson(
  script: KanaScript,
  slug: string
): Promise<KanaCourseLessonDetail> {
  return kanaRequest<KanaCourseLessonDetail>(
    `/kana/course/${script}/lesson/${slug}`
  );
}

export function checkKanaPracticeAnswer(
  script: KanaScript,
  slug: string,
  payload: {
    exercise_id: string;
    kind: KanaExerciseKind;
    target_kana: string;
    user_answer: string;
  }
): Promise<KanaPracticeCheckResult> {
  return kanaRequest<KanaPracticeCheckResult>(
    `/kana/course/${script}/lesson/${slug}/check-practice`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function completeKanaCourseLesson(
  script: KanaScript,
  slug: string,
  score = 100
): Promise<KanaAssessmentSubmitResult> {
  return kanaRequest<KanaAssessmentSubmitResult>(
    `/kana/course/${script}/lesson/${slug}/complete?score=${encodeURIComponent(String(score))}`,
    {
      method: "POST",
    }
  );
}

export function submitKanaAssessment(
  script: KanaScript,
  slug: string,
  answers: KanaAssessmentAnswer[]
): Promise<KanaAssessmentSubmitResult> {
  return kanaRequest<KanaAssessmentSubmitResult>(
    `/kana/course/${script}/lesson/${slug}/submit-assessment`,
    {
      method: "POST",
      body: JSON.stringify({ answers }),
    }
  );
}

export interface Kana46CheckpointQuestion {
  id: string;
  script: KanaScript;
  kind: "kana_to_sound" | "listen_to_kana" | "lookalike_pick" | "typed_recall" | "sound_to_kana";
  question_type: string;
  target_kana: string;
  prompt: string;
  audio_text: string;
  options: string[];
  show_romaji: boolean;
}

export interface Kana46CheckpointResponse {
  script: KanaScript;
  title: string;
  total_characters: number;
  passing_requirement: string;
  attempt_number: number;
  attempt_seed: number;
  already_passed: boolean;
  best_score: number | null;
  mastered_characters_count: number;
  character_status: Array<{
    kana: string;
    romaji: string;
    attempts: number;
    correct: number;
    mastered: boolean;
  }>;
  questions: Kana46CheckpointQuestion[];
}

export interface Kana46CheckpointResult {
  script: KanaScript;
  total_characters: number;
  correct_count: number;
  score: number;
  passed: boolean;
  skipped_count: number;
  skipped_characters: string[];
  missed_characters: Array<{
    kana: string;
    romaji: string;
    kind: string;
    user_answer: string;
    expected_answer: string;
  }>;
  xp_gained: number;
  results: Array<{
    id: string;
    target_kana: string;
    romaji: string;
    kind: string;
    user_answer: string;
    expected_answer: string;
    is_correct: boolean;
    explanation: string;
  }>;
  summary_note: string;
}

export function fetchKana46Checkpoint(
  script: KanaScript
): Promise<Kana46CheckpointResponse> {
  return kanaRequest<Kana46CheckpointResponse>(`/kana/${script}/checkpoint`);
}

export function submitKana46Checkpoint(
  script: KanaScript,
  answers: Record<string, string>,
  attemptSeed?: number
): Promise<Kana46CheckpointResult> {
  return kanaRequest<Kana46CheckpointResult>(`/kana/${script}/checkpoint/submit`, {
    method: "POST",
    body: JSON.stringify({ answers, attempt_seed: attemptSeed ?? null }),
  });
}
