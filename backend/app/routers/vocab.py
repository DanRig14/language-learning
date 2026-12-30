"""Vocabulary categories, JLPT N5–N1 decks, Learn/Test sessions, and SM-2 SRS routes."""

import random
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.srs import Sm2State, SrsRating, apply_sm2
from app.data.vocab_seed import seed_vocab_items
from app.models.arcade import ItemMastery
from app.models.srs_mistakes import MistakeEntry
from app.models.user import User
from app.models.vocab_kanji import VocabItem, VocabReviewLog, VocabSrsCard
from app.routers.auth import get_current_user
from app.services.concept_mastery import derive_legacy_concept_map, record_concept_evidence
from app.services.engagement import record_meaningful_activity
from app.services.mastery_sync import record_skill_mastery
from app.services.srs_mistakes import record_mistake_outcome
from app.schemas.vocab_kanji import (
    CategorySummary,
    SrsReviewResult,
    VocabItemWithProgress,
    VocabOverviewResponse,
    VocabQuizQuestion,
    VocabReviewRequest,
    VocabSessionRequest,
    VocabSessionResponse,
)

router = APIRouter(prefix="/vocab", tags=["vocab"])

VOCAB_CATEGORIES: list[tuple[str, str, str]] = [
    ("fruits_food", "Fruits & Food", "Common fruits, drinks, and everyday meals."),
    ("nouns", "Everyday Nouns", "People, places, objects, and animals."),
    ("adjectives", "Adjectives", "Essential i-adjectives and na-adjectives."),
    ("verbs", "Common Verbs", "High-frequency daily action verbs."),
    ("time_numbers", "Time & Numbers", "Days, time expressions, and numbers 1–10."),
]

JLPT_LEVEL_META: list[tuple[int, str, str]] = [
    (5, "JLPT N5", "Essential beginner vocabulary."),
    (4, "JLPT N4", "Elementary everyday vocabulary."),
    (3, "JLPT N3", "Intermediate daily & reading vocabulary."),
    (2, "JLPT N2", "Upper-intermediate news & workplace vocabulary."),
    (1, "JLPT N1", "Advanced & literary vocabulary starter set."),
]


def _ensure_vocab_seeded(db: Session) -> list[VocabItem]:
    items = list(
        db.scalars(select(VocabItem).order_by(VocabItem.frequency_rank)).all()
    )
    if len(items) < 5000:
        seed_vocab_items(db)
        items = list(
            db.scalars(select(VocabItem).order_by(VocabItem.frequency_rank)).all()
        )
    return items


def _build_vocab_questions(
    targets: list[VocabItem],
    pool: list[VocabItem],
    option_count: int,
) -> list[VocabQuizQuestion]:
    questions: list[VocabQuizQuestion] = []
    for target in targets:
        direction = random.choice(["word_to_meaning", "meaning_to_word"])
        distractor_pool = [v for v in pool if v.id != target.id]
        distractors = random.sample(
            distractor_pool, k=min(option_count - 1, len(distractor_pool))
        )

        if direction == "word_to_meaning":
            prompt = target.word
            correct = target.meaning
            options = [correct, *[d.meaning for d in distractors]]
        else:
            prompt = target.meaning
            correct = target.word
            options = [correct, *[d.word for d in distractors]]

        random.shuffle(options)
        ex = target.examples[0] if target.examples else None
        questions.append(
            VocabQuizQuestion(
                vocab_id=target.id,
                word=target.word,
                reading=target.reading,
                meaning=target.meaning,
                part_of_speech=target.part_of_speech,
                jlpt_level=target.jlpt_level,
                example_ja=str(ex.get("ja", "")) if ex else "",
                example_en=str(ex.get("en", "")) if ex else "",
                direction=direction,  # type: ignore[arg-type]
                prompt=prompt,
                correct_answer=correct,
                options=options,
            )
        )
    return questions


@router.get("/intelligence")
def get_vocab_intelligence(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Compute 6-dimension vocabulary mastery & real weak words from existing SRS/mastery/mistake tables."""
    items = _ensure_vocab_seeded(db)
    items_by_id = {v.id: v for v in items}

    cards = list(
        db.scalars(select(VocabSrsCard).where(VocabSrsCard.user_id == current_user.id)).all()
    )
    masteries = list(
        db.scalars(
            select(ItemMastery).where(
                ItemMastery.user_id == current_user.id,
                ItemMastery.item_type == "vocab",
            )
        ).all()
    )
    mistakes = list(
        db.scalars(
            select(MistakeEntry).where(
                MistakeEntry.user_id == current_user.id,
                MistakeEntry.item_type == "vocab",
                MistakeEntry.status.in_(["needs_review", "improving"]),
            )
        ).all()
    )

    def _skill_pct(skill_names: tuple[str, ...], fallback_cards: list[VocabSrsCard] | None = None, min_reps: int = 1) -> tuple[int, int]:
        rows = [m for m in masteries if m.skill in skill_names and m.attempts > 0]
        if rows:
            attempts = sum(m.attempts for m in rows)
            correct = sum(m.correct for m in rows)
            return (round((correct / attempts) * 100) if attempts else 0, len(rows))
        if fallback_cards is not None and fallback_cards:
            qualified = sum(1 for c in fallback_cards if c.repetitions >= min_reps)
            return (round((qualified / len(fallback_cards)) * 100), qualified)
        return (0, 0)

    learned_cards = [c for c in cards if c.repetitions > 0]
    rec_pct, rec_n = _skill_pct(("recognition",), cards, min_reps=1)
    mean_pct, mean_n = _skill_pct(("meaning", "recognition"), cards, min_reps=2)
    read_pct, read_n = _skill_pct(("reading",), None)
    list_pct, list_n = _skill_pct(("listening",), None)
    recall_pct, recall_n = _skill_pct(("typing", "recall"), learned_cards, min_reps=3)
    app_pct, app_n = _skill_pct(("sentence", "application"), None)

    dimensions = [
        {"key": "recognition", "label": "Recognition", "score_pct": rec_pct, "items_practiced": rec_n, "accent": "blue", "description": "Spot Japanese words in context"},
        {"key": "meaning", "label": "Meaning", "score_pct": mean_pct, "items_practiced": mean_n, "accent": "green", "description": "Connect words to accurate English meaning"},
        {"key": "reading", "label": "Reading", "score_pct": read_pct, "items_practiced": read_n, "accent": "pink", "description": "Read kana & kanji spellings correctly"},
        {"key": "listening", "label": "Listening", "score_pct": list_pct, "items_practiced": list_n, "accent": "teal", "description": "Recognize spoken vocabulary by ear"},
        {"key": "recall", "label": "Recall", "score_pct": recall_pct, "items_practiced": recall_n, "accent": "yellow", "description": "Retrieve Japanese without hints"},
        {"key": "application", "label": "Application", "score_pct": app_pct, "items_practiced": app_n, "accent": "purple", "description": "Use words naturally in sentences"},
    ]

    weak_words: list[dict] = []
    seen_ids: set[int] = set()
    for m in sorted(mistakes, key=lambda x: x.miss_count, reverse=True):
        if m.source_item_id.isdigit():
            vid = int(m.source_item_id)
            v = items_by_id.get(vid)
            if v and vid not in seen_ids:
                seen_ids.add(vid)
                weak_words.append(
                    {
                        "vocab_id": v.id,
                        "word": v.word,
                        "reading": v.reading,
                        "meaning": v.meaning,
                        "jlpt_level": v.jlpt_level,
                        "reason": f"Missed {m.miss_count}× recently",
                        "route": "/review",
                    }
                )
        if len(weak_words) >= 8:
            break

    if len(weak_words) < 8:
        lapsed = sorted(
            [c for c in cards if c.lapses > 0 and c.vocab_id not in seen_ids],
            key=lambda c: c.lapses,
            reverse=True,
        )
        for c in lapsed:
            v = items_by_id.get(c.vocab_id)
            if v:
                seen_ids.add(v.id)
                weak_words.append(
                    {
                        "vocab_id": v.id,
                        "word": v.word,
                        "reading": v.reading,
                        "meaning": v.meaning,
                        "jlpt_level": v.jlpt_level,
                        "reason": f"Lapsed {c.lapses}× in SRS",
                        "route": "/review",
                    }
                )
            if len(weak_words) >= 8:
                break

    return {
        "tracked_words": len(learned_cards),
        "active_vocab_mistakes": len(mistakes),
        "dimensions": dimensions,
        "weak_words": weak_words,
    }


@router.get("/overview", response_model=VocabOverviewResponse)
def get_vocab_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VocabOverviewResponse:
    """Return summary counts across thematic sections and JLPT N5–N1 levels."""
    items = _ensure_vocab_seeded(db)
    now = datetime.now(timezone.utc)
    cards = db.scalars(
        select(VocabSrsCard).where(VocabSrsCard.user_id == current_user.id)
    ).all()
    cards_by_id = {c.vocab_id: c for c in cards}

    categories: list[CategorySummary] = []
    for cat_key, title, desc in VOCAB_CATEGORIES:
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
    for lvl, title, desc in JLPT_LEVEL_META:
        lvl_items = [i for i in items if i.jlpt_level == lvl]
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

    total_learned = sum(1 for c in cards if c.repetitions > 0)
    total_due = sum(1 for c in cards if c.due_at <= now)

    return VocabOverviewResponse(
        total=len(items),
        learned=total_learned,
        due=total_due,
        categories=categories,
        jlpt_levels=jlpt_levels,
    )


@router.get("/items/{category}", response_model=list[VocabItemWithProgress])
def get_vocab_by_category(
    category: str,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    q: str = Query(default=""),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[VocabItemWithProgress]:
    """Return paginated vocabulary cards for a category or JLPT level (n5..n1, all)."""
    all_items = _ensure_vocab_seeded(db)
    if category == "all":
        filtered = all_items
    elif category in ("n5", "n4", "n3", "n2", "n1"):
        lvl = int(category[1])
        filtered = [i for i in all_items if i.jlpt_level == lvl]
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
            if needle in i.word.lower()
            or needle in i.reading.lower()
            or needle in i.meaning.lower()
        ]

    page_items = filtered[offset : offset + limit]
    now = datetime.now(timezone.utc)
    cards = db.scalars(
        select(VocabSrsCard).where(
            VocabSrsCard.user_id == current_user.id,
            VocabSrsCard.vocab_id.in_([i.id for i in page_items]),
        )
    ).all()
    cards_by_id = {c.vocab_id: c for c in cards}

    return [
        VocabItemWithProgress(
            id=item.id,
            word=item.word,
            reading=item.reading,
            meaning=item.meaning,
            part_of_speech=item.part_of_speech,
            category=item.category,
            jlpt_level=item.jlpt_level,
            frequency_rank=item.frequency_rank,
            srs_state=cards_by_id[item.id].state if item.id in cards_by_id else "new",
            repetitions=cards_by_id[item.id].repetitions if item.id in cards_by_id else 0,
            is_due=bool(
                item.id in cards_by_id and cards_by_id[item.id].due_at <= now
            ),
        )
        for item in page_items
    ]


def _filter_vocab_pool(all_items: list[VocabItem], payload: VocabSessionRequest) -> list[VocabItem]:
    if payload.jlpt_level is not None:
        return [i for i in all_items if i.jlpt_level == payload.jlpt_level]
    if payload.category in ("n5", "n4", "n3", "n2", "n1"):
        lvl = int(payload.category[1])
        return [i for i in all_items if i.jlpt_level == lvl]
    if payload.category and payload.category != "all":
        return [i for i in all_items if i.category == payload.category]
    return all_items


@router.post("/learn/session", response_model=VocabSessionResponse)
def create_vocab_learn_session(
    payload: VocabSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VocabSessionResponse:
    """Create a Learn session by selected IDs, category, JLPT level, or limit (10/50/100)."""
    all_items = _ensure_vocab_seeded(db)
    by_id = {i.id: i for i in all_items}

    if payload.vocab_ids:
        targets = [by_id[vid] for vid in payload.vocab_ids if vid in by_id]
        if not targets:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail="No valid vocab selected"
            )
    else:
        pool = _filter_vocab_pool(all_items, payload)
        now = datetime.now(timezone.utc)
        cards = db.scalars(
            select(VocabSrsCard).where(
                VocabSrsCard.user_id == current_user.id,
                VocabSrsCard.vocab_id.in_([i.id for i in pool[:1000]]),
            )
        ).all()
        cards_by_id = {c.vocab_id: c for c in cards}
        batch_size = payload.limit or 10

        due = [i for i in pool if i.id in cards_by_id and cards_by_id[i.id].due_at <= now]
        unlearned = [i for i in pool if i.id not in cards_by_id]
        targets = (due + unlearned)[:batch_size]
        if not targets:
            targets = pool[:batch_size]

    random.shuffle(targets)
    distractor_source = _filter_vocab_pool(all_items, payload) or all_items
    questions = _build_vocab_questions(targets, distractor_source, payload.option_count)
    return VocabSessionResponse(mode="learn", questions=questions)


@router.post("/test/session", response_model=VocabSessionResponse)
def create_vocab_test_session(
    payload: VocabSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VocabSessionResponse:
    """Create a Test session across top 10, 50, 100, or category/level."""
    _ = current_user
    all_items = _ensure_vocab_seeded(db)
    pool = _filter_vocab_pool(all_items, payload)
    limit = payload.limit or min(len(pool), 50)
    targets = pool[:limit]
    random.shuffle(targets)
    questions = _build_vocab_questions(targets, pool, payload.option_count)
    return VocabSessionResponse(mode="test", questions=questions)


@router.post("/review", response_model=SrsReviewResult)
def submit_vocab_review(
    payload: VocabReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SrsReviewResult:
    """Record a vocabulary review and update its SM-2 SRS state."""
    item = db.get(VocabItem, payload.vocab_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Vocab item not found"
        )

    now = datetime.now(timezone.utc)
    card = db.scalar(
        select(VocabSrsCard).where(
            VocabSrsCard.user_id == current_user.id,
            VocabSrsCard.vocab_id == payload.vocab_id,
        )
    )
    if card is None:
        card = VocabSrsCard(
            user_id=current_user.id,
            vocab_id=payload.vocab_id,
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
        VocabReviewLog(
            user_id=current_user.id,
            card_id=card.id,
            is_correct=payload.is_correct,
            rating=rating,
            reviewed_at=now,
        )
    )
    record_skill_mastery(
        db,
        current_user.id,
        item_type="vocab",
        item_id=str(item.id),
        skill=payload.skill or "recognition",
        is_correct=payload.is_correct,
        now_utc=now,
    )
    record_concept_evidence(
        db,
        current_user.id,
        concept_id=f"vocab.{item.id}",
        category="vocabulary",
        evidence_type="recall" if (payload.skill or "") in ("recall", "typing") else "recognition",
        question_type=payload.skill or "vocab_review",
        is_correct=payload.is_correct,
        used_hint=False,
        source_context="vocab_srs",
        prompt=f"Meaning of {item.word}",
        expected_answer=item.meaning,
        now_utc=now,
    )
    record_mistake_outcome(
        db,
        current_user.id,
        item_type="vocab",
        item_key=f"vocab:{item.id}",
        source_item_id=str(item.id),
        is_correct=payload.is_correct,
        prompt=f"Meaning of {item.word}",
        japanese=item.word,
        reading=item.reading,
        expected_answer=item.meaning,
        explanation=f"{item.word} ({item.reading}) — {item.meaning} [{item.part_of_speech}]",
        jlpt_level=item.jlpt_level,
        category=item.category,
        now_utc=now,
    )
    record_meaningful_activity(
        db,
        current_user.id,
        source_type="vocab",
        source_id=str(item.id),
        xp_amount=10 if payload.is_correct else 3,
        is_review=True,
        now_utc=now,
    )
    db.commit()

    return SrsReviewResult(
        item_id=card.vocab_id,
        state=card.state,
        interval_days=card.interval_days,
        repetitions=card.repetitions,
        ease_factor=card.ease_factor,
        due_at=card.due_at,
    )


@router.get("/{vocab_id}/study")
def get_vocab_deep_study(
    vocab_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Deep vocabulary teaching payload: Intro -> Explanation -> Examples -> Comparison -> Guided -> Recall -> Context."""
    items = _ensure_vocab_seeded(db)
    item = next((v for v in items if v.id == vocab_id), None)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vocab item not found")

    card = db.scalar(
        select(VocabSrsCard).where(
            VocabSrsCard.user_id == current_user.id, VocabSrsCard.vocab_id == vocab_id
        )
    )
    cmap = derive_legacy_concept_map(db, current_user.id)
    cp = cmap.get(f"vocab.{item.id}")

    # Similar/related words from the same category for comparison
    same_cat = [v for v in items if v.category == item.category and v.id != item.id and v.jlpt_level == item.jlpt_level][:4]
    if len(same_cat) < 3:
        same_cat = [v for v in items if v.id != item.id and v.jlpt_level == item.jlpt_level][:4]

    distractors = [v.meaning for v in same_cat[:3]]
    guided_opts = [item.meaning, *distractors]
    random.shuffle(guided_opts)

    jp_distractors = [v.reading or v.word for v in same_cat[:3]]
    recall_opts = [item.reading or item.word, *jp_distractors]
    random.shuffle(recall_opts)

    examples = []
    for ex in (item.examples or [])[:3]:
        examples.append(
            {
                "japanese": str(ex.get("ja", "")),
                "reading": str(ex.get("reading", "")),
                "english": str(ex.get("en", "")),
                "breakdown": f"Look for「{item.word}」(read {item.reading}) meaning \"{item.meaning}\".",
            }
        )

    # 8-stage per-word status
    if cp is not None:
        word_stage = cp["state"]
    elif card is None or card.repetitions == 0:
        word_stage = "new"
    elif card.lapses >= 1 and card.repetitions <= 2:
        word_stage = "needs_reinforcement"
    elif card.due_at <= datetime.now(timezone.utc):
        word_stage = "due_for_review"
    elif card.repetitions >= 5 and card.interval_days >= 21:
        word_stage = "mastered"
    elif card.repetitions >= 3:
        word_stage = "independent_practice"
    else:
        word_stage = "guided_practice"

    return {
        "vocab_id": item.id,
        "word": item.word,
        "reading": item.reading,
        "meaning": item.meaning,
        "part_of_speech": item.part_of_speech,
        "category": item.category,
        "jlpt_level": item.jlpt_level,
        "word_stage": word_stage,
        "srs": {
            "state": card.state if card else "new",
            "repetitions": card.repetitions if card else 0,
            "interval_days": card.interval_days if card else 0,
            "ease_factor": card.ease_factor if card else 2.5,
            "lapses": card.lapses if card else 0,
            "due_at": card.due_at.isoformat() if card else None,
        },
        "teaching": {
            "explanation": f"「{item.word}」 ({item.reading}) is a JLPT N{item.jlpt_level} {item.part_of_speech.replace('_', ' ')} meaning \"{item.meaning}\". Notice both its kana reading and written form so you can recognize it in everyday Japanese and recall it without hints.",
            "examples": examples,
            "comparison_words": [
                {"word": w.word, "reading": w.reading, "meaning": w.meaning}
                for w in same_cat[:3]
            ],
        },
        "steps": [
            {
                "stage": "guided_recognition",
                "prompt": f"What does「{item.word}」mean?",
                "hint": f"Reading: {item.reading} · {item.part_of_speech}",
                "options": guided_opts,
                "correct_answer": item.meaning,
                "used_hint_default": True,
                "evidence_type": "recognition",
            },
            {
                "stage": "independent_recall",
                "prompt": f"How do you say \"{item.meaning}\" in Japanese?",
                "hint": "",
                "options": recall_opts,
                "correct_answer": item.reading or item.word,
                "used_hint_default": False,
                "evidence_type": "reverse_recall",
            },
            {
                "stage": "contextual_application",
                "prompt": (
                    f"In context:「{examples[0]['japanese']}」— what does「{item.word}」mean here?"
                    if examples
                    else f"Recall the reading & meaning of「{item.word}」without hints:"
                ),
                "hint": "",
                "options": guided_opts,
                "correct_answer": item.meaning,
                "used_hint_default": False,
                "evidence_type": "contextual",
            },
        ],
    }
