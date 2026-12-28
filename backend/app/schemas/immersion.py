"""Pydantic schemas for Tulumi Japanese Immersion World."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ImmersionMode = Literal["guided", "immersion", "challenge"]
InputMethod = Literal["choice", "text", "speech"]
EvaluationVerdict = Literal[
    "correct_natural",
    "correct_slightly_unnatural",
    "understandable_grammar_error",
    "contextually_inappropriate",
    "incorrect_unclear",
]


class ImmersionCategoryOut(BaseModel):
    key: str
    title: str
    jp_title: str
    description: str
    scenario_count: int
    completed_count: int


class ImmersionObjectiveOut(BaseModel):
    id: str
    title: str
    description: str
    completed: bool = False


class ImmersionVocabItemOut(BaseModel):
    word: str
    reading: str
    meaning: str
    example_sentence: str | None = None
    saved_to_srs: bool = False


class ImmersionScenarioCardOut(BaseModel):
    id: str
    slug: str
    title: str
    jp_title: str
    category: str
    location_tag: str
    setting_description: str
    jlpt_level: int
    jlpt_code: str
    difficulty_label: str
    estimated_minutes: int
    politeness_register: str
    character_name: str
    character_jp_name: str
    character_role: str
    required_vocab: list[str]
    grammar_targets: list[str]
    objectives_count: int
    stages_count: int
    attempts_count: int = 0
    best_score: int = 0
    is_completed: bool = False
    is_mastered: bool = False


class ImmersionOverviewStatsOut(BaseModel):
    total_scenarios: int
    scenarios_completed: int
    scenarios_mastered: int
    total_objectives_completed: int
    vocab_encountered_count: int
    vocab_saved_to_srs_count: int
    average_accuracy_pct: int
    total_attempts: int


class ImmersionOverviewResponse(BaseModel):
    stats: ImmersionOverviewStatsOut
    categories: list[ImmersionCategoryOut]
    scenarios: list[ImmersionScenarioCardOut]


class ImmersionStageOptionOut(BaseModel):
    jp: str
    reading: str
    en: str


class ImmersionStageOut(BaseModel):
    index: int
    key: str
    objective_id: str
    title: str
    npc_jp: str
    npc_reading: str
    npc_romaji: str
    npc_en: str
    hint: str
    grammar_tip: str
    options: list[ImmersionStageOptionOut]
    vocab: list[ImmersionVocabItemOut]


class ImmersionTurnLogOut(BaseModel):
    id: str
    stage_index: int
    stage_key: str
    npc_japanese: str
    learner_response: str
    input_method: str
    evaluation_verdict: str
    score: int
    passed_stage: bool
    corrected_japanese: str | None = None
    more_natural_alternative: str | None = None
    feedback: str
    grammar_note: str | None = None
    politeness_note: str | None = None
    npc_reaction_japanese: str
    npc_reaction_english: str
    created_at: datetime


class ImmersionSummaryReportOut(BaseModel):
    objectives_completed: int
    objectives_total: int
    accuracy_pct: int
    naturalness_score: int
    politeness_score: int
    listening_replays: int
    xp_awarded: int
    vocab_encountered: list[str]
    grammar_practiced: list[str]
    example_corrections: list[dict]
    recommendations: list[str]
    previous_best_score: int | None = None
    improved_over_previous: bool = False


class ImmersionAttemptDetailResponse(BaseModel):
    id: str
    scenario_slug: str
    scenario_title: str
    scenario_jp_title: str
    category: str
    location_tag: str
    setting_description: str
    background_context: str
    jlpt_level: int
    jlpt_code: str
    politeness_register: str
    character_name: str
    character_jp_name: str
    character_role: str
    character_personality: str
    character_gender: str
    mode: ImmersionMode
    status: str
    current_stage_index: int
    total_stages: int
    objectives: list[ImmersionObjectiveOut]
    current_stage: ImmersionStageOut | None = None
    turns: list[ImmersionTurnLogOut]
    context_memory: dict
    accuracy_pct: int
    naturalness_score: int
    politeness_score: int
    listening_replays: int
    xp_awarded: int
    summary_report: ImmersionSummaryReportOut | None = None
    previous_attempts: list[dict] = Field(default_factory=list)


class ImmersionStartRequest(BaseModel):
    mode: ImmersionMode = "guided"
    practice_stage_index: int | None = Field(default=None, ge=0, le=20)


class ImmersionModeUpdateRequest(BaseModel):
    mode: ImmersionMode


class ImmersionRespondRequest(BaseModel):
    response_text: str = Field(..., min_length=1, max_length=500)
    input_method: InputMethod = "text"
    listening_replays_delta: int = Field(default=0, ge=0, le=50)


class ImmersionRespondResponse(BaseModel):
    turn: ImmersionTurnLogOut
    attempt: ImmersionAttemptDetailResponse


class ImmersionVocabSaveRequest(BaseModel):
    scenario_slug: str | None = None
    word: str = Field(..., min_length=1, max_length=120)
    reading: str = Field(default="", max_length=160)
    meaning: str = Field(default="", max_length=300)


class ImmersionVocabSaveResponse(BaseModel):
    word: str
    reading: str
    meaning: str
    example_sentence: str | None = None
    saved_to_srs: bool
    already_existed_in_srs: bool
    vocab_item_id: int | None = None


class TravelSouvenirOut(BaseModel):
    scenario_slug: str
    title: str
    jp_title: str
    location_tag: str
    stamp_icon: str
    mission_type: str
    unlocked: bool
    mastered: bool
    best_score: int
    last_played_at: str | None = None


class TravelPhraseOut(BaseModel):
    scenario_slug: str
    location_tag: str
    japanese: str
    meaning: str
    stage_title: str


class TravelCharacterOut(BaseModel):
    character_name: str
    character_jp_name: str
    character_role: str
    character_personality: str
    location_tag: str
    scenario_slug: str
    relationship: str  # new | met | trusted
    missions_completed: int
    missions_total: int


class TravelVocabDiscoveredOut(BaseModel):
    word: str
    reading: str
    meaning: str
    saved_to_srs: bool
    encounter_count: int


class TravelJournalResponse(BaseModel):
    locations_visited_count: int
    total_locations: int
    souvenirs_unlocked_count: int
    souvenirs: list[TravelSouvenirOut]
    phrases_learned: list[TravelPhraseOut]
    vocab_discovered: list[TravelVocabDiscoveredOut]
    characters: list[TravelCharacterOut]
