"""SQLAlchemy models for per-skill Mastery, Practice Arcade, and Weekly Challenges."""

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
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ItemMastery(Base):
    """Per-user, per-item, per-skill mastery tracked separately from exposure/completion."""

    __tablename__ = "item_mastery"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "item_type",
            "item_id",
            "skill",
            name="uq_item_mastery_user_item_skill",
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
    # kana | vocab | kanji | grammar | sentence
    item_type: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    item_id: Mapped[str] = mapped_column(String(96), nullable=False, index=True)
    # recognition | recall | typing | listening | grammar
    skill: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    correct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    mastery_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    streak: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    distinct_correct_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_correct_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_mastered: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    last_practiced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class ArcadeProgress(Base):
    """Per-user difficulty unlock tier and personal bests for each Practice Arcade game."""

    __tablename__ = "arcade_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "game_id", name="uq_arcade_progress_user_game"),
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
    game_id: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    # 1=beginner, 2=easy, 3=medium, 4=hard, 5=challenge
    unlocked_tier: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    games_played: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    best_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    best_accuracy: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    best_streak: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    best_speed_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    personal_bests: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class ArcadeSession(Base):
    """Append-only record of completed Practice Arcade sessions."""

    __tablename__ = "arcade_sessions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    game_id: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    difficulty: Mapped[str] = mapped_column(String(16), nullable=False, default="beginner")
    timed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    correct_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    accuracy_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    best_streak: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    avg_response_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    xp_awarded: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )


class UserWeeklyChallenge(Base):
    """Per-user weekly challenge progress and bonus XP reward state."""

    __tablename__ = "user_weekly_challenges"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "week_start_date",
            "challenge_code",
            name="uq_user_weekly_challenge",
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
    week_start_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    challenge_code: Mapped[str] = mapped_column(String(64), nullable=False)
    progress: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    target: Mapped[int] = mapped_column(Integer, nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    xp_reward: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
