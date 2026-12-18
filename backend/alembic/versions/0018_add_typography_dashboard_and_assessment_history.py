"""Add font_size, jp_font_size, dashboard_layout to user_learning_profiles and create island_assessment_attempts.

Revision ID: 0018
Revises: 0017
Create Date: 2026-12-17
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0018"
down_revision: Union[str, None] = "0017"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    existing_cols = {c["name"] for c in insp.get_columns("user_learning_profiles")}

    if "font_size" not in existing_cols:
        op.add_column(
            "user_learning_profiles",
            sa.Column(
                "font_size",
                sa.String(length=16),
                nullable=False,
                server_default=sa.text("'default'"),
            ),
        )
    if "jp_font_size" not in existing_cols:
        op.add_column(
            "user_learning_profiles",
            sa.Column(
                "jp_font_size",
                sa.String(length=16),
                nullable=False,
                server_default=sa.text("'default'"),
            ),
        )
    if "dashboard_layout" not in existing_cols:
        op.add_column(
            "user_learning_profiles",
            sa.Column(
                "dashboard_layout",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=True,
            ),
        )

    existing_tables = set(insp.get_table_names())
    if "island_assessment_attempts" not in existing_tables:
        op.create_table(
            "island_assessment_attempts",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column(
                "user_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("chapter_number", sa.Integer(), nullable=False),
            sa.Column("challenge_slug", sa.String(length=64), nullable=False),
            sa.Column("score", sa.Integer(), nullable=False),
            sa.Column("passed", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )
        op.create_index(
            "ix_island_assessment_attempts_user_id",
            "island_assessment_attempts",
            ["user_id"],
        )
        op.create_index(
            "ix_island_assessment_attempts_chapter_number",
            "island_assessment_attempts",
            ["chapter_number"],
        )
        op.create_index(
            "ix_island_assessment_attempts_challenge_slug",
            "island_assessment_attempts",
            ["challenge_slug"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    existing_tables = set(insp.get_table_names())
    if "island_assessment_attempts" in existing_tables:
        op.drop_table("island_assessment_attempts")

    existing_cols = {c["name"] for c in insp.get_columns("user_learning_profiles")}
    if "dashboard_layout" in existing_cols:
        op.drop_column("user_learning_profiles", "dashboard_layout")
    if "jp_font_size" in existing_cols:
        op.drop_column("user_learning_profiles", "jp_font_size")
    if "font_size" in existing_cols:
        op.drop_column("user_learning_profiles", "font_size")
