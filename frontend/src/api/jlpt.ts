/** API client for the Tulumi JLPT Preparation Center & Exam Simulator. */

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
    let message = "JLPT request failed";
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

export type JlptCategory = "vocab" | "kanji" | "grammar" | "reading" | "listening";
export type ExamType = "section" | "diagnostic" | "timed_practice" | "full_mock" | "custom";
export type PracticeMode = "quick" | "focused" | "mixed" | "weak_area" | "daily_challenge";
export type PracticeFilter = "all" | "unseen" | "incorrect" | "mastered";

export interface JlptSectionSpec {
  key: string;
  label: string;
  minutes: number | null;
  max_points: number | null;
  min_pass: number | null;
  categories: string[];
}

export interface JlptLevelCard {
  level: number;
  code: string;
  name: string;
  jp_name: string;
  difficulty_label: string;
  description: string;
  prerequisites: string;
  estimated_vocab_scope: string;
  estimated_kanji_scope: string;
  total_minutes: number;
  overall_pass_score: number;
  max_score: number;
  vocab_progress_pct: number;
  kanji_progress_pct: number;
  grammar_progress_pct: number;
  reading_progress_pct: number;
  listening_progress_pct: number;
  overall_completion_pct: number;
  readiness_status: string;
  question_bank_count: number;
}

export interface JlptRecommendation {
  title: string;
  message: string;
  action_label: string;
  action_route: string;
  category: string | null;
  level: number;
}

export interface JlptExamSummary {
  id: string;
  jlpt_level: number;
  code: string;
  exam_type: string;
  status: string;
  total_questions: number;
  correct_count: number;
  raw_accuracy_pct: number;
  estimated_scaled_score: number | null;
  passed_simulated: boolean | null;
  readiness_classification: string | null;
  elapsed_seconds: number;
  started_at: string;
  submitted_at: string | null;
}

export interface JlptOverviewResponse {
  target_level: number;
  target_code: string;
  study_streak: number;
  daily_challenge_completed_today: boolean;
  daily_challenge_streak: number;
  overall_readiness: string;
  strongest_skill: string | null;
  weakest_skill: string | null;
  total_questions_answered: number;
  overall_accuracy_pct: number;
  total_question_bank_size: number;
  levels: JlptLevelCard[];
  recent_exams: JlptExamSummary[];
  recommendations: JlptRecommendation[];
}

export interface JlptRoadmapStep {
  step: string;
  title: string;
  objective: string;
  status: "not_started" | "started" | "practiced" | "mastered";
  progress_pct: number;
  tulumi_route: string;
  practice_category: string;
}

export interface JlptLevelDashboardResponse {
  card: JlptLevelCard;
  test_sections: JlptSectionSpec[];
  scoring_sections: JlptSectionSpec[];
  roadmap: JlptRoadmapStep[];
  category_counts: Record<string, number>;
  category_accuracy: Record<string, number>;
  recent_exams: JlptExamSummary[];
  recommendations: JlptRecommendation[];
}

export interface JlptQuestionClient {
  id: string;
  question_code: string;
  jlpt_level: number;
  category: JlptCategory;
  sub_type: string;
  topic: string;
  difficulty: number;
  prompt: string;
  passage_title: string | null;
  passage: string | null;
  passage_reading: string | null;
  audio_text: string | null;
  audio_reading: string | null;
  options: string[];
  estimated_seconds: number;
  provenance: string;
  section_key: string | null;
  question_order: number | null;
  selected_index: number | null;
  flagged: boolean;
  audio_plays: number;
  max_audio_plays: number | null;
  correct_index: number | null;
  is_correct: boolean | null;
  explanation: string | null;
  related_vocab: string[];
  related_kanji: string[];
  related_grammar: string | null;
}

export interface PracticeStartRequest {
  jlpt_level: number;
  mode: PracticeMode;
  categories?: JlptCategory[];
  difficulty?: number | null;
  filter_by?: PracticeFilter;
  count?: number;
}

export interface PracticeStartResponse {
  mode: PracticeMode;
  jlpt_level: number;
  questions: JlptQuestionClient[];
}

export interface PracticeAnswerRequest {
  question_id: string;
  selected_option_text: string;
  response_ms?: number;
  is_daily_challenge?: boolean;
}

export interface PracticeAnswerResponse {
  question_id: string;
  is_correct: boolean;
  correct_option_text: string;
  explanation: string;
  related_vocab: string[];
  related_kanji: string[];
  related_grammar: string | null;
  reinforced_srs_items: string[];
  xp_awarded: number;
  total_xp: number;
}

export interface JlptMistakeItem {
  question_id: string;
  question_code: string;
  jlpt_level: number;
  category: string;
  prompt: string;
  correct_answer: string;
  explanation: string;
  attempts: number;
  accuracy_pct: number;
}

export interface ExamStartRequest {
  jlpt_level: number;
  exam_type: ExamType;
  mode?: "exam" | "practice";
  categories?: JlptCategory[];
  question_count?: number;
  time_limit_minutes?: number | null;
}

export interface ExamResponseSaveRequest {
  question_id: string;
  selected_index?: number | null;
  flagged?: boolean | null;
  response_ms?: number | null;
  audio_plays?: number | null;
  elapsed_seconds?: number | null;
}

export interface ExamSectionResult {
  key: string;
  label: string;
  raw_correct: number;
  raw_total: number;
  accuracy_pct: number;
  simulated_score: number;
  max_points: number;
  min_pass: number;
  passed_minimum: boolean;
}

export interface JlptExamDetail {
  id: string;
  jlpt_level: number;
  code: string;
  exam_type: string;
  mode: string;
  status: string;
  time_limit_seconds: number;
  elapsed_seconds: number;
  total_questions: number;
  answered_count: number;
  flagged_count: number;
  sections_config: Array<{ key?: string; label?: string; minutes?: number; categories?: string[] }>;
  questions: JlptQuestionClient[];
  correct_count: number | null;
  raw_accuracy_pct: number | null;
  estimated_scaled_score: number | null;
  overall_pass_score: number;
  passed_simulated: boolean | null;
  readiness_classification: string | null;
  section_results: ExamSectionResult[];
  scoring_disclaimer: string;
  xp_awarded: number;
  started_at: string;
  submitted_at: string | null;
}

export interface JlptAnalyticsResponse {
  target_level: number;
  total_questions_answered: number;
  overall_accuracy_pct: number;
  trend_status: string;
  skill_accuracy: Record<string, number>;
  level_readiness: Record<string, string>;
  exam_history: JlptExamSummary[];
  weak_topics: Array<{ topic: string; category: string; level: number; accuracy_pct: number; attempts: number }>;
  mastered_topics: Array<{ topic: string; category: string; level: number; accuracy_pct: number; attempts: number }>;
}

export function getJlptOverview(): Promise<JlptOverviewResponse> {
  return apiRequest<JlptOverviewResponse>("/jlpt/overview");
}

export function setJlptTargetLevel(target_level: number): Promise<{ target_level: number; target_code: string }> {
  return apiRequest<{ target_level: number; target_code: string }>("/jlpt/target", {
    method: "PUT",
    body: JSON.stringify({ target_level }),
  });
}

export function getJlptLevelDashboard(level: number): Promise<JlptLevelDashboardResponse> {
  return apiRequest<JlptLevelDashboardResponse>(`/jlpt/levels/${level}`);
}

export function startJlptPractice(payload: PracticeStartRequest): Promise<PracticeStartResponse> {
  return apiRequest<PracticeStartResponse>("/jlpt/practice/start", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function submitJlptPracticeAnswer(payload: PracticeAnswerRequest): Promise<PracticeAnswerResponse> {
  return apiRequest<PracticeAnswerResponse>("/jlpt/practice/answer", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getJlptMistakes(level?: number): Promise<JlptMistakeItem[]> {
  const query = level ? `?level=${level}` : "";
  return apiRequest<JlptMistakeItem[]>(`/jlpt/mistakes${query}`);
}

export function startJlptExam(payload: ExamStartRequest): Promise<JlptExamDetail> {
  return apiRequest<JlptExamDetail>("/jlpt/exams/start", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listJlptExams(level?: number): Promise<JlptExamSummary[]> {
  const query = level ? `?level=${level}` : "";
  return apiRequest<JlptExamSummary[]>(`/jlpt/exams${query}`);
}

export function getJlptExamDetail(attemptId: string): Promise<JlptExamDetail> {
  return apiRequest<JlptExamDetail>(`/jlpt/exams/${attemptId}`);
}

export function saveJlptExamResponse(
  attemptId: string,
  payload: ExamResponseSaveRequest
): Promise<{ ok: boolean; answered_count: number; flagged_count: number }> {
  return apiRequest<{ ok: boolean; answered_count: number; flagged_count: number }>(
    `/jlpt/exams/${attemptId}/response`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    }
  );
}

export function submitJlptExam(
  attemptId: string,
  elapsed_seconds: number,
  timed_out = false
): Promise<JlptExamDetail> {
  return apiRequest<JlptExamDetail>(`/jlpt/exams/${attemptId}/submit`, {
    method: "POST",
    body: JSON.stringify({ elapsed_seconds, timed_out }),
  });
}

export function getJlptAnalytics(): Promise<JlptAnalyticsResponse> {
  return apiRequest<JlptAnalyticsResponse>("/jlpt/analytics");
}
