"""SQLAlchemy models for Tulumi Writing Studio (Journal & Separate Skill Logs)."""

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class WritingJournalEntry(Base):
    """Saved learner Japanese journal entries with persistent correction & feedback history."""

    __tablename__ = "writing_journal_entries"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    prompt_slug: Mapped[str | None] = mapped_column(String(80), nullable=True, index=True)
    level: Mapped[str] = mapped_column(String(16), nullable=False, default="n5")
    content_japanese: Mapped[str] = mapped_column(Text, nullable=False)
    corrected_japanese: Mapped[str | None] = mapped_column(Text, nullable=True)
    feedback_json: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    character_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class WritingPracticeLog(Base):
    """Append-only log tracking handwriting, spelling, sentence construction, and guided writing separately."""

    __tablename__ = "writing_practice_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # handwriting | spelling | sentence_construction | guided_writing | journal
    skill_domain: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    item_id: Mapped[str] = mapped_column(String(96), nullable=False, index=True)
    level: Mapped[str] = mapped_column(String(16), nullable=False, default="beginner")
    score_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    xp_awarded: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    details: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
