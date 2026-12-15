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

export interface WeeklyActivityDay {
  date: string;
  day_label: string;
  xp_earned: number;
  reviews_completed: number;
  lessons_completed: number;
  meaningful_activity: boolean;
  freeze_used: boolean;
  recovered: boolean;
}

export interface DailyChallengeOut {
  code: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  completed: boolean;
  xp_reward: number;
}

export interface EngagementSummary {
  total_xp: number;
  level: number;
  xp_into_level: number;
  xp_for_next_level: number;
  daily_xp_goal: number;
  today_xp: number;
  today_meaningful_activity: boolean;
  current_streak: number;
  longest_streak: number;
  streak_freezes: number;
  can_recover_streak: boolean;
  missed_streak_backup: number;
  reminder_enabled: boolean;
  reminder_time: string;
  timezone: string;
  vocab_display_mode: "kana_first" | "standard" | "furigana";
  weekly_calendar: WeeklyActivityDay[];
  daily_challenges: DailyChallengeOut[];
}

export interface AchievementOut {
  code: string;
  category: string;
  title: string;
  description: string;
  badge_icon: string;
  threshold: number;
  xp_reward: number;
  unlocked: boolean;
  unlocked_at: string | null;
}

export interface XpBreakdownItem {
  source_type: string;
  xp: number;
}

export interface PersonalStatsResponse {
  total_xp: number;
  level: number;
  current_streak: number;
  longest_streak: number;
  total_reviews: number;
  correct_reviews: number;
  accuracy_pct: number;
  active_days: number;
  kana_learned: number;
  vocab_learned: number;
  kanji_learned: number;
  path_lessons_completed: number;
  xp_by_source: XpBreakdownItem[];
  achievements: AchievementOut[];
}

export interface PathQuizQuestion {
  question_type: string;
  question: string;
  reading_hint?: string | null;
  passage?: string | null;
  options: string[];
  tiles?: string[];
  pairs?: { left: string; right: string }[];
  correct_answer: string;
  explanation: string;
  hint?: string;
  concept_tag?: string;
}

export interface PathLessonExample {
  japanese: string;
  reading: string;
  english: string;
  breakdown: string;
  explanation?: string;
}

export interface PathExplanationSection {
  heading: string;
  body: string;
  bullets?: string[];
}

export interface PathLesson {
  slug: string;
  legacy_slugs?: string[];
  title: string;
  summary: string;
  tae_kim_ref: string;
  xp_reward: number;
  estimated_minutes?: number;
  passing_score: number;
  objectives?: string[];
  introduction?: string;
  explanation_sections?: PathExplanationSection[];
  vocab_notes?: string[];
  key_points: string[];
  examples?: PathLessonExample[];
  lesson_summary?: string;
  concept_review?: string[];
  practice?: PathQuizQuestion[];
  action_route: string;
  action_label: string;
  quiz: PathQuizQuestion[];
  linked_grammar_slugs?: string[];
  status: "locked" | "current" | "completed";
  completed: boolean;
  score: number | null;
}

export interface PathChapterChallenge {
  slug: string;
  title: string;
  description: string;
  xp_reward: number;
  passing_score: number;
  questions: PathQuizQuestion[];
  status: "locked" | "current" | "completed";
  completed: boolean;
  score: number | null;
}

export interface PathChapter {
  chapter_number: number;
  slug: string;
  title: string;
  jp_subtitle: string;
  island_badge: string;
  color: string;
  jlpt_band?: string;
  estimated_time?: string;
  description: string;
  objectives?: string[];
  cumulative_review_note?: string;
  tae_kim_ref: string;
  recommended_route: string;
  recommended_label: string;
  status: "locked" | "current" | "completed";
  completed_lessons: number;
  total_lessons: number;
  mastery_hint: string;
  lessons: PathLesson[];
  challenge?: PathChapterChallenge | null;
}

export interface GuidedPathResponse {
  current_chapter_number: number;
  completed_chapters: number;
  total_chapters: number;
  stopped_before_phase_3: boolean;
  phase_3_stop_note: string;
  chapters: PathChapter[];
}

export interface CompleteLessonResponse {
  lesson_slug: string;
  chapter_number: number;
  passed: boolean;
  score: number;
  passing_score: number;
  xp_gained: number;
  total_xp: number;
  level: number;
  current_streak: number;
  unlocked_achievements: string[];
}

export function fetchEngagementSummary(): Promise<EngagementSummary> {
  return apiRequest<EngagementSummary>("/engagement/summary");
}

export function updateEngagementSettings(payload: {
  daily_xp_goal?: 10 | 20 | 30 | 50;
  reminder_enabled?: boolean;
  reminder_time?: string;
  timezone?: string;
  vocab_display_mode?: "kana_first" | "standard" | "furigana";
}): Promise<EngagementSummary> {
  return apiRequest<EngagementSummary>("/engagement/settings", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function recoverStreak(): Promise<EngagementSummary> {
  return apiRequest<EngagementSummary>("/engagement/streak/recover", {
    method: "POST",
  });
}

export function fetchPersonalStats(): Promise<PersonalStatsResponse> {
  return apiRequest<PersonalStatsResponse>("/engagement/stats");
}

export interface LessonSessionState {
  current_step: number;
  total_steps: number;
  practice_answers: Record<number, string>;
  assessment_answers: Record<number, string>;
  awarded_practice_steps: number[];
}

export interface PathLessonDetailResponse {
  chapter_number: number;
  chapter_title: string;
  chapter_jp_subtitle: string;
  chapter_jlpt_band: string;
  lesson: PathLesson;
  prev_lesson_slug: string | null;
  next_lesson_slug: string | null;
  prerequisite_title: string | null;
  session_state?: LessonSessionState | null;
}

export function fetchGuidedPath(): Promise<GuidedPathResponse> {
  return apiRequest<GuidedPathResponse>("/path");
}

export function fetchPathLesson(slug: string): Promise<PathLessonDetailResponse> {
  return apiRequest<PathLessonDetailResponse>(`/path/lessons/${encodeURIComponent(slug)}`);
}

export function saveLessonSessionState(
  slug: string,
  payload: {
    current_step: number;
    total_steps: number;
    practice_answers: Record<number, string>;
    assessment_answers: Record<number, string>;
    newly_awarded_practice_index?: number | null;
  }
): Promise<{
  session_state: LessonSessionState;
  xp_gained: number;
  total_xp: number;
  level: number;
}> {
  return apiRequest(`/path/lessons/${encodeURIComponent(slug)}/state`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function completePathLesson(
  lessonSlug: string,
  score = 100
): Promise<CompleteLessonResponse> {
  return apiRequest<CompleteLessonResponse>(`/path/lessons/${lessonSlug}/complete`, {
    method: "POST",
    body: JSON.stringify({ score }),
  });
}

export function recordSentencePractice(sentenceId: number): Promise<{
  xp_gained: number;
  total_xp: number;
  level: number;
  current_streak: number;
}> {
  return apiRequest(`/sentences/${sentenceId}/practice`, {
    method: "POST",
  });
}
