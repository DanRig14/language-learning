"""create vocab and kanji tables

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-14 21:50:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003"
down_revision: str | Sequence[str] | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "vocab_items",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("word", sa.String(length=64), nullable=False),
        sa.Column("reading", sa.String(length=64), nullable=False),
        sa.Column("meaning", sa.String(length=128), nullable=False),
        sa.Column("part_of_speech", sa.String(length=32), nullable=False),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("frequency_rank", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("word"),
    )
    op.create_index(op.f("ix_vocab_items_category"), "vocab_items", ["category"])
    op.create_index(op.f("ix_vocab_items_frequency_rank"), "vocab_items", ["frequency_rank"])

    op.create_table(
        "vocab_srs_cards",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("vocab_id", sa.Integer(), nullable=False),
        sa.Column("state", sa.String(length=16), nullable=False),
        sa.Column("ease_factor", sa.Float(), nullable=False),
        sa.Column("interval_days", sa.Integer(), nullable=False),
        sa.Column("repetitions", sa.Integer(), nullable=False),
        sa.Column("lapses", sa.Integer(), nullable=False),
        sa.Column("due_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("last_reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["vocab_id"], ["vocab_items.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "vocab_id", name="uq_vocab_srs_user_vocab"),
    )
    op.create_index(op.f("ix_vocab_srs_cards_user_id"), "vocab_srs_cards", ["user_id"])

    op.create_table(
        "vocab_review_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("card_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("is_correct", sa.Boolean(), nullable=False),
        sa.Column("rating", sa.String(length=16), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["card_id"], ["vocab_srs_cards.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_vocab_review_logs_user_id"), "vocab_review_logs", ["user_id"])

    op.create_table(
        "kanji_items",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("item_type", sa.String(length=16), nullable=False),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("character", sa.String(length=16), nullable=False),
        sa.Column("meaning", sa.String(length=128), nullable=False),
        sa.Column("onyomi", sa.String(length=64), nullable=False),
        sa.Column("kunyomi", sa.String(length=64), nullable=False),
        sa.Column("radicals", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("mnemonic", sa.Text(), nullable=False),
        sa.Column("stroke_count", sa.Integer(), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("item_type", "character", name="uq_kanji_type_character"),
    )
    op.create_index(op.f("ix_kanji_items_category"), "kanji_items", ["category"])
    op.create_index(op.f("ix_kanji_items_item_type"), "kanji_items", ["item_type"])
    op.create_index(op.f("ix_kanji_items_sort_order"), "kanji_items", ["sort_order"])

    op.create_table(
        "kanji_srs_cards",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("kanji_id", sa.Integer(), nullable=False),
        sa.Column("state", sa.String(length=16), nullable=False),
        sa.Column("ease_factor", sa.Float(), nullable=False),
        sa.Column("interval_days", sa.Integer(), nullable=False),
        sa.Column("repetitions", sa.Integer(), nullable=False),
        sa.Column("lapses", sa.Integer(), nullable=False),
        sa.Column("due_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("last_reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["kanji_id"], ["kanji_items.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "kanji_id", name="uq_kanji_srs_user_kanji"),
    )
    op.create_index(op.f("ix_kanji_srs_cards_user_id"), "kanji_srs_cards", ["user_id"])

    op.create_table(
        "kanji_review_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("card_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("is_correct", sa.Boolean(), nullable=False),
        sa.Column("rating", sa.String(length=16), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["card_id"], ["kanji_srs_cards.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_kanji_review_logs_user_id"), "kanji_review_logs", ["user_id"])


def downgrade() -> None:
    op.drop_index(op.f("ix_kanji_review_logs_user_id"), table_name="kanji_review_logs")
    op.drop_table("kanji_review_logs")
    op.drop_index(op.f("ix_kanji_srs_cards_user_id"), table_name="kanji_srs_cards")
    op.drop_table("kanji_srs_cards")
    op.drop_index(op.f("ix_kanji_items_sort_order"), table_name="kanji_items")
    op.drop_index(op.f("ix_kanji_items_item_type"), table_name="kanji_items")
    op.drop_index(op.f("ix_kanji_items_category"), table_name="kanji_items")
    op.drop_table("kanji_items")
    op.drop_index(op.f("ix_vocab_review_logs_user_id"), table_name="vocab_review_logs")
    op.drop_table("vocab_review_logs")
    op.drop_index(op.f("ix_vocab_srs_cards_user_id"), table_name="vocab_srs_cards")
    op.drop_table("vocab_srs_cards")
    op.drop_index(op.f("ix_vocab_items_frequency_rank"), table_name="vocab_items")
    op.drop_index(op.f("ix_vocab_items_category"), table_name="vocab_items")
    op.drop_table("vocab_items")
