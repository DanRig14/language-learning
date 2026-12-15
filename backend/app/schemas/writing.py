"""Pydantic schemas for Tulumi Writing Studio."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

WritingLevel = Literal["beginner", "n5", "n4", "n3"]


class WritingVocabDrillItemOut(BaseModel):
    vocab_id: int
    word: str
    reading: str
    meaning: str
    jlpt_level: int


class SentenceConstructionItemOut(BaseModel):
    id: str
    kind: Literal["arrange", "fill_blank", "free_construct"]
    level: WritingLevel
    english: str
    tokens: list[str] = Field(default_factory=list)
    sentence_template: str | None = None
    options: list[str] = Field(default_factory=list)
    correct_japanese: str
    accepted_answers: list[str] = Field(default_factory=list)
    grammar_explanation: str


class GuidedVocabSuggestionOut(BaseModel):
    word: str
    reading: str
    meaning: str
    jlpt: int = 5


class GuidedWritingPromptOut(BaseModel):
    slug: str
    title: str
    jp_title: str
    level: WritingLevel
    instruction: str
    suggested_vocab: list[GuidedVocabSuggestionOut]
    grammar_patterns: list[str]
    natural_alternatives: list[str]


class JournalDailyPromptOut(BaseModel):
    slug: str
    title: str
    jp_prompt: str
    en_prompt: str
    level: str


class WritingStatsOut(BaseModel):
    handwriting_mastered: int = 0
    handwriting_attempts: int = 0
    spelling_accuracy_pct: int = 0
    spelling_attempts: int = 0
    sentence_accuracy_pct: int = 0
    sentence_attempts: int = 0
    journal_entries_count: int = 0
    recommended_stage: str = "Kana Handwriting"


class WritingOverviewResponse(BaseModel):
    vocab_drills: list[WritingVocabDrillItemOut]
    sentence_items: list[SentenceConstructionItemOut]
    guided_prompts: list[GuidedWritingPromptOut]
    journal_prompts: list[JournalDailyPromptOut]
    stats: WritingStatsOut


class HandwritingSubmitRequest(BaseModel):
    character: str = Field(..., min_length=1, max_length=8)
    script_type: Literal["hiragana", "katakana", "kanji"]
    mode: Literal["guided", "independent"] = "guided"
    stroke_count: int = Field(..., ge=1, le=30)
    correct_strokes: int = Field(..., ge=0, le=30)
    wrong_order_count: int = Field(default=0, ge=0, le=50)
    level: WritingLevel = "beginner"


class HandwritingSubmitResponse(BaseModel):
    character: str
    score_pct: int
    passed: bool
    feedback: str
    xp_awarded: int
    total_xp: int
    current_streak: int


class VocabSpellingSubmitRequest(BaseModel):
    vocab_id: int
    mode: Literal["audio_dictation", "meaning_to_jp"] = "audio_dictation"
    user_input: str = Field(..., min_length=1, max_length=128)


class VocabSpellingSubmitResponse(BaseModel):
    correct: bool
    expected_word: str
    expected_reading: str
    feedback: str
    reinforced_in_srs: bool
    xp_awarded: int
    total_xp: int


class SentenceCheckRequest(BaseModel):
    item_id: str = Field(..., min_length=1, max_length=64)
    user_answer: str = Field(..., min_length=1, max_length=255)


class SentenceCheckResponse(BaseModel):
    correct: bool
    expected_japanese: str
    grammar_explanation: str
    xp_awarded: int
    total_xp: int


class WritingCorrectionMistakeOut(BaseModel):
    issue: str
    explanation: str


class GuidedWritingEvaluateRequest(BaseModel):
    prompt_slug: str | None = None
    level: WritingLevel = "n5"
    text_japanese: str = Field(..., min_length=1, max_length=1500)


class GuidedWritingEvaluateResponse(BaseModel):
    original_sentence: str
    corrected_sentence: str
    has_corrections: bool
    mistakes: list[WritingCorrectionMistakeOut]
    natural_alternatives: list[str]
    vocab_suggestions: list[GuidedVocabSuggestionOut]
    encouragement: str
    xp_awarded: int
    total_xp: int


class JournalEntryCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=160)
    prompt_slug: str | None = None
    level: WritingLevel = "n5"
    content_japanese: str = Field(..., min_length=1, max_length=2000)


class JournalEntryOut(BaseModel):
    id: str
    title: str
    prompt_slug: str | None = None
    level: str
    content_japanese: str
    corrected_japanese: str | None = None
    feedback_json: dict = Field(default_factory=dict)
    character_count: int
    created_at: datetime
    updated_at: datetime
