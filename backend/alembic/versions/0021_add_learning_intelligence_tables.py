"""Add concept_progress, concept_evidence, and world_readiness_snapshots tables.

Revision ID: 0021
Revises: 0020
Create Date: 2026-12-29
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0021"
down_revision = "0020"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = set(inspector.get_table_names())

    if "concept_progress" not in existing:
        op.create_table(
            "concept_progress",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
            sa.Column(
                "user_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("concept_id", sa.String(length=160), nullable=False),
            sa.Column("category", sa.String(length=32), nullable=False),
            sa.Column("state", sa.String(length=32), nullable=False, server_default="not_started"),
            sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("correct", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("independent_attempts", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("independent_correct", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("hinted_attempts", sa.Integer(), nullable=False, server_default="0"),
            sa.Column(
                "formats_passed",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=False,
                server_default=sa.text("'[]'::jsonb"),
            ),
            sa.Column(
                "evidence_types_passed",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=False,
                server_default=sa.text("'[]'::jsonb"),
            ),
            sa.Column(
                "recent_prompt_hashes",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=False,
                server_default=sa.text("'[]'::jsonb"),
            ),
            sa.Column("distinct_correct_days", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("last_correct_date", sa.Date(), nullable=True),
            sa.Column("consecutive_errors", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("confidence_score", sa.Float(), nullable=False, server_default="0"),
            sa.Column("ever_mastered", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("mastered_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("reinforcement_reason", sa.Text(), nullable=False, server_default=""),
            sa.Column(
                "last_practiced_at",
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
            sa.UniqueConstraint("user_id", "concept_id", name="uq_concept_progress_user_concept"),
        )
        op.create_index("ix_concept_progress_user_id", "concept_progress", ["user_id"])
        op.create_index("ix_concept_progress_concept_id", "concept_progress", ["concept_id"])
        op.create_index("ix_concept_progress_category", "concept_progress", ["category"])
        op.create_index("ix_concept_progress_state", "concept_progress", ["state"])

    if "concept_evidence" not in existing:
        op.create_table(
            "concept_evidence",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
            sa.Column(
                "user_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("concept_id", sa.String(length=160), nullable=False),
            sa.Column("evidence_type", sa.String(length=32), nullable=False),
            sa.Column("question_type", sa.String(length=40), nullable=False, server_default="multiple_choice"),
            sa.Column("is_correct", sa.Boolean(), nullable=False),
            sa.Column("used_hint", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("difficulty", sa.String(length=16), nullable=False, server_default="medium"),
            sa.Column("source_context", sa.String(length=64), nullable=False, server_default="lesson"),
            sa.Column("prompt_hash", sa.String(length=40), nullable=False, server_default=""),
            sa.Column("mistake_type", sa.String(length=40), nullable=False, server_default=""),
            sa.Column("selected_answer", sa.String(length=240), nullable=False, server_default=""),
            sa.Column("expected_answer", sa.String(length=240), nullable=False, server_default=""),
            sa.Column("confused_with_concept_id", sa.String(length=160), nullable=True),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.text("now()"),
            ),
        )
        op.create_index("ix_concept_evidence_user_id", "concept_evidence", ["user_id"])
        op.create_index("ix_concept_evidence_concept_id", "concept_evidence", ["concept_id"])
        op.create_index("ix_concept_evidence_evidence_type", "concept_evidence", ["evidence_type"])
        op.create_index("ix_concept_evidence_confused_with_concept_id", "concept_evidence", ["confused_with_concept_id"])
        op.create_index("ix_concept_evidence_created_at", "concept_evidence", ["created_at"])

    if "world_readiness_snapshots" not in existing:
        op.create_table(
            "world_readiness_snapshots",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
            sa.Column(
                "user_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("world_number", sa.Integer(), nullable=False),
            sa.Column("readiness_state", sa.String(length=24), nullable=False),
            sa.Column("mastery_coverage_pct", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("completion_pct", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("retention_pct", sa.Integer(), nullable=True),
            sa.Column("weak_concept_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("due_review_count", sa.Integer(), nullable=False, server_default="0"),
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
        op.create_index("ix_world_readiness_snapshots_user_id", "world_readiness_snapshots", ["user_id"])
        op.create_index("ix_world_readiness_snapshots_world_number", "world_readiness_snapshots", ["world_number"])
        op.create_index("ix_world_readiness_snapshots_created_at", "world_readiness_snapshots", ["created_at"])


def downgrade() -> None:
    op.drop_table("world_readiness_snapshots")
    op.drop_table("concept_evidence")
    op.drop_table("concept_progress")
