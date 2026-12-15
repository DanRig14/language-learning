"""Pydantic schemas for the Japanese Listening Practice system."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ListeningLevelId = Literal["beginner", "n5", "n4", "n3", "n2", "n1"]
ListeningExerciseType = Literal[
    "listen_identify",
    "listen_choose_jp",
    "listen_type",
    "sentence_comprehension",
    "conversation_comprehension",
    "blind_listening",
    "shadowing",
    "dictation",
]


class ListeningVocabItemOut(BaseModel):
    word: str
    reading: str
    meaning: str
    pos: str = "word"
    jlpt: int = 5
    saved_to_srs: bool = False


class ListeningGrammarNoteOut(BaseModel):
    pattern: str
    explanation: str


class ListeningDialogueLineOut(BaseModel):
    speaker: str
    voice_pitch: float = 1.0
    japanese: str
    reading: str
    english: str
    segments: list[str] = Field(default_factory=list)


class ListeningExerciseOut(BaseModel):
    id: str
    type: ListeningExerciseType
    stage: Literal["practice", "assessment"] = "practice"
    prompt: str
    audio_text: str
    reading: str
    english: str
    options: list[str] = Field(default_factory=list)
    correct_answer: str | None = None
    expected_japanese: str | None = None
    accepted_answers: list[str] = Field(default_factory=list)
    segments: list[str] = Field(default_factory=list)
    dialogue_indices: list[int] = Field(default_factory=list)
    explanation: str = ""
    item_key: str | None = None
    item_type: str = "sentence"


class ListeningLessonSummaryOut(BaseModel):
    slug: str
    level: ListeningLevelId
    order_index: int
    title: str
    jp_title: str
    summary: str
    estimated_minutes: int
    passing_score: int = 75
    xp_reward: int
    exercise_count: int
    completed: bool = False
    best_score: int = 0
    attempts: int = 0
    locked: bool = False
    recommended: bool = False


class ListeningLevelSummaryOut(BaseModel):
    id: ListeningLevelId
    label: str
    jp_label: str
    subtitle: str
    unlocked: bool
    recommended: bool
    completed_lessons: int
    total_lessons: int
    average_accuracy_pct: int | None = None


class ListeningWeakAreaOut(BaseModel):
    exercise_type: str
    label: str
    accuracy_pct: int
    attempts: int


class ListeningStatsOut(BaseModel):
    total_sessions: int = 0
    total_questions: int = 0
    overall_accuracy_pct: int = 0
    total_listening_seconds: int = 0
    words_recognized_by_audio: int = 0
    sentence_comprehension_pct: int = 0
    completed_lessons_count: int = 0
    total_lessons_count: int = 0
    weak_areas: list[ListeningWeakAreaOut] = Field(default_factory=list)


class ListeningExerciseTypeMetaOut(BaseModel):
    id: ListeningExerciseType
    label: str
    jp_label: str
    description: str


class ListeningOverviewResponse(BaseModel):
    recommended_level: ListeningLevelId
    levels: list[ListeningLevelSummaryOut]
    lessons: list[ListeningLessonSummaryOut]
    exercise_types: list[ListeningExerciseTypeMetaOut]
    stats: ListeningStatsOut


class ListeningLessonProgressOut(BaseModel):
    completed: bool = False
    best_score: int = 0
    attempts: int = 0
    listening_seconds: int = 0
    completed_at: datetime | None = None


class ListeningLessonDetailResponse(BaseModel):
    slug: str
    level: ListeningLevelId
    order_index: int
    title: str
    jp_title: str
    summary: str
    estimated_minutes: int
    passing_score: int = 75
    xp_reward: int
    intro: str
    grammar_focus: list[ListeningGrammarNoteOut]
    key_vocab: list[ListeningVocabItemOut]
    dialogue: list[ListeningDialogueLineOut]
    exercises: list[ListeningExerciseOut]
    related_grammar_slug: str | None = None
    progress: ListeningLessonProgressOut


class ListeningAnswerInput(BaseModel):
    exercise_id: str
    exercise_type: ListeningExerciseType
    is_correct: bool
    user_answer: str = ""
    expected_answer: str = ""
    audio_text: str = ""
    reading: str = ""
    explanation: str = ""
    item_key: str | None = None
    item_type: str = "sentence"


class ListeningLessonSubmitRequest(BaseModel):
    answers: list[ListeningAnswerInput] = Field(default_factory=list)
    listening_seconds: int = Field(default=60, ge=0, le=7200)


class ListeningLessonSubmitResponse(BaseModel):
    slug: str
    total_questions: int
    correct_count: int
    accuracy_pct: int
    passed: bool
    passing_score: int = 75
    first_completion: bool
    best_score: int
    xp_awarded: int
    total_xp: int
    level: int
    current_streak: int
    mistakes_logged: int


class QuickPracticeRequest(BaseModel):
    exercise_type: ListeningExerciseType
    level: ListeningLevelId = "beginner"
    count: int = Field(default=6, ge=3, le=12)


class QuickPracticeResponse(BaseModel):
    exercise_type: ListeningExerciseType
    exercise_label: str
    level: ListeningLevelId
    questions: list[ListeningExerciseOut]


class QuickPracticeSubmitRequest(BaseModel):
    exercise_type: ListeningExerciseType
    level: ListeningLevelId = "beginner"
    answers: list[ListeningAnswerInput] = Field(default_factory=list)
    listening_seconds: int = Field(default=30, ge=0, le=3600)


class QuickPracticeSubmitResponse(BaseModel):
    exercise_type: ListeningExerciseType
    level: ListeningLevelId
    total_questions: int
    correct_count: int
    accuracy_pct: int
    xp_awarded: int
    total_xp: int
    current_streak: int
    mistakes_logged: int


class ListeningSaveVocabRequest(BaseModel):
    word: str = Field(..., min_length=1, max_length=120)
    reading: str = Field(default="", max_length=120)
    meaning: str = Field(default="", max_length=255)
    jlpt_level: int = Field(default=5, ge=1, le=5)


class ListeningSaveVocabResponse(BaseModel):
    saved: bool
    already_existed: bool
    vocab_id: str | None = None
    message: str
