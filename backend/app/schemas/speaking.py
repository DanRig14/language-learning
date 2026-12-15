"""Pydantic schemas for Tulumi Speaking Studio."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

SpeakingMode = Literal[
    "pronunciation",
    "conversation",
    "roleplay",
    "picture",
    "qa",
    "shadowing",
]
SpeakingLevel = Literal["beginner", "n5", "n4", "n3"]


class SpeakingVocabRefOut(BaseModel):
    word: str
    reading: str
    meaning: str
    jlpt: int = 5
    saved_to_srs: bool = False


class PronunciationItemOut(BaseModel):
    id: str
    level: SpeakingLevel
    japanese: str
    reading: str
    english: str
    focus: str
    expected_particles: list[str] = Field(default_factory=list)
    from_studied_vocab: bool = False


class ConversationScenarioOut(BaseModel):
    slug: str
    title: str
    jp_title: str
    level: SpeakingLevel
    register: str
    description: str
    opening_japanese: str
    opening_reading: str
    opening_english: str
    key_vocab: list[SpeakingVocabRefOut] = Field(default_factory=list)
    total_turns: int
    completed: bool = False
    best_score: int = 0


class RoleplayCharacterOut(BaseModel):
    id: str
    name: str
    jp_name: str
    role: str
    register: str
    level: SpeakingLevel
    avatar_emoji: str
    description: str
    opening_japanese: str
    opening_reading: str
    opening_english: str
    total_turns: int
    completed: bool = False
    best_score: int = 0


class PicturePromptOut(BaseModel):
    slug: str
    scene_id: str
    title: str
    jp_title: str
    level: SpeakingLevel
    prompt: str
    target_vocab: list[str]
    grammar_hint: str
    model_japanese: str
    model_reading: str
    model_english: str
    completed: bool = False
    best_score: int = 0


class QaPromptOut(BaseModel):
    id: str
    level: SpeakingLevel
    question_japanese: str
    question_reading: str
    question_english: str
    expected_keywords: list[str]
    sample_answer_japanese: str
    sample_answer_english: str


class ShadowingDrillOut(BaseModel):
    id: str
    level: SpeakingLevel
    japanese: str
    reading: str
    english: str
    segments: list[str]
    tip: str


class SpeakingStatsOut(BaseModel):
    total_sessions: int = 0
    total_speaking_seconds: int = 0
    avg_match_score: int = 0
    completed_scenarios: int = 0
    spoken_items_mastered: int = 0


class SpeakingOverviewResponse(BaseModel):
    pronunciation_items: list[PronunciationItemOut]
    conversation_scenarios: list[ConversationScenarioOut]
    roleplay_characters: list[RoleplayCharacterOut]
    picture_prompts: list[PicturePromptOut]
    qa_prompts: list[QaPromptOut]
    shadowing_drills: list[ShadowingDrillOut]
    stats: SpeakingStatsOut


class SpeakingFeedbackOut(BaseModel):
    grammar: str
    vocabulary: str
    word_choice: str
    sentence_structure: str
    pronunciation: str
    fluency: str
    limitation_note: str


class SpeakingEvaluateRequest(BaseModel):
    mode: SpeakingMode
    item_id: str = Field(..., min_length=1, max_length=80)
    level: SpeakingLevel = "beginner"
    recognized_text: str = Field(..., min_length=1, max_length=500)
    target_japanese: str = Field(default="", max_length=500)
    target_reading: str = Field(default="", max_length=500)
    expected_keywords: list[str] = Field(default_factory=list)
    expected_particles: list[str] = Field(default_factory=list)
    expected_register: Literal["casual", "polite", "keigo"] = "polite"
    speaking_seconds: int = Field(default=5, ge=0, le=600)


class SpeakingEvaluateResponse(BaseModel):
    match_score: int
    passed: bool
    recognized_text: str
    matched_keywords: list[str] = Field(default_factory=list)
    missed_keywords: list[str] = Field(default_factory=list)
    feedback: SpeakingFeedbackOut
    xp_awarded: int
    total_xp: int
    current_streak: int


class ConversationTurnRequest(BaseModel):
    mode: Literal["conversation", "roleplay"] = "conversation"
    slug_or_character_id: str = Field(..., min_length=1, max_length=80)
    turn_index: int = Field(default=0, ge=0, le=20)
    user_transcript: str = Field(..., min_length=1, max_length=500)
    speaking_seconds: int = Field(default=6, ge=0, le=300)


class ConversationTurnResponse(BaseModel):
    reply_japanese: str
    reply_reading: str
    reply_english: str
    hint: str | None = None
    is_final_turn: bool
    turn_score: int
    feedback: SpeakingFeedbackOut
    suggested_vocab: list[SpeakingVocabRefOut] = Field(default_factory=list)
    xp_awarded: int
    total_xp: int
    current_streak: int
