"""create kana and srs tables

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-14 21:40:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002"
down_revision: str | Sequence[str] | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "kana_characters",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("script", sa.String(length=16), nullable=False),
        sa.Column("character", sa.String(length=8), nullable=False),
        sa.Column("romaji", sa.String(length=16), nullable=False),
        sa.Column("batch_number", sa.Integer(), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("script", "character", name="uq_kana_script_character"),
    )
    op.create_index(op.f("ix_kana_characters_script"), "kana_characters", ["script"])

    op.create_table(
        "kana_srs_cards",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("kana_id", sa.Integer(), nullable=False),
        sa.Column("state", sa.String(length=16), nullable=False),
        sa.Column("ease_factor", sa.Float(), nullable=False),
        sa.Column("interval_days", sa.Integer(), nullable=False),
        sa.Column("repetitions", sa.Integer(), nullable=False),
        sa.Column("lapses", sa.Integer(), nullable=False),
        sa.Column(
            "due_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("last_reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["kana_id"], ["kana_characters.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "kana_id", name="uq_kana_srs_user_kana"),
    )
    op.create_index(op.f("ix_kana_srs_cards_user_id"), "kana_srs_cards", ["user_id"])

    op.create_table(
        "kana_review_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("card_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("is_correct", sa.Boolean(), nullable=False),
        sa.Column("rating", sa.String(length=16), nullable=False),
        sa.Column(
            "reviewed_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["card_id"], ["kana_srs_cards.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_kana_review_logs_user_id"), "kana_review_logs", ["user_id"])


def downgrade() -> None:
    op.drop_index(op.f("ix_kana_review_logs_user_id"), table_name="kana_review_logs")
    op.drop_table("kana_review_logs")
    op.drop_index(op.f("ix_kana_srs_cards_user_id"), table_name="kana_srs_cards")
    op.drop_table("kana_srs_cards")
    op.drop_index(op.f("ix_kana_characters_script"), table_name="kana_characters")
    op.drop_table("kana_characters")
