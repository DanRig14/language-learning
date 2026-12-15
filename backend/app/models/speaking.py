"""SQLAlchemy models for Tulumi Speaking Studio progress and session history."""

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class SpeakingScenarioProgress(Base):
    """Per-user completion, best match score, and speaking time per scenario/drill."""

    __tablename__ = "speaking_scenario_progress"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "scenario_slug",
            name="uq_speaking_scenario_progress_user_slug",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    scenario_slug: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    # pronunciation | conversation | roleplay | picture | qa | shadowing
    mode: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    # beginner | n5 | n4 | n3
    level: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    best_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    speaking_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class SpeakingSessionLog(Base):
    """Append-only record of speaking practice sessions for analytics separate from reading/listening."""

    __tablename__ = "speaking_session_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    mode: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    scenario_slug: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    level: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    turns_completed: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    avg_match_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    speaking_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    xp_awarded: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    feedback_summary: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
