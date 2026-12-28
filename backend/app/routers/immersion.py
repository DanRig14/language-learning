"""FastAPI router for Tulumi Japanese Immersion World."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.immersion import (
    ImmersionAttemptDetailResponse,
    ImmersionModeUpdateRequest,
    ImmersionOverviewResponse,
    ImmersionRespondRequest,
    ImmersionRespondResponse,
    ImmersionStartRequest,
    ImmersionVocabSaveRequest,
    ImmersionVocabSaveResponse,
    TravelJournalResponse,
)
from app.services.immersion import (
    get_immersion_attempt,
    get_immersion_overview,
    get_travel_journal,
    respond_to_immersion_stage,
    save_immersion_vocab_to_srs,
    start_immersion_attempt,
    update_immersion_mode,
)

router = APIRouter(prefix="/immersion", tags=["immersion"])


@router.get("/overview", response_model=ImmersionOverviewResponse)
def immersion_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ImmersionOverviewResponse:
    """Return Immersion World categories, scenarios, and learner progression stats."""
    return get_immersion_overview(db, current_user.id)


@router.get("/journal", response_model=TravelJournalResponse)
def immersion_travel_journal(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TravelJournalResponse:
    """Return Travel Journal, collectible souvenirs, recurring cast, discovered vocab & phrases."""
    return get_travel_journal(db, current_user.id)


@router.post(
    "/scenarios/{slug}/start",
    response_model=ImmersionAttemptDetailResponse,
    status_code=status.HTTP_201_CREATED,
)
def immersion_start_scenario(
    slug: str,
    payload: ImmersionStartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ImmersionAttemptDetailResponse:
    """Start a new interactive playthrough of an immersion scenario."""
    res = start_immersion_attempt(
        db,
        current_user.id,
        slug,
        mode=payload.mode,
        practice_stage_index=payload.practice_stage_index,
    )
    if res is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Immersion scenario not found")
    return res


@router.get("/attempts/{attempt_id}", response_model=ImmersionAttemptDetailResponse)
def immersion_get_attempt(
    attempt_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ImmersionAttemptDetailResponse:
    """Load an in-progress or completed immersion attempt."""
    res = get_immersion_attempt(db, current_user.id, attempt_id)
    if res is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Immersion attempt not found")
    return res


@router.put("/attempts/{attempt_id}/mode", response_model=ImmersionAttemptDetailResponse)
def immersion_switch_mode(
    attempt_id: str,
    payload: ImmersionModeUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ImmersionAttemptDetailResponse:
    """Switch between Guided, Immersion, and Challenge modes without losing progress."""
    res = update_immersion_mode(db, current_user.id, attempt_id, payload.mode)
    if res is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Immersion attempt not found")
    return res


@router.post("/attempts/{attempt_id}/respond", response_model=ImmersionRespondResponse)
def immersion_respond(
    attempt_id: str,
    payload: ImmersionRespondRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ImmersionRespondResponse:
    """Evaluate a learner's Japanese response, advance the scenario, and return NPC reaction."""
    try:
        res = respond_to_immersion_stage(db, current_user.id, attempt_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    if res is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Immersion attempt not found")
    return res


@router.post("/vocab/save", response_model=ImmersionVocabSaveResponse)
def immersion_save_vocab(
    payload: ImmersionVocabSaveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ImmersionVocabSaveResponse:
    """Save a discovered Immersion World vocabulary word to the existing SRS system without duplicates."""
    return save_immersion_vocab_to_srs(db, current_user.id, payload)
