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
    """Resolve and directly stream a verified native Japanese recording in a single request
    so browsers (especially iOS Safari) can call audio.play() synchronously on user tap."""
    resolved = resolve_japanese_audio(
        db,
        text=text,
        reading=reading,
        audio_type=audio_type,
        preferred_gender=preferred_gender,
        preferred_speaker=preferred_speaker,
    )
    if not resolved.found_native or not resolved.selected:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No native recording cached for this text",
        )
    result = ensure_cached_native_audio(db, resolved.selected.id)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Verified native audio file unavailable",
        )
    file_path, media_type = result
    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        headers={"Cache-Control": "public, max-age=604800"},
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
        headers={"Cache-Control": "public, max-age=604800"},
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
