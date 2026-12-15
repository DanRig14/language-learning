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
