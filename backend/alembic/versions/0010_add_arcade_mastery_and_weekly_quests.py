"""Add item_mastery, arcade_progress, arcade_sessions, and user_weekly_challenges tables.

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-15
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "item_mastery",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("item_type", sa.String(24), nullable=False),
        sa.Column("item_id", sa.String(96), nullable=False),
        sa.Column("skill", sa.String(24), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("correct", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("mastery_score", sa.Float(), nullable=False, server_default="0"),
        sa.Column("streak", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("distinct_correct_days", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_correct_date", sa.Date(), nullable=True),
        sa.Column("is_mastered", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column(
            "last_practiced_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint(
            "user_id",
            "item_type",
            "item_id",
            "skill",
            name="uq_item_mastery_user_item_skill",
        ),
    )
    op.create_index("ix_item_mastery_user_id", "item_mastery", ["user_id"])
    op.create_index("ix_item_mastery_item_type", "item_mastery", ["item_type"])
    op.create_index("ix_item_mastery_item_id", "item_mastery", ["item_id"])
    op.create_index("ix_item_mastery_skill", "item_mastery", ["skill"])

    op.create_table(
        "arcade_progress",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("game_id", sa.String(32), nullable=False),
        sa.Column("unlocked_tier", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("games_played", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("best_score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("best_accuracy", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("best_streak", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("best_speed_ms", sa.Integer(), nullable=True),
        sa.Column(
            "personal_bests",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="{}",
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint("user_id", "game_id", name="uq_arcade_progress_user_game"),
    )
    op.create_index("ix_arcade_progress_user_id", "arcade_progress", ["user_id"])
    op.create_index("ix_arcade_progress_game_id", "arcade_progress", ["game_id"])

    op.create_table(
        "arcade_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("game_id", sa.String(32), nullable=False),
        sa.Column("difficulty", sa.String(16), nullable=False, server_default="beginner"),
        sa.Column("timed", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("total_questions", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("correct_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("accuracy_pct", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("best_streak", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("avg_response_ms", sa.Integer(), nullable=True),
        sa.Column("xp_awarded", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_arcade_sessions_user_id", "arcade_sessions", ["user_id"])
    op.create_index("ix_arcade_sessions_game_id", "arcade_sessions", ["game_id"])
    op.create_index("ix_arcade_sessions_created_at", "arcade_sessions", ["created_at"])

    op.create_table(
        "user_weekly_challenges",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("week_start_date", sa.Date(), nullable=False),
        sa.Column("challenge_code", sa.String(64), nullable=False),
        sa.Column("progress", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("target", sa.Integer(), nullable=False),
        sa.Column("completed", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("xp_reward", sa.Integer(), nullable=False, server_default="60"),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint(
            "user_id",
            "week_start_date",
            "challenge_code",
            name="uq_user_weekly_challenge",
        ),
    )
    op.create_index("ix_user_weekly_challenges_user_id", "user_weekly_challenges", ["user_id"])
    op.create_index(
        "ix_user_weekly_challenges_week_start_date",
        "user_weekly_challenges",
        ["week_start_date"],
    )


def downgrade() -> None:
    op.drop_table("user_weekly_challenges")
    op.drop_table("arcade_sessions")
    op.drop_table("arcade_progress")
    op.drop_table("item_mastery")
