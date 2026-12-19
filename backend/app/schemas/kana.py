"""Pydantic schemas for Kana decks, learning/test sessions, and SRS reviews."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

KanaScript = Literal["hiragana", "katakana"]
QuizDirection = Literal["char_to_romaji", "romaji_to_char"]


class KanaCharacterWithProgress(BaseModel):
    """A single kana character along with the user's SRS progress."""

    id: int
    script: KanaScript
    character: str
    romaji: str
    batch_number: int
    sort_order: int
    srs_state: str = "new"
    repetitions: int = 0
    interval_days: int = 0
    due_at: datetime | None = None
    is_due: bool = False


class KanaDeckSummary(BaseModel):
    """Summary counts for a script deck."""

    script: KanaScript
    total: int
    learned: int
    due: int


class KanaDeckResponse(BaseModel):
    """Full deck response containing summary and all 46 characters."""

    summary: KanaDeckSummary
    characters: list[KanaCharacterWithProgress]


class KanaSessionRequest(BaseModel):
    """Request to build a Learn or Test session."""

    script: KanaScript
    kana_ids: list[int] | None = None
    batch_number: int | None = Field(default=None, ge=1, le=10)
    option_count: int = Field(default=4, ge=4, le=6)


class KanaQuizQuestion(BaseModel):
    """A single multiple-choice question for Learn or Test."""

    kana_id: int
    character: str
    romaji: str
    direction: QuizDirection
    prompt: str
    correct_answer: str
    options: list[str]


class KanaSessionResponse(BaseModel):
    """Session payload with ordered/randomized questions."""

    script: KanaScript
    mode: Literal["learn", "test"]
    questions: list[KanaQuizQuestion]


class KanaReviewRequest(BaseModel):
    """Submitted answer for a kana character in Learn mode."""

    kana_id: int
    is_correct: bool
    rating: Literal["again", "hard", "good", "easy"] | None = None


class KanaReviewResponse(BaseModel):
    """Updated SM-2 SRS state returned after recording a review."""

    kana_id: int
    state: str
    interval_days: int
    repetitions: int
    ease_factor: float
    due_at: datetime


# ---------------------------------------------------------------------------
# Structured Kana Course (Teach -> Practice -> Test >=85% -> 2-3 Vocab)
# ---------------------------------------------------------------------------

KanaExerciseKind = Literal[
    "kana_to_sound",
    "audio_to_kana",
    "sound_to_kana",
    "lookalike_pick",
    "recall_type",
    "vocab_read",
]
KanaLessonStatus = Literal["locked", "current", "completed"]


class KanaPreferenceOut(BaseModel):
    """Persisted kana display preferences."""

    show_kana_romaji: bool


class KanaPreferenceUpdate(BaseModel):
    """Update persisted kana display preferences."""

    show_kana_romaji: bool


class KanaCourseCharacterOut(BaseModel):
    """A single kana character taught in a structured lesson, with user mastery."""

    kana: str
    romaji: str
    sound_tip: str
    mnemonic: str
    lookalikes: list[str]
    attempts: int = 0
    correct: int = 0
    accuracy_pct: int = 0
    is_mastered: bool = False


class KanaCourseVocabOut(BaseModel):
    """A simple Japanese vocabulary word using only already-taught kana."""

    word: str
    romaji: str
    meaning: str
    breakdown: str


class KanaExerciseOut(BaseModel):
    """A single practice, assessment, or vocab exercise (never exposes correct_answer)."""

    id: str
    kind: KanaExerciseKind
    prompt: str
    prompt_without_romaji: str
    target_kana: str
    audio_text: str
    options: list[str]
    is_cumulative: bool = False
    is_vocab: bool = False


class KanaCourseLessonSummaryOut(BaseModel):
    """Summary row for one lesson in the 14-unit Hiragana or Katakana course."""

    lesson_number: int
    slug: str
    title: str
    subtitle: str
    is_vocab_unit: bool
    passing_score: int
    xp_reward: int
    status: KanaLessonStatus
    completed: bool
    best_score: int | None = None
    character_count: int
    vocab_count: int


class KanaCourseOverviewResponse(BaseModel):
    """Overview of the 14-unit structured Hiragana or Katakana course."""

    script: KanaScript
    show_kana_romaji: bool
    completed_lessons: int
    total_lessons: int
    mastered_characters: int
    total_characters: int
    lessons: list[KanaCourseLessonSummaryOut]


class KanaCharacterStepOut(BaseModel):
    """One alternating Teach -> Immediate Questions step for a single kana character."""

    character: KanaCourseCharacterOut
    questions: list[KanaExerciseOut]


class KanaCourseLessonDetailResponse(BaseModel):
    """Full payload for a structured Kana lesson (Review -> Teach/Q per kana -> 3 Vocab -> 1 Vocab Q -> 6Q Final Review)."""

    script: KanaScript
    lesson_number: int
    slug: str
    title: str
    subtitle: str
    is_vocab_unit: bool
    passing_score: int
    xp_reward: int
    status: KanaLessonStatus
    completed: bool
    best_score: int | None = None
    show_kana_romaji: bool
    vowel_review: list[KanaCourseCharacterOut] = []
    prev_review_questions: list[KanaExerciseOut] = []
    char_steps: list[KanaCharacterStepOut] = []
    characters: list[KanaCourseCharacterOut]
    group1_practice: list[KanaExerciseOut] = []
    group2_practice: list[KanaExerciseOut] = []
    practice_exercises: list[KanaExerciseOut]
    assessment_questions: list[KanaExerciseOut]
    vocab: list[KanaCourseVocabOut]
    vocab_exercises: list[KanaExerciseOut]
    next_lesson_slug: str | None = None


class KanaPracticeCheckRequest(BaseModel):
    """Check one practice or vocab exercise answer server-side."""

    exercise_id: str
    kind: KanaExerciseKind
    target_kana: str
    user_answer: str


class KanaPracticeCheckResponse(BaseModel):
    """Immediate feedback for one practice or vocab exercise."""

    is_correct: bool
    expected_answer: str
    target_kana: str
    romaji: str
    explanation: str


class KanaAssessmentAnswerIn(BaseModel):
    """One answer submitted as part of the lesson mastery assessment."""

    exercise_id: str
    kind: KanaExerciseKind
    target_kana: str
    user_answer: str


class KanaAssessmentSubmitRequest(BaseModel):
    """Full lesson assessment submission."""

    answers: list[KanaAssessmentAnswerIn]


class KanaAssessmentResultItem(BaseModel):
    """Per-question grading breakdown returned after assessment submission."""

    exercise_id: str
    target_kana: str
    user_answer: str
    expected_answer: str
    romaji: str
    is_correct: bool


class KanaWeakCharacterOut(BaseModel):
    """A missed character needing targeted review before retaking."""

    kana: str
    romaji: str
    sound_tip: str
    mnemonic: str


class KanaAssessmentSubmitResponse(BaseModel):
    """Assessment grading result, 85% gate outcome, and progression update."""

    score: int
    passing_score: int
    passed: bool
    correct_count: int
    total_count: int
    best_score: int | None = None
    unlocked_next_slug: str | None = None
    xp_gained: int = 0
    results: list[KanaAssessmentResultItem]
    weak_characters: list[KanaWeakCharacterOut]
