"""Pydantic schemas for Practice Arcade, per-skill Mastery, and Weekly Challenges."""

from typing import Literal

from pydantic import BaseModel, Field

ArcadeGameId = Literal[
    "kana_rush",
    "kana_typing",
    "vocab_match",
    "vocab_recall",
    "kanji_builder",
    "sentence_scramble",
    "listening_challenge",
    "memory_match",
    "mixed_practice",
]

DifficultyTier = Literal["beginner", "easy", "medium", "hard", "challenge"]
SkillType = Literal["recognition", "recall", "typing", "listening", "grammar"]
ArcadeQuestionFormat = Literal[
    "multiple_choice",
    "type_kana",
    "match_pairs",
    "sentence_order",
    "listen_choice",
    "listen_type",
    "memory_board",
]


class ArcadePairItem(BaseModel):
    left: str
    right: str
    item_type: str = "vocab"
    item_id: str = ""
    reading: str = ""


class ArcadeQuestion(BaseModel):
    id: str
    format: ArcadeQuestionFormat
    item_type: str
    item_id: str
    skill: SkillType
    prompt: str
    prompt_jp: str = ""
    reading_hint: str = ""
    audio_text: str = ""
    input_mode: Literal["hiragana", "katakana", "romaji"] = "hiragana"
    script_strict: bool = False
    options: list[str] = Field(default_factory=list)
    accepted_answers: list[str] = Field(default_factory=list)
    correct_answer: str = ""
    pairs: list[ArcadePairItem] = Field(default_factory=list)
    tiles: list[str] = Field(default_factory=list)
    explanation: str = ""
    context_sentence: str = ""
    context_translation: str = ""
    jlpt_level: int | None = None
    in_srs: bool = False


class ArcadeGameSummary(BaseModel):
    game_id: ArcadeGameId
    title: str
    subtitle: str
    learning_goal: str
    category: str
    supports_timed: bool = True
    unlocked_tier: int
    unlocked_difficulty: DifficultyTier
    games_played: int
    best_score: int
    best_accuracy: int
    best_streak: int
    best_speed_ms: int | None = None


class SkillMasterySummary(BaseModel):
    skill: SkillType
    label: str
    practiced_items: int
    mastered_items: int
    avg_mastery_pct: int


class WeeklyChallengeOut(BaseModel):
    code: str
    title: str
    description: str
    progress: int
    target: int
    completed: bool
    xp_reward: int


class ArcadeOverviewResponse(BaseModel):
    games: list[ArcadeGameSummary]
    weekly_challenges: list[WeeklyChallengeOut]
    skill_mastery: list[SkillMasterySummary]
    total_mastered_items: int
    total_practiced_items: int
    arcade_xp_today: int
    arcade_xp_daily_cap: int


class ArcadeSessionRequest(BaseModel):
    game_id: ArcadeGameId
    difficulty: DifficultyTier = "beginner"
    script: Literal["hiragana", "katakana", "both"] = "hiragana"
    timed: bool = False
    question_count: int = Field(default=10, ge=4, le=20)
    jlpt_level: int | None = Field(default=None, ge=1, le=5)


class ArcadeSessionResponse(BaseModel):
    game_id: ArcadeGameId
    title: str
    difficulty: DifficultyTier
    timed: bool
    time_limit_seconds: int | None = None
    questions: list[ArcadeQuestion]


class ArcadeAnswerRecord(BaseModel):
    item_type: str
    item_id: str
    skill: SkillType
    is_correct: bool
    user_answer: str = ""
    expected_answer: str = ""
    prompt: str = ""
    japanese: str = ""
    reading: str = ""
    explanation: str = ""
    jlpt_level: int | None = None
    response_ms: int | None = Field(default=None, ge=0, le=120000)


class ArcadeSubmitRequest(BaseModel):
    game_id: ArcadeGameId
    difficulty: DifficultyTier = "beginner"
    timed: bool = False
    score: int = Field(default=0, ge=0)
    best_streak: int = Field(default=0, ge=0)
    answers: list[ArcadeAnswerRecord] = Field(default_factory=list)


class ArcadeSubmitResponse(BaseModel):
    game_id: ArcadeGameId
    difficulty: DifficultyTier
    total_questions: int
    correct_count: int
    accuracy_pct: int
    score: int
    best_streak: int
    avg_response_ms: int | None = None
    xp_awarded: int
    xp_note: str
    new_personal_best: bool
    unlocked_new_difficulty: DifficultyTier | None = None
    unlocked_tier: int
    srs_due_updated: int
    mistakes_logged: int
    weekly_challenges_completed: list[str]
    total_xp: int
    level: int


class SaveToSrsRequest(BaseModel):
    item_type: Literal["vocab", "kanji", "kana"]
    item_id: int


class SaveToSrsResponse(BaseModel):
    item_type: str
    item_id: int
    already_in_srs: bool
    message: str
