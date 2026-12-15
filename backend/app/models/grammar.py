"""Unified cross-referenced Japanese grammar knowledge base models."""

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


class GrammarSource(Base):
    """Reference textbooks, PDFs, websites, and datasets used to build the grammar KB."""

    __tablename__ = "grammar_sources"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    author_or_org: Mapped[str] = mapped_column(String(160), nullable=False)
    source_type: Mapped[str] = mapped_column(String(32), nullable=False, default="book")
    url_or_doc: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")


class GrammarPoint(Base):
    """Canonical, non-duplicate grammar entry synthesized from multiple references."""

    __tablename__ = "grammar_points"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(96), nullable=False, unique=True, index=True)
    pattern: Mapped[str] = mapped_column(String(128), nullable=False)
    meaning: Mapped[str] = mapped_column(String(256), nullable=False)
    jlpt_level: Mapped[int] = mapped_column(Integer, nullable=False, default=5, index=True)
    is_jlpt_estimated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    category: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    difficulty: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    formation_rules: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    when_to_use: Mapped[str] = mapped_column(Text, nullable=False, default="")
    when_not_to_use: Mapped[str] = mapped_column(Text, nullable=False, default="")
    nuances_and_exceptions: Mapped[str] = mapped_column(Text, nullable=False, default="")
    common_mistakes: Mapped[list[dict]] = mapped_column(JSONB, nullable=False, default=list)
    related_slugs: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    internal_source_refs: Mapped[list[dict]] = mapped_column(JSONB, nullable=False, default=list)
    verification_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="verified"
    )

    examples: Mapped[list["GrammarExample"]] = relationship(
        back_populates="grammar_point", cascade="all, delete-orphan"
    )
    questions: Mapped[list["GrammarQuestion"]] = relationship(
        back_populates="grammar_point", cascade="all, delete-orphan"
    )


class GrammarExample(Base):
    """Natural Japanese example sentence demonstrating a grammar point."""

    __tablename__ = "grammar_examples"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    grammar_point_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("grammar_points.id", ondelete="CASCADE"), nullable=False, index=True
    )
    japanese: Mapped[str] = mapped_column(Text, nullable=False)
    reading: Mapped[str] = mapped_column(Text, nullable=False)
    english: Mapped[str] = mapped_column(Text, nullable=False)
    breakdown: Mapped[list[dict]] = mapped_column(JSONB, nullable=False, default=list)
    register: Mapped[str] = mapped_column(String(24), nullable=False, default="polite")
    explanation: Mapped[str] = mapped_column(Text, nullable=False, default="")
    verification_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="verified"
    )

    grammar_point: Mapped["GrammarPoint"] = relationship(back_populates="examples")


class GrammarComparison(Base):
    """Side-by-side contrast between easily confused grammar points."""

    __tablename__ = "grammar_comparisons"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(96), nullable=False, unique=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    primary_point_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("grammar_points.id", ondelete="CASCADE"), nullable=False
    )
    compared_point_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("grammar_points.id", ondelete="CASCADE"), nullable=False
    )
    difference_summary: Mapped[str] = mapped_column(Text, nullable=False)
    usage_contrast: Mapped[list[dict]] = mapped_column(JSONB, nullable=False, default=list)


class GrammarQuestion(Base):
    """Practice question tied to a canonical grammar point."""

    __tablename__ = "grammar_questions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    grammar_point_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("grammar_points.id", ondelete="CASCADE"), nullable=False, index=True
    )
    question_type: Mapped[str] = mapped_column(
        String(32), nullable=False, default="multiple_choice"
    )
    prompt: Mapped[str] = mapped_column(Text, nullable=False)
    reading_hint: Mapped[str | None] = mapped_column(Text, nullable=True)
    choices: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    correct_answer: Mapped[str] = mapped_column(Text, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    jlpt_level: Mapped[int] = mapped_column(Integer, nullable=False, default=5)

    grammar_point: Mapped["GrammarPoint"] = relationship(back_populates="questions")


class LessonGrammarLink(Base):
    """Maps Guided Path lessons (Chapters 6–8+) to canonical grammar points."""

    __tablename__ = "lesson_grammar_links"
    __table_args__ = (
        UniqueConstraint("lesson_slug", "grammar_point_id", name="uq_lesson_grammar_link"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    lesson_slug: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    grammar_point_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("grammar_points.id", ondelete="CASCADE"), nullable=False
    )
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class UserGrammarProgress(Base):
    """Per-user grammar study & mastery tracking (kept separate from Phase 3 SRS)."""

    __tablename__ = "user_grammar_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "grammar_point_id", name="uq_user_grammar_progress"),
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
    source_lesson_slug: Mapped[str | None] = mapped_column(String(64), nullable=True)
    mastery_level: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    times_studied: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    last_studied_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
