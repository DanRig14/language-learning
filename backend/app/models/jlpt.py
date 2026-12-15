"""SQLAlchemy models for the Tulumi JLPT Preparation Center & Exam Simulator."""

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
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class UserJlptProfile(Base):
    """Per-user JLPT target level and exam preparation preferences."""

    __tablename__ = "user_jlpt_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    # 5 = N5, 4 = N4, 3 = N3, 2 = N2, 1 = N1
    target_level: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    daily_challenge_date: Mapped[str | None] = mapped_column(String(16), nullable=True)
    daily_challenge_streak: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class JlptQuestion(Base):
    """Reusable, curated JLPT question bank across N5-N1 and all 5 categories."""

    __tablename__ = "jlpt_questions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    question_code: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    jlpt_level: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    # vocab | kanji | grammar | reading | listening
    category: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    sub_type: Mapped[str] = mapped_column(String(36), nullable=False, default="general")
    topic: Mapped[str] = mapped_column(String(48), nullable=False, default="general", index=True)
    # 1=foundational, 2=standard, 3=challenging
    difficulty: Mapped[int] = mapped_column(Integer, nullable=False, default=2, index=True)

    prompt: Mapped[str] = mapped_column(Text, nullable=False)
    passage_title: Mapped[str | None] = mapped_column(String(160), nullable=True)
    passage: Mapped[str | None] = mapped_column(Text, nullable=True)
    passage_reading: Mapped[str | None] = mapped_column(Text, nullable=True)
    audio_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    audio_reading: Mapped[str | None] = mapped_column(Text, nullable=True)

    options: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    correct_index: Mapped[int] = mapped_column(Integer, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    distractor_notes: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)

    related_vocab: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    related_kanji: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    related_grammar: Mapped[str | None] = mapped_column(String(120), nullable=True)

    estimated_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=45)
    provenance: Mapped[str] = mapped_column(String(80), nullable=False, default="tulumi_jlpt_original")
    review_status: Mapped[str] = mapped_column(String(24), nullable=False, default="verified")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class JlptQuestionStat(Base):
    """Per-user adaptive tracking for each JLPT question (accuracy, timing, mastery)."""

    __tablename__ = "jlpt_question_stats"
    __table_args__ = (
        UniqueConstraint("user_id", "question_id", name="uq_jlpt_question_stat_user_q"),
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
    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("jlpt_questions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    correct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    avg_response_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_correct: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    consecutive_correct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    mastered: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    last_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class JlptExamAttempt(Base):
    """Persisted JLPT examination or diagnostic attempt with server-side grading."""

    __tablename__ = "jlpt_exam_attempts"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    jlpt_level: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    # section | diagnostic | timed_practice | full_mock | custom
    exam_type: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    # exam | practice
    mode: Mapped[str] = mapped_column(String(16), nullable=False, default="exam")
    # in_progress | submitted | expired
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="in_progress", index=True)
    time_limit_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=1800)
    elapsed_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    sections_config: Mapped[list[dict]] = mapped_column(JSONB, nullable=False, default=list)
    question_ids: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)

    total_questions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    correct_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    raw_accuracy_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    estimated_scaled_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    section_scores: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    passed_simulated: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    readiness_classification: Mapped[str | None] = mapped_column(String(48), nullable=True)
    xp_awarded: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class JlptExamResponse(Base):
    """Per-question persisted response, flag state, timing, and audio replay count inside an exam attempt."""

    __tablename__ = "jlpt_exam_responses"
    __table_args__ = (
        UniqueConstraint("attempt_id", "question_id", name="uq_jlpt_exam_resp_attempt_q"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("jlpt_exam_attempts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("jlpt_questions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    section_key: Mapped[str] = mapped_column(String(32), nullable=False)
    question_order: Mapped[int] = mapped_column(Integer, nullable=False)
    selected_index: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_correct: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    flagged: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    response_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    audio_plays: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
