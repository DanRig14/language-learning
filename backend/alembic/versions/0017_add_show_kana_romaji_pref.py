"""Add show_kana_romaji preference to user_learning_profiles.

Revision ID: 0017
Revises: 0016
Create Date: 2026-12-17
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0017"
down_revision: Union[str, None] = "0016"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    existing_cols = {c["name"] for c in insp.get_columns("user_learning_profiles")}
    if "show_kana_romaji" not in existing_cols:
        op.add_column(
            "user_learning_profiles",
            sa.Column(
                "show_kana_romaji",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("true"),
            ),
        )


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    existing_cols = {c["name"] for c in insp.get_columns("user_learning_profiles")}
    if "show_kana_romaji" in existing_cols:
        op.drop_column("user_learning_profiles", "show_kana_romaji")
