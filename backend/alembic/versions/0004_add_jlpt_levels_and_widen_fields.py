"""add jlpt_level, source attribution, and widen text columns

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-14 22:05:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004"
down_revision: str | Sequence[str] | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "vocab_items",
        sa.Column("jlpt_level", sa.Integer(), nullable=False, server_default="5"),
    )
    op.create_index(op.f("ix_vocab_items_jlpt_level"), "vocab_items", ["jlpt_level"])
    op.alter_column("vocab_items", "word", type_=sa.String(length=128))
    op.alter_column("vocab_items", "reading", type_=sa.String(length=128))
    op.alter_column("vocab_items", "meaning", type_=sa.Text())
    op.alter_column("vocab_items", "part_of_speech", type_=sa.String(length=64))
    op.add_column(
        "vocab_items",
        sa.Column("source_name", sa.String(length=64), nullable=False, server_default="openjlpt"),
    )
    op.add_column("vocab_items", sa.Column("source_id", sa.String(length=64), nullable=True))
    op.create_index(op.f("ix_vocab_items_source_id"), "vocab_items", ["source_id"])
    op.add_column("vocab_items", sa.Column("jmdict_id", sa.Integer(), nullable=True))
    op.create_index(op.f("ix_vocab_items_jmdict_id"), "vocab_items", ["jmdict_id"])
    op.add_column(
        "vocab_items",
        sa.Column(
            "examples",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
    )

    op.add_column(
        "kanji_items",
        sa.Column("jlpt_level", sa.Integer(), nullable=False, server_default="5"),
    )
    op.create_index(op.f("ix_kanji_items_jlpt_level"), "kanji_items", ["jlpt_level"])
    op.alter_column("kanji_items", "meaning", type_=sa.Text())
    op.alter_column("kanji_items", "onyomi", type_=sa.String(length=128))
    op.alter_column("kanji_items", "kunyomi", type_=sa.String(length=128))
    op.add_column(
        "kanji_items",
        sa.Column("source_name", sa.String(length=64), nullable=False, server_default="openjlpt"),
    )
    op.add_column("kanji_items", sa.Column("source_id", sa.String(length=64), nullable=True))
    op.create_index(op.f("ix_kanji_items_source_id"), "kanji_items", ["source_id"])
    op.add_column(
        "kanji_items",
        sa.Column(
            "example_words",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
    )


def downgrade() -> None:
    op.drop_column("kanji_items", "example_words")
    op.drop_index(op.f("ix_kanji_items_source_id"), table_name="kanji_items")
    op.drop_column("kanji_items", "source_id")
    op.drop_column("kanji_items", "source_name")
    op.drop_index(op.f("ix_kanji_items_jlpt_level"), table_name="kanji_items")
    op.drop_column("kanji_items", "jlpt_level")

    op.drop_column("vocab_items", "examples")
    op.drop_index(op.f("ix_vocab_items_jmdict_id"), table_name="vocab_items")
    op.drop_column("vocab_items", "jmdict_id")
    op.drop_index(op.f("ix_vocab_items_source_id"), table_name="vocab_items")
    op.drop_column("vocab_items", "source_id")
    op.drop_column("vocab_items", "source_name")
    op.drop_index(op.f("ix_vocab_items_jlpt_level"), table_name="vocab_items")
    op.drop_column("vocab_items", "jlpt_level")
