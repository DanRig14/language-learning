"""FastAPI router for Tulumi Speaking Studio."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.speaking import (
    ConversationTurnRequest,
    ConversationTurnResponse,
    SpeakingEvaluateRequest,
    SpeakingEvaluateResponse,
    SpeakingOverviewResponse,
)
from app.services.speaking import (
    evaluate_speaking_attempt,
    get_speaking_overview,
    handle_conversation_turn,
)

router = APIRouter(prefix="/speaking", tags=["speaking"])


@router.get("/overview", response_model=SpeakingOverviewResponse)
def speaking_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SpeakingOverviewResponse:
    """Return all 6 Speaking Studio modes, studied-vocab prompts, and speaking statistics."""
    return get_speaking_overview(db, current_user.id)


@router.post("/evaluate", response_model=SpeakingEvaluateResponse)
def speaking_evaluate(
    payload: SpeakingEvaluateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SpeakingEvaluateResponse:
    """Evaluate a spoken Japanese attempt and update speaking mastery & mistakes."""
    return evaluate_speaking_attempt(db, current_user.id, payload)


@router.post("/conversation/turn", response_model=ConversationTurnResponse)
def speaking_conversation_turn(
    payload: ConversationTurnRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationTurnResponse:
    """Process one turn in AI Conversation or Roleplay and return Japanese reply + feedback."""
    res = handle_conversation_turn(db, current_user.id, payload)
    if res is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Speaking scenario or roleplay character not found",
        )
    return res
