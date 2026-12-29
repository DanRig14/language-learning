"""Extend notification preferences and delivery logs for Smart Daily Notifications and add saved_notification_phrases.

Revision ID: 0020
Revises: 0019
Create Date: 2026-12-29
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0020"
down_revision: Union[str, None] = "0019"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    existing_tables = set(insp.get_table_names())

    if "notification_preferences" in existing_tables:
        pref_cols = {c["name"] for c in insp.get_columns("notification_preferences")}
        new_pref_cols = [
            (
                "japanese_surprises_enabled",
                sa.Column(
                    "japanese_surprises_enabled",
                    sa.Boolean(),
                    nullable=False,
                    server_default=sa.text("true"),
                ),
            ),
            (
                "japanese_only_enabled",
                sa.Column(
                    "japanese_only_enabled",
                    sa.Boolean(),
                    nullable=False,
                    server_default=sa.text("true"),
                ),
            ),
            (
                "mixed_enabled",
                sa.Column(
                    "mixed_enabled",
                    sa.Boolean(),
                    nullable=False,
                    server_default=sa.text("true"),
                ),
            ),
            (
                "language_mode",
                sa.Column(
                    "language_mode",
                    sa.String(length=24),
                    nullable=False,
                    server_default=sa.text("'auto'"),
                ),
            ),
            (
                "english_weight",
                sa.Column(
                    "english_weight",
                    sa.Integer(),
                    nullable=False,
                    server_default=sa.text("40"),
                ),
            ),
            (
                "mixed_weight",
                sa.Column(
                    "mixed_weight",
                    sa.Integer(),
                    nullable=False,
                    server_default=sa.text("35"),
                ),
            ),
            (
                "japanese_only_weight",
                sa.Column(
                    "japanese_only_weight",
                    sa.Integer(),
                    nullable=False,
                    server_default=sa.text("25"),
                ),
            ),
            (
                "enabled_categories",
                sa.Column(
                    "enabled_categories",
                    postgresql.JSONB(astext_type=sa.Text()),
                    nullable=True,
                ),
            ),
            (
                "hemisphere",
                sa.Column(
                    "hemisphere",
                    sa.String(length=16),
                    nullable=False,
                    server_default=sa.text("'north'"),
                ),
            ),
        ]
        for col_name, col in new_pref_cols:
            if col_name not in pref_cols:
                op.add_column("notification_preferences", col)

    if "notification_delivery_logs" in existing_tables:
        log_cols = {c["name"] for c in insp.get_columns("notification_delivery_logs")}
        new_log_cols = [
            ("message_id", sa.Column("message_id", sa.String(length=64), nullable=True)),
            ("category", sa.Column("category", sa.String(length=40), nullable=True)),
            ("language_mode", sa.Column("language_mode", sa.String(length=24), nullable=True)),
            (
                "japanese_expression",
                sa.Column("japanese_expression", sa.String(length=160), nullable=True),
            ),
            ("title", sa.Column("title", sa.String(length=160), nullable=True)),
            ("body", sa.Column("body", sa.String(length=320), nullable=True)),
            ("slot_key", sa.Column("slot_key", sa.String(length=24), nullable=True)),
        ]
        for col_name, col in new_log_cols:
            if col_name not in log_cols:
                op.add_column("notification_delivery_logs", col)
        existing_indexes = {idx["name"] for idx in insp.get_indexes("notification_delivery_logs")}
        if "ix_notification_delivery_logs_message_id" not in existing_indexes:
            op.create_index(
                "ix_notification_delivery_logs_message_id",
                "notification_delivery_logs",
                ["message_id"],
            )

    if "saved_notification_phrases" not in existing_tables:
        op.create_table(
            "saved_notification_phrases",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column(
                "user_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("phrase_id", sa.String(length=64), nullable=False),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.UniqueConstraint(
                "user_id", "phrase_id", name="uq_saved_notif_phrase_user_phrase"
            ),
        )
        op.create_index(
            "ix_saved_notification_phrases_user_id",
            "saved_notification_phrases",
            ["user_id"],
        )
        op.create_index(
            "ix_saved_notification_phrases_phrase_id",
            "saved_notification_phrases",
            ["phrase_id"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    existing_tables = set(insp.get_table_names())

    if "saved_notification_phrases" in existing_tables:
        op.drop_table("saved_notification_phrases")

    if "notification_delivery_logs" in existing_tables:
        log_cols = {c["name"] for c in insp.get_columns("notification_delivery_logs")}
        for col_name in (
            "slot_key",
            "body",
            "title",
            "japanese_expression",
            "language_mode",
            "category",
            "message_id",
        ):
            if col_name in log_cols:
                op.drop_column("notification_delivery_logs", col_name)

    if "notification_preferences" in existing_tables:
        pref_cols = {c["name"] for c in insp.get_columns("notification_preferences")}
        for col_name in (
            "hemisphere",
            "enabled_categories",
            "japanese_only_weight",
            "mixed_weight",
            "english_weight",
            "language_mode",
            "mixed_enabled",
            "japanese_only_enabled",
            "japanese_surprises_enabled",
        ):
            if col_name in pref_cols:
                op.drop_column("notification_preferences", col_name)
