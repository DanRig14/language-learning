"""Japanese Reading Library, Bookmarks, Progress, Saved Vocab, Quizzes, and Preferences models."""

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class ReadingBook(Base):
    """A Japanese reading book or graded story from verified open/public-domain or attributed sources."""

    __tablename__ = "reading_books"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(128), nullable=False, unique=True, index=True)
    title: Mapped[str] = mapped_column(String(256), nullable=False)
    english_title: Mapped[str] = mapped_column(String(256), nullable=False, default="")
    romaji_title: Mapped[str] = mapped_column(String(256), nullable=False, default="")
    author: Mapped[str] = mapped_column(String(160), nullable=False, default="Unknown")
    difficulty: Mapped[str] = mapped_column(String(24), nullable=False, default="unclassified", index=True)
    jlpt_level: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    genre: Mapped[str] = mapped_column(String(32), nullable=False, default="everyday_life", index=True)
    genres: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    estimated_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    word_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    cover_theme: Mapped[str] = mapped_column(String(32), nullable=False, default="dusty")
    cover_image_url: Mapped[str | None] = mapped_column(Text, nullable=True)

    source_name: Mapped[str] = mapped_column(String(120), nullable=False)
    source_url: Mapped[str] = mapped_column(Text, nullable=False)
    source_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    copyright_notice: Mapped[str] = mapped_column(Text, nullable=False, default="")
    license: Mapped[str] = mapped_column(String(120), nullable=False)

    is_featured: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_external_only: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    external_url: Mapped[str | None] = mapped_column(Text, nullable=True)

    audio_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    has_audio: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    has_furigana: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    has_translation: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    chapters: Mapped[list[dict]] = mapped_column(JSONB, nullable=False, default=list)
    quiz: Mapped[list[dict]] = mapped_column(JSONB, nullable=False, default=list)
    vocab_keywords: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)

    imported_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class ReadingProgress(Base):
    """Per-user reading progress, pages read, time spent, and explicit completion status."""

    __tablename__ = "reading_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "book_id", name="uq_reading_progress_user_book"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    book_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("reading_books.id", ondelete="CASCADE"), nullable=False, index=True
    )
    current_chapter: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    current_page: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pages_completed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_pages: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    percent_completed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_reading_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_read_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    book: Mapped[ReadingBook] = relationship()


class ReadingBookmark(Base):
    """Per-user bookmarks pinned to a specific chapter, page, or paragraph inside a book."""

    __tablename__ = "reading_bookmarks"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    book_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("reading_books.id", ondelete="CASCADE"), nullable=False, index=True
    )
    chapter_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    page_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    paragraph_index: Mapped[int | None] = mapped_column(Integer, nullable=True)
    note: Mapped[str] = mapped_column(Text, nullable=False, default="")
    excerpt: Mapped[str] = mapped_column(String(240), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class ReadingQuizAttempt(Base):
    """History of reading comprehension quiz attempts per user and book."""

    __tablename__ = "reading_quiz_attempts"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    book_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("reading_books.id", ondelete="CASCADE"), nullable=False, index=True
    )
    score: Mapped[int] = mapped_column(Integer, nullable=False)
    passed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    answers: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    attempted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class ReadingSavedVocab(Base):
    """Links words saved from reading encounters directly to the existing VocabItem/VocabSrsCard catalog."""

    __tablename__ = "reading_saved_vocab"
    __table_args__ = (
        UniqueConstraint("user_id", "vocab_id", name="uq_reading_saved_user_vocab"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    book_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("reading_books.id", ondelete="CASCADE"), nullable=False, index=True
    )
    vocab_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("vocab_items.id", ondelete="CASCADE"), nullable=False
    )
    surface_word: Mapped[str] = mapped_column(String(128), nullable=False)
    context_sentence: Mapped[str] = mapped_column(Text, nullable=False, default="")
    saved_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class UserReadingPreference(Base):
    """Per-user persistent settings for the Japanese Reading reader."""

    __tablename__ = "user_reading_preferences"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    furigana_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    translation_mode: Mapped[str] = mapped_column(
        String(24), nullable=False, default="below"
    )
    reader_mode: Mapped[str] = mapped_column(
        String(24), nullable=False, default="paginated"
    )
    font_size: Mapped[str] = mapped_column(String(16), nullable=False, default="md")
    show_romaji_in_lookup: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )
