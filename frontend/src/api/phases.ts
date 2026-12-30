import { API_BASE } from "./base";

async function phasesApiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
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

export type SrsDomain = "vocab" | "kanji" | "grammar" | "kana" | "reading";
export type SrsMode = "due" | "overdue" | "difficult" | "missed" | "forgotten" | "mixed";
export type SrsRating = "again" | "hard" | "good" | "easy";

export interface DomainSrsBreakdown {
  domain: SrsDomain;
  label: string;
  total_available: number;
  total_cards: number;
  learned_cards: number;
  due_count: number;
  difficult_count: number;
  missed_count: number;
  retention_rate_7d: number | null;
  retention_rate_all: number | null;
}

export interface JlptSrsBucket {
  jlpt_level: number;
  vocab_total: number;
  vocab_learned: number;
  vocab_due: number;
  kanji_total: number;
  kanji_learned: number;
  kanji_due: number;
  grammar_total: number;
  grammar_learned: number;
  grammar_due: number;
}

export interface DailyReviewStat {
  date: string;
  total_reviews: number;
  correct_reviews: number;
  retention_pct: number | null;
}

export interface AdvancedSrsOverview {
  overall_due: number;
  overall_overdue?: number;
  overall_difficult: number;
  overall_missed: number;
  overall_forgotten?: number;
  overall_reinforcement?: number;
  overall_retention_7d: number | null;
  overall_retention_all: number | null;
  next_review_recommendation?: string;
  total_reviews_logged: number;
  domains: DomainSrsBreakdown[];
  jlpt_breakdown: JlptSrsBucket[];
  available_categories: string[];
  daily_history: DailyReviewStat[];
}

export interface AdvancedSrsQuestion {
  domain: SrsDomain;
  item_id: string;
  jlpt_level: number;
  category: string;
  card_state: string;
  mastery_tier?: string;
  repetitions: number;
  lapses: number;
  ease_factor: number;
  prompt: string;
  display_primary: string;
  display_secondary: string | null;
  reading: string | null;
  options: string[];
  correct_answer: string;
  explanation: string;
  tags: string[];
}

export interface AdvancedSrsSessionResponse {
  mode: SrsMode;
  total_matching: number;
  questions: AdvancedSrsQuestion[];
}

export interface AdvancedSrsReviewResponse {
  domain: SrsDomain;
  item_id: string;
  state: string;
  interval_days: number;
  repetitions: number;
  ease_factor: number;
  lapses: number;
  due_at: string;
  xp_gained: number;
}

export interface MistakeItem {
  id: string;
  item_type: string;
  item_key: string;
  source_item_id: string;
  prompt: string;
  japanese: string;
  reading: string;
  expected_answer: string;
  last_user_answer: string;
  explanation: string;
  jlpt_level: number | null;
  category: string;
  miss_count: number;
  correct_streak: number;
  status: string;
  first_missed_at: string;
  last_missed_at: string;
  last_reviewed_at: string | null;
}

export interface MistakeNotebookResponse {
  summary: {
    total: number;
    needs_review: number;
    improving: number;
    mastered: number;
    by_type: Record<string, number>;
  };
  items: MistakeItem[];
}

export interface MistakeQuizQuestion {
  mistake_id: string;
  item_type: string;
  source_item_id: string;
  prompt: string;
  japanese: string;
  reading: string;
  options: string[];
  correct_answer: string;
  explanation: string;
  miss_count: number;
  correct_streak: number;
  status: string;
}

export interface MistakeReviewResponse {
  mistake_id: string;
  status: string;
  correct_streak: number;
  miss_count: number;
  xp_gained: number;
}

export interface PersonalizedRecommendation {
  id: string;
  priority: number;
  category: string;
  title: string;
  reason: string;
  action_label: string;
  target_route: string;
  estimated_minutes: number;
  badge: string;
}

export interface PersonalizedSentenceItem {
  id: string;
  japanese: string;
  reading: string;
  english: string;
  jlpt_level: number;
  grammar_slug: string | null;
  grammar_pattern: string | null;
  readiness_pct: number;
  matched_known_words: string[];
  target_new_words: string[];
  source_label: string;
}

export interface MasteryTierCounts {
  new: number;
  learning: number;
  familiar: number;
  strong: number;
  mastered: number;
  total_tracked: number;
}

export interface DailyStudyPlanStep {
  step_number: number;
  title: string;
  subtitle: string;
  category: string;
  estimated_minutes: number;
  target_route: string;
  priority_tag: string;
}

export interface WeakTopicItem {
  topic: string;
  category: string;
  miss_count: number;
  action_route: string;
  action_label: string;
}

export interface RecentlyLearnedItem {
  domain: string;
  japanese: string;
  reading: string;
  meaning: string;
  mastery_tier: string;
  interval_days: number;
}

export interface SkillHealthItem {
  skill: string;
  label: string;
  accuracy_pct: number | null;
  attempts: number;
  mastery_status: "new" | "learning" | "developing" | "familiar" | "mastered";
  target_route: string;
}

export type SmartPracticePreset =
  | "quick_5"
  | "balanced_10"
  | "focused_15"
  | "weakest_skills"
  | "mixed_review"
  | "listening";

export interface SmartPracticeQuestion {
  id: string;
  domain: "kana" | "vocab" | "kanji" | "grammar";
  item_id: string;
  question_format: "multiple_choice" | "kana_recognition" | "listening" | "vocab_recall";
  prompt: string;
  japanese: string;
  reading: string;
  audio_text: string;
  options: string[];
  correct_answer: string;
  explanation: string;
  priority_reason: string;
  priority_score: number;
  mastery_status: "new" | "learning" | "developing" | "familiar" | "mastered";
  jlpt_level: number | null;
}

export interface SmartPracticeResponse {
  preset: string;
  title: string;
  purpose: string;
  estimated_minutes: number;
  questions: SmartPracticeQuestion[];
}

export interface SmartPracticeAnswerResponse {
  is_correct: boolean;
  correct_answer: string;
  explanation: string;
  comparison_tip: string;
  updated_mastery_status: "new" | "learning" | "developing" | "familiar" | "mastered";
  xp_gained: number;
  should_retry: boolean;
}

export interface PersonalizedLearningResponse {
  snapshot: {
    kana_learned: number;
    kana_total: number;
    vocab_learned: number;
    kanji_learned: number;
    grammar_studied: number;
    grammar_total: number;
    srs_retention_pct: number | null;
    overall_accuracy_pct: number;
    due_srs_total: number;
    active_mistakes_count: number;
    estimated_jlpt_level: number;
  };
  recommendations: PersonalizedRecommendation[];
  adaptive_sentences: PersonalizedSentenceItem[];
  mastery_breakdown?: MasteryTierCounts;
  daily_plan?: DailyStudyPlanStep[];
  weakest_topics?: WeakTopicItem[];
  recently_learned?: RecentlyLearnedItem[];
  skill_health?: SkillHealthItem[];
  strongest_skill?: SkillHealthItem | null;
  weakest_skill?: SkillHealthItem | null;
  recommended_reason?: string;
  recent_improvements_count?: number;
}

export function fetchSrsOverview(): Promise<AdvancedSrsOverview> {
  return phasesApiRequest<AdvancedSrsOverview>("/srs/overview");
}

export function createAdvancedSrsSession(payload: {
  mode: SrsMode;
  domains: SrsDomain[];
  jlpt_levels: number[];
  category?: string | null;
  limit: number;
}): Promise<AdvancedSrsSessionResponse> {
  return phasesApiRequest<AdvancedSrsSessionResponse>("/srs/session", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function submitAdvancedSrsReview(payload: {
  domain: SrsDomain;
  item_id: string;
  is_correct: boolean;
  rating?: SrsRating;
  user_answer?: string;
}): Promise<AdvancedSrsReviewResponse> {
  return phasesApiRequest<AdvancedSrsReviewResponse>("/srs/review", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchMistakes(params?: {
  item_type?: string;
  status?: string;
}): Promise<MistakeNotebookResponse> {
  const qs = new URLSearchParams();
  if (params?.item_type && params.item_type !== "all") {
    qs.set("item_type", params.item_type);
  }
  if (params?.status && params.status !== "all") {
    qs.set("status", params.status);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return phasesApiRequest<MistakeNotebookResponse>(`/mistakes${suffix}`);
}

export function createMistakeSession(payload: {
  item_types: string[];
  statuses: string[];
  limit: number;
}): Promise<{ questions: MistakeQuizQuestion[] }> {
  return phasesApiRequest<{ questions: MistakeQuizQuestion[] }>(
    "/mistakes/session",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function submitMistakeReview(
  mistakeId: string,
  payload: { is_correct: boolean; user_answer?: string }
): Promise<MistakeReviewResponse> {
  return phasesApiRequest<MistakeReviewResponse>(
    `/mistakes/${encodeURIComponent(mistakeId)}/review`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function logMistake(payload: {
  item_type: string;
  item_key: string;
  source_item_id: string;
  prompt: string;
  japanese?: string;
  reading?: string;
  expected_answer: string;
  user_answer?: string;
  explanation?: string;
  jlpt_level?: number | null;
  category?: string;
}): Promise<{ recorded: boolean; item_key: string; status: string }> {
  return phasesApiRequest("/mistakes/log", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchPersonalizedLearning(): Promise<PersonalizedLearningResponse> {
  return phasesApiRequest<PersonalizedLearningResponse>(
    "/personalized/recommendations"
  );
}

export function createSmartPracticeSession(
  preset: SmartPracticePreset
): Promise<SmartPracticeResponse> {
  return phasesApiRequest<SmartPracticeResponse>("/personalized/smart-practice", {
    method: "POST",
    body: JSON.stringify({ preset }),
  });
}

export function submitSmartPracticeAnswer(payload: {
  domain: "kana" | "vocab" | "kanji" | "grammar";
  item_id: string;
  question_format: string;
  prompt: string;
  japanese: string;
  reading: string;
  expected_answer: string;
  user_answer: string;
  explanation: string;
}): Promise<SmartPracticeAnswerResponse> {
  return phasesApiRequest<SmartPracticeAnswerResponse>(
    "/personalized/smart-practice/answer",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function submitGrammarPracticeAnswer(
  slug: string,
  payload: { question_id?: number; user_answer: string; is_correct: boolean }
): Promise<{
  slug: string;
  is_correct: boolean;
  srs_state: string;
  interval_days: number;
  xp_gained: number;
}> {
  return phasesApiRequest(`/grammar/${encodeURIComponent(slug)}/practice`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function checkSentenceExercise(
  sentenceId: number,
  payload: { user_answer: string; is_correct: boolean }
): Promise<{
  sentence_id: number;
  is_correct: boolean;
  expected_answer: string;
  xp_gained: number;
}> {
  return phasesApiRequest(`/sentences/${sentenceId}/check`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
