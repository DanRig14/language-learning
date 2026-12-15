"""Add Grammar SRS cards/logs and Mistake Notebook tables (Phases 3 & 4).

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-15
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "grammar_srs_cards",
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
        sa.Column("state", sa.String(16), nullable=False, server_default="new"),
        sa.Column("ease_factor", sa.Float(), nullable=False, server_default="2.5"),
        sa.Column("interval_days", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("repetitions", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("lapses", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "due_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("last_reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("user_id", "grammar_point_id", name="uq_grammar_srs_user_point"),
    )
    op.create_index("ix_grammar_srs_cards_user_id", "grammar_srs_cards", ["user_id"])

    op.create_table(
        "grammar_review_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "card_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("grammar_srs_cards.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("is_correct", sa.Boolean(), nullable=False),
        sa.Column("rating", sa.String(16), nullable=False),
        sa.Column(
            "reviewed_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_grammar_review_logs_user_id", "grammar_review_logs", ["user_id"])

    op.create_table(
        "mistake_entries",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("item_type", sa.String(24), nullable=False),
        sa.Column("item_key", sa.String(128), nullable=False),
        sa.Column("source_item_id", sa.String(128), nullable=False),
        sa.Column("prompt", sa.Text(), nullable=False),
        sa.Column("japanese", sa.Text(), nullable=False),
        sa.Column("reading", sa.Text(), nullable=False, server_default=""),
        sa.Column("expected_answer", sa.Text(), nullable=False),
        sa.Column("last_user_answer", sa.Text(), nullable=False, server_default=""),
        sa.Column("explanation", sa.Text(), nullable=False, server_default=""),
        sa.Column("jlpt_level", sa.Integer(), nullable=True),
        sa.Column("category", sa.String(64), nullable=False, server_default="general"),
        sa.Column("miss_count", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("correct_streak", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(24), nullable=False, server_default="needs_review"),
        sa.Column(
            "first_missed_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "last_missed_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("last_reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("user_id", "item_key", name="uq_mistake_user_item_key"),
    )
    op.create_index("ix_mistake_entries_user_id", "mistake_entries", ["user_id"])
    op.create_index("ix_mistake_entries_item_type", "mistake_entries", ["item_type"])
    op.create_index("ix_mistake_entries_item_key", "mistake_entries", ["item_key"])
    op.create_index("ix_mistake_entries_jlpt_level", "mistake_entries", ["jlpt_level"])
    op.create_index("ix_mistake_entries_status", "mistake_entries", ["status"])


def downgrade() -> None:
    op.drop_table("mistake_entries")
    op.drop_table("grammar_review_logs")
    op.drop_table("grammar_srs_cards")
