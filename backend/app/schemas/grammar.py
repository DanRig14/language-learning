"""Pydantic schemas for the unified Grammar Knowledge Base and Resources Used page."""

from pydantic import BaseModel


class GrammarSourceOut(BaseModel):
    """Reference resource listed on the dedicated Resources Used page."""

    slug: str
    name: str
    author_or_org: str
    source_type: str
    url_or_doc: str
    description: str


class GrammarExampleOut(BaseModel):
    """Natural Japanese example sentence for a grammar point."""

    id: int
    japanese: str
    reading: str
    english: str
    breakdown: list[dict]
    speech_register: str
    explanation: str


class GrammarQuestionOut(BaseModel):
    """Practice question for a grammar point."""

    id: int
    question_type: str
    prompt: str
    reading_hint: str | None = None
    choices: list[str]
    correct_answer: str
    explanation: str
    jlpt_level: int


class GrammarComparisonSummaryOut(BaseModel):
    """Side-by-side comparison between related grammar patterns."""

    slug: str
    title: str
    primary_slug: str
    primary_pattern: str
    compared_slug: str
    compared_pattern: str
    difference_summary: str
    usage_contrast: list[dict]


class GrammarPointSummaryOut(BaseModel):
    """Summary card for browsing/searching the grammar knowledge base."""

    slug: str
    pattern: str
    meaning: str
    jlpt_level: int
    is_jlpt_estimated: bool
    category: str
    difficulty: int
    example_count: int
    mastery_level: int = 0
    times_studied: int = 0
    verification_status: str = "verified"


class GrammarPointDetailOut(BaseModel):
    """Full unified grammar explanation without per-card textbook badges."""

    slug: str
    pattern: str
    meaning: str
    jlpt_level: int
    is_jlpt_estimated: bool
    category: str
    difficulty: int
    formation_rules: list[str]
    explanation: str
    when_to_use: str
    when_not_to_use: str
    nuances_and_exceptions: str
    common_mistakes: list[dict]
    related_slugs: list[str]
    examples: list[GrammarExampleOut]
    questions: list[GrammarQuestionOut]
    comparisons: list[GrammarComparisonSummaryOut]
    mastery_level: int = 0
    times_studied: int = 0
    verification_status: str = "verified"


class GrammarStudyResponse(BaseModel):
    """Result after marking a grammar point as studied/practiced."""

    slug: str
    mastery_level: int
    times_studied: int
    xp_gained: int
    total_xp: int
    level: int
