"""Learning Intelligence API router: Knowledge Profile, Concept Registry, Evidence, Remediation & World Readiness."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.intelligence import ConceptEvidence
from app.models.reading import ReadingBook
from app.models.user import User
from app.routers.auth import get_current_user
from app.services.adaptive_remediation import (
    build_remediation_session,
    get_adaptive_remediation_overview,
    submit_remediation_answer,
)
from app.services.concept_mastery import (
    derive_legacy_concept_map,
    record_concept_evidence,
)
from app.services.curriculum_graph import (
    get_concept,
    list_concepts,
    validate_curriculum_graph,
)
from app.services.world_readiness import (
    build_learner_knowledge_profile,
    build_personalized_world_review,
    compute_world_preparation,
)

router = APIRouter(prefix="/intelligence", tags=["learning-intelligence"])


class RecordEvidenceRequest(BaseModel):
    concept_id: str = Field(min_length=1, max_length=160)
    category: str | None = Field(default=None, max_length=32)
    evidence_type: str = Field(default="recognition", max_length=32)
    question_type: str = Field(default="multiple_choice", max_length=40)
    is_correct: bool
    used_hint: bool = False
    difficulty: str = Field(default="medium", max_length=16)
    source_context: str = Field(default="lesson", max_length=64)
    prompt: str = Field(default="", max_length=500)
    selected_answer: str = Field(default="", max_length=240)
    expected_answer: str = Field(default="", max_length=240)
    confused_with_concept_id: str | None = Field(default=None, max_length=160)


class RemediationSessionRequest(BaseModel):
    pair_id: str | None = Field(default=None, max_length=80)
    concept_id: str | None = Field(default=None, max_length=160)


class RemediationSubmitRequest(BaseModel):
    concept_id: str = Field(min_length=1, max_length=160)
    question_type: str = Field(default="remediation_independent", max_length=40)
    selected_answer: str = Field(max_length=240)
    expected_answer: str = Field(max_length=240)
    used_hint: bool = False
    prompt: str = Field(default="", max_length=500)
    confused_with_concept_id: str | None = Field(default=None, max_length=160)


@router.get("/profile")
def get_knowledge_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return unified learner knowledge profile separating Completion, Mastery, Retention, Workload & Reading."""
    return build_learner_knowledge_profile(db, current_user.id)


@router.get("/concepts")
def get_concepts_catalog(
    category: str | None = Query(default=None),
    world_number: int | None = Query(default=None, ge=1, le=10),
    chapter_number: int | None = Query(default=None, ge=1, le=20),
    state: str | None = Query(default=None),
    include_extended_kana: bool = Query(default=True),
    limit: int = Query(default=120, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """List canonical curriculum concepts merged with the authenticated user's 8-state mastery."""
    concepts = list_concepts(
        category=category,
        world_number=world_number,
        chapter_number=chapter_number,
        include_extended_kana=include_extended_kana,
    )
    cmap = derive_legacy_concept_map(db, current_user.id)
    merged = []
    for c in concepts:
        prog = cmap.get(c["id"], {"state": "not_started", "state_label": "Not Started", "confidence_score": 0.0, "attempts": 0})
        if state and prog["state"] != state:
            continue
        merged.append({**c, "progress": prog})

    total = len(merged)
    return {
        "total": total,
        "offset": offset,
        "limit": limit,
        "concepts": merged[offset : offset + limit],
    }


@router.get("/concepts/{concept_id:path}")
def get_concept_detail(
    concept_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return full concept metadata, prerequisites, confusion links, mastery state, and recent evidence."""
    meta = get_concept(concept_id)
    if meta is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Concept '{concept_id}' not found",
        )
    cmap = derive_legacy_concept_map(db, current_user.id)
    prog = cmap.get(concept_id, {"state": "not_started", "state_label": "Not Started", "confidence_score": 0.0, "attempts": 0})
    evidence = db.scalars(
        select(ConceptEvidence)
        .where(
            ConceptEvidence.user_id == current_user.id,
            ConceptEvidence.concept_id == concept_id,
        )
        .order_by(ConceptEvidence.created_at.desc())
        .limit(20)
    ).all()
    return {
        "concept": meta,
        "progress": prog,
        "recent_evidence": [
            {
                "id": str(e.id),
                "evidence_type": e.evidence_type,
                "question_type": e.question_type,
                "is_correct": e.is_correct,
                "used_hint": e.used_hint,
                "difficulty": e.difficulty,
                "source_context": e.source_context,
                "mistake_type": e.mistake_type,
                "confused_with_concept_id": e.confused_with_concept_id,
                "created_at": e.created_at.isoformat(),
            }
            for e in evidence
        ],
    }


@router.post("/evidence")
def post_concept_evidence(
    payload: RecordEvidenceRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Authoritatively record an observable response and recompute concept mastery server-side."""
    row = record_concept_evidence(
        db,
        current_user.id,
        concept_id=payload.concept_id,
        category=payload.category,
        evidence_type=payload.evidence_type,
        question_type=payload.question_type,
        is_correct=payload.is_correct,
        used_hint=payload.used_hint,
        difficulty=payload.difficulty,
        source_context=payload.source_context,
        prompt=payload.prompt,
        selected_answer=payload.selected_answer,
        expected_answer=payload.expected_answer,
        confused_with_concept_id=payload.confused_with_concept_id,
        now_utc=datetime.now(timezone.utc),
    )
    db.commit()
    return {
        "concept_id": row.concept_id,
        "state": row.state,
        "confidence_score": row.confidence_score,
        "attempts": row.attempts,
        "independent_attempts": row.independent_attempts,
        "hinted_attempts": row.hinted_attempts,
        "distinct_correct_days": row.distinct_correct_days,
        "ever_mastered": row.ever_mastered,
        "reinforcement_reason": row.reinforcement_reason,
    }


@router.get("/remediation")
def get_remediation_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return recurring weaknesses, isolated errors, mistake classifications, and unlocked confusion pairs."""
    return get_adaptive_remediation_overview(db, current_user.id)


@router.post("/remediation/session")
def post_remediation_session(
    payload: RemediationSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Build a structured remediation sequence (explain -> compare -> guided -> independent -> context)."""
    try:
        return build_remediation_session(
            db, current_user.id, pair_id=payload.pair_id, concept_id=payload.concept_id
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/remediation/submit")
def post_remediation_submit(
    payload: RemediationSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Grade a remediation step and persist authoritative ConceptEvidence + ConceptProgress."""
    return submit_remediation_answer(
        db,
        current_user.id,
        concept_id=payload.concept_id,
        question_type=payload.question_type,
        selected_answer=payload.selected_answer,
        expected_answer=payload.expected_answer,
        used_hint=payload.used_hint,
        prompt=payload.prompt,
        confused_with_concept_id=payload.confused_with_concept_id,
    )


@router.get("/worlds/{world_number}/preparation")
def get_world_preparation(
    world_number: int,
    save_snapshot: bool = Query(default=True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return honest 4-state World Readiness overview grounded in mastery, errors, and retention."""
    res = compute_world_preparation(
        db, current_user.id, world_number, save_snapshot=save_snapshot
    )
    if res is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"World {world_number} not found",
        )
    return res


@router.get("/worlds/{world_number}/review-session")
def get_world_review_session(
    world_number: int,
    limit: int = Query(default=16, ge=4, le=40),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Build a personalized mixed World Preparation review DISJOINT from the 40Q final exam."""
    res = build_personalized_world_review(db, current_user.id, world_number, limit=limit)
    if res is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"World {world_number} not found",
        )
    return res


@router.get("/audit")
def get_curriculum_audit(
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return live Curriculum Content Validation & Coverage report."""
    graph_report = validate_curriculum_graph()
    books = db.scalars(select(ReadingBook)).all()
    ext_books = [b for b in books if b.is_external_only]
    internal_books = [b for b in books if not b.is_external_only]
    missing_quiz_internal = [b.slug for b in internal_books if not b.quiz]
    return {
        "curriculum_graph": graph_report,
        "reading_library": {
            "total_entries": len(books),
            "internal_passages": len(internal_books),
            "external_references": len(ext_books),
            "internal_with_quiz": len(internal_books) - len(missing_quiz_internal),
            "internal_missing_quiz": missing_quiz_internal,
            "with_translation": sum(1 for b in books if b.has_translation),
            "with_furigana": sum(1 for b in books if b.has_furigana),
        },
        "total_db_reading_count": int(db.scalar(select(func.count(ReadingBook.id))) or 0),
    }
