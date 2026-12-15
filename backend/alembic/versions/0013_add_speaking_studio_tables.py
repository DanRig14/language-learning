"""Add speaking_scenario_progress and speaking_session_logs tables."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0013"
down_revision: Union[str, None] = "0012"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "speaking_scenario_progress",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("scenario_slug", sa.String(length=80), nullable=False),
        sa.Column("mode", sa.String(length=24), nullable=False),
        sa.Column("level", sa.String(length=16), nullable=False),
        sa.Column("completed", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("best_score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("speaking_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint(
            "user_id",
            "scenario_slug",
            name="uq_speaking_scenario_progress_user_slug",
        ),
    )
    op.create_index("ix_speaking_scenario_progress_user_id", "speaking_scenario_progress", ["user_id"])
    op.create_index("ix_speaking_scenario_progress_scenario_slug", "speaking_scenario_progress", ["scenario_slug"])
    op.create_index("ix_speaking_scenario_progress_mode", "speaking_scenario_progress", ["mode"])
    op.create_index("ix_speaking_scenario_progress_level", "speaking_scenario_progress", ["level"])

    op.create_table(
        "speaking_session_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("mode", sa.String(length=24), nullable=False),
        sa.Column("scenario_slug", sa.String(length=80), nullable=False),
        sa.Column("level", sa.String(length=16), nullable=False),
        sa.Column("turns_completed", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("avg_match_score", sa.Integer(), nullable=False, default=0, server_default="0"),
        sa.Column("speaking_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("xp_awarded", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "feedback_summary",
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
    op.create_index("ix_speaking_session_logs_user_id", "speaking_session_logs", ["user_id"])
    op.create_index("ix_speaking_session_logs_mode", "speaking_session_logs", ["mode"])
    op.create_index("ix_speaking_session_logs_scenario_slug", "speaking_session_logs", ["scenario_slug"])
    op.create_index("ix_speaking_session_logs_level", "speaking_session_logs", ["level"])
    op.create_index("ix_speaking_session_logs_created_at", "speaking_session_logs", ["created_at"])


def downgrade() -> None:
    op.drop_table("speaking_session_logs")
    op.drop_table("speaking_scenario_progress")
