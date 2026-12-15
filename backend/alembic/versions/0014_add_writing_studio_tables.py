"""Add writing_journal_entries and writing_practice_logs tables."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0014"
down_revision: Union[str, None] = "0013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "writing_journal_entries",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("prompt_slug", sa.String(length=80), nullable=True),
        sa.Column("level", sa.String(length=16), nullable=False, server_default="n5"),
        sa.Column("content_japanese", sa.Text(), nullable=False),
        sa.Column("corrected_japanese", sa.Text(), nullable=True),
        sa.Column(
            "feedback_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("character_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_writing_journal_entries_user_id", "writing_journal_entries", ["user_id"])
    op.create_index("ix_writing_journal_entries_prompt_slug", "writing_journal_entries", ["prompt_slug"])
    op.create_index("ix_writing_journal_entries_created_at", "writing_journal_entries", ["created_at"])

    op.create_table(
        "writing_practice_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("skill_domain", sa.String(length=32), nullable=False),
        sa.Column("item_id", sa.String(length=96), nullable=False),
        sa.Column("level", sa.String(length=16), nullable=False, server_default="beginner"),
        sa.Column("score_pct", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("passed", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("xp_awarded", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "details",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_writing_practice_logs_user_id", "writing_practice_logs", ["user_id"])
    op.create_index("ix_writing_practice_logs_skill_domain", "writing_practice_logs", ["skill_domain"])
    op.create_index("ix_writing_practice_logs_item_id", "writing_practice_logs", ["item_id"])
    op.create_index("ix_writing_practice_logs_created_at", "writing_practice_logs", ["created_at"])


def downgrade() -> None:
    op.drop_table("writing_practice_logs")
    op.drop_table("writing_journal_entries")
