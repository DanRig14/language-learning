"""Shared Phase 3 Advanced SRS & Phase 4 Mistake Notebook helper services."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.srs import Sm2State, SrsRating, apply_sm2
from app.models.grammar import GrammarPoint
from app.models.kana import KanaCharacter, KanaReviewLog, KanaSrsCard
from app.models.srs_mistakes import GrammarReviewLog, GrammarSrsCard, MistakeEntry
from app.models.vocab_kanji import (
    KanjiItem,
    KanjiReviewLog,
    KanjiSrsCard,
    VocabItem,
    VocabReviewLog,
    VocabSrsCard,
)
from app.services.engagement import record_meaningful_activity


def record_mistake_outcome(
    db: Session,
    user_id: Any,
    *,
    item_type: str,
    item_key: str,
    source_item_id: str,
    is_correct: bool,
    prompt: str,
    japanese: str,
    reading: str = "",
    expected_answer: str,
    user_answer: str = "",
    explanation: str = "",
    jlpt_level: int | None = None,
    category: str = "general",
    now_utc: datetime | None = None,
) -> MistakeEntry | None:
    """Automatically save an incorrect answer or record improvement when answered correctly."""
    now = now_utc or datetime.now(timezone.utc)
    entry = db.scalar(
        select(MistakeEntry).where(
            MistakeEntry.user_id == user_id,
            MistakeEntry.item_key == item_key,
        )
    )

    if not is_correct:
        if entry is None:
            entry = MistakeEntry(
                user_id=user_id,
                item_type=item_type,
                item_key=item_key,
                source_item_id=source_item_id,
                prompt=prompt,
                japanese=japanese,
                reading=reading,
                expected_answer=expected_answer,
                last_user_answer=user_answer,
                explanation=explanation,
                jlpt_level=jlpt_level,
                category=category,
                miss_count=1,
                correct_streak=0,
                status="needs_review",
                first_missed_at=now,
                last_missed_at=now,
                last_reviewed_at=now,
            )
            db.add(entry)
            db.flush()
        else:
            entry.miss_count += 1
            entry.correct_streak = 0
            entry.status = "needs_review"
            entry.prompt = prompt or entry.prompt
            entry.japanese = japanese or entry.japanese
            if reading:
                entry.reading = reading
            entry.expected_answer = expected_answer or entry.expected_answer
            if user_answer:
                entry.last_user_answer = user_answer
            if explanation:
                entry.explanation = explanation
            entry.last_missed_at = now
            entry.last_reviewed_at = now
        return entry

    # Correct answer: only update existing mistake entries to track improvement
    if entry is not None:
        entry.correct_streak += 1
        entry.last_reviewed_at = now
        entry.status = "mastered" if entry.correct_streak >= 2 else "improving"
    return entry


def submit_grammar_srs_review(
    db: Session,
    user_id: Any,
    grammar_point: GrammarPoint,
    *,
    is_correct: bool,
    rating: SrsRating | None = None,
    prompt: str = "",
    expected_answer: str = "",
    user_answer: str = "",
    explanation: str = "",
    now_utc: datetime | None = None,
) -> GrammarSrsCard:
    """Apply SM-2 scheduling to a GrammarSrsCard and log mistake/improvement cleanly."""
    now = now_utc or datetime.now(timezone.utc)
    card = db.scalar(
        select(GrammarSrsCard).where(
            GrammarSrsCard.user_id == user_id,
            GrammarSrsCard.grammar_point_id == grammar_point.id,
        )
    )
    if card is None:
        card = GrammarSrsCard(
            user_id=user_id,
            grammar_point_id=grammar_point.id,
            state="new",
            ease_factor=2.5,
            interval_days=0,
            repetitions=0,
            lapses=0,
            due_at=now,
        )
        db.add(card)
        db.flush()

    effective_rating: SrsRating = rating or ("good" if is_correct else "again")
    if not is_correct:
        effective_rating = "again"

    next_state = apply_sm2(
        Sm2State(
            state=card.state,
            ease_factor=card.ease_factor,
            interval_days=card.interval_days,
            repetitions=card.repetitions,
            lapses=card.lapses,
            due_at=card.due_at,
        ),
        rating=effective_rating,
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
        GrammarReviewLog(
            user_id=user_id,
            card_id=card.id,
            is_correct=is_correct,
            rating=effective_rating,
            reviewed_at=now,
        )
    )

    record_mistake_outcome(
        db,
        user_id,
        item_type="grammar",
        item_key=f"grammar:{grammar_point.slug}",
        source_item_id=grammar_point.slug,
        is_correct=is_correct,
        prompt=prompt or f"What does 「{grammar_point.pattern}」 express?",
        japanese=grammar_point.pattern,
        reading="",
        expected_answer=expected_answer or grammar_point.meaning,
        user_answer=user_answer,
        explanation=explanation or grammar_point.explanation[:220],
        jlpt_level=grammar_point.jlpt_level,
        category=grammar_point.category,
        now_utc=now,
    )
    return card


def apply_domain_srs_review(
    db: Session,
    user_id: Any,
    *,
    domain: str,
    item_id: str,
    is_correct: bool,
    rating: SrsRating | None = None,
    user_answer: str = "",
    now_utc: datetime | None = None,
) -> dict[str, Any]:
    """Unified SM-2 grading helper across vocab, kanji, grammar, and kana cards."""
    now = now_utc or datetime.now(timezone.utc)
    effective_rating: SrsRating = rating or ("good" if is_correct else "again")
    if not is_correct:
        effective_rating = "again"

    if domain == "vocab":
        vid = int(item_id)
        item = db.get(VocabItem, vid)
        if item is None:
            raise ValueError("Vocab item not found")
        card = db.scalar(
            select(VocabSrsCard).where(
                VocabSrsCard.user_id == user_id, VocabSrsCard.vocab_id == vid
            )
        )
        if card is None:
            card = VocabSrsCard(
                user_id=user_id,
                vocab_id=vid,
                state="new",
                ease_factor=2.5,
                interval_days=0,
                repetitions=0,
                lapses=0,
                due_at=now,
            )
            db.add(card)
            db.flush()
        ns = apply_sm2(
            Sm2State(card.state, card.ease_factor, card.interval_days, card.repetitions, card.lapses, card.due_at),
            rating=effective_rating,
            now=now,
        )
        card.state, card.ease_factor, card.interval_days, card.repetitions, card.lapses, card.due_at = (
            ns.state, ns.ease_factor, ns.interval_days, ns.repetitions, ns.lapses, ns.due_at
        )
        card.last_reviewed_at = now
        db.add(VocabReviewLog(user_id=user_id, card_id=card.id, is_correct=is_correct, rating=effective_rating, reviewed_at=now))
        record_mistake_outcome(
            db,
            user_id,
            item_type="vocab",
            item_key=f"vocab:{item.id}",
            source_item_id=str(item.id),
            is_correct=is_correct,
            prompt=f"Meaning of {item.word}",
            japanese=item.word,
            reading=item.reading,
            expected_answer=item.meaning,
            user_answer=user_answer,
            explanation=f"{item.word} ({item.reading}) — {item.meaning} [{item.part_of_speech}]",
            jlpt_level=item.jlpt_level,
            category=item.category,
            now_utc=now,
        )
        xp_res = record_meaningful_activity(
            db, user_id, source_type="vocab", source_id=str(item.id), xp_amount=10 if is_correct else 3, is_review=True, now_utc=now
        )
        return {
            "domain": "vocab",
            "item_id": str(item.id),
            "state": card.state,
            "interval_days": card.interval_days,
            "repetitions": card.repetitions,
            "ease_factor": card.ease_factor,
            "lapses": card.lapses,
            "due_at": card.due_at,
            "xp_gained": xp_res["xp_gained"],
        }

    if domain == "kanji":
        kid = int(item_id)
        item = db.get(KanjiItem, kid)
        if item is None:
            raise ValueError("Kanji item not found")
        card = db.scalar(
            select(KanjiSrsCard).where(
                KanjiSrsCard.user_id == user_id, KanjiSrsCard.kanji_id == kid
            )
        )
        if card is None:
            card = KanjiSrsCard(
                user_id=user_id,
                kanji_id=kid,
                state="new",
                ease_factor=2.5,
                interval_days=0,
                repetitions=0,
                lapses=0,
                due_at=now,
            )
            db.add(card)
            db.flush()
        ns = apply_sm2(
            Sm2State(card.state, card.ease_factor, card.interval_days, card.repetitions, card.lapses, card.due_at),
            rating=effective_rating,
            now=now,
        )
        card.state, card.ease_factor, card.interval_days, card.repetitions, card.lapses, card.due_at = (
            ns.state, ns.ease_factor, ns.interval_days, ns.repetitions, ns.lapses, ns.due_at
        )
        card.last_reviewed_at = now
        db.add(KanjiReviewLog(user_id=user_id, card_id=card.id, is_correct=is_correct, rating=effective_rating, reviewed_at=now))
        readings = " · ".join(p for p in [item.onyomi, item.kunyomi] if p)
        record_mistake_outcome(
            db,
            user_id,
            item_type="kanji",
            item_key=f"kanji:{item.id}",
            source_item_id=str(item.id),
            is_correct=is_correct,
            prompt=f"Meaning of kanji 「{item.character}」",
            japanese=item.character,
            reading=readings,
            expected_answer=item.meaning,
            user_answer=user_answer,
            explanation=item.mnemonic or f"{item.character}: {item.meaning} ({readings})",
            jlpt_level=item.jlpt_level,
            category=item.category,
            now_utc=now,
        )
        xp_res = record_meaningful_activity(
            db, user_id, source_type="kanji", source_id=str(item.id), xp_amount=12 if is_correct else 4, is_review=True, now_utc=now
        )
        return {
            "domain": "kanji",
            "item_id": str(item.id),
            "state": card.state,
            "interval_days": card.interval_days,
            "repetitions": card.repetitions,
            "ease_factor": card.ease_factor,
            "lapses": card.lapses,
            "due_at": card.due_at,
            "xp_gained": xp_res["xp_gained"],
        }

    if domain == "grammar":
        point = (
            db.scalar(select(GrammarPoint).where(GrammarPoint.slug == item_id))
            if not item_id.isdigit()
            else db.get(GrammarPoint, int(item_id))
        )
        if point is None:
            raise ValueError("Grammar point not found")
        card = submit_grammar_srs_review(
            db,
            user_id,
            point,
            is_correct=is_correct,
            rating=effective_rating,
            user_answer=user_answer,
            now_utc=now,
        )
        xp_res = record_meaningful_activity(
            db, user_id, source_type="grammar", source_id=point.slug, xp_amount=12 if is_correct else 4, is_review=True, now_utc=now
        )
        return {
            "domain": "grammar",
            "item_id": point.slug,
            "state": card.state,
            "interval_days": card.interval_days,
            "repetitions": card.repetitions,
            "ease_factor": card.ease_factor,
            "lapses": card.lapses,
            "due_at": card.due_at,
            "xp_gained": xp_res["xp_gained"],
        }

    if domain == "kana":
        kid = int(item_id)
        kana = db.get(KanaCharacter, kid)
        if kana is None:
            raise ValueError("Kana character not found")
        card = db.scalar(
            select(KanaSrsCard).where(
                KanaSrsCard.user_id == user_id, KanaSrsCard.kana_id == kid
            )
        )
        if card is None:
            card = KanaSrsCard(
                user_id=user_id,
                kana_id=kid,
                state="new",
                ease_factor=2.5,
                interval_days=0,
                repetitions=0,
                lapses=0,
                due_at=now,
            )
            db.add(card)
            db.flush()
        ns = apply_sm2(
            Sm2State(card.state, card.ease_factor, card.interval_days, card.repetitions, card.lapses, card.due_at),
            rating=effective_rating,
            now=now,
        )
        card.state, card.ease_factor, card.interval_days, card.repetitions, card.lapses, card.due_at = (
            ns.state, ns.ease_factor, ns.interval_days, ns.repetitions, ns.lapses, ns.due_at
        )
        card.last_reviewed_at = now
        db.add(KanaReviewLog(user_id=user_id, card_id=card.id, is_correct=is_correct, rating=effective_rating, reviewed_at=now))
        record_mistake_outcome(
            db,
            user_id,
            item_type="kana",
            item_key=f"kana:{kana.id}",
            source_item_id=str(kana.id),
            is_correct=is_correct,
            prompt=f"Reading for {kana.script} 「{kana.character}」",
            japanese=kana.character,
            reading=kana.romaji,
            expected_answer=kana.romaji,
            user_answer=user_answer,
            explanation=f"{kana.character} is pronounced '{kana.romaji}' ({kana.script}).",
            jlpt_level=5,
            category=kana.script,
            now_utc=now,
        )
        xp_res = record_meaningful_activity(
            db, user_id, source_type="kana", source_id=str(kana.id), xp_amount=6 if is_correct else 2, is_review=True, now_utc=now
        )
        return {
            "domain": "kana",
            "item_id": str(kana.id),
            "state": card.state,
            "interval_days": card.interval_days,
            "repetitions": card.repetitions,
            "ease_factor": card.ease_factor,
            "lapses": card.lapses,
            "due_at": card.due_at,
            "xp_gained": xp_res["xp_gained"],
        }

    if domain == "reading":
        from app.services.concept_mastery import record_concept_evidence

        cp = record_concept_evidence(
            db,
            user_id,
            concept_id=f"reading.{item_id}",
            category="reading_comprehension",
            evidence_type="delayed_review",
            question_type="reading_comprehension",
            is_correct=is_correct,
            used_hint=False,
            source_context="review_studio",
            selected_answer=user_answer,
            now_utc=now,
        )
        xp_res = record_meaningful_activity(
            db,
            user_id,
            source_type="reading",
            source_id=f"srs:{item_id}",
            xp_amount=10 if is_correct else 3,
            is_review=True,
            now_utc=now,
        )
        return {
            "domain": "reading",
            "item_id": item_id,
            "state": cp.state,
            "interval_days": 1 if not is_correct else max(1, cp.distinct_correct_days * 3),
            "repetitions": cp.independent_correct,
            "ease_factor": 2.5,
            "lapses": cp.consecutive_errors,
            "due_at": now,
            "xp_gained": xp_res["xp_gained"],
        }

    raise ValueError(f"Unsupported domain: {domain}")
