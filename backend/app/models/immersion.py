"""SQLAlchemy models for Tulumi Japanese Immersion World."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ImmersionScenario(Base):
    """Structured real-world Japanese immersion scenario with characters, objectives, and stages."""

    __tablename__ = "immersion_scenarios"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    jp_title: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    location_tag: Mapped[str] = mapped_column(String(60), nullable=False)
    setting_description: Mapped[str] = mapped_column(Text, nullable=False)
    background_context: Mapped[str] = mapped_column(Text, nullable=False)
    jlpt_level: Mapped[int] = mapped_column(Integer, nullable=False, index=True)  # 5..1
    difficulty_label: Mapped[str] = mapped_column(String(40), nullable=False)
    estimated_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=6)
    politeness_register: Mapped[str] = mapped_column(String(40), nullable=False, default="polite")

    character_name: Mapped[str] = mapped_column(String(80), nullable=False)
    character_jp_name: Mapped[str] = mapped_column(String(80), nullable=False)
    character_role: Mapped[str] = mapped_column(String(100), nullable=False)
    character_personality: Mapped[str] = mapped_column(Text, nullable=False)
    character_gender: Mapped[str] = mapped_column(String(16), nullable=False, default="female")

    required_vocab: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    grammar_targets: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    objectives: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    stages: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class ImmersionAttempt(Base):
    """A single playthrough attempt of an immersion scenario with persistent memory and mode."""

    __tablename__ = "immersion_attempts"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    scenario_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("immersion_scenarios.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    mode: Mapped[str] = mapped_column(String(24), nullable=False, default="guided")  # guided|immersion|challenge
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="in_progress")  # in_progress|completed
    current_stage_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completed_objective_ids: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    context_memory: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    accuracy_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    naturalness_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    politeness_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    listening_replays: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    xp_awarded: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    summary_report: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ImmersionTurnLog(Base):
    """Every learner response and evaluation result inside an immersion attempt."""

    __tablename__ = "immersion_turn_logs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("immersion_attempts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    stage_index: Mapped[int] = mapped_column(Integer, nullable=False)
    stage_key: Mapped[str] = mapped_column(String(60), nullable=False)
    npc_japanese: Mapped[str] = mapped_column(Text, nullable=False)
    learner_response: Mapped[str] = mapped_column(Text, nullable=False)
    input_method: Mapped[str] = mapped_column(String(24), nullable=False, default="text")  # choice|text|speech
    evaluation_verdict: Mapped[str] = mapped_column(String(48), nullable=False)
    score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passed_stage: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    corrected_japanese: Mapped[str | None] = mapped_column(Text, nullable=True)
    more_natural_alternative: Mapped[str | None] = mapped_column(Text, nullable=True)
    feedback: Mapped[str] = mapped_column(Text, nullable=False)
    grammar_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    politeness_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    npc_reaction_japanese: Mapped[str] = mapped_column(Text, nullable=False)
    npc_reaction_english: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class ImmersionScenarioProgress(Base):
    """Aggregated per-user progress and mastery for each immersion scenario."""

    __tablename__ = "immersion_scenario_progress"
    __table_args__ = (UniqueConstraint("user_id", "scenario_id", name="uq_immersion_user_scenario"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    scenario_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("immersion_scenarios.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    attempts_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completed_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    best_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    best_mode: Mapped[str] = mapped_column(String(24), nullable=False, default="guided")
    is_completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_mastered: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    objectives_completed_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_played_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class ImmersionEncounteredVocab(Base):
    """Tracks vocabulary words learners encounter and inspect inside Immersion World."""

    __tablename__ = "immersion_encountered_vocab"
    __table_args__ = (UniqueConstraint("user_id", "word", name="uq_immersion_user_word"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    scenario_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("immersion_scenarios.id", ondelete="SET NULL"),
        nullable=True,
    )
    word: Mapped[str] = mapped_column(String(120), nullable=False)
    reading: Mapped[str] = mapped_column(String(160), nullable=False)
    meaning: Mapped[str] = mapped_column(Text, nullable=False)
    saved_to_srs: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    encounter_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
