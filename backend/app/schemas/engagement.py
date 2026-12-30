"""Pydantic schemas for Phases 1, 2, and 2b (Engagement, XP/Achievements, Guided Path)."""

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class WeeklyActivityDay(BaseModel):
    """One day in the 7-day weekly activity calendar."""

    date: date
    day_label: str
    xp_earned: int
    reviews_completed: int
    lessons_completed: int
    meaningful_activity: bool
    freeze_used: bool
    recovered: bool


class DailyChallengeOut(BaseModel):
    """A daily challenge and user's current progress."""

    code: str
    title: str
    description: str
    progress: int
    target: int
    completed: bool
    xp_reward: int


FontSizeOption = Literal["small", "default", "large", "xlarge"]
DashboardWidgetSize = Literal["small", "medium", "large", "full"]


class DashboardWidgetConfig(BaseModel):
    """One customizable dashboard widget entry persisted per user."""

    id: str = Field(..., min_length=1, max_length=48)
    size: DashboardWidgetSize = "medium"


class EngagementSettingsUpdate(BaseModel):
    """User-controlled daily goal, reminder, typography, and dashboard layout settings."""

    daily_xp_goal: Literal[10, 20, 30, 40, 50] | None = None
    reminder_enabled: bool | None = None
    reminder_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    timezone: str | None = Field(default=None, max_length=64)
    vocab_display_mode: Literal["kana_first", "standard", "furigana"] | None = None
    font_size: FontSizeOption | None = None
    jp_font_size: FontSizeOption | None = None
    dashboard_layout: list[DashboardWidgetConfig] | None = None
    reset_dashboard_layout: bool | None = None


class DailyConversationOut(BaseModel):
    """Rotating daily real-world Japanese conversation scenario (3-7 min)."""

    slug: str
    title: str
    jp_title: str
    category: str
    location_tag: str
    difficulty_label: str
    jlpt_level: int
    estimated_minutes: int
    xp_reward: int
    character_name: str
    character_role: str
    completed_before: bool = False
    is_mastered: bool = False


class DailyGoalOptionOut(BaseModel):
    """Selectable flexible daily study goal tier."""

    minutes: int
    xp_goal: int
    label: str


class DailyRoutineActivityOut(BaseModel):
    """One personalized activity inside today's interactive daily checklist."""

    key: str
    category: str
    title: str
    description: str
    estimated_minutes: int
    xp_reward: int
    route: str
    action_label: str
    accent: str
    completed: bool
    completed_via: str | None = None
    scenario_slug: str | None = None


class DailyRoutineResponse(BaseModel):
    """Adaptive daily Japanese routine, progress visualization, and habit cues."""

    activity_date: date
    timezone: str
    goal_minutes: int
    daily_xp_goal: int
    goal_options: list[DailyGoalOptionOut]
    activities: list[DailyRoutineActivityOut]
    completed_count: int
    total_count: int
    remaining_count: int
    minutes_studied: int
    goal_progress_pct: int
    all_completed: bool
    daily_bonus_xp: int
    daily_bonus_claimed: bool
    current_streak: int
    longest_streak: int
    weekly_active_days: int
    weekly_consistency_target: int
    weekly_consistency_earned: bool
    is_returning_after_miss: bool
    encouragement_title: str
    encouragement_subtitle: str


class RoutineGoalUpdate(BaseModel):
    """Update flexible daily study goal in minutes."""

    minutes: Literal[5, 10, 15, 20, 30]


class RoutineCompleteResponse(BaseModel):
    """Idempotent completion result for a daily routine checklist item."""

    already_completed: bool
    xp_awarded: int
    bonus_xp_awarded: int
    routine: DailyRoutineResponse


class DailyAdventureItemOut(BaseModel):
    """One rotating daily adventure activity tailored to real learner progress."""

    id: str
    kind: str  # lesson | review | conversation | listening | speaking | game | reading
    title: str
    subtitle: str
    estimated_minutes: int
    xp_reward: int
    target_route: str
    action_label: str
    badge: str = ""
    scenario_slug: str | None = None


class CommunicationSkillOut(BaseModel):
    """Real-world practical Japanese communication ability (separate from JLPT)."""

    code: str
    title: str
    jp_title: str
    description: str
    completed_activities: int
    total_activities: int
    progress_pct: int
    competence_level: Literal["not_started", "practicing", "confident", "mastered"]
    badge_earned: bool
    practice_route: str
    practice_label: str
    scenario_slug: str | None = None
    evidence_items: list[str] = []


class CommunicationSkillsResponse(BaseModel):
    """Full tracker for practical Japanese communication abilities separate from JLPT."""

    skills: list[CommunicationSkillOut]
    completed_skills: int
    total_skills: int
    overall_pct: int
    conversations_completed: int
    speaking_sessions_completed: int
    listening_lessons_completed: int
    stories_completed: int


class EngagementSummaryResponse(BaseModel):
    """Overview of streaks, daily goals, XP, level, challenges, and user preferences."""

    total_xp: int
    level: int
    level_title: str = "Seedling"
    xp_into_level: int
    xp_for_next_level: int
    daily_xp_goal: int
    today_xp: int
    estimated_minutes_remaining: int = 0
    today_meaningful_activity: bool
    current_streak: int
    longest_streak: int
    streak_freezes: int
    can_recover_streak: bool
    missed_streak_backup: int
    reminder_enabled: bool
    reminder_time: str
    timezone: str
    vocab_display_mode: Literal["kana_first", "standard", "furigana"] = "kana_first"
    font_size: FontSizeOption = "default"
    jp_font_size: FontSizeOption = "default"
    dashboard_layout: list[DashboardWidgetConfig] | None = None
    weekly_calendar: list[WeeklyActivityDay]
    daily_challenges: list[DailyChallengeOut]
    daily_conversation: DailyConversationOut | None = None
    daily_adventure: list[DailyAdventureItemOut] = []
    communication_overall_pct: int = 0
    communication_badges_earned: int = 0
    communication_total_skills: int = 9
    conversations_completed: int = 0


class AchievementOut(BaseModel):
    """An achievement badge with unlock status."""

    code: str
    category: str
    title: str
    description: str
    badge_icon: str
    threshold: int
    xp_reward: int
    unlocked: bool
    unlocked_at: datetime | None = None


class XpBreakdownItem(BaseModel):
    """XP earned for a single curriculum source type."""

    source_type: str
    xp: int


class PersonalStatsResponse(BaseModel):
    """Personal progress statistics and achievement summary."""

    total_xp: int
    level: int
    current_streak: int
    longest_streak: int
    total_reviews: int
    correct_reviews: int
    accuracy_pct: float
    active_days: int
    kana_learned: int
    vocab_learned: int
    kanji_learned: int
    path_lessons_completed: int
    xp_by_source: list[XpBreakdownItem]
    achievements: list[AchievementOut]


class PathQuizQuestion(BaseModel):
    """A comprehension question inside a guided island lesson or challenge."""

    id: str | None = None
    question_type: str = "multiple_choice"
    question: str
    reading_hint: str | None = None
    passage: str | None = None
    options: list[str]
    tiles: list[str] = []
    pairs: list[dict[str, str]] = []
    correct_answer: str
    explanation: str
    hint: str = ""
    concept_tag: str = ""
    lesson_slug: str | None = None
    lesson_title: str | None = None
    audio_text: str | None = None
    target_kana: str | None = None
    kana_kind: str | None = None
    is_cumulative: bool = False


class PathLessonExample(BaseModel):
    """A worked Japanese example sentence or word inside a guided lesson."""

    japanese: str
    reading: str
    english: str
    breakdown: str
    explanation: str = ""


class LessonMasteryOut(BaseModel):
    """6-state mastery summary tracked separately from lesson completion."""

    state: Literal[
        "not_started",
        "learning",
        "practiced",
        "provisional_mastery",
        "mastered",
        "needs_reinforcement",
    ] = "not_started"
    label: str = "Not Started"
    threshold_pct: int = 80
    best_score: int | None = None
    accuracy_pct: int = 0
    attempts: int = 0
    correct: int = 0
    distinct_skills_passed: int = 0
    distinct_correct_days: int = 0
    has_active_weaknesses: bool = False
    active_weakness_count: int = 0
    requirements_met: list[str] = []
    requirements_remaining: list[str] = []
    next_review_hint: str = ""


class MasteryStateCountsOut(BaseModel):
    not_started: int = 0
    learning: int = 0
    practiced: int = 0
    provisional_mastery: int = 0
    mastered: int = 0
    needs_reinforcement: int = 0


class PathLessonOut(BaseModel):
    """A full-teaching-mode lesson inside a Guided Path island chapter."""

    slug: str
    legacy_slugs: list[str] = []
    title: str
    summary: str
    tae_kim_ref: str
    xp_reward: int
    estimated_minutes: int = 12
    passing_score: int = 75
    objectives: list[str] = []
    introduction: str = ""
    explanation_sections: list[dict[str, Any]] = []
    vocab_notes: list[str] = []
    key_points: list[str]
    examples: list[PathLessonExample] = []
    lesson_summary: str = ""
    concept_review: list[str] = []
    practice: list[PathQuizQuestion] = []
    action_route: str
    action_label: str
    quiz: list[PathQuizQuestion]
    linked_grammar_slugs: list[str] = []
    status: Literal["locked", "current", "completed"] = "current"
    completed: bool = False
    score: int | None = None
    mastery: LessonMasteryOut | None = None


class PathChapterChallengeOut(BaseModel):
    """Capstone challenge at the end of an island chapter."""

    slug: str
    title: str
    description: str
    xp_reward: int
    passing_score: int = 75
    estimated_minutes: int = 20
    questions: list[PathQuizQuestion]
    status: Literal["locked", "current", "completed"] = "locked"
    completed: bool = False
    score: int | None = None


class IslandAssessmentLessonRef(BaseModel):
    """Lightweight lesson metadata for island assessment breakdown & review links."""

    slug: str
    title: str


class IslandAssessmentAttemptOut(BaseModel):
    """One past Island Final Assessment attempt for persistent assessment history."""

    score: int
    passed: bool
    created_at: datetime


class IslandAssessmentDetailResponse(BaseModel):
    """Comprehensive zero-cap final assessment for one Guided Path island."""

    chapter_number: int
    chapter_title: str
    chapter_jp_subtitle: str
    chapter_jlpt_band: str = "N5"
    attempt_seed: int = 0
    attempt_number: int = 1
    challenge: PathChapterChallengeOut
    lessons: list[IslandAssessmentLessonRef]
    attempts_history: list[IslandAssessmentAttemptOut] = []
    next_chapter_number: int | None = None
    next_chapter_first_lesson_slug: str | None = None


class IslandCheckpointSubmitRequest(BaseModel):
    answers: dict[str, str] = Field(default_factory=dict)
    attempt_seed: int | None = Field(default=None, ge=0)


class IslandConceptCoverageOut(BaseModel):
    lesson_slug: str
    lesson_title: str
    correct: int
    total: int
    accuracy_pct: int
    passed: bool


class IslandCheckpointFeedbackOut(BaseModel):
    id: str
    prompt: str
    lesson_slug: str
    lesson_title: str
    is_cumulative: bool = False
    user_answer: str
    correct_answer: str
    is_correct: bool
    explanation: str


class IslandCheckpointSubmitResponse(BaseModel):
    chapter_number: int
    challenge_slug: str
    passed: bool
    score: int
    passing_score: int
    correct_count: int
    total_questions: int
    skipped_count: int
    xp_gained: int
    concept_coverage: list[IslandConceptCoverageOut] = []
    failed_concepts: list[str] = []
    failed_kana_characters: list[dict[str, str]] = []
    results: list[IslandCheckpointFeedbackOut] = []
    summary_note: str


class PathChapterOut(BaseModel):
    """One island chapter in the 12-chapter Guided Path."""

    chapter_number: int
    world_number: int = 1
    unlocked_by_placement: bool = False
    slug: str
    title: str
    jp_subtitle: str
    island_badge: str
    color: str
    jlpt_band: str = "N5"
    estimated_time: str = "~4 hours"
    description: str
    objectives: list[str] = []
    cumulative_review_note: str = ""
    tae_kim_ref: str
    recommended_route: str
    recommended_label: str
    status: Literal["locked", "current", "completed"]
    completed_lessons: int
    total_lessons: int
    mastery_hint: str
    mastery_counts: MasteryStateCountsOut | None = None
    lessons: list[PathLessonOut]
    challenge: PathChapterChallengeOut | None = None


class WorldSummaryOut(BaseModel):
    """Metadata and live progress for one Tulumi World grouping 2–4 islands."""

    world_number: int
    slug: str
    title: str
    jp_subtitle: str
    description: str
    environment: str
    jlpt_label: str
    accent: str
    chapter_numbers: list[int]
    entry_chapter_number: int
    prerequisite_chapters: list[int] = []
    completed_lessons: int = 0
    total_lessons: int = 0
    progress_pct: int = 0
    status: Literal["locked", "current", "completed"] = "locked"
    unlocked_by_placement: bool = False
    placement_passed: bool = False
    placement_best_score: int | None = None
    placement_attempts: int = 0
    placement_passing_score: int = 80
    placement_question_count: int = 40
    exam_passed: bool = False
    exam_best_score: int | None = None
    exam_attempts: int = 0
    skip_prompt: str = ""


class WorldPlacementPrereqChapterOut(BaseModel):
    chapter_number: int
    title: str
    first_lesson_slug: str


class WorldPlacementQuestionOut(BaseModel):
    id: str
    question_type: str
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    skill: str
    prompt: str
    passage: str | None = None
    options: list[str] = []
    tiles: list[str] = []
    audio_text: str | None = None
    chapter_number: int
    lesson_slug: str
    lesson_title: str


class WorldPlacementResponse(BaseModel):
    world_number: int
    world_title: str
    world_jp_subtitle: str
    entry_chapter_number: int
    passing_score: int
    xp_reward: int
    attempt_seed: int = 0
    attempt_number: int = 1
    total_questions: int = 40
    difficulty_breakdown: dict[str, int] = {}
    already_passed: bool
    best_score: int | None = None
    attempts_count: int = 0
    prerequisite_chapters: list[WorldPlacementPrereqChapterOut] = []
    questions: list[WorldPlacementQuestionOut]


class WorldPlacementSubmitRequest(BaseModel):
    answers: dict[str, str] = Field(default_factory=dict)
    attempt_seed: int | None = Field(default=None, ge=0)


class WorldPlacementSkillBreakdownOut(BaseModel):
    skill: str
    correct: int
    total: int
    accuracy_pct: int


class WorldPlacementWeakLessonOut(BaseModel):
    lesson_slug: str
    lesson_title: str
    chapter_number: int
    skill: str


class WorldPlacementQuestionFeedbackOut(BaseModel):
    id: str
    difficulty: str = "medium"
    prompt: str
    skill: str
    submitted: str
    correct_answer: str
    is_correct: bool
    explanation: str
    lesson_slug: str
    lesson_title: str
    chapter_number: int


class WorldPlacementResultResponse(BaseModel):
    world_number: int
    world_title: str
    entry_chapter_number: int
    score: int
    correct_count: int
    total_questions: int
    skipped_count: int = 0
    passing_score: int
    passed: bool
    already_passed: bool
    unlocked_world: bool
    xp_gained: int
    difficulty_results: dict[str, dict[str, int]] = {}
    skill_breakdown: list[WorldPlacementSkillBreakdownOut] = []
    weak_lessons: list[WorldPlacementWeakLessonOut] = []
    question_feedback: list[WorldPlacementQuestionFeedbackOut] = []
    skipped_lessons_note: str


class CurriculumStageLinkOut(BaseModel):
    """Shortcut link from a curriculum stage to a companion Tulumi practice module."""

    label: str
    route: str


class CurriculumStageOut(BaseModel):
    """One stage in Tulumi's 10-stage Beginner-to-Conversational-Independence blueprint."""

    stage_number: int
    title: str
    jp_subtitle: str
    goal: str
    progression_phase: str
    prerequisite_stages: list[int] = []
    chapter_numbers: list[int] = []
    completed_lessons: int = 0
    total_lessons: int = 0
    progress_pct: int = 0
    status: Literal["completed", "current", "upcoming"] = "upcoming"
    milestone_statement: str = ""
    milestone_unlocked: bool = False
    linked_missions: list[str] = []
    practice_routes: list[CurriculumStageLinkOut] = []
    accent: str = "blue"


class WorldExamQuestionOut(BaseModel):
    id: str
    question_type: str
    difficulty: Literal["easy", "medium", "hard"]
    skill: str
    prompt: str
    passage: str | None = None
    options: list[str] = []
    tiles: list[str] = []
    audio_text: str | None = None
    chapter_number: int
    lesson_slug: str
    lesson_title: str
    is_cumulative: bool = False


class WorldExamReadinessOut(BaseModel):
    lessons_completed: int
    lessons_total: int
    lessons_pct: int
    checkpoints_passed: int
    checkpoints_total: int
    all_requirements_met: bool


class WorldExamResponse(BaseModel):
    world_number: int
    world_title: str
    world_jp_subtitle: str
    passing_score: int
    island_floor_score: int
    xp_reward: int
    attempt_number: int
    already_passed: bool
    best_score: int | None = None
    difficulty_breakdown: dict[str, int] = {}
    readiness: WorldExamReadinessOut
    questions: list[WorldExamQuestionOut]


class WorldExamSubmitRequest(BaseModel):
    answers: dict[str, str] = Field(default_factory=dict)
    attempt_seed: int | None = Field(default=None, ge=0)


class WorldExamIslandBreakdownOut(BaseModel):
    chapter_number: int
    correct: int
    total: int
    accuracy_pct: int
    meets_floor: bool
    is_cumulative: bool = False


class WorldExamFeedbackOut(BaseModel):
    id: str
    difficulty: str
    skill: str
    chapter_number: int
    is_cumulative: bool = False
    prompt: str
    submitted: str
    correct_answer: str
    is_correct: bool
    explanation: str
    lesson_slug: str
    lesson_title: str


class WorldExamResultResponse(BaseModel):
    world_number: int
    world_title: str
    score: int
    correct_count: int
    total_questions: int
    passing_score: int
    island_floor_score: int
    failed_islands: list[int] = []
    passed: bool
    already_passed: bool
    xp_gained: int
    difficulty_results: dict[str, dict[str, int]] = {}
    island_breakdown: list[WorldExamIslandBreakdownOut] = []
    weak_lessons: list[WorldPlacementWeakLessonOut] = []
    question_feedback: list[WorldExamFeedbackOut] = []
    summary_note: str


class LessonWarmupItemOut(BaseModel):
    id: str
    reason: str
    prompt: str
    options: list[str]
    correct_answer: str
    explanation: str
    question_type: str
    lesson_slug: str
    lesson_title: str
    chapter_number: int


class LessonWarmupResponse(BaseModel):
    lesson_slug: str
    items: list[LessonWarmupItemOut] = []


class GuidedPathResponse(BaseModel):
    """Full Guided Island Path organized across the 4 worlds and 10-stage blueprint."""

    current_chapter_number: int
    completed_chapters: int
    total_chapters: int
    stopped_before_phase_3: bool = True
    phase_3_stop_note: str
    mastery_counts: MasteryStateCountsOut | None = None
    worlds: list[WorldSummaryOut] = []
    stages: list[CurriculumStageOut] = []
    chapters: list[PathChapterOut]


class LessonSessionStateOut(BaseModel):
    """Persisted mid-lesson resume position and answered practice/assessment items."""

    current_step: int = 0
    total_steps: int = 1
    practice_answers: dict[int, str] = {}
    assessment_answers: dict[int, str] = {}
    awarded_practice_steps: list[int] = []


class SaveLessonSessionStateRequest(BaseModel):
    current_step: int = Field(default=0, ge=0)
    total_steps: int = Field(default=1, ge=1)
    practice_answers: dict[int, str] = Field(default_factory=dict)
    assessment_answers: dict[int, str] = Field(default_factory=dict)
    newly_awarded_practice_index: int | None = Field(default=None, ge=0)


class SaveLessonSessionStateResponse(BaseModel):
    session_state: LessonSessionStateOut
    xp_gained: int = 0
    total_xp: int
    level: int


class PathLessonDetailResponse(BaseModel):
    """Standalone payload for a single Guided Path lesson route (/path/lesson/:slug)."""

    chapter_number: int
    chapter_title: str
    chapter_jp_subtitle: str
    chapter_jlpt_band: str
    lesson: PathLessonOut
    prev_lesson_slug: str | None = None
    next_lesson_slug: str | None = None
    prerequisite_title: str | None = None
    session_state: LessonSessionStateOut | None = None


class CompleteLessonRequest(BaseModel):
    """Payload when completing a guided island lesson or chapter challenge."""

    score: int = Field(default=100, ge=0, le=100)
    question_types_passed: list[str] = Field(default_factory=list)
    missed_questions: list[dict[str, Any]] = Field(default_factory=list)


class CompleteLessonResponse(BaseModel):
    """Result after submitting a guided island lesson or chapter challenge."""

    lesson_slug: str
    chapter_number: int
    passed: bool = True
    score: int = 100
    passing_score: int = 75
    xp_gained: int
    total_xp: int
    level: int
    current_streak: int
    unlocked_achievements: list[str]
    mastery: LessonMasteryOut | None = None
