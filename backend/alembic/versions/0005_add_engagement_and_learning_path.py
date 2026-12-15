"""add engagement profiles, streaks, xp, achievements, and learning path progress

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-14 22:30:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0005"
down_revision: str | Sequence[str] | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "user_learning_profiles",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("total_xp", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("level", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("daily_xp_goal", sa.Integer(), nullable=False, server_default="20"),
        sa.Column("current_streak", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("longest_streak", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_active_date", sa.Date(), nullable=True),
        sa.Column("streak_freezes", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("streak_recovery_used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("missed_streak_backup", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("missed_streak_date", sa.Date(), nullable=True),
        sa.Column("reminder_enabled", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("reminder_time", sa.Time(), nullable=False, server_default="09:00:00"),
        sa.Column("timezone", sa.String(length=64), nullable=False, server_default="UTC"),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )

    op.create_table(
        "daily_activity_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("activity_date", sa.Date(), nullable=False),
        sa.Column("xp_earned", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("reviews_completed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("lessons_completed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("meaningful_activity", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("freeze_used", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("recovered", sa.Boolean(), nullable=False, server_default="false"),
        sa.UniqueConstraint("user_id", "activity_date", name="uq_daily_activity_user_date"),
    )
    op.create_index(
        op.f("ix_daily_activity_logs_user_id"), "daily_activity_logs", ["user_id"]
    )
    op.create_index(
        op.f("ix_daily_activity_logs_activity_date"), "daily_activity_logs", ["activity_date"]
    )

    op.create_table(
        "xp_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("source_type", sa.String(length=32), nullable=False),
        sa.Column("source_id", sa.String(length=64), nullable=False, server_default=""),
        sa.Column("xp_amount", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index(op.f("ix_xp_events_user_id"), "xp_events", ["user_id"])
    op.create_index(op.f("ix_xp_events_source_type"), "xp_events", ["source_type"])
    op.create_index(op.f("ix_xp_events_created_at"), "xp_events", ["created_at"])

    op.create_table(
        "user_daily_challenges",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("activity_date", sa.Date(), nullable=False),
        sa.Column("challenge_code", sa.String(length=64), nullable=False),
        sa.Column("progress", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("target", sa.Integer(), nullable=False),
        sa.Column("completed", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("xp_reward", sa.Integer(), nullable=False, server_default="20"),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint(
            "user_id", "activity_date", "challenge_code", name="uq_user_daily_challenge"
        ),
    )
    op.create_index(
        op.f("ix_user_daily_challenges_user_id"), "user_daily_challenges", ["user_id"]
    )
    op.create_index(
        op.f("ix_user_daily_challenges_activity_date"),
        "user_daily_challenges",
        ["activity_date"],
    )

    op.create_table(
        "achievements",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("code", sa.String(length=64), nullable=False, unique=True),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("title", sa.String(length=128), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("badge_icon", sa.String(length=32), nullable=False, server_default="🏅"),
        sa.Column("threshold", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("xp_reward", sa.Integer(), nullable=False, server_default="25"),
    )
    op.create_index(op.f("ix_achievements_category"), "achievements", ["category"])

    op.create_table(
        "user_achievements",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "achievement_id",
            sa.Integer(),
            sa.ForeignKey("achievements.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "unlocked_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("user_id", "achievement_id", name="uq_user_achievement"),
    )
    op.create_index(op.f("ix_user_achievements_user_id"), "user_achievements", ["user_id"])

    op.create_table(
        "learning_path_progress",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("chapter_number", sa.Integer(), nullable=False),
        sa.Column("lesson_slug", sa.String(length=64), nullable=False),
        sa.Column("score", sa.Integer(), nullable=False, server_default="100"),
        sa.Column(
            "completed_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("user_id", "lesson_slug", name="uq_user_path_lesson"),
    )
    op.create_index(
        op.f("ix_learning_path_progress_user_id"), "learning_path_progress", ["user_id"]
    )
    op.create_index(
        op.f("ix_learning_path_progress_chapter_number"),
        "learning_path_progress",
        ["chapter_number"],
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_learning_path_progress_chapter_number"),
        table_name="learning_path_progress",
    )
    op.drop_index(
        op.f("ix_learning_path_progress_user_id"), table_name="learning_path_progress"
    )
    op.drop_table("learning_path_progress")

    op.drop_index(op.f("ix_user_achievements_user_id"), table_name="user_achievements")
    op.drop_table("user_achievements")
    op.drop_index(op.f("ix_achievements_category"), table_name="achievements")
    op.drop_table("achievements")

    op.drop_index(
        op.f("ix_user_daily_challenges_activity_date"), table_name="user_daily_challenges"
    )
    op.drop_index(
        op.f("ix_user_daily_challenges_user_id"), table_name="user_daily_challenges"
    )
    op.drop_table("user_daily_challenges")

    op.drop_index(op.f("ix_xp_events_created_at"), table_name="xp_events")
    op.drop_index(op.f("ix_xp_events_source_type"), table_name="xp_events")
    op.drop_index(op.f("ix_xp_events_user_id"), table_name="xp_events")
    op.drop_table("xp_events")

    op.drop_index(
        op.f("ix_daily_activity_logs_activity_date"), table_name="daily_activity_logs"
    )
    op.drop_index(op.f("ix_daily_activity_logs_user_id"), table_name="daily_activity_logs")
    op.drop_table("daily_activity_logs")
    op.drop_table("user_learning_profiles")
