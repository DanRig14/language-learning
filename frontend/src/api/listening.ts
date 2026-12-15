/** API client for Tulumi's Japanese Listening Practice System. */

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
      // Ignore JSON parse errors
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export type ListeningLevelId = "beginner" | "n5" | "n4" | "n3" | "n2" | "n1";

export type ListeningExerciseType =
  | "listen_identify"
  | "listen_choose_jp"
  | "listen_type"
  | "sentence_comprehension"
  | "conversation_comprehension"
  | "blind_listening"
  | "shadowing"
  | "dictation";

export interface ListeningVocabItem {
  word: string;
  reading: string;
  meaning: string;
  pos: string;
  jlpt: number;
  saved_to_srs: boolean;
}

export interface ListeningGrammarNote {
  pattern: string;
  explanation: string;
}

export interface ListeningDialogueLine {
  speaker: string;
  voice_pitch: number;
  japanese: string;
  reading: string;
  english: string;
  segments: string[];
}

export interface ListeningExercise {
  id: string;
  type: ListeningExerciseType;
  stage: "practice" | "assessment";
  prompt: string;
  audio_text: string;
  reading: string;
  english: string;
  options: string[];
  correct_answer: string | null;
  expected_japanese: string | null;
  accepted_answers: string[];
  segments: string[];
  dialogue_indices: number[];
  explanation: string;
  item_key: string | null;
  item_type: string;
}

export interface ListeningLessonSummary {
  slug: string;
  level: ListeningLevelId;
  order_index: number;
  title: string;
  jp_title: string;
  summary: string;
  estimated_minutes: number;
  passing_score: number;
  xp_reward: number;
  exercise_count: number;
  completed: boolean;
  best_score: number;
  attempts: number;
  locked: boolean;
  recommended: boolean;
}

export interface ListeningLevelSummary {
  id: ListeningLevelId;
  label: string;
  jp_label: string;
  subtitle: string;
  unlocked: boolean;
  recommended: boolean;
  completed_lessons: number;
  total_lessons: number;
  average_accuracy_pct: number | null;
}

export interface ListeningWeakArea {
  exercise_type: string;
  label: string;
  accuracy_pct: number;
  attempts: number;
}

export interface ListeningStats {
  total_sessions: number;
  total_questions: number;
  overall_accuracy_pct: number;
  total_listening_seconds: number;
  words_recognized_by_audio: number;
  sentence_comprehension_pct: number;
  completed_lessons_count: number;
  total_lessons_count: number;
  weak_areas: ListeningWeakArea[];
}

export interface ListeningExerciseTypeMeta {
  id: ListeningExerciseType;
  label: string;
  jp_label: string;
  description: string;
}

export interface ListeningOverviewResponse {
  recommended_level: ListeningLevelId;
  levels: ListeningLevelSummary[];
  lessons: ListeningLessonSummary[];
  exercise_types: ListeningExerciseTypeMeta[];
  stats: ListeningStats;
}

export interface ListeningLessonProgress {
  completed: boolean;
  best_score: number;
  attempts: number;
  listening_seconds: number;
  completed_at: string | null;
}

export interface ListeningLessonDetailResponse {
  slug: string;
  level: ListeningLevelId;
  order_index: number;
  title: string;
  jp_title: string;
  summary: string;
  estimated_minutes: number;
  passing_score: number;
  xp_reward: number;
  intro: string;
  grammar_focus: ListeningGrammarNote[];
  key_vocab: ListeningVocabItem[];
  dialogue: ListeningDialogueLine[];
  exercises: ListeningExercise[];
  related_grammar_slug: string | null;
  progress: ListeningLessonProgress;
}

export interface ListeningAnswerPayload {
  exercise_id: string;
  exercise_type: ListeningExerciseType;
  is_correct: boolean;
  user_answer: string;
  expected_answer: string;
  audio_text: string;
  reading: string;
  explanation: string;
  item_key?: string | null;
  item_type?: string;
}

export interface ListeningLessonSubmitResponse {
  slug: string;
  total_questions: number;
  correct_count: number;
  accuracy_pct: number;
  passed: boolean;
  passing_score: number;
  first_completion: boolean;
  best_score: number;
  xp_awarded: number;
  total_xp: number;
  level: number;
  current_streak: number;
  mistakes_logged: number;
}

export interface QuickPracticeResponse {
  exercise_type: ListeningExerciseType;
  exercise_label: string;
  level: ListeningLevelId;
  questions: ListeningExercise[];
}

export interface QuickPracticeSubmitResponse {
  exercise_type: ListeningExerciseType;
  level: ListeningLevelId;
  total_questions: number;
  correct_count: number;
  accuracy_pct: number;
  xp_awarded: number;
  total_xp: number;
  current_streak: number;
  mistakes_logged: number;
}

export interface ListeningSaveVocabResponse {
  saved: boolean;
  already_existed: boolean;
  vocab_id: string | null;
  message: string;
}

export function getListeningAudioUrl(text: string, rate: number): string {
  const params = new URLSearchParams({
    text: text.trim(),
    rate: rate.toFixed(2),
  });
  return `${API_BASE}/listening/audio?${params.toString()}`;
}

export function getListeningOverview(): Promise<ListeningOverviewResponse> {
  return apiRequest<ListeningOverviewResponse>("/listening/overview");
}

export function getListeningLesson(slug: string): Promise<ListeningLessonDetailResponse> {
  return apiRequest<ListeningLessonDetailResponse>(`/listening/lessons/${encodeURIComponent(slug)}`);
}

export function submitListeningLesson(
  slug: string,
  payload: { answers: ListeningAnswerPayload[]; listening_seconds: number }
): Promise<ListeningLessonSubmitResponse> {
  return apiRequest<ListeningLessonSubmitResponse>(
    `/listening/lessons/${encodeURIComponent(slug)}/submit`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function startQuickListeningPractice(payload: {
  exercise_type: ListeningExerciseType;
  level: ListeningLevelId;
  count?: number;
}): Promise<QuickPracticeResponse> {
  return apiRequest<QuickPracticeResponse>("/listening/quick-practice", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function submitQuickListeningPractice(payload: {
  exercise_type: ListeningExerciseType;
  level: ListeningLevelId;
  answers: ListeningAnswerPayload[];
  listening_seconds: number;
}): Promise<QuickPracticeSubmitResponse> {
  return apiRequest<QuickPracticeSubmitResponse>("/listening/quick-practice/submit", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function saveListeningVocab(payload: {
  word: string;
  reading?: string;
  meaning?: string;
  jlpt_level?: number;
}): Promise<ListeningSaveVocabResponse> {
  return apiRequest<ListeningSaveVocabResponse>("/listening/vocab/save", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
