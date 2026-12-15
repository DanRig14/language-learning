"""Vocabulary, Kanji/Radical, and SM-2 SRS SQLAlchemy models."""

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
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


class VocabItem(Base):
    """Static curriculum entry for a Japanese vocabulary word."""

    __tablename__ = "vocab_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    word: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    reading: Mapped[str] = mapped_column(String(128), nullable=False)
    meaning: Mapped[str] = mapped_column(Text, nullable=False)
    part_of_speech: Mapped[str] = mapped_column(String(64), nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    jlpt_level: Mapped[int] = mapped_column(Integer, nullable=False, default=5, index=True)
    frequency_rank: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    source_name: Mapped[str] = mapped_column(String(64), nullable=False, default="openjlpt")
    source_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    jmdict_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    examples: Mapped[list[dict]] = mapped_column(JSONB, nullable=False, default=list)


class VocabSrsCard(Base):
    """Per-user SM-2 spaced repetition state for a vocabulary item."""

    __tablename__ = "vocab_srs_cards"
    __table_args__ = (
        UniqueConstraint("user_id", "vocab_id", name="uq_vocab_srs_user_vocab"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    vocab_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("vocab_items.id", ondelete="CASCADE"), nullable=False
    )
    state: Mapped[str] = mapped_column(String(16), nullable=False, default="new")
    ease_factor: Mapped[float] = mapped_column(Float, nullable=False, default=2.5)
    interval_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    repetitions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    lapses: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    due_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    last_reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    vocab: Mapped[VocabItem] = relationship()


class VocabReviewLog(Base):
    """Append-only log of vocabulary review answers."""

    __tablename__ = "vocab_review_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    card_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("vocab_srs_cards.id", ondelete="CASCADE"), nullable=False
    )
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)
    rating: Mapped[str] = mapped_column(String(16), nullable=False)
    reviewed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class KanjiItem(Base):
    """Static curriculum entry for a WaniKani-style radical or beginner-to-N1 kanji."""

    __tablename__ = "kanji_items"
    __table_args__ = (
        UniqueConstraint("item_type", "character", name="uq_kanji_type_character"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    item_type: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    jlpt_level: Mapped[int] = mapped_column(Integer, nullable=False, default=5, index=True)
    character: Mapped[str] = mapped_column(String(16), nullable=False)
    meaning: Mapped[str] = mapped_column(Text, nullable=False)
    onyomi: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    kunyomi: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    radicals: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    mnemonic: Mapped[str] = mapped_column(Text, nullable=False, default="")
    stroke_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    source_name: Mapped[str] = mapped_column(String(64), nullable=False, default="openjlpt")
    source_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    example_words: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)


class KanjiSrsCard(Base):
    """Per-user SM-2 spaced repetition state for a radical or kanji item."""

    __tablename__ = "kanji_srs_cards"
    __table_args__ = (
        UniqueConstraint("user_id", "kanji_id", name="uq_kanji_srs_user_kanji"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kanji_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("kanji_items.id", ondelete="CASCADE"), nullable=False
    )
    state: Mapped[str] = mapped_column(String(16), nullable=False, default="new")
    ease_factor: Mapped[float] = mapped_column(Float, nullable=False, default=2.5)
    interval_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    repetitions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    lapses: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    due_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    last_reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    kanji: Mapped[KanjiItem] = relationship()


class KanjiReviewLog(Base):
    """Append-only log of radical/kanji review answers."""

    __tablename__ = "kanji_review_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    card_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("kanji_srs_cards.id", ondelete="CASCADE"), nullable=False
    )
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)
    rating: Mapped[str] = mapped_column(String(16), nullable=False)
    reviewed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
