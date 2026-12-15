"""Phase 5 Personalized Learning Recommendations & Adaptive Sentences endpoint."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.phases import PersonalizedLearningResponse
from app.services.personalized import build_personalized_learning_response

router = APIRouter(prefix="/personalized", tags=["personalized-learning"])


@router.get("/recommendations", response_model=PersonalizedLearningResponse)
def get_personalized_learning(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PersonalizedLearningResponse:
    """Return cross-domain learner snapshot, prioritized next study recommendations & adaptive sentences."""
    return build_personalized_learning_response(db, current_user.id)
