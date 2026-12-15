"""Centralized Native Japanese Audio Library & User Voice Preferences models."""

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class AudioAsset(Base):
    """Verified Japanese audio recording with full source, speaker, reading, and license metadata."""

    __tablename__ = "audio_assets"
    __table_args__ = (
        UniqueConstraint("source", "source_id", name="uq_audio_assets_source_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    # Exact Japanese expression (kanji or kana)
    text: Mapped[str] = mapped_column(String(512), nullable=False, index=True)
    # Exact kana reading to disambiguate kanji homographs / multiple readings
    reading: Mapped[str] = mapped_column(String(512), nullable=False, index=True)
    kanji: Mapped[str | None] = mapped_column(String(256), nullable=True, index=True)
    # character | word | sentence | conversation
    audio_type: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    # lingua_libre | wikimedia_commons | tatoeba | jsut | common_voice | neural_tts
    source: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    source_id: Mapped[str] = mapped_column(String(255), nullable=False)
    original_url: Mapped[str] = mapped_column(Text, nullable=False)
    storage_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    mime_type: Mapped[str] = mapped_column(String(64), nullable=False, default="audio/ogg")

    speaker_name: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    # female | male | unknown
    speaker_gender: Mapped[str] = mapped_column(String(16), nullable=False, default="unknown")
    speaking_style: Mapped[str] = mapped_column(String(64), nullable=False, default="standard")
    pitch_accent: Mapped[str | None] = mapped_column(String(64), nullable=True)

    license_name: Mapped[str] = mapped_column(String(128), nullable=False)
    license_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    attribution: Mapped[str] = mapped_column(Text, nullable=False)

    is_native_human: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    duration_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class UserAudioPreference(Base):
    """Per-user preferred Japanese voice, gender, playback speed, and source badge settings."""

    __tablename__ = "user_audio_preferences"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    # any | female | male
    preferred_gender: Mapped[str] = mapped_column(String(16), nullable=False, default="any")
    preferred_speaker: Mapped[str | None] = mapped_column(String(128), nullable=True)
    playback_speed: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    auto_play: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    show_source_badge: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
