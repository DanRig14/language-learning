"""Unified Japanese Grammar Knowledge Base and Resources Used endpoints."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.data.grammar_seeder import seed_grammar_knowledge_base
from app.models.grammar import (
    GrammarComparison,
    GrammarExample,
    GrammarPoint,
    GrammarQuestion,
    GrammarSource,
    UserGrammarProgress,
)
from app.models.user import User
from app.routers.auth import get_current_user
from app.services.srs_mistakes import submit_grammar_srs_review
from app.schemas.grammar import (
    GrammarComparisonSummaryOut,
    GrammarExampleOut,
    GrammarPointDetailOut,
    GrammarPointSummaryOut,
    GrammarQuestionOut,
    GrammarSourceOut,
    GrammarStudyResponse,
)
from app.services.engagement import record_meaningful_activity

router = APIRouter(prefix="/grammar", tags=["grammar"])


@router.get("/sources", response_model=list[GrammarSourceOut])
def list_grammar_sources(
    db: Session = Depends(get_db),
) -> list[GrammarSourceOut]:
    """List textbooks, PDFs, websites, and datasets for the dedicated Resources Used page."""
    seed_grammar_knowledge_base(db)
    rows = db.scalars(select(GrammarSource).order_by(GrammarSource.id)).all()
    return [
        GrammarSourceOut(
            slug=s.slug,
            name=s.name,
            author_or_org=s.author_or_org,
            source_type=s.source_type,
            url_or_doc=s.url_or_doc,
            description=s.description,
        )
        for s in rows
    ]


@router.get("/comparisons", response_model=list[GrammarComparisonSummaryOut])
def list_grammar_comparisons(
    db: Session = Depends(get_db),
) -> list[GrammarComparisonSummaryOut]:
    """List all side-by-side grammar comparisons (e.g., は vs が, に vs で)."""
    seed_grammar_knowledge_base(db)
    points_by_id = {p.id: p for p in db.scalars(select(GrammarPoint)).all()}
    rows = db.scalars(select(GrammarComparison).order_by(GrammarComparison.id)).all()
    out: list[GrammarComparisonSummaryOut] = []
    for c in rows:
        p1 = points_by_id.get(c.primary_point_id)
        p2 = points_by_id.get(c.compared_point_id)
        if not p1 or not p2:
            continue
        out.append(
            GrammarComparisonSummaryOut(
                slug=c.slug,
                title=c.title,
                primary_slug=p1.slug,
                primary_pattern=p1.pattern,
                compared_slug=p2.slug,
                compared_pattern=p2.pattern,
                difference_summary=c.difference_summary,
                usage_contrast=c.usage_contrast,
            )
        )
    return out


@router.get("/categories")
def list_grammar_categories(
    db: Session = Depends(get_db),
) -> dict:
    """Return distinct grammar categories and JLPT level counts."""
    seed_grammar_knowledge_base(db)
    cat_rows = db.execute(
        select(GrammarPoint.category, func.count(GrammarPoint.id))
        .group_by(GrammarPoint.category)
        .order_by(GrammarPoint.category)
    ).all()
    jlpt_rows = db.execute(
        select(GrammarPoint.jlpt_level, func.count(GrammarPoint.id))
        .group_by(GrammarPoint.jlpt_level)
        .order_by(GrammarPoint.jlpt_level.desc())
    ).all()
    return {
        "categories": [{"category": c, "count": cnt} for c, cnt in cat_rows],
        "jlpt_levels": [{"jlpt_level": lvl, "count": cnt} for lvl, cnt in jlpt_rows],
    }


@router.get("", response_model=list[GrammarPointSummaryOut])
def list_grammar_points(
    jlpt_level: int | None = Query(default=None, ge=1, le=5),
    category: str | None = Query(default=None),
    search: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[GrammarPointSummaryOut]:
    """Browse/search unified grammar points with learner mastery status."""
    seed_grammar_knowledge_base(db)
    stmt = select(GrammarPoint)
    if jlpt_level is not None:
        stmt = stmt.where(GrammarPoint.jlpt_level == jlpt_level)
    if category:
        stmt = stmt.where(GrammarPoint.category == category)
    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                GrammarPoint.pattern.ilike(like),
                GrammarPoint.meaning.ilike(like),
                GrammarPoint.explanation.ilike(like),
            )
        )
    points = db.scalars(
        stmt.order_by(GrammarPoint.jlpt_level.desc(), GrammarPoint.difficulty, GrammarPoint.id)
    ).all()

    ex_counts = dict(
        db.execute(
            select(GrammarExample.grammar_point_id, func.count(GrammarExample.id))
            .group_by(GrammarExample.grammar_point_id)
        ).all()
    )
    progress_by_id = {
        ugp.grammar_point_id: ugp
        for ugp in db.scalars(
            select(UserGrammarProgress).where(
                UserGrammarProgress.user_id == current_user.id
            )
        ).all()
    }

    return [
        GrammarPointSummaryOut(
            slug=p.slug,
            pattern=p.pattern,
            meaning=p.meaning,
            jlpt_level=p.jlpt_level,
            is_jlpt_estimated=p.is_jlpt_estimated,
            category=p.category,
            difficulty=p.difficulty,
            example_count=int(ex_counts.get(p.id, 0)),
            mastery_level=progress_by_id[p.id].mastery_level if p.id in progress_by_id else 0,
            times_studied=progress_by_id[p.id].times_studied if p.id in progress_by_id else 0,
            verification_status=p.verification_status,
        )
        for p in points
    ]


@router.get("/{slug}", response_model=GrammarPointDetailOut)
def get_grammar_point(
    slug: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GrammarPointDetailOut:
    """Return full unified grammar explanation, examples, comparisons, and practice questions."""
    seed_grammar_knowledge_base(db)
    point = db.scalar(
        select(GrammarPoint)
        .options(selectinload(GrammarPoint.examples), selectinload(GrammarPoint.questions))
        .where(GrammarPoint.slug == slug)
    )
    if point is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Grammar point not found"
        )

    ugp = db.scalar(
        select(UserGrammarProgress).where(
            UserGrammarProgress.user_id == current_user.id,
            UserGrammarProgress.grammar_point_id == point.id,
        )
    )

    comp_rows = db.scalars(
        select(GrammarComparison).where(
            or_(
                GrammarComparison.primary_point_id == point.id,
                GrammarComparison.compared_point_id == point.id,
            )
        )
    ).all()
    points_by_id = {p.id: p for p in db.scalars(select(GrammarPoint)).all()}
    comparisons: list[GrammarComparisonSummaryOut] = []
    for c in comp_rows:
        p1 = points_by_id.get(c.primary_point_id)
        p2 = points_by_id.get(c.compared_point_id)
        if p1 and p2:
            comparisons.append(
                GrammarComparisonSummaryOut(
                    slug=c.slug,
                    title=c.title,
                    primary_slug=p1.slug,
                    primary_pattern=p1.pattern,
                    compared_slug=p2.slug,
                    compared_pattern=p2.pattern,
                    difference_summary=c.difference_summary,
                    usage_contrast=c.usage_contrast,
                )
            )

    return GrammarPointDetailOut(
        slug=point.slug,
        pattern=point.pattern,
        meaning=point.meaning,
        jlpt_level=point.jlpt_level,
        is_jlpt_estimated=point.is_jlpt_estimated,
        category=point.category,
        difficulty=point.difficulty,
        formation_rules=point.formation_rules,
        explanation=point.explanation,
        when_to_use=point.when_to_use,
        when_not_to_use=point.when_not_to_use,
        nuances_and_exceptions=point.nuances_and_exceptions,
        common_mistakes=point.common_mistakes,
        related_slugs=point.related_slugs,
        examples=[
            GrammarExampleOut(
                id=ex.id,
                japanese=ex.japanese,
                reading=ex.reading,
                english=ex.english,
                breakdown=ex.breakdown,
                speech_register=ex.register,
                explanation=ex.explanation,
            )
            for ex in point.examples
        ],
        questions=[
            GrammarQuestionOut(
                id=q.id,
                question_type=q.question_type,
                prompt=q.prompt,
                reading_hint=q.reading_hint,
                choices=q.choices,
                correct_answer=q.correct_answer,
                explanation=q.explanation,
                jlpt_level=q.jlpt_level,
            )
            for q in point.questions
        ],
        comparisons=comparisons,
        mastery_level=ugp.mastery_level if ugp else 0,
        times_studied=ugp.times_studied if ugp else 0,
        verification_status=point.verification_status,
    )


@router.post("/{slug}/study", response_model=GrammarStudyResponse)
def mark_grammar_studied(
    slug: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GrammarStudyResponse:
    """Record studying a grammar point and award +10 XP."""
    seed_grammar_knowledge_base(db)
    point = db.scalar(select(GrammarPoint).where(GrammarPoint.slug == slug))
    if point is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Grammar point not found"
        )

    now = datetime.now(timezone.utc)
    ugp = db.scalar(
        select(UserGrammarProgress).where(
            UserGrammarProgress.user_id == current_user.id,
            UserGrammarProgress.grammar_point_id == point.id,
        )
    )
    if ugp is None:
        ugp = UserGrammarProgress(
            user_id=current_user.id,
            grammar_point_id=point.id,
            mastery_level=1,
            times_studied=1,
            last_studied_at=now,
        )
        db.add(ugp)
    else:
        ugp.times_studied += 1
        ugp.mastery_level = min(3, ugp.mastery_level + 1)
        ugp.last_studied_at = now

    res = record_meaningful_activity(
        db,
        current_user.id,
        source_type="grammar",
        source_id=slug,
        xp_amount=10,
        is_lesson=False,
        now_utc=now,
    )
    db.commit()

    return GrammarStudyResponse(
        slug=slug,
        mastery_level=ugp.mastery_level,
        times_studied=ugp.times_studied,
        xp_gained=res["xp_gained"],
        total_xp=res["total_xp"],
        level=res["level"],
    )


class GrammarPracticeAnswerRequest(BaseModel):
    question_id: int | None = None
    user_answer: str = ""
    is_correct: bool


@router.post("/{slug}/practice")
def submit_grammar_practice(
    slug: str,
    payload: GrammarPracticeAnswerRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Grade a grammar practice answer, update Grammar SRS, and auto-capture mistakes."""
    seed_grammar_knowledge_base(db)
    point = db.scalar(select(GrammarPoint).where(GrammarPoint.slug == slug))
    if point is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Grammar point not found"
        )
    q_obj = db.get(GrammarQuestion, payload.question_id) if payload.question_id else None
    now = datetime.now(timezone.utc)
    card = submit_grammar_srs_review(
        db,
        current_user.id,
        point,
        is_correct=payload.is_correct,
        prompt=q_obj.prompt if q_obj else f"Usage of 「{point.pattern}」",
        expected_answer=q_obj.correct_answer if q_obj else point.meaning,
        user_answer=payload.user_answer,
        explanation=q_obj.explanation if q_obj else point.explanation[:220],
        now_utc=now,
    )
    res = record_meaningful_activity(
        db,
        current_user.id,
        source_type="grammar",
        source_id=slug,
        xp_amount=10 if payload.is_correct else 3,
        is_review=True,
        now_utc=now,
    )
    db.commit()
    return {
        "slug": slug,
        "is_correct": payload.is_correct,
        "srs_state": card.state,
        "interval_days": card.interval_days,
        "xp_gained": res["xp_gained"],
    }
