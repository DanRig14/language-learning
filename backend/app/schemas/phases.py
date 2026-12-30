"""Pydantic schemas for Phase 3 (Advanced SRS), Phase 4 (Mistake Notebook), and Phase 5 (Personalized Learning)."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

SrsDomain = Literal["vocab", "kanji", "grammar", "kana", "reading"]
SrsMode = Literal["due", "overdue", "difficult", "missed", "forgotten", "mixed"]


class DomainSrsBreakdown(BaseModel):
    domain: SrsDomain
    label: str
    total_available: int
    total_cards: int
    learned_cards: int
    due_count: int
    difficult_count: int
    missed_count: int
    retention_rate_7d: float | None = None
    retention_rate_all: float | None = None


class JlptSrsBucket(BaseModel):
    jlpt_level: int
    vocab_total: int
    vocab_learned: int
    vocab_due: int
    kanji_total: int
    kanji_learned: int
    kanji_due: int
    grammar_total: int
    grammar_learned: int
    grammar_due: int


class DailyReviewStat(BaseModel):
    date: str
    total_reviews: int
    correct_reviews: int
    retention_pct: float | None = None


class AdvancedSrsOverviewResponse(BaseModel):
    overall_due: int
    overall_overdue: int = 0
    overall_difficult: int
    overall_missed: int
    overall_forgotten: int = 0
    overall_reinforcement: int = 0
    overall_retention_7d: float | None = None
    overall_retention_all: float | None = None
    next_review_recommendation: str = ""
    total_reviews_logged: int
    domains: list[DomainSrsBreakdown]
    jlpt_breakdown: list[JlptSrsBucket]
    available_categories: list[str]
    daily_history: list[DailyReviewStat]


class AdvancedSrsSessionRequest(BaseModel):
    mode: SrsMode = "due"
    domains: list[SrsDomain] = Field(default_factory=lambda: ["vocab", "kanji", "grammar"])
    jlpt_levels: list[int] = Field(default_factory=list)
    category: str | None = None
    limit: int = Field(default=25, ge=0, le=200)  # 0 = all matching/due


class AdvancedSrsQuestion(BaseModel):
    domain: SrsDomain
    item_id: str
    jlpt_level: int
    category: str
    card_state: str
    mastery_tier: str = "new"
    repetitions: int
    lapses: int
    ease_factor: float
    prompt: str
    display_primary: str
    display_secondary: str | None = None
    reading: str | None = None
    options: list[str]
    correct_answer: str
    explanation: str
    review_format: str = "jp_to_en"
    tags: list[str] = []


class AdvancedSrsSessionResponse(BaseModel):
    mode: SrsMode
    total_matching: int
    questions: list[AdvancedSrsQuestion]


class AdvancedSrsReviewRequest(BaseModel):
    domain: SrsDomain
    item_id: str
    is_correct: bool
    rating: Literal["again", "hard", "good", "easy"] | None = None
    user_answer: str = ""


class AdvancedSrsReviewResponse(BaseModel):
    domain: SrsDomain
    item_id: str
    state: str
    interval_days: int
    repetitions: int
    ease_factor: float
    lapses: int
    due_at: datetime
    xp_gained: int


class MistakeItemOut(BaseModel):
    id: str
    item_type: str
    item_key: str
    source_item_id: str
    prompt: str
    japanese: str
    reading: str
    expected_answer: str
    last_user_answer: str
    explanation: str
    jlpt_level: int | None = None
    category: str
    miss_count: int
    correct_streak: int
    status: str
    first_missed_at: datetime
    last_missed_at: datetime
    last_reviewed_at: datetime | None = None


class MistakeSummaryCounts(BaseModel):
    total: int
    needs_review: int
    improving: int
    mastered: int
    by_type: dict[str, int]


class MistakeNotebookResponse(BaseModel):
    summary: MistakeSummaryCounts
    items: list[MistakeItemOut]


class MistakeSessionRequest(BaseModel):
    item_types: list[str] = Field(default_factory=list)
    statuses: list[str] = Field(default_factory=lambda: ["needs_review", "improving"])
    limit: int = Field(default=25, ge=0, le=200)


class MistakeQuizQuestion(BaseModel):
    mistake_id: str
    item_type: str
    source_item_id: str
    prompt: str
    japanese: str
    reading: str
    options: list[str]
    correct_answer: str
    explanation: str
    miss_count: int
    correct_streak: int
    status: str


class MistakeSessionResponse(BaseModel):
    questions: list[MistakeQuizQuestion]


class MistakeReviewRequest(BaseModel):
    is_correct: bool
    user_answer: str = ""


class MistakeReviewResponse(BaseModel):
    mistake_id: str
    status: str
    correct_streak: int
    miss_count: int
    xp_gained: int


class PersonalizedRecommendation(BaseModel):
    id: str
    priority: int
    category: str  # srs | mistakes | path | grammar | reading | sentences | vocab | kanji
    title: str
    reason: str
    action_label: str
    target_route: str
    estimated_minutes: int
    badge: str = ""


class PersonalizedSentenceItem(BaseModel):
    id: str
    japanese: str
    reading: str
    english: str
    jlpt_level: int
    grammar_slug: str | None = None
    grammar_pattern: str | None = None
    readiness_pct: int
    matched_known_words: list[str] = []
    target_new_words: list[str] = []
    source_label: str = "Tulumi Adaptive Feed"


class LearnerKnowledgeSnapshot(BaseModel):
    kana_learned: int
    kana_total: int
    vocab_learned: int
    kanji_learned: int
    grammar_studied: int
    grammar_total: int
    srs_retention_pct: float | None = None
    overall_accuracy_pct: float
    due_srs_total: int
    active_mistakes_count: int
    estimated_jlpt_level: int


class MasteryTierCounts(BaseModel):
    new: int = 0
    learning: int = 0
    familiar: int = 0
    strong: int = 0
    mastered: int = 0
    total_tracked: int = 0


class DailyStudyPlanStep(BaseModel):
    step_number: int
    title: str
    subtitle: str
    category: str
    estimated_minutes: int
    target_route: str
    priority_tag: str = ""


class WeakTopicItem(BaseModel):
    topic: str
    category: str
    miss_count: int
    action_route: str
    action_label: str


class RecentlyLearnedItem(BaseModel):
    domain: str
    japanese: str
    reading: str
    meaning: str
    mastery_tier: str
    interval_days: int


class SkillHealthItem(BaseModel):
    skill: str
    label: str
    accuracy_pct: int | None = None
    attempts: int = 0
    mastery_status: Literal["new", "learning", "developing", "familiar", "mastered"] = "new"
    target_route: str = "/review"


class SmartPracticeQuestion(BaseModel):
    id: str
    domain: Literal["kana", "vocab", "kanji", "grammar"]
    item_id: str
    question_format: Literal["multiple_choice", "kana_recognition", "listening", "vocab_recall"]
    prompt: str
    japanese: str
    reading: str = ""
    audio_text: str = ""
    options: list[str]
    correct_answer: str
    explanation: str
    priority_reason: str
    priority_score: int = 0
    mastery_status: Literal["new", "learning", "developing", "familiar", "mastered"] = "learning"
    jlpt_level: int | None = None


class SmartPracticeRequest(BaseModel):
    preset: Literal[
        "quick_5",
        "balanced_10",
        "focused_15",
        "weakest_skills",
        "mixed_review",
        "listening",
    ] = "quick_5"


class SmartPracticeResponse(BaseModel):
    preset: str
    title: str
    purpose: str
    estimated_minutes: int
    questions: list[SmartPracticeQuestion]


class SmartPracticeAnswerRequest(BaseModel):
    domain: Literal["kana", "vocab", "kanji", "grammar"]
    item_id: str
    question_format: str = "multiple_choice"
    prompt: str = ""
    japanese: str = ""
    reading: str = ""
    expected_answer: str
    user_answer: str
    explanation: str = ""
    response_ms: int | None = None


class SmartPracticeAnswerResponse(BaseModel):
    is_correct: bool
    correct_answer: str
    explanation: str
    comparison_tip: str
    updated_mastery_status: Literal["new", "learning", "developing", "familiar", "mastered"]
    xp_gained: int
    should_retry: bool


class PersonalizedLearningResponse(BaseModel):
    snapshot: LearnerKnowledgeSnapshot
    recommendations: list[PersonalizedRecommendation]
    adaptive_sentences: list[PersonalizedSentenceItem]
    mastery_breakdown: MasteryTierCounts = Field(default_factory=MasteryTierCounts)
    daily_plan: list[DailyStudyPlanStep] = Field(default_factory=list)
    weakest_topics: list[WeakTopicItem] = Field(default_factory=list)
    recently_learned: list[RecentlyLearnedItem] = Field(default_factory=list)
    skill_health: list[SkillHealthItem] = Field(default_factory=list)
    strongest_skill: SkillHealthItem | None = None
    weakest_skill: SkillHealthItem | None = None
    recommended_reason: str = ""
    recent_improvements_count: int = 0
