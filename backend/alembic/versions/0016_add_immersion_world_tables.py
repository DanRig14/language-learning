"""Add Japanese Immersion World tables.

Revision ID: 0016
Revises: 0015
Create Date: 2026-12-15
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0016"
down_revision: Union[str, None] = "0015"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "immersion_scenarios",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("slug", sa.String(length=80), nullable=False, unique=True),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("jp_title", sa.String(length=120), nullable=False),
        sa.Column("category", sa.String(length=40), nullable=False),
        sa.Column("location_tag", sa.String(length=60), nullable=False),
        sa.Column("setting_description", sa.Text(), nullable=False),
        sa.Column("background_context", sa.Text(), nullable=False),
        sa.Column("jlpt_level", sa.Integer(), nullable=False),
        sa.Column("difficulty_label", sa.String(length=40), nullable=False),
        sa.Column("estimated_minutes", sa.Integer(), nullable=False, server_default="6"),
        sa.Column("politeness_register", sa.String(length=40), nullable=False, server_default="polite"),
        sa.Column("character_name", sa.String(length=80), nullable=False),
        sa.Column("character_jp_name", sa.String(length=80), nullable=False),
        sa.Column("character_role", sa.String(length=100), nullable=False),
        sa.Column("character_personality", sa.Text(), nullable=False),
        sa.Column("character_gender", sa.String(length=16), nullable=False, server_default="female"),
        sa.Column("required_vocab", sa.JSON(), nullable=False),
        sa.Column("grammar_targets", sa.JSON(), nullable=False),
        sa.Column("objectives", sa.JSON(), nullable=False),
        sa.Column("stages", sa.JSON(), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_immersion_scenarios_slug", "immersion_scenarios", ["slug"], unique=True)
    op.create_index("ix_immersion_scenarios_category", "immersion_scenarios", ["category"])
    op.create_index("ix_immersion_scenarios_jlpt_level", "immersion_scenarios", ["jlpt_level"])

    op.create_table(
        "immersion_attempts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "scenario_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("immersion_scenarios.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("mode", sa.String(length=24), nullable=False, server_default="guided"),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="in_progress"),
        sa.Column("current_stage_index", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("completed_objective_ids", sa.JSON(), nullable=False),
        sa.Column("context_memory", sa.JSON(), nullable=False),
        sa.Column("accuracy_pct", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("naturalness_score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("politeness_score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("listening_replays", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("xp_awarded", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("summary_report", sa.JSON(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_immersion_attempts_user_id", "immersion_attempts", ["user_id"])
    op.create_index("ix_immersion_attempts_scenario_id", "immersion_attempts", ["scenario_id"])

    op.create_table(
        "immersion_turn_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "attempt_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("immersion_attempts.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("stage_index", sa.Integer(), nullable=False),
        sa.Column("stage_key", sa.String(length=60), nullable=False),
        sa.Column("npc_japanese", sa.Text(), nullable=False),
        sa.Column("learner_response", sa.Text(), nullable=False),
        sa.Column("input_method", sa.String(length=24), nullable=False, server_default="text"),
        sa.Column("evaluation_verdict", sa.String(length=48), nullable=False),
        sa.Column("score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("passed_stage", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("corrected_japanese", sa.Text(), nullable=True),
        sa.Column("more_natural_alternative", sa.Text(), nullable=True),
        sa.Column("feedback", sa.Text(), nullable=False),
        sa.Column("grammar_note", sa.Text(), nullable=True),
        sa.Column("politeness_note", sa.Text(), nullable=True),
        sa.Column("npc_reaction_japanese", sa.Text(), nullable=False),
        sa.Column("npc_reaction_english", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_immersion_turn_logs_attempt_id", "immersion_turn_logs", ["attempt_id"])
    op.create_index("ix_immersion_turn_logs_user_id", "immersion_turn_logs", ["user_id"])

    op.create_table(
        "immersion_scenario_progress",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "scenario_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("immersion_scenarios.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("attempts_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("completed_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("best_score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("best_mode", sa.String(length=24), nullable=False, server_default="guided"),
        sa.Column("is_completed", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("is_mastered", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("objectives_completed_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_played_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "scenario_id", name="uq_immersion_user_scenario"),
    )
    op.create_index("ix_immersion_scenario_progress_user_id", "immersion_scenario_progress", ["user_id"])
    op.create_index(
        "ix_immersion_scenario_progress_scenario_id", "immersion_scenario_progress", ["scenario_id"]
    )

    op.create_table(
        "immersion_encountered_vocab",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "scenario_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("immersion_scenarios.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("word", sa.String(length=120), nullable=False),
        sa.Column("reading", sa.String(length=160), nullable=False),
        sa.Column("meaning", sa.Text(), nullable=False),
        sa.Column("saved_to_srs", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("encounter_count", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "word", name="uq_immersion_user_word"),
    )
    op.create_index("ix_immersion_encountered_vocab_user_id", "immersion_encountered_vocab", ["user_id"])


def downgrade() -> None:
    op.drop_table("immersion_encountered_vocab")
    op.drop_table("immersion_scenario_progress")
    op.drop_table("immersion_turn_logs")
    op.drop_table("immersion_attempts")
    op.drop_table("immersion_scenarios")
