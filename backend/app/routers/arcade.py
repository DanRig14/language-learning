"""Practice Arcade, Per-Skill Mastery, and Weekly Quests API routes."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.arcade import (
    ArcadeOverviewResponse,
    ArcadeSessionRequest,
    ArcadeSessionResponse,
    ArcadeSubmitRequest,
    ArcadeSubmitResponse,
    SaveToSrsRequest,
    SaveToSrsResponse,
)
from app.services.arcade import (
    build_arcade_session,
    get_arcade_overview,
    save_item_to_srs,
    submit_arcade_session,
)

router = APIRouter(prefix="/arcade", tags=["arcade"])


@router.get("/overview", response_model=ArcadeOverviewResponse)
def arcade_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ArcadeOverviewResponse:
    """Return all 9 Practice Arcade games, unlocked tiers, personal bests, skill mastery, and weekly quests."""
    return get_arcade_overview(db, current_user.id)


@router.post("/session", response_model=ArcadeSessionResponse)
def arcade_session(
    payload: ArcadeSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ArcadeSessionResponse:
    """Generate a personalized, database-backed round for a Practice Arcade game."""
    return build_arcade_session(db, current_user.id, payload)


@router.post("/submit", response_model=ArcadeSubmitResponse)
def arcade_submit(
    payload: ArcadeSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ArcadeSubmitResponse:
    """Record a completed Practice Arcade session, updating mastery, unlocks, XP, and weekly quests."""
    return submit_arcade_session(db, current_user.id, payload)


@router.post("/save-to-srs", response_model=SaveToSrsResponse)
def arcade_save_to_srs(
    payload: SaveToSrsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SaveToSrsResponse:
    """Explicitly save a vocabulary, kanji, or kana item to SRS without creating duplicates."""
    try:
        already, message = save_item_to_srs(
            db, current_user.id, payload.item_type, payload.item_id
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return SaveToSrsResponse(
        item_type=payload.item_type,
        item_id=payload.item_id,
        already_in_srs=already,
        message=message,
    )
