"""Phase 3 Grammar SRS & Phase 4 Mistake Notebook SQLAlchemy models."""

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
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.grammar import GrammarPoint


class GrammarSrsCard(Base):
    """Per-user SM-2 spaced repetition state for a canonical grammar point."""

    __tablename__ = "grammar_srs_cards"
    __table_args__ = (
        UniqueConstraint("user_id", "grammar_point_id", name="uq_grammar_srs_user_point"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    grammar_point_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("grammar_points.id", ondelete="CASCADE"), nullable=False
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

    grammar_point: Mapped[GrammarPoint] = relationship()


class GrammarReviewLog(Base):
    """Append-only log of grammar SRS review answers."""

    __tablename__ = "grammar_review_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    card_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("grammar_srs_cards.id", ondelete="CASCADE"),
        nullable=False,
    )
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)
    rating: Mapped[str] = mapped_column(String(16), nullable=False)
    reviewed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class MistakeEntry(Base):
    """Automatically captured incorrect answers across Vocab, Kanji, Grammar, Sentences & Kana."""

    __tablename__ = "mistake_entries"
    __table_args__ = (
        UniqueConstraint("user_id", "item_key", name="uq_mistake_user_item_key"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # vocab | kanji | grammar | sentence | kana
    item_type: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    # Stable cross-session key, e.g. "vocab:12", "kanji:45", "grammar:wa-vs-ga", "sentence:1"
    item_key: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    source_item_id: Mapped[str] = mapped_column(String(128), nullable=False)
    prompt: Mapped[str] = mapped_column(Text, nullable=False)
    japanese: Mapped[str] = mapped_column(Text, nullable=False)
    reading: Mapped[str] = mapped_column(Text, nullable=False, default="")
    expected_answer: Mapped[str] = mapped_column(Text, nullable=False)
    last_user_answer: Mapped[str] = mapped_column(Text, nullable=False, default="")
    explanation: Mapped[str] = mapped_column(Text, nullable=False, default="")
    jlpt_level: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    category: Mapped[str] = mapped_column(String(64), nullable=False, default="general")
    miss_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    correct_streak: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # needs_review | improving | mastered
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="needs_review", index=True
    )
    first_missed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    last_missed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    last_reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
