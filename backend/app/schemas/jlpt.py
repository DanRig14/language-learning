"""Pydantic schemas for Tulumi JLPT Preparation Center & Exam Simulator."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

JlptCategory = Literal["vocab", "kanji", "grammar", "reading", "listening"]
ExamType = Literal["section", "diagnostic", "timed_practice", "full_mock", "custom"]
PracticeMode = Literal["quick", "focused", "mixed", "weak_area", "daily_challenge"]
PracticeFilter = Literal["all", "unseen", "incorrect", "mastered"]


class JlptSectionSpecOut(BaseModel):
    key: str
    label: str
    minutes: int | None = None
    max_points: int | None = None
    min_pass: int | None = None
    categories: list[str] = Field(default_factory=list)


class JlptLevelCardOut(BaseModel):
    level: int
    code: str
    name: str
    jp_name: str
    difficulty_label: str
    description: str
    prerequisites: str
    estimated_vocab_scope: str
    estimated_kanji_scope: str
    total_minutes: int
    overall_pass_score: int
    max_score: int
    vocab_progress_pct: int
    kanji_progress_pct: int
    grammar_progress_pct: int
    reading_progress_pct: int
    listening_progress_pct: int
    overall_completion_pct: int
    readiness_status: str
    question_bank_count: int


class JlptRecommendationOut(BaseModel):
    title: str
    message: str
    action_label: str
    action_route: str
    category: str | None = None
    level: int


class JlptExamSummaryOut(BaseModel):
    id: str
    jlpt_level: int
    code: str
    exam_type: str
    status: str
    total_questions: int
    correct_count: int
    raw_accuracy_pct: int
    estimated_scaled_score: int | None = None
    passed_simulated: bool | None = None
    readiness_classification: str | None = None
    elapsed_seconds: int
    started_at: datetime
    submitted_at: datetime | None = None


class JlptOverviewResponse(BaseModel):
    target_level: int
    target_code: str
    study_streak: int
    daily_challenge_completed_today: bool
    daily_challenge_streak: int
    overall_readiness: str
    strongest_skill: str | None = None
    weakest_skill: str | None = None
    total_questions_answered: int
    overall_accuracy_pct: int
    total_question_bank_size: int
    levels: list[JlptLevelCardOut]
    recent_exams: list[JlptExamSummaryOut]
    recommendations: list[JlptRecommendationOut]


class JlptRoadmapStepOut(BaseModel):
    step: str
    title: str
    objective: str
    status: Literal["not_started", "started", "practiced", "mastered"]
    progress_pct: int
    tulumi_route: str
    practice_category: str


class JlptLevelDashboardResponse(BaseModel):
    card: JlptLevelCardOut
    test_sections: list[JlptSectionSpecOut]
    scoring_sections: list[JlptSectionSpecOut]
    roadmap: list[JlptRoadmapStepOut]
    category_counts: dict[str, int]
    category_accuracy: dict[str, int]
    recent_exams: list[JlptExamSummaryOut]
    recommendations: list[JlptRecommendationOut]


class UpdateTargetLevelRequest(BaseModel):
    target_level: int = Field(..., ge=1, le=5)


class JlptQuestionClientOut(BaseModel):
    """Question payload sent during active practice or exam (no correct_index in exam mode!)."""

    id: str
    question_code: str
    jlpt_level: int
    category: JlptCategory
    sub_type: str
    topic: str
    difficulty: int
    prompt: str
    passage_title: str | None = None
    passage: str | None = None
    passage_reading: str | None = None
    audio_text: str | None = None
    audio_reading: str | None = None
    options: list[str]
    estimated_seconds: int
    provenance: str
    # Exam-specific state
    section_key: str | None = None
    question_order: int | None = None
    selected_index: int | None = None
    flagged: bool = False
    audio_plays: int = 0
    max_audio_plays: int | None = None
    # Only populated AFTER exam submission (never during an in-progress exam!)
    correct_index: int | None = None
    is_correct: bool | None = None
    explanation: str | None = None
    related_vocab: list[str] = Field(default_factory=list)
    related_kanji: list[str] = Field(default_factory=list)
    related_grammar: str | None = None


class PracticeStartRequest(BaseModel):
    jlpt_level: int = Field(default=5, ge=1, le=5)
    mode: PracticeMode = "quick"
    categories: list[JlptCategory] = Field(default_factory=list)
    difficulty: int | None = Field(default=None, ge=1, le=3)
    filter_by: PracticeFilter = "all"
    count: int = Field(default=8, ge=3, le=20)


class PracticeStartResponse(BaseModel):
    mode: PracticeMode
    jlpt_level: int
    questions: list[JlptQuestionClientOut]


class PracticeAnswerRequest(BaseModel):
    question_id: str
    selected_option_text: str
    response_ms: int = Field(default=3000, ge=0, le=600000)
    is_daily_challenge: bool = False


class PracticeAnswerResponse(BaseModel):
    question_id: str
    is_correct: bool
    correct_option_text: str
    explanation: str
    related_vocab: list[str] = Field(default_factory=list)
    related_kanji: list[str] = Field(default_factory=list)
    related_grammar: str | None = None
    reinforced_srs_items: list[str] = Field(default_factory=list)
    xp_awarded: int
    total_xp: int


class JlptMistakeItemOut(BaseModel):
    question_id: str
    question_code: str
    jlpt_level: int
    category: str
    prompt: str
    correct_answer: str
    explanation: str
    attempts: int
    accuracy_pct: int


class ExamStartRequest(BaseModel):
    jlpt_level: int = Field(default=5, ge=1, le=5)
    exam_type: ExamType = "diagnostic"
    mode: Literal["exam", "practice"] = "exam"
    categories: list[JlptCategory] = Field(default_factory=list)
    question_count: int = Field(default=15, ge=5, le=45)
    time_limit_minutes: int | None = Field(default=None, ge=5, le=180)


class ExamResponseSaveRequest(BaseModel):
    question_id: str
    selected_index: int | None = Field(default=None, ge=0, le=5)
    flagged: bool | None = None
    response_ms: int | None = Field(default=None, ge=0, le=600000)
    audio_plays: int | None = Field(default=None, ge=0, le=20)
    elapsed_seconds: int | None = Field(default=None, ge=0, le=14400)


class ExamSubmitRequest(BaseModel):
    elapsed_seconds: int = Field(default=0, ge=0, le=14400)
    timed_out: bool = False


class ExamSectionResultOut(BaseModel):
    key: str
    label: str
    raw_correct: int
    raw_total: int
    accuracy_pct: int
    simulated_score: int
    max_points: int
    min_pass: int
    passed_minimum: bool


class JlptExamDetailResponse(BaseModel):
    id: str
    jlpt_level: int
    code: str
    exam_type: str
    mode: str
    status: str
    time_limit_seconds: int
    elapsed_seconds: int
    total_questions: int
    answered_count: int
    flagged_count: int
    sections_config: list[dict]
    questions: list[JlptQuestionClientOut]
    # Populated after submission
    correct_count: int | None = None
    raw_accuracy_pct: int | None = None
    estimated_scaled_score: int | None = None
    overall_pass_score: int
    passed_simulated: bool | None = None
    readiness_classification: str | None = None
    section_results: list[ExamSectionResultOut] = Field(default_factory=list)
    scoring_disclaimer: str
    xp_awarded: int = 0
    started_at: datetime
    submitted_at: datetime | None = None


class JlptAnalyticsResponse(BaseModel):
    target_level: int
    total_questions_answered: int
    overall_accuracy_pct: int
    trend_status: str
    skill_accuracy: dict[str, int]
    level_readiness: dict[str, str]
    exam_history: list[JlptExamSummaryOut]
    weak_topics: list[dict]
    mastered_topics: list[dict]
