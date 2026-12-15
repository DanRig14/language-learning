"""Add listening_lesson_progress and listening_attempt_logs tables."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0011"
down_revision: Union[str, None] = "0010"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "listening_lesson_progress",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("lesson_slug", sa.String(length=80), nullable=False),
        sa.Column("level", sa.String(length=16), nullable=False),
        sa.Column("completed", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("best_score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("listening_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint(
            "user_id",
            "lesson_slug",
            name="uq_listening_lesson_progress_user_slug",
        ),
    )
    op.create_index(
        "ix_listening_lesson_progress_user_id",
        "listening_lesson_progress",
        ["user_id"],
    )
    op.create_index(
        "ix_listening_lesson_progress_lesson_slug",
        "listening_lesson_progress",
        ["lesson_slug"],
    )
    op.create_index(
        "ix_listening_lesson_progress_level",
        "listening_lesson_progress",
        ["level"],
    )

    op.create_table(
        "listening_attempt_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("lesson_slug", sa.String(length=80), nullable=False),
        sa.Column("exercise_type", sa.String(length=36), nullable=False),
        sa.Column("level", sa.String(length=16), nullable=False),
        sa.Column("total_questions", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("correct_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("accuracy_pct", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("listening_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("passed", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("xp_awarded", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "breakdown",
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
    op.create_index(
        "ix_listening_attempt_logs_user_id",
        "listening_attempt_logs",
        ["user_id"],
    )
    op.create_index(
        "ix_listening_attempt_logs_lesson_slug",
        "listening_attempt_logs",
        ["lesson_slug"],
    )
    op.create_index(
        "ix_listening_attempt_logs_exercise_type",
        "listening_attempt_logs",
        ["exercise_type"],
    )
    op.create_index(
        "ix_listening_attempt_logs_level",
        "listening_attempt_logs",
        ["level"],
    )
    op.create_index(
        "ix_listening_attempt_logs_created_at",
        "listening_attempt_logs",
        ["created_at"],
    )


def downgrade() -> None:
    op.drop_table("listening_attempt_logs")
    op.drop_table("listening_lesson_progress")
