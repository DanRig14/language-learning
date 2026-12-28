"""FastAPI router for Tulumi's centralized native Japanese audio library."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.audio import (
    AudioInventoryResponse,
    AudioResolveResponse,
    UserAudioPreferenceOut,
    UserAudioPreferenceUpdate,
)
from app.services.audio import (
    ensure_cached_native_audio,
    get_audio_inventory,
    get_user_audio_preference,
    resolve_japanese_audio,
    synthesize_japanese_mp3,
    update_user_audio_preference,
)

router = APIRouter(prefix="/audio", tags=["audio"])


@router.get("/resolve", response_model=AudioResolveResponse)
def resolve_audio(
    text: str = Query(..., min_length=1, max_length=512),
    reading: str | None = Query(None, max_length=512),
    audio_type: str | None = Query(None, max_length=24),
    preferred_gender: str = Query("any", max_length=16),
    preferred_speaker: str | None = Query(None, max_length=128),
    db: Session = Depends(get_db),
) -> AudioResolveResponse:
    """Resolve the best verified native Japanese recording (or honest neural TTS fallback)."""
    return resolve_japanese_audio(
        db,
        text=text,
        reading=reading,
        audio_type=audio_type,
        preferred_gender=preferred_gender,
        preferred_speaker=preferred_speaker,
    )


@router.get("/play")
def play_native_audio(
    text: str = Query(..., min_length=1, max_length=512),
    reading: str | None = Query(None, max_length=512),
    audio_type: str | None = Query(None, max_length=24),
    preferred_gender: str = Query("any", max_length=16),
    preferred_speaker: str | None = Query(None, max_length=128),
    db: Session = Depends(get_db),
):
    """Resolve and directly stream Japanese audio in a single HTTP request so desktop & iPhone
    browsers can call audio.play() synchronously on tap.

    Priority:
    1. Verified native human speaker recording (cached WAV/MP3) when available.
    2. High-quality cached Japanese neural MP3 (edge-tts ja-JP / gTTS ja) so every kana,
       combination (きゃ), word, and sentence always produces real audible Japanese sound.
    """
    resolved = resolve_japanese_audio(
        db,
        text=text,
        reading=reading,
        audio_type=audio_type,
        preferred_gender=preferred_gender,
        preferred_speaker=preferred_speaker,
    )
    if resolved.found_native and resolved.selected:
        result = ensure_cached_native_audio(db, resolved.selected.id)
        if result is not None:
            file_path, media_type = result
            return FileResponse(
                path=str(file_path),
                media_type=media_type,
                headers={
                    "Cache-Control": "public, max-age=604800",
                    "X-Tulumi-Audio-Source": "native_human",
                },
            )

    # Fallback: real cached Japanese MP3 audio (works natively on Desktop + iPhone Safari)
    spoken = (reading or "").strip() or text.strip()
    tts_result = synthesize_japanese_mp3(spoken, preferred_gender=preferred_gender)
    if tts_result is not None:
        file_path, media_type = tts_result
        return FileResponse(
            path=str(file_path),
            media_type=media_type,
            headers={
                "Cache-Control": "public, max-age=604800",
                "X-Tulumi-Audio-Source": "neural_tts",
            },
        )

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Japanese audio unavailable for this text",
    )


@router.get("/stream/{asset_id}")
def stream_native_audio(
    asset_id: str,
    db: Session = Depends(get_db),
):
    """Stream a locally cached (or on-demand cached) verified native Japanese audio file."""
    result = ensure_cached_native_audio(db, asset_id)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Verified native audio asset not found or unavailable",
        )
    file_path, media_type = result
    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        headers={
            "Cache-Control": "public, max-age=604800",
            "X-Tulumi-Audio-Source": "native_human",
        },
    )


@router.get("/inventory", response_model=AudioInventoryResponse)
def audio_inventory(
    db: Session = Depends(get_db),
) -> AudioInventoryResponse:
    """Return audited inventory counts, speakers, and license summary for native audio assets."""
    return get_audio_inventory(db)


@router.get("/preferences", response_model=UserAudioPreferenceOut)
def get_audio_preferences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserAudioPreferenceOut:
    """Return the signed-in learner's voice & playback preferences."""
    return get_user_audio_preference(db, current_user.id)


@router.put("/preferences", response_model=UserAudioPreferenceOut)
def put_audio_preferences(
    payload: UserAudioPreferenceUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserAudioPreferenceOut:
    """Update the signed-in learner's voice & playback preferences."""
    return update_user_audio_preference(db, current_user.id, payload)
