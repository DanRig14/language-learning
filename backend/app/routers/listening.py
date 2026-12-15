"""FastAPI router for Tulumi's Japanese Listening Practice System."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.listening import (
    ListeningLessonDetailResponse,
    ListeningLessonSubmitRequest,
    ListeningLessonSubmitResponse,
    ListeningOverviewResponse,
    ListeningSaveVocabRequest,
    ListeningSaveVocabResponse,
    QuickPracticeRequest,
    QuickPracticeResponse,
    QuickPracticeSubmitRequest,
    QuickPracticeSubmitResponse,
)
from app.services.listening import (
    generate_quick_practice,
    get_listening_lesson_detail,
    get_listening_overview,
    save_listening_vocab_to_srs,
    submit_listening_lesson,
    submit_quick_practice,
    synthesize_japanese_audio,
)

router = APIRouter(prefix="/listening", tags=["listening"])


@router.get("/overview", response_model=ListeningOverviewResponse)
def listening_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ListeningOverviewResponse:
    """Return listening levels, lessons, exercise types, and learner listening stats."""
    return get_listening_overview(db, current_user.id)


@router.get("/lessons/{slug}", response_model=ListeningLessonDetailResponse)
def listening_lesson_detail(
    slug: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ListeningLessonDetailResponse:
    """Return full structured listening lesson payload."""
    detail = get_listening_lesson_detail(db, current_user.id, slug)
    if detail is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Listening lesson not found",
        )
    return detail


@router.post("/lessons/{slug}/submit", response_model=ListeningLessonSubmitResponse)
def listening_lesson_submit(
    slug: str,
    payload: ListeningLessonSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ListeningLessonSubmitResponse:
    """Submit listening lesson answers with 75% pass requirement and non-duplicate XP."""
    result = submit_listening_lesson(db, current_user.id, slug, payload)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Listening lesson not found",
        )
    return result


@router.post("/quick-practice", response_model=QuickPracticeResponse)
def listening_quick_practice(
    payload: QuickPracticeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QuickPracticeResponse:
    """Generate a targeted drill for any of the 8 listening exercise types."""
    return generate_quick_practice(db, current_user.id, payload)


@router.post("/quick-practice/submit", response_model=QuickPracticeSubmitResponse)
def listening_quick_practice_submit(
    payload: QuickPracticeSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QuickPracticeSubmitResponse:
    """Record quick-practice listening results and update listening mastery & mistakes."""
    return submit_quick_practice(db, current_user.id, payload)


@router.post("/vocab/save", response_model=ListeningSaveVocabResponse)
def listening_save_vocab(
    payload: ListeningSaveVocabRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ListeningSaveVocabResponse:
    """Save an unfamiliar word from a listening lesson into the user's Vocab SRS deck."""
    return save_listening_vocab_to_srs(db, current_user.id, payload)


@router.get("/audio")
def listening_audio(
    text: str = Query(..., min_length=1, max_length=300),
    rate: float = Query(1.0, ge=0.75, le=1.5),
):
    """Serve cached native Japanese TTS audio when available, or 204 so browser Web Speech plays."""
    result = synthesize_japanese_audio(text, rate=rate)
    if result is None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    file_path, media_type = result
    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )
