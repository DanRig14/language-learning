"""FastAPI router for the Tulumi JLPT Preparation Center & Exam Simulator."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.jlpt import (
    ExamResponseSaveRequest,
    ExamStartRequest,
    ExamSubmitRequest,
    JlptAnalyticsResponse,
    JlptExamDetailResponse,
    JlptExamSummaryOut,
    JlptLevelDashboardResponse,
    JlptMistakeItemOut,
    JlptOverviewResponse,
    PracticeAnswerRequest,
    PracticeAnswerResponse,
    PracticeStartRequest,
    PracticeStartResponse,
    UpdateTargetLevelRequest,
)
from app.services.jlpt import (
    get_exam_attempt,
    get_jlpt_analytics,
    get_jlpt_level_dashboard,
    get_jlpt_mistakes,
    get_jlpt_overview,
    list_exam_attempts,
    save_exam_response,
    start_exam_attempt,
    start_practice_session,
    submit_exam_attempt,
    submit_practice_answer,
    update_target_level,
)

router = APIRouter(prefix="/jlpt", tags=["jlpt"])


@router.get("/overview", response_model=JlptOverviewResponse)
def jlpt_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> JlptOverviewResponse:
    """Return main JLPT dashboard across all 5 levels, readiness, and recommendations."""
    return get_jlpt_overview(db, current_user.id)


@router.put("/target")
def jlpt_set_target(
    payload: UpdateTargetLevelRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, int | str]:
    """Update the learner's target JLPT level (N5=5 through N1=1)."""
    prof = update_target_level(db, current_user.id, payload.target_level)
    return {"target_level": prof.target_level, "target_code": f"N{prof.target_level}"}


@router.get("/levels/{level}", response_model=JlptLevelDashboardResponse)
def jlpt_level_dashboard(
    level: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> JlptLevelDashboardResponse:
    """Return level-specific JLPT dashboard, official exam structure, and study roadmap."""
    res = get_jlpt_level_dashboard(db, current_user.id, level)
    if res is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="JLPT level must be 1..5")
    return res


@router.post("/practice/start", response_model=PracticeStartResponse)
def jlpt_practice_start(
    payload: PracticeStartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PracticeStartResponse:
    """Start an adaptive JLPT practice session (Quick, Focused, Mixed, Weak-Area, or Daily Challenge)."""
    return start_practice_session(db, current_user.id, payload)


@router.post("/practice/answer", response_model=PracticeAnswerResponse)
def jlpt_practice_answer(
    payload: PracticeAnswerRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PracticeAnswerResponse:
    """Validate a practice answer on the backend, update mastery, and reinforce SRS on misses."""
    res = submit_practice_answer(db, current_user.id, payload)
    if res is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="JLPT question not found")
    return res


@router.get("/mistakes", response_model=list[JlptMistakeItemOut])
def jlpt_mistakes(
    level: int | None = Query(default=None, ge=1, le=5),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[JlptMistakeItemOut]:
    """List previously missed JLPT questions for focused review."""
    return get_jlpt_mistakes(db, current_user.id, level)


@router.post("/exams/start", response_model=JlptExamDetailResponse, status_code=status.HTTP_201_CREATED)
def jlpt_exam_start(
    payload: ExamStartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> JlptExamDetailResponse:
    """Start a realistic JLPT exam simulation (answers hidden until submission)."""
    return start_exam_attempt(db, current_user.id, payload)


@router.get("/exams", response_model=list[JlptExamSummaryOut])
def jlpt_exam_list(
    level: int | None = Query(default=None, ge=1, le=5),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[JlptExamSummaryOut]:
    """List the current user's saved JLPT examination attempts."""
    return list_exam_attempts(db, current_user.id, level)


@router.get("/exams/{attempt_id}", response_model=JlptExamDetailResponse)
def jlpt_exam_detail(
    attempt_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> JlptExamDetailResponse:
    """Load an in-progress or completed JLPT exam attempt (user-isolated)."""
    res = get_exam_attempt(db, current_user.id, attempt_id)
    if res is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam attempt not found")
    return res


@router.put("/exams/{attempt_id}/response")
def jlpt_exam_save_response(
    attempt_id: str,
    payload: ExamResponseSaveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Persist an answer choice, flag state, or audio replay count while exam is in progress."""
    try:
        res = save_exam_response(db, current_user.id, attempt_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    if res is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam response not found")
    return res


@router.post("/exams/{attempt_id}/submit", response_model=JlptExamDetailResponse)
def jlpt_exam_submit(
    attempt_id: str,
    payload: ExamSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> JlptExamDetailResponse:
    """Grade and finalize a JLPT exam attempt transactionally with official sectional minimum checks."""
    res = submit_exam_attempt(db, current_user.id, attempt_id, payload)
    if res is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam attempt not found")
    return res


@router.get("/analytics", response_model=JlptAnalyticsResponse)
def jlpt_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> JlptAnalyticsResponse:
    """Return persisted JLPT performance analytics, trends, and topic mastery."""
    return get_jlpt_analytics(db, current_user.id)
