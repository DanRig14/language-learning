"""Pydantic schemas for Vocabulary, Kanji/Radicals, and SM-2 SRS reviews."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class CategorySummary(BaseModel):
    """Summary counts for a vocabulary or kanji section."""

    category: str
    title: str
    description: str
    total: int
    learned: int
    due: int


class VocabItemWithProgress(BaseModel):
    """A single vocabulary item with user SRS status."""

    id: int
    word: str
    reading: str
    meaning: str
    part_of_speech: str
    category: str
    jlpt_level: int
    frequency_rank: int
    source_name: str = "openjlpt"
    source_id: str | None = None
    jmdict_id: int | None = None
    examples: list[dict] = Field(default_factory=list)
    srs_state: str = "new"
    repetitions: int = 0
    is_due: bool = False


class VocabOverviewResponse(BaseModel):
    """Summary of all vocab categories, JLPT levels, and overall counts."""

    total: int
    learned: int
    due: int
    categories: list[CategorySummary]
    jlpt_levels: list[CategorySummary]


class VocabSessionRequest(BaseModel):
    """Request to start a Vocab Learn or Test session."""

    category: str | None = None
    jlpt_level: int | None = Field(default=None, ge=1, le=5)
    vocab_ids: list[int] | None = None
    limit: int | None = Field(default=None, ge=1, le=200)
    option_count: int = Field(default=4, ge=4, le=6)


class VocabQuizQuestion(BaseModel):
    """A vocabulary teaching & practice question."""

    vocab_id: int
    word: str
    reading: str
    meaning: str
    part_of_speech: str = "noun"
    jlpt_level: int = 5
    example_ja: str = ""
    example_en: str = ""
    direction: Literal["word_to_meaning", "meaning_to_word"]
    prompt: str
    correct_answer: str
    options: list[str]


class VocabSessionResponse(BaseModel):
    """Vocabulary Learn or Test session payload."""

    mode: Literal["learn", "test"]
    questions: list[VocabQuizQuestion]


class VocabReviewRequest(BaseModel):
    """Submitted answer for a vocabulary item."""

    vocab_id: int
    is_correct: bool
    rating: Literal["again", "hard", "good", "easy"] | None = None
    skill: Literal["recognition", "meaning", "reading", "listening", "recall", "application"] | None = None


class KanjiItemWithProgress(BaseModel):
    """A single radical or kanji item with user SRS status."""

    id: int
    item_type: str
    category: str
    jlpt_level: int
    character: str
    meaning: str
    onyomi: str
    kunyomi: str
    radicals: list[str]
    mnemonic: str
    stroke_count: int
    sort_order: int
    source_name: str = "openjlpt"
    source_id: str | None = None
    example_words: list[str] = Field(default_factory=list)
    srs_state: str = "new"
    repetitions: int = 0
    is_due: bool = False


class KanjiOverviewResponse(BaseModel):
    """Summary of radicals, beginner kanji levels, and JLPT N5–N1 levels."""

    total_radicals: int
    learned_radicals: int
    total_kanji: int
    learned_kanji: int
    due: int
    categories: list[CategorySummary]
    jlpt_levels: list[CategorySummary]


class KanjiSessionRequest(BaseModel):
    """Request to start a Kanji/Radical Learn or Test session."""

    category: str | None = None
    jlpt_level: int | None = Field(default=None, ge=0, le=5)
    item_type: Literal["radical", "kanji"] | None = None
    kanji_ids: list[int] | None = None
    limit: int | None = Field(default=None, ge=1, le=200)
    option_count: int = Field(default=4, ge=4, le=6)


class KanjiQuizQuestion(BaseModel):
    """A radical or kanji teaching & practice question."""

    kanji_id: int
    item_type: str
    character: str
    meaning: str
    onyomi: str
    kunyomi: str
    mnemonic: str
    radicals: list[str] = Field(default_factory=list)
    stroke_count: int = 1
    jlpt_level: int = 5
    example_words: list[str] = Field(default_factory=list)
    direction: Literal["char_to_meaning", "meaning_to_char"]
    prompt: str
    correct_answer: str
    options: list[str]


class KanjiSessionResponse(BaseModel):
    """Kanji/Radical Learn or Test session payload."""

    mode: Literal["learn", "test"]
    questions: list[KanjiQuizQuestion]


class KanjiReviewRequest(BaseModel):
    """Submitted answer for a radical or kanji item."""

    kanji_id: int
    is_correct: bool
    rating: Literal["again", "hard", "good", "easy"] | None = None


class SrsReviewResult(BaseModel):
    """Updated SM-2 SRS state returned after a review."""

    item_id: int
    state: str
    interval_days: int
    repetitions: int
    ease_factor: float
    due_at: datetime
