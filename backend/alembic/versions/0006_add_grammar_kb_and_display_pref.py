"""add grammar knowledge base tables and vocab_display_mode preference

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-14 23:15:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0006"
down_revision: str | Sequence[str] | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "user_learning_profiles",
        sa.Column(
            "vocab_display_mode",
            sa.String(length=24),
            nullable=False,
            server_default="kana_first",
        ),
    )

    op.create_table(
        "grammar_sources",
        sa.Column("id", sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column("slug", sa.String(length=64), nullable=False, unique=True),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("author_or_org", sa.String(length=160), nullable=False),
        sa.Column("source_type", sa.String(length=32), nullable=False, server_default="book"),
        sa.Column("url_or_doc", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
    )

    op.create_table(
        "grammar_points",
        sa.Column("id", sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column("slug", sa.String(length=96), nullable=False, unique=True),
        sa.Column("pattern", sa.String(length=128), nullable=False),
        sa.Column("meaning", sa.String(length=256), nullable=False),
        sa.Column("jlpt_level", sa.Integer(), nullable=False, server_default="5"),
        sa.Column("is_jlpt_estimated", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("category", sa.String(length=64), nullable=False),
        sa.Column("difficulty", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "formation_rules",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("when_to_use", sa.Text(), nullable=False, server_default=""),
        sa.Column("when_not_to_use", sa.Text(), nullable=False, server_default=""),
        sa.Column("nuances_and_exceptions", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "common_mistakes",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column(
            "related_slugs",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column(
            "internal_source_refs",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column(
            "verification_status",
            sa.String(length=24),
            nullable=False,
            server_default="verified",
        ),
    )
    op.create_index(op.f("ix_grammar_points_slug"), "grammar_points", ["slug"])
    op.create_index(op.f("ix_grammar_points_jlpt_level"), "grammar_points", ["jlpt_level"])
    op.create_index(op.f("ix_grammar_points_category"), "grammar_points", ["category"])

    op.create_table(
        "grammar_examples",
        sa.Column("id", sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column(
            "grammar_point_id",
            sa.Integer(),
            sa.ForeignKey("grammar_points.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("japanese", sa.Text(), nullable=False),
        sa.Column("reading", sa.Text(), nullable=False),
        sa.Column("english", sa.Text(), nullable=False),
        sa.Column(
            "breakdown",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column("register", sa.String(length=24), nullable=False, server_default="polite"),
        sa.Column("explanation", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "verification_status",
            sa.String(length=24),
            nullable=False,
            server_default="verified",
        ),
    )
    op.create_index(
        op.f("ix_grammar_examples_grammar_point_id"),
        "grammar_examples",
        ["grammar_point_id"],
    )

    op.create_table(
        "grammar_comparisons",
        sa.Column("id", sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column("slug", sa.String(length=96), nullable=False, unique=True),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column(
            "primary_point_id",
            sa.Integer(),
            sa.ForeignKey("grammar_points.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "compared_point_id",
            sa.Integer(),
            sa.ForeignKey("grammar_points.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("difference_summary", sa.Text(), nullable=False),
        sa.Column(
            "usage_contrast",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
    )

    op.create_table(
        "grammar_questions",
        sa.Column("id", sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column(
            "grammar_point_id",
            sa.Integer(),
            sa.ForeignKey("grammar_points.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "question_type",
            sa.String(length=32),
            nullable=False,
            server_default="multiple_choice",
        ),
        sa.Column("prompt", sa.Text(), nullable=False),
        sa.Column("reading_hint", sa.Text(), nullable=True),
        sa.Column(
            "choices",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column("correct_answer", sa.Text(), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("jlpt_level", sa.Integer(), nullable=False, server_default="5"),
    )
    op.create_index(
        op.f("ix_grammar_questions_grammar_point_id"),
        "grammar_questions",
        ["grammar_point_id"],
    )

    op.create_table(
        "lesson_grammar_links",
        sa.Column("id", sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column("lesson_slug", sa.String(length=64), nullable=False),
        sa.Column(
            "grammar_point_id",
            sa.Integer(),
            sa.ForeignKey("grammar_points.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="1"),
        sa.UniqueConstraint("lesson_slug", "grammar_point_id", name="uq_lesson_grammar_link"),
    )
    op.create_index(
        op.f("ix_lesson_grammar_links_lesson_slug"),
        "lesson_grammar_links",
        ["lesson_slug"],
    )

    op.create_table(
        "user_grammar_progress",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "grammar_point_id",
            sa.Integer(),
            sa.ForeignKey("grammar_points.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("source_lesson_slug", sa.String(length=64), nullable=True),
        sa.Column("mastery_level", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("times_studied", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "last_studied_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("user_id", "grammar_point_id", name="uq_user_grammar_progress"),
    )
    op.create_index(
        op.f("ix_user_grammar_progress_user_id"), "user_grammar_progress", ["user_id"]
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_user_grammar_progress_user_id"), table_name="user_grammar_progress")
    op.drop_table("user_grammar_progress")
    op.drop_index(op.f("ix_lesson_grammar_links_lesson_slug"), table_name="lesson_grammar_links")
    op.drop_table("lesson_grammar_links")
    op.drop_index(op.f("ix_grammar_questions_grammar_point_id"), table_name="grammar_questions")
    op.drop_table("grammar_questions")
    op.drop_table("grammar_comparisons")
    op.drop_index(op.f("ix_grammar_examples_grammar_point_id"), table_name="grammar_examples")
    op.drop_table("grammar_examples")
    op.drop_index(op.f("ix_grammar_points_category"), table_name="grammar_points")
    op.drop_index(op.f("ix_grammar_points_jlpt_level"), table_name="grammar_points")
    op.drop_index(op.f("ix_grammar_points_slug"), table_name="grammar_points")
    op.drop_table("grammar_points")
    op.drop_table("grammar_sources")
    op.drop_column("user_learning_profiles", "vocab_display_mode")
