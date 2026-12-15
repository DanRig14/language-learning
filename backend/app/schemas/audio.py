"""Pydantic schemas for Tulumi's centralized native Japanese audio system."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

AudioType = Literal["character", "word", "sentence", "conversation"]
SpeakerGender = Literal["any", "female", "male", "unknown"]


class AudioVariantOut(BaseModel):
    id: str
    text: str
    reading: str
    kanji: str | None = None
    audio_type: str
    source: str
    source_label: str
    stream_url: str
    original_url: str
    mime_type: str
    speaker_name: str | None = None
    speaker_gender: str = "unknown"
    speaking_style: str = "standard"
    pitch_accent: str | None = None
    license_name: str
    license_url: str | None = None
    attribution: str
    is_native_human: bool = True
    verified: bool = True


class AudioResolveResponse(BaseModel):
    found_native: bool
    is_native_human: bool
    quality_tier: Literal["native_human", "neural_tts_fallback"]
    text: str
    reading: str
    selected: AudioVariantOut | None = None
    variants: list[AudioVariantOut] = Field(default_factory=list)
    fallback_notice: str | None = None


class AudioSpeakerOut(BaseModel):
    speaker_name: str
    speaker_gender: str
    source: str
    clip_count: int


class AudioInventoryResponse(BaseModel):
    total_native_assets: int
    by_type: dict[str, int]
    by_source: dict[str, int]
    vocab_covered_count: int
    kana_covered_count: int
    sentence_covered_count: int
    speakers: list[AudioSpeakerOut]
    licenses: list[str]


class UserAudioPreferenceOut(BaseModel):
    preferred_gender: Literal["any", "female", "male"] = "any"
    preferred_speaker: str | None = None
    playback_speed: float = 1.0
    auto_play: bool = False
    show_source_badge: bool = True


class UserAudioPreferenceUpdate(BaseModel):
    preferred_gender: Literal["any", "female", "male"] | None = None
    preferred_speaker: str | None = None
    playback_speed: float | None = Field(default=None, ge=0.75, le=1.5)
    auto_play: bool | None = None
    show_source_badge: bool | None = None
