"""Kana deck, Learn/Test session, and SM-2 SRS review routes."""

import random
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.srs import Sm2State, SrsRating, apply_sm2
from app.data.kana_seed import seed_kana_characters
from app.models.kana import KanaCharacter, KanaReviewLog, KanaSrsCard
from app.models.user import User
from app.routers.auth import get_current_user
from app.services.engagement import record_meaningful_activity
from pydantic import BaseModel, Field

from app.services.checkpoint_engine import (
    get_kana_46_checkpoint_payload,
    grade_kana_46_checkpoint,
)
from app.services.kana_course import (
    check_kana_practice_answer,
    complete_kana_course_lesson,
    get_kana_course_lesson,
    get_kana_course_overview,
    get_kana_preferences,
    submit_kana_assessment,
    update_kana_preferences,
)
from app.services.mastery_sync import record_skill_mastery
from app.services.srs_mistakes import record_mistake_outcome
from app.schemas.kana import (
    KanaAssessmentSubmitRequest,
    KanaAssessmentSubmitResponse,
    KanaCharacterWithProgress,
    KanaCourseLessonDetailResponse,
    KanaCourseOverviewResponse,
    KanaDeckResponse,
    KanaDeckSummary,
    KanaPracticeCheckRequest,
    KanaPracticeCheckResponse,
    KanaPreferenceOut,
    KanaPreferenceUpdate,
    KanaQuizQuestion,
    KanaReviewRequest,
    KanaReviewResponse,
    KanaScript,
    KanaSessionRequest,
    KanaSessionResponse,
)

router = APIRouter(prefix="/kana", tags=["kana"])


class KanaCheckpointSubmitRequest(BaseModel):
    answers: dict[str, str] = Field(default_factory=dict)
    attempt_seed: int | None = Field(default=None, ge=0)


@router.get("/{script}/checkpoint")
def get_kana_mastery_checkpoint(
    script: KanaScript,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Return the mandatory, zero-skip 46-character mastery checkpoint (answers never leaked)."""
    return get_kana_46_checkpoint_payload(db, current_user.id, script)


@router.post("/{script}/checkpoint/submit")
def submit_kana_mastery_checkpoint(
    script: KanaScript,
    payload: KanaCheckpointSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Authoritatively grade all 46 basic kana characters, updating ItemMastery, SM-2 & MistakeEntry."""
    return grade_kana_46_checkpoint(
        db,
        current_user.id,
        script,
        payload.answers,
        attempt_seed=payload.attempt_seed,
    )


def _ensure_seeded(db: Session, script: KanaScript) -> list[KanaCharacter]:
    """Return all 46 characters for a script, seeding if empty."""
    characters = list(
        db.scalars(
            select(KanaCharacter)
            .where(KanaCharacter.script == script)
            .order_by(KanaCharacter.sort_order)
        ).all()
    )
    if not characters:
        seed_kana_characters(db)
        characters = list(
            db.scalars(
                select(KanaCharacter)
                .where(KanaCharacter.script == script)
                .order_by(KanaCharacter.sort_order)
            ).all()
        )
    return characters


def _build_questions(
    targets: list[KanaCharacter],
    pool: list[KanaCharacter],
    option_count: int,
) -> list[KanaQuizQuestion]:
    """Build multiple-choice questions mixing char->romaji and romaji->char."""
    questions: list[KanaQuizQuestion] = []
    for target in targets:
        direction = random.choice(["char_to_romaji", "romaji_to_char"])
        distractor_pool = [c for c in pool if c.id != target.id]
        distractors = random.sample(distractor_pool, k=min(option_count - 1, len(distractor_pool)))

        if direction == "char_to_romaji":
            prompt = target.character
            correct = target.romaji
            options = [correct, *[d.romaji for d in distractors]]
        else:
            prompt = target.romaji
            correct = target.character
            options = [correct, *[d.character for d in distractors]]

        random.shuffle(options)
        questions.append(
            KanaQuizQuestion(
                kana_id=target.id,
                character=target.character,
                romaji=target.romaji,
                direction=direction,  # type: ignore[arg-type]
                prompt=prompt,
                correct_answer=correct,
                options=options,
            )
        )
    return questions


@router.get("/summary", response_model=list[KanaDeckSummary])
def get_all_deck_summaries(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[KanaDeckSummary]:
    """Return summary counts for both Hiragana and Katakana decks."""
    now = datetime.now(timezone.utc)
    summaries: list[KanaDeckSummary] = []

    for script in ("hiragana", "katakana"):
        chars = _ensure_seeded(db, script)  # type: ignore[arg-type]
        char_ids = [c.id for c in chars]
        cards = db.scalars(
            select(KanaSrsCard).where(
                KanaSrsCard.user_id == current_user.id,
                KanaSrsCard.kana_id.in_(char_ids),
            )
        ).all()

        learned = sum(1 for card in cards if card.repetitions > 0)
        due = sum(1 for card in cards if card.due_at <= now)
        summaries.append(
            KanaDeckSummary(
                script=script,  # type: ignore[arg-type]
                total=len(chars),
                learned=learned,
                due=due,
            )
        )
    return summaries


@router.get("/preferences", response_model=KanaPreferenceOut)
def read_kana_preferences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanaPreferenceOut:
    """Read the user's persisted kana display preferences (e.g. show_kana_romaji)."""
    return KanaPreferenceOut(show_kana_romaji=get_kana_preferences(db, current_user.id))


@router.put("/preferences", response_model=KanaPreferenceOut)
def write_kana_preferences(
    payload: KanaPreferenceUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanaPreferenceOut:
    """Persist the user's kana display preferences."""
    val = update_kana_preferences(db, current_user.id, payload.show_kana_romaji)
    return KanaPreferenceOut(show_kana_romaji=val)


@router.get("/course/{script}", response_model=KanaCourseOverviewResponse)
def read_kana_course_overview(
    script: KanaScript,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanaCourseOverviewResponse:
    """Return the 14-unit structured Kana course with lock/current/completed states."""
    return get_kana_course_overview(db, current_user.id, script)


@router.get("/course/{script}/lesson/{slug}", response_model=KanaCourseLessonDetailResponse)
def read_kana_course_lesson(
    script: KanaScript,
    slug: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanaCourseLessonDetailResponse:
    """Return full Teach -> Practice -> Test -> Vocab payload for an unlocked Kana lesson."""
    return get_kana_course_lesson(db, current_user.id, script, slug)


@router.post(
    "/course/{script}/lesson/{slug}/check-practice",
    response_model=KanaPracticeCheckResponse,
)
def post_kana_practice_check(
    script: KanaScript,
    slug: str,
    payload: KanaPracticeCheckRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanaPracticeCheckResponse:
    """Server-side validation of one practice or vocabulary exercise."""
    return check_kana_practice_answer(db, current_user.id, script, slug, payload)


@router.post(
    "/course/{script}/lesson/{slug}/complete",
    response_model=KanaAssessmentSubmitResponse,
)
def post_kana_lesson_complete(
    script: KanaScript,
    slug: str,
    score: int = 100,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanaAssessmentSubmitResponse:
    """Complete an individual kana lesson after Teach -> Practice -> Review without a per-lesson mastery gate."""
    return complete_kana_course_lesson(db, current_user.id, script, slug, practice_score=score)


@router.post(
    "/course/{script}/lesson/{slug}/submit-assessment",
    response_model=KanaAssessmentSubmitResponse,
)
def post_kana_assessment_submit(
    script: KanaScript,
    slug: str,
    payload: KanaAssessmentSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanaAssessmentSubmitResponse:
    """Grade the lesson mastery assessment (>= 85% unlocks next lesson)."""
    return submit_kana_assessment(db, current_user.id, script, slug, payload)


@router.get("/{script}", response_model=KanaDeckResponse)
def get_kana_deck(
    script: KanaScript,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanaDeckResponse:
    """Return all 46 characters for a script with the user's SRS progress."""
    chars = _ensure_seeded(db, script)
    now = datetime.now(timezone.utc)
    cards = db.scalars(
        select(KanaSrsCard).where(
            KanaSrsCard.user_id == current_user.id,
            KanaSrsCard.kana_id.in_([c.id for c in chars]),
        )
    ).all()
    cards_by_kana_id = {card.kana_id: card for card in cards}

    items: list[KanaCharacterWithProgress] = []
    learned = 0
    due = 0

    for char in chars:
        card = cards_by_kana_id.get(char.id)
        is_due = bool(card and card.due_at <= now)
        if card and card.repetitions > 0:
            learned += 1
        if is_due:
            due += 1

        items.append(
            KanaCharacterWithProgress(
                id=char.id,
                script=script,
                character=char.character,
                romaji=char.romaji,
                batch_number=char.batch_number,
                sort_order=char.sort_order,
                srs_state=card.state if card else "new",
                repetitions=card.repetitions if card else 0,
                interval_days=card.interval_days if card else 0,
                due_at=card.due_at if card else None,
                is_due=is_due,
            )
        )

    return KanaDeckResponse(
        summary=KanaDeckSummary(script=script, total=len(chars), learned=learned, due=due),
        characters=items,
    )


@router.post("/learn/session", response_model=KanaSessionResponse)
def create_learn_session(
    payload: KanaSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanaSessionResponse:
    """Create a Learn session from selected characters, a batch of 5, or due/next 5."""
    all_chars = _ensure_seeded(db, payload.script)
    chars_by_id = {c.id: c for c in all_chars}

    if payload.kana_ids:
        targets = [chars_by_id[kid] for kid in payload.kana_ids if kid in chars_by_id]
        if not targets:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No valid characters selected for this script",
            )
    elif payload.batch_number is not None:
        targets = [c for c in all_chars if c.batch_number == payload.batch_number]
    else:
        now = datetime.now(timezone.utc)
        cards = db.scalars(
            select(KanaSrsCard).where(
                KanaSrsCard.user_id == current_user.id,
                KanaSrsCard.kana_id.in_([c.id for c in all_chars]),
            )
        ).all()
        cards_by_kana = {card.kana_id: card for card in cards}

        due_chars = [
            c for c in all_chars if c.id in cards_by_kana and cards_by_kana[c.id].due_at <= now
        ]
        if due_chars:
            targets = due_chars[:5]
        else:
            unlearned = [c for c in all_chars if c.id not in cards_by_kana]
            targets = unlearned[:5] if unlearned else all_chars[:5]

    random.shuffle(targets)
    questions = _build_questions(targets, all_chars, payload.option_count)
    return KanaSessionResponse(script=payload.script, mode="learn", questions=questions)


@router.post("/test/session", response_model=KanaSessionResponse)
def create_test_session(
    payload: KanaSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanaSessionResponse:
    """Create a full 46-character practice test session for a script."""
    _ = current_user  # Ensures authenticated access
    all_chars = _ensure_seeded(db, payload.script)
    shuffled = list(all_chars)
    random.shuffle(shuffled)
    questions = _build_questions(shuffled, all_chars, payload.option_count)
    return KanaSessionResponse(script=payload.script, mode="test", questions=questions)


@router.post("/review", response_model=KanaReviewResponse)
def submit_kana_review(
    payload: KanaReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KanaReviewResponse:
    """Record a Learn-mode answer and update the character's SM-2 SRS card."""
    kana = db.get(KanaCharacter, payload.kana_id)
    if kana is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kana character not found",
        )

    now = datetime.now(timezone.utc)
    card = db.scalar(
        select(KanaSrsCard).where(
            KanaSrsCard.user_id == current_user.id,
            KanaSrsCard.kana_id == payload.kana_id,
        )
    )

    if card is None:
        card = KanaSrsCard(
            user_id=current_user.id,
            kana_id=payload.kana_id,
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
        KanaReviewLog(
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
        item_type="kana",
        item_id=str(kana.id),
        skill="recognition",
        is_correct=payload.is_correct,
        now_utc=now,
    )
    record_mistake_outcome(
        db,
        current_user.id,
        item_type="kana",
        item_key=f"kana:{kana.id}",
        source_item_id=str(kana.id),
        is_correct=payload.is_correct,
        prompt=f"Reading for {kana.script} 「{kana.character}」",
        japanese=kana.character,
        reading=kana.romaji,
        expected_answer=kana.romaji,
        explanation=f"{kana.character} is pronounced '{kana.romaji}' ({kana.script}).",
        jlpt_level=5,
        category=kana.script,
        now_utc=now,
    )
    record_meaningful_activity(
        db,
        current_user.id,
        source_type="kana",
        source_id=str(kana.id),
        xp_amount=6 if payload.is_correct else 2,
        is_review=True,
        now_utc=now,
    )
    db.commit()

    return KanaReviewResponse(
        kana_id=card.kana_id,
        state=card.state,
        interval_days=card.interval_days,
        repetitions=card.repetitions,
        ease_factor=card.ease_factor,
        due_at=card.due_at,
    )
