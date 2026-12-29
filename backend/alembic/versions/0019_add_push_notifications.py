"""Add push_subscriptions, notification_preferences, and notification_delivery_logs tables.

Revision ID: 0019
Revises: 0018
Create Date: 2026-12-29
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0019"
down_revision: Union[str, None] = "0018"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    existing_tables = set(insp.get_table_names())

    if "push_subscriptions" not in existing_tables:
        op.create_table(
            "push_subscriptions",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column(
                "user_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("endpoint", sa.Text(), nullable=False),
            sa.Column("p256dh_key", sa.String(length=256), nullable=False),
            sa.Column("auth_secret", sa.String(length=128), nullable=False),
            sa.Column(
                "device_label",
                sa.String(length=120),
                nullable=False,
                server_default=sa.text("''"),
            ),
            sa.Column(
                "user_agent",
                sa.String(length=256),
                nullable=False,
                server_default=sa.text("''"),
            ),
            sa.Column(
                "is_active",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("true"),
            ),
            sa.Column(
                "failure_count",
                sa.Integer(),
                nullable=False,
                server_default=sa.text("0"),
            ),
            sa.Column("last_success_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_failure_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_failure_reason", sa.String(length=256), nullable=True),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.UniqueConstraint("endpoint", name="uq_push_subscriptions_endpoint"),
        )
        op.create_index(
            "ix_push_subscriptions_user_id",
            "push_subscriptions",
            ["user_id"],
        )
        op.create_index(
            "ix_push_subscriptions_user_active",
            "push_subscriptions",
            ["user_id", "is_active"],
        )

    if "notification_preferences" not in existing_tables:
        op.create_table(
            "notification_preferences",
            sa.Column(
                "user_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                primary_key=True,
            ),
            sa.Column(
                "push_enabled",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("false"),
            ),
            sa.Column(
                "daily_reminder_enabled",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("true"),
            ),
            sa.Column(
                "daily_reminder_time",
                sa.Time(),
                nullable=False,
                server_default=sa.text("'19:00:00'"),
            ),
            sa.Column(
                "streak_reminder_enabled",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("true"),
            ),
            sa.Column(
                "review_reminder_enabled",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("true"),
            ),
            sa.Column(
                "goal_reminder_enabled",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("true"),
            ),
            sa.Column(
                "weekly_summary_enabled",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("true"),
            ),
            sa.Column(
                "weekly_summary_day",
                sa.Integer(),
                nullable=False,
                server_default=sa.text("6"),
            ),
            sa.Column(
                "new_lesson_reminder_enabled",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("false"),
            ),
            sa.Column(
                "quiet_hours_enabled",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("true"),
            ),
            sa.Column(
                "quiet_hours_start",
                sa.Time(),
                nullable=False,
                server_default=sa.text("'22:00:00'"),
            ),
            sa.Column(
                "quiet_hours_end",
                sa.Time(),
                nullable=False,
                server_default=sa.text("'08:00:00'"),
            ),
            sa.Column(
                "timezone",
                sa.String(length=64),
                nullable=False,
                server_default=sa.text("'UTC'"),
            ),
            sa.Column(
                "max_notifications_per_day",
                sa.Integer(),
                nullable=False,
                server_default=sa.text("2"),
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )

    if "notification_delivery_logs" not in existing_tables:
        op.create_table(
            "notification_delivery_logs",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column(
                "user_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("notification_type", sa.String(length=40), nullable=False),
            sa.Column("dedupe_key", sa.String(length=128), nullable=False),
            sa.Column("local_date", sa.Date(), nullable=False),
            sa.Column(
                "status",
                sa.String(length=24),
                nullable=False,
                server_default=sa.text("'sent'"),
            ),
            sa.Column(
                "subscriptions_sent",
                sa.Integer(),
                nullable=False,
                server_default=sa.text("0"),
            ),
            sa.Column(
                "subscriptions_failed",
                sa.Integer(),
                nullable=False,
                server_default=sa.text("0"),
            ),
            sa.Column(
                "sent_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.UniqueConstraint("dedupe_key", name="uq_notification_delivery_dedupe"),
        )
        op.create_index(
            "ix_notification_delivery_user_id",
            "notification_delivery_logs",
            ["user_id"],
        )
        op.create_index(
            "ix_notification_delivery_local_date",
            "notification_delivery_logs",
            ["local_date"],
        )
        op.create_index(
            "ix_notification_delivery_user_date",
            "notification_delivery_logs",
            ["user_id", "local_date"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    existing_tables = set(insp.get_table_names())
    for tbl in (
        "notification_delivery_logs",
        "notification_preferences",
        "push_subscriptions",
    ):
        if tbl in existing_tables:
            op.drop_table(tbl)
