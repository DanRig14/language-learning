"""Phase 5 Personalized Learning Recommendations, Adaptive Sentences, and Smart Practice endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.phases import (
    PersonalizedLearningResponse,
    SmartPracticeAnswerRequest,
    SmartPracticeAnswerResponse,
    SmartPracticeRequest,
    SmartPracticeResponse,
)
from app.services.personalized import build_personalized_learning_response
from app.services.smart_practice import (
    build_smart_practice_session,
    submit_smart_practice_answer,
)

router = APIRouter(prefix="/personalized", tags=["personalized-learning"])


@router.get("/recommendations", response_model=PersonalizedLearningResponse)
def get_personalized_learning(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PersonalizedLearningResponse:
    """Return cross-domain learner snapshot, skill health, prioritized recommendations & adaptive sentences."""
    return build_personalized_learning_response(db, current_user.id)


@router.post("/smart-practice", response_model=SmartPracticeResponse)
def create_smart_practice_session(
    payload: SmartPracticeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SmartPracticeResponse:
    """Generate an adaptive mixed-format Smart Practice session tailored to the learner."""
    return build_smart_practice_session(db, current_user.id, payload.preset)


@router.post("/smart-practice/answer", response_model=SmartPracticeAnswerResponse)
def post_smart_practice_answer(
    payload: SmartPracticeAnswerRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SmartPracticeAnswerResponse:
    """Submit a Smart Practice answer, update SRS/mistake history, and return a comparative tip."""
    return submit_smart_practice_answer(db, current_user.id, payload)
