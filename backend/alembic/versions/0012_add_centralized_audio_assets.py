"""Add centralized audio_assets and user_audio_preferences tables."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0012"
down_revision: Union[str, None] = "0011"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "audio_assets",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("text", sa.String(length=512), nullable=False),
        sa.Column("reading", sa.String(length=512), nullable=False),
        sa.Column("kanji", sa.String(length=256), nullable=True),
        sa.Column("audio_type", sa.String(length=24), nullable=False),
        sa.Column("source", sa.String(length=48), nullable=False),
        sa.Column("source_id", sa.String(length=255), nullable=False),
        sa.Column("original_url", sa.Text(), nullable=False),
        sa.Column("storage_path", sa.String(length=512), nullable=True),
        sa.Column("mime_type", sa.String(length=64), nullable=False, server_default="audio/ogg"),
        sa.Column("speaker_name", sa.String(length=128), nullable=True),
        sa.Column("speaker_gender", sa.String(length=16), nullable=False, server_default="unknown"),
        sa.Column("speaking_style", sa.String(length=64), nullable=False, server_default="standard"),
        sa.Column("pitch_accent", sa.String(length=64), nullable=True),
        sa.Column("license_name", sa.String(length=128), nullable=False),
        sa.Column("license_url", sa.Text(), nullable=True),
        sa.Column("attribution", sa.Text(), nullable=False),
        sa.Column("is_native_human", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("verified", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("duration_ms", sa.Integer(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("source", "source_id", name="uq_audio_assets_source_id"),
    )
    op.create_index("ix_audio_assets_text", "audio_assets", ["text"])
    op.create_index("ix_audio_assets_reading", "audio_assets", ["reading"])
    op.create_index("ix_audio_assets_kanji", "audio_assets", ["kanji"])
    op.create_index("ix_audio_assets_audio_type", "audio_assets", ["audio_type"])
    op.create_index("ix_audio_assets_source", "audio_assets", ["source"])
    op.create_index("ix_audio_assets_speaker_name", "audio_assets", ["speaker_name"])
    op.create_index("ix_audio_assets_is_native_human", "audio_assets", ["is_native_human"])
    op.create_index("ix_audio_assets_verified", "audio_assets", ["verified"])

    op.create_table(
        "user_audio_preferences",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
            nullable=False,
        ),
        sa.Column("preferred_gender", sa.String(length=16), nullable=False, server_default="any"),
        sa.Column("preferred_speaker", sa.String(length=128), nullable=True),
        sa.Column("playback_speed", sa.Float(), nullable=False, server_default="1.0"),
        sa.Column("auto_play", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("show_source_badge", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )


def downgrade() -> None:
    op.drop_table("user_audio_preferences")
    op.drop_table("audio_assets")
