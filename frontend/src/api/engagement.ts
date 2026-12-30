import { API_BASE } from "./base";

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("learning_app_token");
  const method = (options.method ?? "GET").toUpperCase();
  const maxAttempts = method === "GET" ? 3 : 1;

  let lastNetworkError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...options.headers,
        },
      });
    } catch (err) {
      lastNetworkError = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 700));
        continue;
      }
      throw new Error(
        "Could not reach the Tulumi server right now (the backend may be waking up or your connection was interrupted). Please tap Retry."
      );
    }

    if (
      method === "GET" &&
      (response.status === 502 || response.status === 503 || response.status === 504) &&
      attempt < maxAttempts
    ) {
      await new Promise((r) => setTimeout(r, attempt * 700));
      continue;
    }

    if (!response.ok) {
      let message = `Server error (HTTP ${response.status})`;
      if (response.status === 401) {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("tulumi:unauthorized"));
        }
        message = "Your session has expired. Please sign in again.";
      } else if (response.status === 404) {
        message = "The requested lesson or resource could not be found.";
      }
      try {
        const data = (await response.json()) as { detail?: string };
        if (data.detail) message = data.detail;
      } catch {
        // Keep status-aware fallback message
      }
      throw new Error(message);
    }

    return (await response.json()) as T;
  }

  throw new Error(
    lastNetworkError instanceof Error
      ? `Connection interrupted (${lastNetworkError.message}). Please tap Retry.`
      : "Could not reach the Tulumi server. Please tap Retry."
  );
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

export type FontSizeOption = "small" | "default" | "large" | "xlarge";
export type DashboardWidgetSize = "small" | "medium" | "large" | "full";

export interface DashboardWidgetConfig {
  id: string;
  size: DashboardWidgetSize;
}

export interface DailyConversation {
  slug: string;
  title: string;
  jp_title: string;
  category: string;
  location_tag: string;
  difficulty_label: string;
  jlpt_level: number;
  estimated_minutes: number;
  xp_reward: number;
  character_name: string;
  character_role: string;
  completed_before: boolean;
  is_mastered: boolean;
}

export interface DailyAdventureItem {
  id: string;
  kind: "lesson" | "review" | "conversation" | "listening" | "speaking" | "game" | "reading";
  title: string;
  subtitle: string;
  estimated_minutes: number;
  xp_reward: number;
  target_route: string;
  action_label: string;
  badge: string;
  scenario_slug?: string | null;
}

export interface CommunicationSkill {
  code: string;
  title: string;
  jp_title: string;
  description: string;
  completed_activities: number;
  total_activities: number;
  progress_pct: number;
  competence_level: "not_started" | "practicing" | "confident" | "mastered";
  badge_earned: boolean;
  practice_route: string;
  practice_label: string;
  scenario_slug?: string | null;
  evidence_items: string[];
}

export interface CommunicationSkillsResponse {
  skills: CommunicationSkill[];
  completed_skills: number;
  total_skills: number;
  overall_pct: number;
  conversations_completed: number;
  speaking_sessions_completed: number;
  listening_lessons_completed: number;
  stories_completed: number;
}

export interface EngagementSummary {
  total_xp: number;
  level: number;
  level_title?: string;
  xp_into_level: number;
  xp_for_next_level: number;
  daily_xp_goal: number;
  today_xp: number;
  estimated_minutes_remaining?: number;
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
  font_size: FontSizeOption;
  jp_font_size: FontSizeOption;
  dashboard_layout: DashboardWidgetConfig[] | null;
  weekly_calendar: WeeklyActivityDay[];
  daily_challenges: DailyChallengeOut[];
  daily_conversation?: DailyConversation | null;
  daily_adventure?: DailyAdventureItem[];
  communication_overall_pct?: number;
  communication_badges_earned?: number;
  communication_total_skills?: number;
  conversations_completed?: number;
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
  id?: string | null;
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
  lesson_slug?: string | null;
  lesson_title?: string | null;
  audio_text?: string | null;
  target_kana?: string | null;
  kana_kind?: string | null;
  is_cumulative?: boolean;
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

export type LessonMasteryState =
  | "not_started"
  | "learning"
  | "practiced"
  | "provisional_mastery"
  | "mastered"
  | "needs_reinforcement";

export interface LessonMastery {
  state: LessonMasteryState;
  label: string;
  threshold_pct: number;
  best_score: number | null;
  accuracy_pct: number;
  attempts: number;
  correct: number;
  distinct_skills_passed: number;
  distinct_correct_days: number;
  has_active_weaknesses: boolean;
  active_weakness_count: number;
  requirements_met: string[];
  requirements_remaining: string[];
  next_review_hint: string;
}

export interface MasteryStateCounts {
  not_started: number;
  learning: number;
  practiced: number;
  provisional_mastery: number;
  mastered: number;
  needs_reinforcement: number;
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
  mastery?: LessonMastery | null;
}

export interface PathChapterChallenge {
  slug: string;
  title: string;
  description: string;
  xp_reward: number;
  passing_score: number;
  estimated_minutes?: number;
  questions: PathQuizQuestion[];
  status: "locked" | "current" | "completed";
  completed: boolean;
  score: number | null;
}

export interface PathChapter {
  chapter_number: number;
  world_number?: number;
  unlocked_by_placement?: boolean;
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
  mastery_counts?: MasteryStateCounts | null;
  lessons: PathLesson[];
  challenge?: PathChapterChallenge | null;
}

export interface CurriculumStageLink {
  label: string;
  route: string;
}

export interface CurriculumStage {
  stage_number: number;
  title: string;
  jp_subtitle: string;
  goal: string;
  progression_phase: string;
  prerequisite_stages: number[];
  chapter_numbers: number[];
  completed_lessons: number;
  total_lessons: number;
  progress_pct: number;
  status: "completed" | "current" | "upcoming";
  milestone_statement: string;
  milestone_unlocked: boolean;
  linked_missions: string[];
  practice_routes: CurriculumStageLink[];
  accent: string;
}

export interface WorldSummary {
  world_number: number;
  slug: string;
  title: string;
  jp_subtitle: string;
  description: string;
  environment: string;
  jlpt_label: string;
  accent: string;
  chapter_numbers: number[];
  entry_chapter_number: number;
  prerequisite_chapters: number[];
  completed_lessons: number;
  total_lessons: number;
  progress_pct: number;
  status: "locked" | "current" | "completed";
  unlocked_by_placement: boolean;
  placement_passed: boolean;
  placement_best_score: number | null;
  placement_attempts: number;
  placement_passing_score: number;
  placement_question_count?: number;
  exam_passed?: boolean;
  exam_best_score?: number | null;
  exam_attempts?: number;
  skip_prompt: string;
}

export interface WorldPlacementPrereqChapter {
  chapter_number: number;
  title: string;
  first_lesson_slug: string;
}

export interface WorldPlacementQuestion {
  id: string;
  question_type: string;
  difficulty?: "easy" | "medium" | "hard";
  skill: string;
  prompt: string;
  passage: string | null;
  options: string[];
  tiles: string[];
  audio_text: string | null;
  chapter_number: number;
  lesson_slug: string;
  lesson_title: string;
}

export interface WorldPlacementResponse {
  world_number: number;
  world_title: string;
  world_jp_subtitle: string;
  entry_chapter_number: number;
  passing_score: number;
  xp_reward: number;
  attempt_seed?: number;
  attempt_number?: number;
  total_questions?: number;
  difficulty_breakdown?: Record<string, number>;
  already_passed: boolean;
  best_score: number | null;
  attempts_count: number;
  prerequisite_chapters: WorldPlacementPrereqChapter[];
  questions: WorldPlacementQuestion[];
}

export interface WorldPlacementResult {
  world_number: number;
  world_title: string;
  entry_chapter_number: number;
  score: number;
  correct_count: number;
  total_questions: number;
  skipped_count?: number;
  passing_score: number;
  passed: boolean;
  already_passed: boolean;
  unlocked_world: boolean;
  xp_gained: number;
  difficulty_results?: Record<string, { correct: number; total: number; accuracy_pct: number }>;
  skill_breakdown: Array<{
    skill: string;
    correct: number;
    total: number;
    accuracy_pct: number;
  }>;
  weak_lessons: Array<{
    lesson_slug: string;
    lesson_title: string;
    chapter_number: number;
    skill: string;
  }>;
  question_feedback: Array<{
    id: string;
    prompt: string;
    skill: string;
    submitted: string;
    correct_answer: string;
    is_correct: boolean;
    explanation: string;
    lesson_slug: string;
    lesson_title: string;
    chapter_number: number;
  }>;
  skipped_lessons_note: string;
}

export interface WorldExamQuestion {
  id: string;
  question_type: string;
  difficulty: "easy" | "medium" | "hard";
  skill: string;
  prompt: string;
  passage: string | null;
  options: string[];
  tiles: string[];
  audio_text: string | null;
  chapter_number: number;
  lesson_slug: string;
  lesson_title: string;
  is_cumulative: boolean;
}

export interface WorldExamResponse {
  world_number: number;
  world_title: string;
  world_jp_subtitle: string;
  passing_score: number;
  island_floor_score: number;
  xp_reward: number;
  attempt_number: number;
  already_passed: boolean;
  best_score: number | null;
  difficulty_breakdown: Record<string, number>;
  readiness: {
    lessons_completed: number;
    lessons_total: number;
    lessons_pct: number;
    checkpoints_passed: number;
    checkpoints_total: number;
    all_requirements_met: boolean;
  };
  questions: WorldExamQuestion[];
}

export interface WorldExamResult {
  world_number: number;
  world_title: string;
  score: number;
  correct_count: number;
  total_questions: number;
  passing_score: number;
  island_floor_score: number;
  failed_islands: number[];
  passed: boolean;
  already_passed: boolean;
  xp_gained: number;
  difficulty_results: Record<string, { correct: number; total: number; accuracy_pct: number }>;
  island_breakdown: Array<{
    chapter_number: number;
    correct: number;
    total: number;
    accuracy_pct: number;
    meets_floor: boolean;
    is_cumulative: boolean;
  }>;
  weak_lessons: Array<{
    lesson_slug: string;
    lesson_title: string;
    chapter_number: number;
    skill: string;
  }>;
  question_feedback: Array<{
    id: string;
    difficulty: string;
    skill: string;
    chapter_number: number;
    is_cumulative: boolean;
    prompt: string;
    submitted: string;
    correct_answer: string;
    is_correct: boolean;
    explanation: string;
    lesson_slug: string;
    lesson_title: string;
  }>;
  summary_note: string;
}

export interface LessonWarmupItem {
  id: string;
  reason: string;
  prompt: string;
  options: string[];
  correct_answer: string;
  explanation: string;
  question_type: string;
  lesson_slug: string;
  lesson_title: string;
  chapter_number: number;
}

export interface LessonWarmupResponse {
  lesson_slug: string;
  items: LessonWarmupItem[];
}

export interface GuidedPathResponse {
  current_chapter_number: number;
  completed_chapters: number;
  total_chapters: number;
  stopped_before_phase_3: boolean;
  phase_3_stop_note: string;
  mastery_counts?: MasteryStateCounts | null;
  worlds?: WorldSummary[];
  stages?: CurriculumStage[];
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
  mastery?: LessonMastery | null;
}

export function fetchEngagementSummary(): Promise<EngagementSummary> {
  return apiRequest<EngagementSummary>("/engagement/summary");
}

export function fetchCommunicationSkills(): Promise<CommunicationSkillsResponse> {
  return apiRequest<CommunicationSkillsResponse>("/engagement/communication-skills");
}

export function updateEngagementSettings(payload: {
  daily_xp_goal?: 10 | 20 | 30 | 40 | 50;
  reminder_enabled?: boolean;
  reminder_time?: string;
  timezone?: string;
  vocab_display_mode?: "kana_first" | "standard" | "furigana";
  font_size?: FontSizeOption;
  jp_font_size?: FontSizeOption;
  dashboard_layout?: DashboardWidgetConfig[];
  reset_dashboard_layout?: boolean;
}): Promise<EngagementSummary> {
  return apiRequest<EngagementSummary>("/engagement/settings", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export type DailyGoalMinutes = 5 | 10 | 15 | 20 | 30;

export interface DailyGoalOption {
  minutes: DailyGoalMinutes;
  xp_goal: number;
  label: string;
}

export interface DailyRoutineActivity {
  key: string;
  category: string;
  title: string;
  description: string;
  estimated_minutes: number;
  xp_reward: number;
  route: string;
  action_label: string;
  accent: string;
  completed: boolean;
  completed_via?: string | null;
  scenario_slug?: string | null;
}

export interface DailyRoutineResponse {
  activity_date: string;
  timezone: string;
  goal_minutes: DailyGoalMinutes;
  daily_xp_goal: number;
  goal_options: DailyGoalOption[];
  activities: DailyRoutineActivity[];
  completed_count: number;
  total_count: number;
  remaining_count: number;
  minutes_studied: number;
  goal_progress_pct: number;
  all_completed: boolean;
  daily_bonus_xp: number;
  daily_bonus_claimed: boolean;
  current_streak: number;
  longest_streak: number;
  weekly_active_days: number;
  weekly_consistency_target: number;
  weekly_consistency_earned: boolean;
  is_returning_after_miss: boolean;
  encouragement_title: string;
  encouragement_subtitle: string;
}

export interface RoutineCompleteResponse {
  already_completed: boolean;
  xp_awarded: number;
  bonus_xp_awarded: number;
  routine: DailyRoutineResponse;
}

export function fetchDailyRoutine(): Promise<DailyRoutineResponse> {
  return apiRequest<DailyRoutineResponse>("/engagement/routine");
}

export function updateDailyRoutineGoal(
  minutes: DailyGoalMinutes
): Promise<DailyRoutineResponse> {
  return apiRequest<DailyRoutineResponse>("/engagement/routine/goal", {
    method: "PATCH",
    body: JSON.stringify({ minutes }),
  });
}

export function completeDailyRoutineActivity(
  activityKey: string
): Promise<RoutineCompleteResponse> {
  return apiRequest<RoutineCompleteResponse>(
    `/engagement/routine/activities/${encodeURIComponent(activityKey)}/complete`,
    { method: "POST" }
  );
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

export interface IslandAssessmentLessonRef {
  slug: string;
  title: string;
}

export interface IslandAssessmentAttemptOut {
  score: number;
  passed: boolean;
  created_at: string;
}

export interface IslandAssessmentDetailResponse {
  chapter_number: number;
  chapter_title: string;
  chapter_jp_subtitle: string;
  chapter_jlpt_band: string;
  attempt_seed?: number;
  attempt_number?: number;
  challenge: PathChapterChallenge;
  lessons: IslandAssessmentLessonRef[];
  attempts_history?: IslandAssessmentAttemptOut[];
  next_chapter_number: number | null;
  next_chapter_first_lesson_slug: string | null;
}

export interface IslandCheckpointSubmitResult {
  chapter_number: number;
  challenge_slug: string;
  passed: boolean;
  score: number;
  passing_score: number;
  correct_count: number;
  total_questions: number;
  skipped_count: number;
  xp_gained: number;
  concept_coverage: Array<{
    lesson_slug: string;
    lesson_title: string;
    correct: number;
    total: number;
    accuracy_pct: number;
    passed: boolean;
  }>;
  failed_concepts: string[];
  failed_kana_characters: Array<{ kana: string; romaji: string; script: string }>;
  results: Array<{
    id: string;
    prompt: string;
    lesson_slug: string;
    lesson_title: string;
    is_cumulative: boolean;
    user_answer: string;
    correct_answer: string;
    is_correct: boolean;
    explanation: string;
  }>;
  summary_note: string;
}

export interface StageAssessmentQuestion {
  id: string;
  lesson_slug: string;
  lesson_title: string;
  source_stage?: number;
  question_type: string;
  skill?: string;
  difficulty?: string;
  prompt: string;
  reading_hint: string;
  passage: string | null;
  options: string[];
  tiles?: string[];
  audio_text?: string | null;
}

export interface StageAssessmentAttemptSummary {
  attempt_number: number;
  score: number;
  passed: boolean;
  created_at: string;
}

export interface StageAssessmentPayload {
  stage_number: number;
  stage_title: string;
  jp_subtitle: string;
  progression_phase: string;
  passing_score: number;
  xp_reward: number;
  completed: boolean;
  status_label?: "not_started" | "attempted" | "passed";
  best_score: number | null;
  attempt_count?: number;
  attempts_history?: StageAssessmentAttemptSummary[];
  skills_tested?: Array<{ skill: string; label: string; count: number }>;
  questions: StageAssessmentQuestion[];
}

export interface SkillBreakdownItem {
  skill: string;
  label: string;
  correct: number;
  total: number;
  pct: number;
  route: string;
  action: string;
}

export interface StageAssessmentResult {
  stage_number: number;
  stage_title: string;
  attempt_number?: number;
  score: number;
  previous_score?: number | null;
  score_delta?: number | null;
  best_score: number;
  passing_score: number;
  passed: boolean;
  correct_count: number;
  total_questions: number;
  xp_gained: number;
  skill_breakdown?: SkillBreakdownItem[];
  strongest_skills?: SkillBreakdownItem[];
  weakest_skills?: SkillBreakdownItem[];
  weak_lessons: Array<{ slug: string; title: string }>;
  remediation_links?: Array<{ label: string; route: string }>;
  attempts_history?: StageAssessmentAttemptSummary[];
  results: Array<{
    id: string;
    lesson_slug: string;
    lesson_title: string;
    question_type?: string;
    skill?: string;
    prompt: string;
    user_answer: string;
    correct_answer: string;
    is_correct: boolean;
    explanation: string;
  }>;
}

export interface AssessmentHistoryItem {
  id: string;
  assessment_type: "stage" | "destination";
  number: number;
  slug: string;
  title: string;
  score: number;
  passed: boolean;
  created_at: string;
}

export interface AssessmentHistoryResponse {
  total_attempts: number;
  unique_passed: number;
  latest_score: number | null;
  attempts: AssessmentHistoryItem[];
}

export function fetchAssessmentsHistory(): Promise<AssessmentHistoryResponse> {
  return apiRequest<AssessmentHistoryResponse>("/path/assessments/history");
}

export function fetchStageAssessment(
  stageNumber: number
): Promise<StageAssessmentPayload> {
  return apiRequest<StageAssessmentPayload>(
    `/path/stages/${stageNumber}/assessment`
  );
}

export function submitStageAssessment(
  stageNumber: number,
  answers: Record<string, string>
): Promise<StageAssessmentResult> {
  return apiRequest<StageAssessmentResult>(
    `/path/stages/${stageNumber}/assessment/submit`,
    {
      method: "POST",
      body: JSON.stringify({ answers }),
    }
  );
}

export function fetchGuidedPath(): Promise<GuidedPathResponse> {
  return apiRequest<GuidedPathResponse>("/path");
}

export function fetchWorldPlacement(
  worldNumber: number
): Promise<WorldPlacementResponse> {
  return apiRequest<WorldPlacementResponse>(
    `/path/worlds/${worldNumber}/placement`
  );
}

export function submitWorldPlacement(
  worldNumber: number,
  answers: Record<string, string>,
  attemptSeed?: number
): Promise<WorldPlacementResult> {
  return apiRequest<WorldPlacementResult>(
    `/path/worlds/${worldNumber}/placement/submit`,
    {
      method: "POST",
      body: JSON.stringify({ answers, attempt_seed: attemptSeed ?? null }),
    }
  );
}

export function fetchIslandAssessment(
  chapterNumber: number
): Promise<IslandAssessmentDetailResponse> {
  return apiRequest<IslandAssessmentDetailResponse>(
    `/path/chapters/${chapterNumber}/assessment`
  );
}

export function submitIslandAssessment(
  chapterNumber: number,
  answers: Record<string, string>,
  attemptSeed?: number
): Promise<IslandCheckpointSubmitResult> {
  return apiRequest<IslandCheckpointSubmitResult>(
    `/path/chapters/${chapterNumber}/assessment/submit`,
    {
      method: "POST",
      body: JSON.stringify({ answers, attempt_seed: attemptSeed ?? null }),
    }
  );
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

export function fetchWorldExam(worldNumber: number): Promise<WorldExamResponse> {
  return apiRequest<WorldExamResponse>(`/path/worlds/${worldNumber}/exam`);
}

export function submitWorldExam(
  worldNumber: number,
  answers: Record<string, string>,
  attemptSeed?: number
): Promise<WorldExamResult> {
  return apiRequest<WorldExamResult>(`/path/worlds/${worldNumber}/exam/submit`, {
    method: "POST",
    body: JSON.stringify({ answers, attempt_seed: attemptSeed ?? null }),
  });
}

export function fetchLessonWarmup(lessonSlug: string): Promise<LessonWarmupResponse> {
  return apiRequest<LessonWarmupResponse>(
    `/path/lessons/${encodeURIComponent(lessonSlug)}/warmup`
  );
}

export function completePathLesson(
  lessonSlug: string,
  score = 100,
  evidence?: {
    question_types_passed?: string[];
    missed_questions?: Array<{
      prompt: string;
      expected_answer: string;
      user_answer?: string;
      question_type?: string;
      japanese?: string;
      reading?: string;
      explanation?: string;
    }>;
  }
): Promise<CompleteLessonResponse> {
  return apiRequest<CompleteLessonResponse>(`/path/lessons/${lessonSlug}/complete`, {
    method: "POST",
    body: JSON.stringify({
      score,
      question_types_passed: evidence?.question_types_passed ?? [],
      missed_questions: evidence?.missed_questions ?? [],
    }),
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
