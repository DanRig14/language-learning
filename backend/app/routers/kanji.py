"""WaniKani-style Radicals & JLPT N5–N1 Kanji decks, Learn/Test sessions, and SM-2 SRS."""

import random
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.srs import Sm2State, SrsRating, apply_sm2
from app.data.kanji_seed import seed_kanji_items
from app.models.user import User
from app.models.vocab_kanji import KanjiItem, KanjiReviewLog, KanjiSrsCard
from app.routers.auth import get_current_user
from app.services.engagement import record_meaningful_activity
from app.services.mastery_sync import record_skill_mastery
from app.services.srs_mistakes import record_mistake_outcome
from app.schemas.vocab_kanji import (
    CategorySummary,
    KanjiItemWithProgress,
    KanjiOverviewResponse,
    KanjiQuizQuestion,
    KanjiReviewRequest,
    KanjiSessionRequest,
    KanjiSessionResponse,
    SrsReviewResult,
)

router = APIRouter(prefix="/kanji", tags=["kanji"])

KANJI_CATEGORIES: list[tuple[str, str, str]] = [
    (
        "radicals",
        "Radicals (Building Blocks)",
        "The 20 core visual pieces that combine to form beginner kanji.",
    ),
    (
        "numbers_nature",
        "Starter 1: Numbers & Nature",
        "Essential beginner kanji for numbers, elements, and nature.",
    ),
    (
        "people_body",
        "Starter 2: People & Body",
        "Family, people, and parts of the body.",
    ),
    (
        "actions_time",
        "Starter 3: Time & Actions",
        "Time words and everyday action kanji.",
    ),
]

JLPT_KANJI_META: list[tuple[int, str, str]] = [
    (5, "JLPT N5 Kanji", "Core beginner kanji."),
    (4, "JLPT N4 Kanji", "Elementary kanji."),
    (3, "JLPT N3 Kanji", "Intermediate kanji."),
    (2, "JLPT N2 Kanji", "Upper-intermediate kanji."),
    (1, "JLPT N1 Kanji", "Advanced kanji starter set."),
]


def _ensure_kanji_seeded(db: Session) -> list[KanjiItem]:
    items = list(
        db.scalars(
            select(KanjiItem).order_by(KanjiItem.item_type.desc(), KanjiItem.sort_order)
        ).all()
    )
    if len(items) < 1000:
        seed_kanji_items(db)
        items = list(
            db.scalars(
                select(KanjiItem).order_by(KanjiItem.item_type.desc(), KanjiItem.sort_order)
            ).all()
        )
    return items


def _build_kanji_questions(
    targets: list[KanjiItem],
    pool: list[KanjiItem],
    option_count: int,
) -> list[KanjiQuizQuestion]:
    questions: list[KanjiQuizQuestion] = []
    for target in targets:
        direction = random.choice(["char_to_meaning", "meaning_to_char"])
        same_type_pool = [k for k in pool if k.id != target.id and k.item_type == target.item_type]
        distractor_pool = same_type_pool if len(same_type_pool) >= option_count - 1 else [
            k for k in pool if k.id != target.id
        ]
        distractors = random.sample(
            distractor_pool, k=min(option_count - 1, len(distractor_pool))
        )

        if direction == "char_to_meaning":
            prompt = target.character
            correct = target.meaning
            options = [correct, *[d.meaning for d in distractors]]
        else:
            prompt = target.meaning
            correct = target.character
            options = [correct, *[d.character for d in distractors]]

        random.shuffle(options)
        questions.append(
            KanjiQuizQuestion(
                kanji_id=target.id,
                item_type=target.item_type,
                character=target.character,
                meaning=target.meaning,
                onyomi=target.onyomi,
                kunyomi=target.kunyomi,
                mnemonic=target.mnemonic,
                radicals=list(target.radicals or []),
                stroke_count=target.stroke_count,
                jlpt_level=target.jlpt_level,
                example_words=list(target.example_words or []),
                direction=direction,  # type: ignore[arg-type]
                prompt=prompt,
                correct_answer=correct,
                options=options,
            )
        )
    return questions


@router.get("/overview", response_model=KanjiOverviewResponse)
def get_kanji_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanjiOverviewResponse:
    """Return summary counts for radicals, starter sets, and JLPT N5–N1 kanji."""
    items = _ensure_kanji_seeded(db)
    now = datetime.now(timezone.utc)
    cards = db.scalars(
        select(KanjiSrsCard).where(KanjiSrsCard.user_id == current_user.id)
    ).all()
    cards_by_id = {c.kanji_id: c for c in cards}

    categories: list[CategorySummary] = []
    for cat_key, title, desc in KANJI_CATEGORIES:
        cat_items = [i for i in items if i.category == cat_key]
        learned = sum(
            1 for i in cat_items if i.id in cards_by_id and cards_by_id[i.id].repetitions > 0
        )
        due = sum(
            1 for i in cat_items if i.id in cards_by_id and cards_by_id[i.id].due_at <= now
        )
        categories.append(
            CategorySummary(
                category=cat_key,
                title=title,
                description=desc,
                total=len(cat_items),
                learned=learned,
                due=due,
            )
        )

    jlpt_levels: list[CategorySummary] = []
    for lvl, title, desc in JLPT_KANJI_META:
        lvl_items = [i for i in items if i.item_type == "kanji" and i.jlpt_level == lvl]
        learned = sum(
            1 for i in lvl_items if i.id in cards_by_id and cards_by_id[i.id].repetitions > 0
        )
        due = sum(
            1 for i in lvl_items if i.id in cards_by_id and cards_by_id[i.id].due_at <= now
        )
        jlpt_levels.append(
            CategorySummary(
                category=f"n{lvl}",
                title=title,
                description=desc,
                total=len(lvl_items),
                learned=learned,
                due=due,
            )
        )

    radicals = [i for i in items if i.item_type == "radical"]
    kanjis = [i for i in items if i.item_type == "kanji"]
    learned_radicals = sum(
        1 for i in radicals if i.id in cards_by_id and cards_by_id[i.id].repetitions > 0
    )
    learned_kanji = sum(
        1 for i in kanjis if i.id in cards_by_id and cards_by_id[i.id].repetitions > 0
    )
    total_due = sum(1 for c in cards if c.due_at <= now)

    return KanjiOverviewResponse(
        total_radicals=len(radicals),
        learned_radicals=learned_radicals,
        total_kanji=len(kanjis),
        learned_kanji=learned_kanji,
        due=total_due,
        categories=categories,
        jlpt_levels=jlpt_levels,
    )


@router.get("/items/{category}", response_model=list[KanjiItemWithProgress])
def get_kanji_by_category(
    category: str,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    q: str = Query(default=""),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[KanjiItemWithProgress]:
    """Return paginated radicals or kanji for a category or JLPT level."""
    all_items = _ensure_kanji_seeded(db)
    if category == "all_kanji":
        filtered = [i for i in all_items if i.item_type == "kanji"]
    elif category in ("n5", "n4", "n3", "n2", "n1"):
        lvl = int(category[1])
        filtered = [i for i in all_items if i.item_type == "kanji" and i.jlpt_level == lvl]
    else:
        filtered = [i for i in all_items if i.category == category]
        if not filtered:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Category not found"
            )

    if q.strip():
        needle = q.strip().lower()
        filtered = [
            i
            for i in filtered
            if needle in i.character.lower()
            or needle in i.meaning.lower()
            or needle in i.onyomi.lower()
            or needle in i.kunyomi.lower()
        ]

    page_items = filtered[offset : offset + limit]
    now = datetime.now(timezone.utc)
    cards = db.scalars(
        select(KanjiSrsCard).where(
            KanjiSrsCard.user_id == current_user.id,
            KanjiSrsCard.kanji_id.in_([i.id for i in page_items]),
        )
    ).all()
    cards_by_id = {c.kanji_id: c for c in cards}

    return [
        KanjiItemWithProgress(
            id=item.id,
            item_type=item.item_type,
            category=item.category,
            jlpt_level=item.jlpt_level,
            character=item.character,
            meaning=item.meaning,
            onyomi=item.onyomi,
            kunyomi=item.kunyomi,
            radicals=item.radicals,
            mnemonic=item.mnemonic,
            stroke_count=item.stroke_count,
            sort_order=item.sort_order,
            srs_state=cards_by_id[item.id].state if item.id in cards_by_id else "new",
            repetitions=cards_by_id[item.id].repetitions if item.id in cards_by_id else 0,
            is_due=bool(
                item.id in cards_by_id and cards_by_id[item.id].due_at <= now
            ),
        )
        for item in page_items
    ]


def _filter_kanji_pool(all_items: list[KanjiItem], payload: KanjiSessionRequest) -> list[KanjiItem]:
    if payload.jlpt_level is not None:
        if payload.jlpt_level == 0:
            return [i for i in all_items if i.item_type == "radical"]
        return [i for i in all_items if i.item_type == "kanji" and i.jlpt_level == payload.jlpt_level]
    if payload.category in ("n5", "n4", "n3", "n2", "n1"):
        lvl = int(payload.category[1])
        return [i for i in all_items if i.item_type == "kanji" and i.jlpt_level == lvl]
    if payload.category == "all_kanji" or payload.item_type == "kanji":
        return [i for i in all_items if i.item_type == "kanji"]
    if payload.item_type == "radical":
        return [i for i in all_items if i.item_type == "radical"]
    if payload.category:
        return [i for i in all_items if i.category == payload.category]
    return [i for i in all_items if i.item_type == "kanji"]


@router.post("/learn/session", response_model=KanjiSessionResponse)
def create_kanji_learn_session(
    payload: KanjiSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanjiSessionResponse:
    """Create a Learn session for selected items, category, or JLPT level."""
    all_items = _ensure_kanji_seeded(db)
    by_id = {i.id: i for i in all_items}

    if payload.kanji_ids:
        targets = [by_id[kid] for kid in payload.kanji_ids if kid in by_id]
        if not targets:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail="No valid items selected"
            )
    else:
        pool = _filter_kanji_pool(all_items, payload)
        now = datetime.now(timezone.utc)
        cards = db.scalars(
            select(KanjiSrsCard).where(
                KanjiSrsCard.user_id == current_user.id,
                KanjiSrsCard.kanji_id.in_([i.id for i in pool[:1000]]),
            )
        ).all()
        cards_by_id = {c.kanji_id: c for c in cards}
        batch_size = payload.limit or 10

        due = [i for i in pool if i.id in cards_by_id and cards_by_id[i.id].due_at <= now]
        unlearned = [i for i in pool if i.id not in cards_by_id]
        targets = (due + unlearned)[:batch_size]
        if not targets:
            targets = pool[:batch_size]

    random.shuffle(targets)
    questions = _build_kanji_questions(targets, all_items, payload.option_count)
    return KanjiSessionResponse(mode="learn", questions=questions)


@router.post("/test/session", response_model=KanjiSessionResponse)
def create_kanji_test_session(
    payload: KanjiSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanjiSessionResponse:
    """Create a Test session across top 10, 50, 100, or category/JLPT level."""
    _ = current_user
    all_items = _ensure_kanji_seeded(db)
    pool = _filter_kanji_pool(all_items, payload)
    limit = payload.limit or min(len(pool), 50)
    targets = pool[:limit]
    random.shuffle(targets)
    questions = _build_kanji_questions(targets, all_items, payload.option_count)
    return KanjiSessionResponse(mode="test", questions=questions)


@router.post("/review", response_model=SrsReviewResult)
def submit_kanji_review(
    payload: KanjiReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SrsReviewResult:
    """Record a radical or kanji review and update its SM-2 SRS state."""
    item = db.get(KanjiItem, payload.kanji_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Kanji item not found"
        )

    now = datetime.now(timezone.utc)
    card = db.scalar(
        select(KanjiSrsCard).where(
            KanjiSrsCard.user_id == current_user.id,
            KanjiSrsCard.kanji_id == payload.kanji_id,
        )
    )
    if card is None:
        card = KanjiSrsCard(
            user_id=current_user.id,
            kanji_id=payload.kanji_id,
            state="new",
            ease_factor=2.5,
            interval_days=0,
            repetitions=0,
            lapses=0,
            due_at=now,
        )
        db.add(card)
        db.flush()

    rating: SrsRating = payload.rating or ("good" if payload.is_correct else "again")
    if not payload.is_correct:
        rating = "again"

    next_state = apply_sm2(
        Sm2State(
            state=card.state,
            ease_factor=card.ease_factor,
            interval_days=card.interval_days,
            repetitions=card.repetitions,
            lapses=card.lapses,
            due_at=card.due_at,
        ),
        rating=rating,
        now=now,
    )
    card.state = next_state.state
    card.ease_factor = next_state.ease_factor
    card.interval_days = next_state.interval_days
    card.repetitions = next_state.repetitions
    card.lapses = next_state.lapses
    card.due_at = next_state.due_at
    card.last_reviewed_at = now

    db.add(
        KanjiReviewLog(
            user_id=current_user.id,
            card_id=card.id,
            is_correct=payload.is_correct,
            rating=rating,
            reviewed_at=now,
        )
    )
    readings = " · ".join(p for p in [item.onyomi, item.kunyomi] if p)
    record_skill_mastery(
        db,
        current_user.id,
        item_type="kanji",
        item_id=str(item.id),
        skill="recognition",
        is_correct=payload.is_correct,
        now_utc=now,
    )
    record_mistake_outcome(
        db,
        current_user.id,
        item_type="kanji",
        item_key=f"kanji:{item.id}",
        source_item_id=str(item.id),
        is_correct=payload.is_correct,
        prompt=f"Meaning of kanji 「{item.character}」",
        japanese=item.character,
        reading=readings,
        expected_answer=item.meaning,
        explanation=item.mnemonic or f"{item.character}: {item.meaning} ({readings})",
        jlpt_level=item.jlpt_level,
        category=item.category,
        now_utc=now,
    )
    record_meaningful_activity(
        db,
        current_user.id,
        source_type="kanji",
        source_id=str(item.id),
        xp_amount=12 if payload.is_correct else 4,
        is_review=True,
        now_utc=now,
    )
    db.commit()

    return SrsReviewResult(
        item_id=card.kanji_id,
        state=card.state,
        interval_days=card.interval_days,
        repetitions=card.repetitions,
        ease_factor=card.ease_factor,
        due_at=card.due_at,
    )
