"""Additive Learning Intelligence SQLAlchemy models (migration 0021).

Unifies concept-level 8-state mastery tracking, append-only evidence records
(distinguishing independent vs hinted recall, evidence types, and observable
mistake classifications), and historical world readiness snapshots without
altering or replacing any existing Tulumi tables or SM-2 schedules.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Date,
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
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ConceptProgress(Base):
    """Per-user canonical concept mastery state derived strictly from server evidence."""

    __tablename__ = "concept_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "concept_id", name="uq_concept_progress_user_concept"),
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
    concept_id: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    # not_started | introduced | guided_practice | independent_practice |
    # provisional_mastery | mastered | due_for_review | needs_reinforcement
    state: Mapped[str] = mapped_column(
        String(32), nullable=False, default="not_started", index=True
    )
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    correct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    independent_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    independent_correct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    hinted_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    formats_passed: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    evidence_types_passed: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    recent_prompt_hashes: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    distinct_correct_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_correct_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    consecutive_errors: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    confidence_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    ever_mastered: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    mastered_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    reinforcement_reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    last_practiced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class ConceptEvidence(Base):
    """Append-only record of observable learner responses per concept."""

    __tablename__ = "concept_evidence"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    concept_id: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    # recognition | recall | reverse_recall | reading | listening |
    # contextual | sentence_construction | application | delayed_review | assessment
    evidence_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    question_type: Mapped[str] = mapped_column(String(40), nullable=False, default="multiple_choice")
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)
    used_hint: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    difficulty: Mapped[str] = mapped_column(String(16), nullable=False, default="medium")
    source_context: Mapped[str] = mapped_column(String(64), nullable=False, default="lesson")
    prompt_hash: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    mistake_type: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    selected_answer: Mapped[str] = mapped_column(String(240), nullable=False, default="")
    expected_answer: Mapped[str] = mapped_column(String(240), nullable=False, default="")
    confused_with_concept_id: Mapped[str | None] = mapped_column(
        String(160), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )


class WorldReadinessSnapshot(Base):
    """Historical snapshot of a learner's honest readiness for a World Examination."""

    __tablename__ = "world_readiness_snapshots"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    world_number: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    # not_ready | needs_review | almost_ready | ready
    readiness_state: Mapped[str] = mapped_column(String(24), nullable=False)
    mastery_coverage_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completion_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    retention_pct: Mapped[int | None] = mapped_column(Integer, nullable=True)
    weak_concept_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    due_review_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    breakdown: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
