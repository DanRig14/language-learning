"""Phase 4 Mistake Notebook routes: Auto-captured errors, custom drills & improvement tracking."""

from __future__ import annotations

import random
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from pydantic import BaseModel, Field

from app.core.database import get_db
from app.models.srs_mistakes import MistakeEntry
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.phases import (
    MistakeItemOut,
    MistakeNotebookResponse,
    MistakeQuizQuestion,
    MistakeReviewRequest,
    MistakeReviewResponse,
    MistakeSessionRequest,
    MistakeSessionResponse,
    MistakeSummaryCounts,
)
from app.services.engagement import record_meaningful_activity
from app.services.srs_mistakes import apply_domain_srs_review, record_mistake_outcome

router = APIRouter(prefix="/mistakes", tags=["mistake-notebook"])


def _to_item_out(m: MistakeEntry) -> MistakeItemOut:
    return MistakeItemOut(
        id=str(m.id),
        item_type=m.item_type,
        item_key=m.item_key,
        source_item_id=m.source_item_id,
        prompt=m.prompt,
        japanese=m.japanese,
        reading=m.reading,
        expected_answer=m.expected_answer,
        last_user_answer=m.last_user_answer,
        explanation=m.explanation,
        jlpt_level=m.jlpt_level,
        category=m.category,
        miss_count=m.miss_count,
        correct_streak=m.correct_streak,
        status=m.status,
        first_missed_at=m.first_missed_at,
        last_missed_at=m.last_missed_at,
        last_reviewed_at=m.last_reviewed_at,
    )


class LogMistakeRequest(BaseModel):
    """Record a missed learning item from Guided Path lessons or reading quizzes."""

    item_type: str = Field(..., min_length=1, max_length=24)
    item_key: str = Field(..., min_length=1, max_length=128)
    source_item_id: str = Field(..., min_length=1, max_length=128)
    prompt: str = Field(..., min_length=1, max_length=1000)
    japanese: str = Field(default="", max_length=500)
    reading: str = Field(default="", max_length=500)
    expected_answer: str = Field(..., min_length=1, max_length=500)
    user_answer: str = Field(default="", max_length=500)
    explanation: str = Field(default="", max_length=1500)
    jlpt_level: int | None = None
    category: str = Field(default="lesson", max_length=64)


@router.post("/log", status_code=status.HTTP_200_OK)
def log_mistake(
    payload: LogMistakeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Idempotently capture a missed question into the learner's Mistake Notebook (no XP awarded)."""
    entry = record_mistake_outcome(
        db,
        current_user.id,
        item_type=payload.item_type,
        item_key=payload.item_key,
        source_item_id=payload.source_item_id,
        is_correct=False,
        prompt=payload.prompt,
        japanese=payload.japanese,
        reading=payload.reading,
        expected_answer=payload.expected_answer,
        user_answer=payload.user_answer,
        explanation=payload.explanation,
        jlpt_level=payload.jlpt_level,
        category=payload.category,
    )
    db.commit()
    return {
        "recorded": entry is not None,
        "item_key": payload.item_key,
        "status": entry.status if entry else "needs_review",
    }


@router.get("", response_model=MistakeNotebookResponse)
def list_mistakes(
    item_type: str = Query(default="all"),
    status_filter: str = Query(default="all", alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MistakeNotebookResponse:
    """List user mistakes filterable by domain (vocab, kanji, grammar, sentence, kana) and status."""
    all_rows = db.scalars(
        select(MistakeEntry)
        .where(MistakeEntry.user_id == current_user.id)
        .order_by(MistakeEntry.last_missed_at.desc())
    ).all()

    by_type: dict[str, int] = {"vocab": 0, "kanji": 0, "grammar": 0, "sentence": 0, "kana": 0}
    needs_review = 0
    improving = 0
    mastered = 0
    for r in all_rows:
        by_type[r.item_type] = by_type.get(r.item_type, 0) + 1
        if r.status == "needs_review":
            needs_review += 1
        elif r.status == "improving":
            improving += 1
        elif r.status == "mastered":
            mastered += 1

    filtered = all_rows
    if item_type and item_type != "all":
        allowed_types = {t.strip() for t in item_type.split(",") if t.strip()}
        filtered = [r for r in filtered if r.item_type in allowed_types]
    if status_filter and status_filter != "all":
        allowed_statuses = {s.strip() for s in status_filter.split(",") if s.strip()}
        filtered = [r for r in filtered if r.status in allowed_statuses]

    return MistakeNotebookResponse(
        summary=MistakeSummaryCounts(
            total=len(all_rows),
            needs_review=needs_review,
            improving=improving,
            mastered=mastered,
            by_type=by_type,
        ),
        items=[_to_item_out(r) for r in filtered],
    )


@router.post("/session", response_model=MistakeSessionResponse)
def create_mistake_review_session(
    payload: MistakeSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MistakeSessionResponse:
    """Create a custom Mistake Notebook practice session."""
    all_rows = db.scalars(
        select(MistakeEntry)
        .where(MistakeEntry.user_id == current_user.id)
        .order_by(MistakeEntry.miss_count.desc(), MistakeEntry.last_missed_at.desc())
    ).all()

    filtered = all_rows
    if payload.item_types:
        allowed = set(payload.item_types)
        filtered = [r for r in filtered if r.item_type in allowed]
    if payload.statuses:
        allowed_s = set(payload.statuses)
        filtered = [r for r in filtered if r.status in allowed_s]

    if payload.limit > 0:
        filtered = filtered[: payload.limit]

    fallback_distractors = [
        "to rest / take a break",
        "school / classroom",
        "topic marker / contrast",
        "to eat / meal",
        "yesterday morning",
        "can / be able to",
    ]
    all_answers = [r.expected_answer for r in all_rows] + fallback_distractors

    questions: list[MistakeQuizQuestion] = []
    for m in filtered:
        pool = [a for a in all_answers if a != m.expected_answer]
        unique_pool = list(dict.fromkeys(pool))
        picked = random.sample(unique_pool, k=min(3, len(unique_pool)))
        opts = [m.expected_answer, *picked]
        random.shuffle(opts)
        questions.append(
            MistakeQuizQuestion(
                mistake_id=str(m.id),
                item_type=m.item_type,
                source_item_id=m.source_item_id,
                prompt=m.prompt,
                japanese=m.japanese,
                reading=m.reading,
                options=opts,
                correct_answer=m.expected_answer,
                explanation=m.explanation,
                miss_count=m.miss_count,
                correct_streak=m.correct_streak,
                status=m.status,
            )
        )

    return MistakeSessionResponse(questions=questions)


@router.post("/{mistake_id}/review", response_model=MistakeReviewResponse)
def submit_mistake_review(
    mistake_id: str,
    payload: MistakeReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MistakeReviewResponse:
    """Record a Mistake Notebook review answer, track improvement & sync SRS card when applicable."""
    import uuid

    try:
        m_uuid = uuid.UUID(mistake_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid mistake id"
        ) from exc

    entry = db.get(MistakeEntry, m_uuid)
    if entry is None or entry.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Mistake entry not found"
        )

    now = datetime.now(timezone.utc)
    if entry.item_type in ("vocab", "kanji", "grammar", "kana"):
        try:
            srs_res = apply_domain_srs_review(
                db,
                current_user.id,
                domain=entry.item_type,
                item_id=entry.source_item_id,
                is_correct=payload.is_correct,
                user_answer=payload.user_answer,
                now_utc=now,
            )
            xp_gained = int(srs_res["xp_gained"])
        except ValueError:
            record_mistake_outcome(
                db,
                current_user.id,
                item_type=entry.item_type,
                item_key=entry.item_key,
                source_item_id=entry.source_item_id,
                is_correct=payload.is_correct,
                prompt=entry.prompt,
                japanese=entry.japanese,
                reading=entry.reading,
                expected_answer=entry.expected_answer,
                user_answer=payload.user_answer,
                explanation=entry.explanation,
                jlpt_level=entry.jlpt_level,
                category=entry.category,
                now_utc=now,
            )
            xp_gained = record_meaningful_activity(
                db,
                current_user.id,
                source_type="mistakes",
                source_id=str(entry.id),
                xp_amount=10 if payload.is_correct else 3,
                is_review=True,
                now_utc=now,
            )["xp_gained"]
    else:
        record_mistake_outcome(
            db,
            current_user.id,
            item_type=entry.item_type,
            item_key=entry.item_key,
            source_item_id=entry.source_item_id,
            is_correct=payload.is_correct,
            prompt=entry.prompt,
            japanese=entry.japanese,
            reading=entry.reading,
            expected_answer=entry.expected_answer,
            user_answer=payload.user_answer,
            explanation=entry.explanation,
            jlpt_level=entry.jlpt_level,
            category=entry.category,
            now_utc=now,
        )
        xp_gained = record_meaningful_activity(
            db,
            current_user.id,
            source_type="mistakes",
            source_id=str(entry.id),
            xp_amount=10 if payload.is_correct else 3,
            is_review=True,
            now_utc=now,
        )["xp_gained"]

    db.commit()
    db.refresh(entry)

    return MistakeReviewResponse(
        mistake_id=str(entry.id),
        status=entry.status,
        correct_streak=entry.correct_streak,
        miss_count=entry.miss_count,
        xp_gained=xp_gained,
    )
