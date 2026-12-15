"""Add JLPT Preparation Center & Exam Simulator tables."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0015"
down_revision: Union[str, None] = "0014"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "user_jlpt_profiles",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
            nullable=False,
        ),
        sa.Column("target_level", sa.Integer(), nullable=False, server_default="5"),
        sa.Column("daily_challenge_date", sa.String(length=16), nullable=True),
        sa.Column("daily_challenge_streak", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )

    op.create_table(
        "jlpt_questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("question_code", sa.String(length=64), nullable=False, unique=True),
        sa.Column("jlpt_level", sa.Integer(), nullable=False),
        sa.Column("category", sa.String(length=24), nullable=False),
        sa.Column("sub_type", sa.String(length=36), nullable=False, server_default="general"),
        sa.Column("topic", sa.String(length=48), nullable=False, server_default="general"),
        sa.Column("difficulty", sa.Integer(), nullable=False, server_default="2"),
        sa.Column("prompt", sa.Text(), nullable=False),
        sa.Column("passage_title", sa.String(length=160), nullable=True),
        sa.Column("passage", sa.Text(), nullable=True),
        sa.Column("passage_reading", sa.Text(), nullable=True),
        sa.Column("audio_text", sa.Text(), nullable=True),
        sa.Column("audio_reading", sa.Text(), nullable=True),
        sa.Column(
            "options",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("correct_index", sa.Integer(), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column(
            "distractor_notes",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "related_vocab",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "related_kanji",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("related_grammar", sa.String(length=120), nullable=True),
        sa.Column("estimated_seconds", sa.Integer(), nullable=False, server_default="45"),
        sa.Column("provenance", sa.String(length=80), nullable=False, server_default="tulumi_jlpt_original"),
        sa.Column("review_status", sa.String(length=24), nullable=False, server_default="verified"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_jlpt_questions_code", "jlpt_questions", ["question_code"])
    op.create_index("ix_jlpt_questions_level", "jlpt_questions", ["jlpt_level"])
    op.create_index("ix_jlpt_questions_category", "jlpt_questions", ["category"])
    op.create_index("ix_jlpt_questions_topic", "jlpt_questions", ["topic"])
    op.create_index("ix_jlpt_questions_difficulty", "jlpt_questions", ["difficulty"])

    op.create_table(
        "jlpt_question_stats",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "question_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("jlpt_questions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("correct", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("avg_response_ms", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_correct", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("consecutive_correct", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("mastered", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column(
            "last_seen_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("user_id", "question_id", name="uq_jlpt_question_stat_user_q"),
    )
    op.create_index("ix_jlpt_question_stats_user_id", "jlpt_question_stats", ["user_id"])
    op.create_index("ix_jlpt_question_stats_question_id", "jlpt_question_stats", ["question_id"])

    op.create_table(
        "jlpt_exam_attempts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("jlpt_level", sa.Integer(), nullable=False),
        sa.Column("exam_type", sa.String(length=24), nullable=False),
        sa.Column("mode", sa.String(length=16), nullable=False, server_default="exam"),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="in_progress"),
        sa.Column("time_limit_seconds", sa.Integer(), nullable=False, server_default="1800"),
        sa.Column("elapsed_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "sections_config",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "question_ids",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("total_questions", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("correct_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("raw_accuracy_pct", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("estimated_scaled_score", sa.Integer(), nullable=True),
        sa.Column(
            "section_scores",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("passed_simulated", sa.Boolean(), nullable=True),
        sa.Column("readiness_classification", sa.String(length=48), nullable=True),
        sa.Column("xp_awarded", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "started_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_jlpt_exam_attempts_user_id", "jlpt_exam_attempts", ["user_id"])
    op.create_index("ix_jlpt_exam_attempts_level", "jlpt_exam_attempts", ["jlpt_level"])
    op.create_index("ix_jlpt_exam_attempts_status", "jlpt_exam_attempts", ["status"])
    op.create_index("ix_jlpt_exam_attempts_started_at", "jlpt_exam_attempts", ["started_at"])

    op.create_table(
        "jlpt_exam_responses",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "attempt_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("jlpt_exam_attempts.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "question_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("jlpt_questions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("section_key", sa.String(length=32), nullable=False),
        sa.Column("question_order", sa.Integer(), nullable=False),
        sa.Column("selected_index", sa.Integer(), nullable=True),
        sa.Column("is_correct", sa.Boolean(), nullable=True),
        sa.Column("flagged", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("response_ms", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("audio_plays", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("attempt_id", "question_id", name="uq_jlpt_exam_resp_attempt_q"),
    )
    op.create_index("ix_jlpt_exam_responses_attempt_id", "jlpt_exam_responses", ["attempt_id"])
    op.create_index("ix_jlpt_exam_responses_question_id", "jlpt_exam_responses", ["question_id"])


def downgrade() -> None:
    op.drop_table("jlpt_exam_responses")
    op.drop_table("jlpt_exam_attempts")
    op.drop_table("jlpt_question_stats")
    op.drop_table("jlpt_questions")
    op.drop_table("user_jlpt_profiles")
