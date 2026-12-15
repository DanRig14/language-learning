"""Pydantic schemas for the Japanese Reading Library, Reader, Lookup, Bookmarks, Quizzes & Stats."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class RubySegmentOut(BaseModel):
    surface: str
    reading: str | None = None


class ClickableTokenOut(BaseModel):
    surface: str
    reading: str | None = None
    dictionary_form: str | None = None
    vocab_id: int | None = None
    is_word: bool = True
    is_saved: bool = False


class ReaderSentenceOut(BaseModel):
    japanese: str
    audio_url: str | None = None


class ReaderParagraphOut(BaseModel):
    japanese: str
    reading_segments: list[RubySegmentOut] = []
    tokens: list[ClickableTokenOut] = []
    english: str | None = None
    romanization: str | None = None
    audio_url: str | None = None
    sentences: list[ReaderSentenceOut] = []


class ReaderPageOut(BaseModel):
    page_index: int
    paragraphs: list[ReaderParagraphOut] = []


class ReaderChapterOut(BaseModel):
    chapter_index: int
    title: str
    vocab_notes: list[str] = []
    grammar_notes: list[str] = []
    pages: list[ReaderPageOut] = []


class ReadingQuizQuestionOut(BaseModel):
    question_type: str
    question: str
    options: list[str] = []
    correct_answer: str
    explanation: str = ""


class ReadingProgressOut(BaseModel):
    current_chapter: int = 0
    current_page: int = 0
    pages_completed: int = 0
    total_pages: int = 1
    percent_completed: int = 0
    total_reading_seconds: int = 0
    completed: bool = False
    completed_at: datetime | None = None
    last_read_at: datetime | None = None


class ReadingBookmarkOut(BaseModel):
    id: str
    chapter_index: int
    page_index: int
    paragraph_index: int | None = None
    note: str = ""
    excerpt: str = ""
    created_at: datetime


class ReadingPreferencesOut(BaseModel):
    furigana_enabled: bool = True
    translation_mode: Literal["below", "side_by_side", "jp_only"] = "below"
    reader_mode: Literal["paginated", "scroll"] = "paginated"
    font_size: Literal["sm", "md", "lg", "xl"] = "md"
    show_romaji_in_lookup: bool = False


class ReadingPreferencesUpdate(BaseModel):
    furigana_enabled: bool | None = None
    translation_mode: Literal["below", "side_by_side", "jp_only"] | None = None
    reader_mode: Literal["paginated", "scroll"] | None = None
    font_size: Literal["sm", "md", "lg", "xl"] | None = None
    show_romaji_in_lookup: bool | None = None


class ReadingBookSummaryOut(BaseModel):
    id: int
    slug: str
    title: str
    english_title: str
    romaji_title: str
    author: str
    difficulty: str
    jlpt_level: int | None = None
    genre: str
    genres: list[str] = []
    description: str
    estimated_minutes: int
    word_count: int
    cover_theme: str
    cover_image_url: str | None = None
    source_name: str
    source_url: str
    license: str
    copyright_notice: str
    is_featured: bool
    is_external_only: bool
    external_url: str | None = None
    has_audio: bool
    has_furigana: bool
    has_translation: bool
    quiz_count: int = 0
    total_pages: int = 1
    progress: ReadingProgressOut | None = None
    recommendation_reason: str | None = None


class ReadingLibraryResponse(BaseModel):
    featured: list[ReadingBookSummaryOut]
    continue_reading: list[ReadingBookSummaryOut]
    recently_added: list[ReadingBookSummaryOut]
    recommended: list[ReadingBookSummaryOut]
    completed: list[ReadingBookSummaryOut]
    all_books: list[ReadingBookSummaryOut]
    user_target_jlpt: int


class ReadingQuizAttemptOut(BaseModel):
    id: str
    score: int
    passed: bool
    attempted_at: datetime


class ReadingBookDetailOut(BaseModel):
    book: ReadingBookSummaryOut
    audio_url: str | None = None
    chapters: list[ReaderChapterOut]
    quiz: list[ReadingQuizQuestionOut]
    bookmarks: list[ReadingBookmarkOut]
    quiz_attempts: list[ReadingQuizAttemptOut]
    preferences: ReadingPreferencesOut


class KanjiBreakdownOut(BaseModel):
    character: str
    meaning: str
    onyomi: str
    kunyomi: str
    stroke_count: int
    jlpt_level: int | None = None


class LookupMatchOut(BaseModel):
    vocab_id: int | None = None
    word: str
    reading: str
    romaji: str
    meaning: str
    part_of_speech: str
    jlpt_level: int | None = None
    source_name: str = "jmdict"
    example_sentence: str | None = None
    already_saved: bool = False


class WordLookupResponse(BaseModel):
    query: str
    dictionary_form: str | None = None
    romaji: str
    matches: list[LookupMatchOut]
    kanji_breakdown: list[KanjiBreakdownOut]
    context_sentence: str = ""
    show_romaji: bool = False


class SaveReadingVocabRequest(BaseModel):
    book_id: int
    vocab_id: int | None = None
    word: str
    reading: str = ""
    meaning: str = ""
    part_of_speech: str = "noun"
    context_sentence: str = ""


class SaveReadingVocabResponse(BaseModel):
    vocab_id: int
    word: str
    already_saved: bool
    message: str


class UpdateReadingProgressRequest(BaseModel):
    current_chapter: int = Field(default=0, ge=0)
    current_page: int = Field(default=0, ge=0)
    pages_completed: int | None = Field(default=None, ge=0)
    elapsed_seconds: int = Field(default=0, ge=0, le=3600)
    mark_completed: bool = False


class CreateBookmarkRequest(BaseModel):
    chapter_index: int = Field(default=0, ge=0)
    page_index: int = Field(default=0, ge=0)
    paragraph_index: int | None = Field(default=None, ge=0)
    note: str = ""
    excerpt: str = ""


class SubmitReadingQuizRequest(BaseModel):
    answers: dict[int, str]


class SubmitReadingQuizResponse(BaseModel):
    score: int
    passed: bool
    passing_score: int = 75
    correct_count: int
    total_questions: int
    xp_gained: int
    results: list[dict]


class ReadingProgressTimelineItem(BaseModel):
    date: str
    pages_or_events: int
    xp_earned: int


class ReadingStatsResponse(BaseModel):
    books_started: int
    books_completed: int
    total_pages_read: int
    total_reading_seconds: int
    current_reading_streak: int
    vocab_saved_count: int
    quiz_attempts_count: int
    average_quiz_score: float | None = None
    best_quiz_score: int | None = None
    recent_saved_vocab: list[dict]
    timeline: list[ReadingProgressTimelineItem]


class ImportBookRequest(BaseModel):
    title: str = Field(min_length=1, max_length=256)
    english_title: str = ""
    author: str = "User Import"
    difficulty: str = "unclassified"
    genre: str = "everyday_life"
    format: Literal["plain_text", "html"] = "plain_text"
    content: str = Field(min_length=1)
    source_name: str = "Personal Import"
    source_url: str = ""
    license: str = "Personal Study Use"
