"""Service layer for Tulumi's Japanese Listening Practice System."""

from __future__ import annotations

import hashlib
import random
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.data.listening_curriculum import (
    EXERCISE_TYPE_META,
    LISTENING_LESSONS,
    LISTENING_LESSONS_BY_SLUG,
    LISTENING_LEVELS,
)
from app.models.arcade import ItemMastery
from app.models.listening import ListeningAttemptLog, ListeningLessonProgress
from app.models.vocab_kanji import VocabItem, VocabSrsCard
from app.schemas.listening import (
    ListeningAnswerInput,
    ListeningDialogueLineOut,
    ListeningExerciseOut,
    ListeningExerciseType,
    ListeningExerciseTypeMetaOut,
    ListeningGrammarNoteOut,
    ListeningLessonDetailResponse,
    ListeningLessonProgressOut,
    ListeningLessonSubmitRequest,
    ListeningLessonSubmitResponse,
    ListeningLessonSummaryOut,
    ListeningLevelId,
    ListeningLevelSummaryOut,
    ListeningOverviewResponse,
    ListeningSaveVocabRequest,
    ListeningSaveVocabResponse,
    ListeningStatsOut,
    ListeningVocabItemOut,
    ListeningWeakAreaOut,
    QuickPracticeRequest,
    QuickPracticeResponse,
    QuickPracticeSubmitRequest,
    QuickPracticeSubmitResponse,
)
from app.services.engagement import get_or_create_profile, local_today, record_meaningful_activity
from app.services.srs_mistakes import record_mistake_outcome

AUDIO_CACHE_DIR = Path(__file__).resolve().parents[2] / "audio_cache"
LEVEL_TO_JLPT: dict[str, int] = {
    "beginner": 5,
    "n5": 5,
    "n4": 4,
    "n3": 3,
    "n2": 2,
    "n1": 1,
}


def _update_listening_mastery(
    db: Session,
    user_id: Any,
    *,
    item_type: str,
    item_id: str,
    is_correct: bool,
    today_date,
) -> None:
    """Update ItemMastery specifically for skill='listening' without touching visual recognition."""
    normalized_type = item_type if item_type in ("kana", "vocab", "kanji", "grammar", "sentence") else "sentence"
    trimmed_id = item_id[:96]
    row = db.scalar(
        select(ItemMastery).where(
            ItemMastery.user_id == user_id,
            ItemMastery.item_type == normalized_type,
            ItemMastery.item_id == trimmed_id,
            ItemMastery.skill == "listening",
        )
    )
    now = datetime.now(timezone.utc)
    if row is None:
        row = ItemMastery(
            user_id=user_id,
            item_type=normalized_type,
            item_id=trimmed_id,
            skill="listening",
            attempts=0,
            correct=0,
            mastery_score=0.0,
            streak=0,
            distinct_correct_days=0,
            last_correct_date=None,
            is_mastered=False,
            last_practiced_at=now,
        )
        db.add(row)
        db.flush()

    row.attempts += 1
    row.last_practiced_at = now
    if is_correct:
        row.correct += 1
        row.streak += 1
        if row.last_correct_date != today_date:
            row.distinct_correct_days += 1
            row.last_correct_date = today_date
    else:
        row.streak = 0

    accuracy = row.correct / max(1, row.attempts)
    row.mastery_score = round(min(1.0, accuracy * 0.7 + min(row.streak, 5) * 0.06), 3)
    row.is_mastered = row.attempts >= 3 and accuracy >= 0.8 and row.distinct_correct_days >= 2


def _compute_unlocked_levels(
    db: Session,
    user_id: Any,
    progress_by_slug: dict[str, ListeningLessonProgress],
) -> tuple[set[str], ListeningLevelId]:
    """Determine which listening levels are unlocked and which level is recommended."""
    vocab_learned = int(
        db.scalar(
            select(func.count(VocabSrsCard.id)).where(
                VocabSrsCard.user_id == user_id, VocabSrsCard.repetitions > 0
            )
        )
        or 0
    )

    completed_by_level: dict[str, int] = {}
    for lesson in LISTENING_LESSONS:
        prog = progress_by_slug.get(lesson["slug"])
        if prog and prog.completed:
            completed_by_level[lesson["level"]] = completed_by_level.get(lesson["level"], 0) + 1

    unlocked: set[str] = {"beginner"}
    if completed_by_level.get("beginner", 0) >= 1 or vocab_learned >= 15:
        unlocked.add("n5")
    if completed_by_level.get("n5", 0) >= 1 or vocab_learned >= 40:
        unlocked.add("n4")
    if completed_by_level.get("n4", 0) >= 1 or vocab_learned >= 80:
        unlocked.add("n3")
    if completed_by_level.get("n3", 0) >= 1 or vocab_learned >= 140:
        unlocked.add("n2")
    if completed_by_level.get("n2", 0) >= 1 or vocab_learned >= 220:
        unlocked.add("n1")

    # Recommend the lowest unlocked level that still has incomplete lessons
    recommended: ListeningLevelId = "beginner"
    for lvl in LISTENING_LEVELS:
        lvl_id = lvl["id"]
        if lvl_id not in unlocked:
            continue
        lvl_lessons = [l for l in LISTENING_LESSONS if l["level"] == lvl_id]
        if any(not (progress_by_slug.get(l["slug"]) and progress_by_slug[l["slug"]].completed) for l in lvl_lessons):
            recommended = lvl_id  # type: ignore[assignment]
            break
        recommended = lvl_id  # type: ignore[assignment]

    return unlocked, recommended


def get_listening_overview(db: Session, user_id: Any) -> ListeningOverviewResponse:
    """Return all 6 levels, lesson statuses, exercise types, and listening analytics."""
    progress_rows = db.scalars(
        select(ListeningLessonProgress).where(ListeningLessonProgress.user_id == user_id)
    ).all()
    progress_by_slug = {row.lesson_slug: row for row in progress_rows}

    logs = db.scalars(
        select(ListeningAttemptLog).where(ListeningAttemptLog.user_id == user_id)
    ).all()

    unlocked_levels, recommended_level = _compute_unlocked_levels(db, user_id, progress_by_slug)

    # Per-level accuracy from logs
    level_acc_totals: dict[str, list[int]] = {}
    for log in logs:
        if log.total_questions > 0:
            level_acc_totals.setdefault(log.level, []).append(log.accuracy_pct)

    levels_out: list[ListeningLevelSummaryOut] = []
    for lvl in LISTENING_LEVELS:
        lvl_id = lvl["id"]
        lvl_lessons = [l for l in LISTENING_LESSONS if l["level"] == lvl_id]
        completed_count = sum(
            1
            for l in lvl_lessons
            if progress_by_slug.get(l["slug"]) and progress_by_slug[l["slug"]].completed
        )
        accs = level_acc_totals.get(lvl_id, [])
        avg_acc = round(sum(accs) / len(accs)) if accs else None
        levels_out.append(
            ListeningLevelSummaryOut(
                id=lvl_id,
                label=lvl["label"],
                jp_label=lvl["jp_label"],
                subtitle=lvl["subtitle"],
                unlocked=lvl_id in unlocked_levels,
                recommended=lvl_id == recommended_level,
                completed_lessons=completed_count,
                total_lessons=len(lvl_lessons),
                average_accuracy_pct=avg_acc,
            )
        )

    lessons_out: list[ListeningLessonSummaryOut] = []
    recommended_lesson_picked = False
    for lesson in LISTENING_LESSONS:
        prog = progress_by_slug.get(lesson["slug"])
        completed = bool(prog and prog.completed)
        lvl_unlocked = lesson["level"] in unlocked_levels
        # Within a level, lesson 1 is open when level is unlocked; subsequent lessons unlock after previous lesson passes
        prev_completed = True
        if lesson["order_index"] > 1:
            prev_lessons = [
                l
                for l in LISTENING_LESSONS
                if l["level"] == lesson["level"] and l["order_index"] == lesson["order_index"] - 1
            ]
            if prev_lessons:
                prev_prog = progress_by_slug.get(prev_lessons[0]["slug"])
                prev_completed = bool(prev_prog and prev_prog.completed)
        locked = not (lvl_unlocked and prev_completed)
        is_rec = False
        if not recommended_lesson_picked and not completed and not locked and lesson["level"] == recommended_level:
            is_rec = True
            recommended_lesson_picked = True

        lessons_out.append(
            ListeningLessonSummaryOut(
                slug=lesson["slug"],
                level=lesson["level"],
                order_index=lesson["order_index"],
                title=lesson["title"],
                jp_title=lesson["jp_title"],
                summary=lesson["summary"],
                estimated_minutes=lesson["estimated_minutes"],
                passing_score=lesson["passing_score"],
                xp_reward=lesson["xp_reward"],
                exercise_count=len(lesson["exercises"]),
                completed=completed,
                best_score=prog.best_score if prog else 0,
                attempts=prog.attempts if prog else 0,
                locked=locked,
                recommended=is_rec,
            )
        )

    # Aggregate listening statistics
    total_sessions = len(logs)
    total_questions = sum(log.total_questions for log in logs)
    total_correct = sum(log.correct_count for log in logs)
    overall_accuracy_pct = round((total_correct / total_questions) * 100) if total_questions > 0 else 0
    total_listening_seconds = sum(log.listening_seconds for log in logs)

    words_recognized_by_audio = int(
        db.scalar(
            select(func.count(ItemMastery.id)).where(
                ItemMastery.user_id == user_id,
                ItemMastery.skill == "listening",
                ItemMastery.correct > 0,
            )
        )
        or 0
    )

    # Per-exercise-type breakdown from attempt logs
    type_stats: dict[str, dict[str, int]] = {}
    for log in logs:
        bd = log.breakdown or {}
        if bd:
            for ex_type, counts in bd.items():
                if not isinstance(counts, dict):
                    continue
                bucket = type_stats.setdefault(ex_type, {"correct": 0, "total": 0})
                bucket["correct"] += int(counts.get("correct", 0))
                bucket["total"] += int(counts.get("total", 0))
        elif log.exercise_type != "lesson" and log.total_questions > 0:
            bucket = type_stats.setdefault(log.exercise_type, {"correct": 0, "total": 0})
            bucket["correct"] += log.correct_count
            bucket["total"] += log.total_questions

    sent_correct = sum(
        type_stats.get(t, {}).get("correct", 0)
        for t in ("sentence_comprehension", "conversation_comprehension", "blind_listening")
    )
    sent_total = sum(
        type_stats.get(t, {}).get("total", 0)
        for t in ("sentence_comprehension", "conversation_comprehension", "blind_listening")
    )
    sentence_comprehension_pct = round((sent_correct / sent_total) * 100) if sent_total > 0 else 0

    weak_areas: list[ListeningWeakAreaOut] = []
    for ex_type, counts in type_stats.items():
        if counts["total"] <= 0:
            continue
        acc = round((counts["correct"] / counts["total"]) * 100)
        if acc < 85:
            meta = EXERCISE_TYPE_META.get(ex_type, {"label": ex_type})
            weak_areas.append(
                ListeningWeakAreaOut(
                    exercise_type=ex_type,
                    label=meta["label"],
                    accuracy_pct=acc,
                    attempts=counts["total"],
                )
            )
    weak_areas.sort(key=lambda item: (item.accuracy_pct, -item.attempts))

    completed_lessons_count = sum(1 for row in progress_rows if row.completed)

    stats = ListeningStatsOut(
        total_sessions=total_sessions,
        total_questions=total_questions,
        overall_accuracy_pct=overall_accuracy_pct,
        total_listening_seconds=total_listening_seconds,
        words_recognized_by_audio=words_recognized_by_audio,
        sentence_comprehension_pct=sentence_comprehension_pct,
        completed_lessons_count=completed_lessons_count,
        total_lessons_count=len(LISTENING_LESSONS),
        weak_areas=weak_areas[:4],
    )

    exercise_types_out = [
        ListeningExerciseTypeMetaOut(
            id=ex_id,  # type: ignore[arg-type]
            label=meta["label"],
            jp_label=meta["jp_label"],
            description=meta["description"],
        )
        for ex_id, meta in EXERCISE_TYPE_META.items()
    ]

    return ListeningOverviewResponse(
        recommended_level=recommended_level,
        levels=levels_out,
        lessons=lessons_out,
        exercise_types=exercise_types_out,
        stats=stats,
    )


def get_listening_lesson_detail(
    db: Session, user_id: Any, slug: str
) -> ListeningLessonDetailResponse | None:
    """Return full listening lesson payload with SRS-saved flags on key vocabulary."""
    lesson = LISTENING_LESSONS_BY_SLUG.get(slug)
    if lesson is None:
        return None

    prog = db.scalar(
        select(ListeningLessonProgress).where(
            ListeningLessonProgress.user_id == user_id,
            ListeningLessonProgress.lesson_slug == slug,
        )
    )

    # Check which key_vocab words are already in user's VocabSrsCard deck
    vocab_words = [v["word"] for v in lesson["key_vocab"]]
    vocab_readings = [v["reading"] for v in lesson["key_vocab"]]
    saved_terms: set[str] = set()
    if vocab_words:
        rows = db.execute(
            select(VocabItem.word, VocabItem.reading)
            .join(VocabSrsCard, VocabSrsCard.vocab_id == VocabItem.id)
            .where(
                VocabSrsCard.user_id == user_id,
                (VocabItem.word.in_(vocab_words)) | (VocabItem.reading.in_(vocab_readings)),
            )
        ).all()
        for w, r in rows:
            saved_terms.add(w)
            saved_terms.add(r)

    key_vocab_out = [
        ListeningVocabItemOut(
            word=v["word"],
            reading=v["reading"],
            meaning=v["meaning"],
            pos=v.get("pos", "word"),
            jlpt=v.get("jlpt", 5),
            saved_to_srs=(v["word"] in saved_terms or v["reading"] in saved_terms),
        )
        for v in lesson["key_vocab"]
    ]

    return ListeningLessonDetailResponse(
        slug=lesson["slug"],
        level=lesson["level"],
        order_index=lesson["order_index"],
        title=lesson["title"],
        jp_title=lesson["jp_title"],
        summary=lesson["summary"],
        estimated_minutes=lesson["estimated_minutes"],
        passing_score=lesson["passing_score"],
        xp_reward=lesson["xp_reward"],
        intro=lesson["intro"],
        grammar_focus=[ListeningGrammarNoteOut(**g) for g in lesson["grammar_focus"]],
        key_vocab=key_vocab_out,
        dialogue=[ListeningDialogueLineOut(**d) for d in lesson["dialogue"]],
        exercises=[
            ListeningExerciseOut(
                **ex,
                item_key=f"listening:{lesson['slug']}:{ex['id']}",
                item_type="vocab" if ex["type"] in ("listen_identify", "listen_type") else "sentence",
            )
            for ex in lesson["exercises"]
        ],
        related_grammar_slug=lesson.get("related_grammar_slug"),
        progress=ListeningLessonProgressOut(
            completed=prog.completed if prog else False,
            best_score=prog.best_score if prog else 0,
            attempts=prog.attempts if prog else 0,
            listening_seconds=prog.listening_seconds if prog else 0,
            completed_at=prog.completed_at if prog else None,
        ),
    )


def _record_answers_to_mastery_and_mistakes(
    db: Session,
    user_id: Any,
    *,
    answers: list[ListeningAnswerInput],
    level: str,
    today_date,
) -> tuple[int, dict[str, dict[str, int]]]:
    """Update ItemMastery(skill='listening') and MistakeEntry for each answered question."""
    mistakes_logged = 0
    breakdown: dict[str, dict[str, int]] = {}
    jlpt_num = LEVEL_TO_JLPT.get(level, 5)

    for ans in answers:
        bucket = breakdown.setdefault(ans.exercise_type, {"correct": 0, "total": 0})
        bucket["total"] += 1
        if ans.is_correct:
            bucket["correct"] += 1

        item_key = ans.item_key or f"listening:{level}:{ans.exercise_id}"
        _update_listening_mastery(
            db,
            user_id,
            item_type=ans.item_type,
            item_id=item_key,
            is_correct=ans.is_correct,
            today_date=today_date,
        )

        # Shadowing is self-paced vocal practice, not a graded mistake
        if ans.exercise_type == "shadowing":
            continue

        if not ans.is_correct:
            mistakes_logged += 1
        record_mistake_outcome(
            db,
            user_id,
            item_type="vocab" if ans.item_type == "vocab" else "sentence",
            item_key=item_key,
            source_item_id=ans.exercise_id,
            is_correct=ans.is_correct,
            prompt=f"Listening ({EXERCISE_TYPE_META.get(ans.exercise_type, {}).get('label', ans.exercise_type)})",
            japanese=ans.audio_text or ans.expected_answer,
            reading=ans.reading or ans.audio_text,
            expected_answer=ans.expected_answer or ans.audio_text,
            user_answer=ans.user_answer,
            explanation=ans.explanation,
            jlpt_level=jlpt_num,
            category="listening",
        )

    return mistakes_logged, breakdown


def submit_listening_lesson(
    db: Session,
    user_id: Any,
    slug: str,
    payload: ListeningLessonSubmitRequest,
) -> ListeningLessonSubmitResponse | None:
    """Grade and persist a completed listening lesson with 75% pass gate & non-duplicate XP."""
    lesson = LISTENING_LESSONS_BY_SLUG.get(slug)
    if lesson is None:
        return None

    profile = get_or_create_profile(db, user_id)
    today = local_today(profile.timezone)

    # Exclude non-graded shadowing self-practice from accuracy if other graded answers exist
    graded_answers = [a for a in payload.answers if a.exercise_type != "shadowing"]
    eval_answers = graded_answers if graded_answers else payload.answers

    total_q = len(eval_answers)
    correct_q = sum(1 for a in eval_answers if a.is_correct)
    accuracy_pct = round((correct_q / total_q) * 100) if total_q > 0 else 0
    passing_score = int(lesson["passing_score"])
    passed = total_q > 0 and accuracy_pct >= passing_score

    prog = db.scalar(
        select(ListeningLessonProgress).where(
            ListeningLessonProgress.user_id == user_id,
            ListeningLessonProgress.lesson_slug == slug,
        )
    )
    was_completed = bool(prog and prog.completed)
    if prog is None:
        prog = ListeningLessonProgress(
            user_id=user_id,
            lesson_slug=slug,
            level=lesson["level"],
            completed=False,
            best_score=0,
            attempts=0,
            listening_seconds=0,
        )
        db.add(prog)
        db.flush()

    prog.attempts += 1
    prog.best_score = max(prog.best_score, accuracy_pct)
    prog.listening_seconds += payload.listening_seconds

    first_completion = False
    if passed and not was_completed:
        prog.completed = True
        prog.completed_at = datetime.now(timezone.utc)
        first_completion = True

    # Non-duplicate XP: full reward on first pass; small replay bonus on subsequent passes
    if first_completion:
        xp_awarded = int(lesson["xp_reward"])
    elif passed:
        xp_awarded = 5
    elif total_q > 0 and accuracy_pct >= 50:
        xp_awarded = 5
    else:
        xp_awarded = 0

    mistakes_logged, breakdown = _record_answers_to_mastery_and_mistakes(
        db,
        user_id,
        answers=payload.answers,
        level=lesson["level"],
        today_date=today,
    )

    log_entry = ListeningAttemptLog(
        user_id=user_id,
        lesson_slug=slug,
        exercise_type="lesson",
        level=lesson["level"],
        total_questions=total_q,
        correct_count=correct_q,
        accuracy_pct=accuracy_pct,
        listening_seconds=payload.listening_seconds,
        passed=passed,
        xp_awarded=xp_awarded,
        breakdown=breakdown,
    )
    db.add(log_entry)

    if total_q > 0:
        record_meaningful_activity(
            db,
            user_id,
            source_type="listening_lesson",
            source_id=slug,
            xp_amount=xp_awarded,
            is_lesson=first_completion,
        )

    db.commit()
    db.refresh(profile)

    return ListeningLessonSubmitResponse(
        slug=slug,
        total_questions=total_q,
        correct_count=correct_q,
        accuracy_pct=accuracy_pct,
        passed=passed,
        passing_score=passing_score,
        first_completion=first_completion,
        best_score=prog.best_score,
        xp_awarded=xp_awarded,
        total_xp=profile.total_xp,
        level=profile.level,
        current_streak=profile.current_streak,
        mistakes_logged=mistakes_logged,
    )


def generate_quick_practice(
    db: Session,
    user_id: Any,
    payload: QuickPracticeRequest,
) -> QuickPracticeResponse:
    """Build a targeted drill for any of the 8 listening exercise types at any level."""
    ex_type: ListeningExerciseType = payload.exercise_type
    level: ListeningLevelId = payload.level
    count = payload.count

    # 1. Collect curated exercises from curriculum matching level + type first
    matching_same_level: list[ListeningExerciseOut] = []
    matching_other_levels: list[ListeningExerciseOut] = []

    for lesson in LISTENING_LESSONS:
        for ex in lesson["exercises"]:
            if ex["type"] != ex_type:
                continue
            item = ListeningExerciseOut(
                **ex,
                item_key=f"listening:{lesson['slug']}:{ex['id']}",
                item_type="vocab" if ex_type in ("listen_identify", "listen_type") else "sentence",
            )
            if lesson["level"] == level:
                matching_same_level.append(item)
            else:
                matching_other_levels.append(item)

    questions: list[ListeningExerciseOut] = list(matching_same_level)

    # 2. For vocab-friendly modes, enrich from real PostgreSQL VocabItem records at that JLPT level
    if ex_type in ("listen_identify", "listen_choose_jp", "listen_type") and len(questions) < count:
        jlpt_num = LEVEL_TO_JLPT.get(level, 5)
        vocab_rows = db.scalars(
            select(VocabItem)
            .where(VocabItem.jlpt_level == jlpt_num)
            .limit(80)
        ).all()
        if len(vocab_rows) >= 4:
            random.shuffle(vocab_rows)
            existing_audio = {q.audio_text for q in questions}
            for idx, v in enumerate(vocab_rows):
                if len(questions) >= count:
                    break
                spoken = v.reading or v.word
                if not spoken or spoken in existing_audio:
                    continue
                existing_audio.add(spoken)

                distractors = [d for d in vocab_rows if d.id != v.id and d.meaning != v.meaning]
                if len(distractors) < 3:
                    continue
                picked = random.sample(distractors, 3)

                if ex_type == "listen_identify":
                    opts = [v.meaning] + [d.meaning for d in picked]
                    random.shuffle(opts)
                    questions.append(
                        ListeningExerciseOut(
                            id=f"qp-{ex_type}-{v.id}",
                            type="listen_identify",
                            stage="practice",
                            prompt="Listen to the Japanese word and choose its English meaning.",
                            audio_text=spoken,
                            reading=v.reading or v.word,
                            english=v.meaning,
                            options=opts,
                            correct_answer=v.meaning,
                            explanation=f"{v.word} ({v.reading}) means '{v.meaning}'.",
                            item_key=f"vocab:{v.id}",
                            item_type="vocab",
                        )
                    )
                elif ex_type == "listen_choose_jp":
                    display_target = v.reading if level == "beginner" else v.word
                    opts = [display_target] + [
                        (d.reading if level == "beginner" else d.word) for d in picked
                    ]
                    # Ensure unique options
                    if len(set(opts)) < 4:
                        continue
                    random.shuffle(opts)
                    questions.append(
                        ListeningExerciseOut(
                            id=f"qp-{ex_type}-{v.id}",
                            type="listen_choose_jp",
                            stage="practice",
                            prompt="Listen carefully and select the matching Japanese word.",
                            audio_text=spoken,
                            reading=v.reading or v.word,
                            english=v.meaning,
                            options=opts,
                            correct_answer=display_target,
                            explanation=f"{v.word} ({v.reading}) — {v.meaning}.",
                            item_key=f"vocab:{v.id}",
                            item_type="vocab",
                        )
                    )
                elif ex_type == "listen_type":
                    accepted = list({v.reading, v.word} - {""})
                    questions.append(
                        ListeningExerciseOut(
                            id=f"qp-{ex_type}-{v.id}",
                            type="listen_type",
                            stage="practice",
                            prompt="Listen and type what you hear using romaji.",
                            audio_text=spoken,
                            reading=v.reading or v.word,
                            english=v.meaning,
                            expected_japanese=v.reading or v.word,
                            accepted_answers=accepted,
                            explanation=f"{v.word} ({v.reading}) means '{v.meaning}'.",
                            item_key=f"vocab:{v.id}",
                            item_type="vocab",
                        )
                    )

    # 3. Top up from adjacent levels' curated exercises if still below count
    if len(questions) < count and matching_other_levels:
        random.shuffle(matching_other_levels)
        for item in matching_other_levels:
            if len(questions) >= count:
                break
            questions.append(item)

    return QuickPracticeResponse(
        exercise_type=ex_type,
        exercise_label=EXERCISE_TYPE_META[ex_type]["label"],
        level=level,
        questions=questions[:count],
    )


def submit_quick_practice(
    db: Session,
    user_id: Any,
    payload: QuickPracticeSubmitRequest,
) -> QuickPracticeSubmitResponse:
    """Persist quick listening practice results, update listening mastery & mistakes, award XP."""
    profile = get_or_create_profile(db, user_id)
    today = local_today(profile.timezone)

    total_q = len(payload.answers)
    correct_q = sum(1 for a in payload.answers if a.is_correct)
    accuracy_pct = round((correct_q / total_q) * 100) if total_q > 0 else 0

    if payload.exercise_type == "shadowing" and total_q > 0:
        xp_awarded = 10
    elif total_q > 0 and accuracy_pct >= 60:
        xp_awarded = min(20, 8 + correct_q * 2)
    else:
        xp_awarded = 0

    mistakes_logged, breakdown = _record_answers_to_mastery_and_mistakes(
        db,
        user_id,
        answers=payload.answers,
        level=payload.level,
        today_date=today,
    )

    log_entry = ListeningAttemptLog(
        user_id=user_id,
        lesson_slug="quick_practice",
        exercise_type=payload.exercise_type,
        level=payload.level,
        total_questions=total_q,
        correct_count=correct_q,
        accuracy_pct=accuracy_pct,
        listening_seconds=payload.listening_seconds,
        passed=accuracy_pct >= 75 or payload.exercise_type == "shadowing",
        xp_awarded=xp_awarded,
        breakdown=breakdown,
    )
    db.add(log_entry)

    if total_q > 0:
        record_meaningful_activity(
            db,
            user_id,
            source_type="listening_practice",
            source_id=f"{payload.level}:{payload.exercise_type}",
            xp_amount=xp_awarded,
            is_review=True,
        )

    db.commit()
    db.refresh(profile)

    return QuickPracticeSubmitResponse(
        exercise_type=payload.exercise_type,
        level=payload.level,
        total_questions=total_q,
        correct_count=correct_q,
        accuracy_pct=accuracy_pct,
        xp_awarded=xp_awarded,
        total_xp=profile.total_xp,
        current_streak=profile.current_streak,
        mistakes_logged=mistakes_logged,
    )


def save_listening_vocab_to_srs(
    db: Session,
    user_id: Any,
    payload: ListeningSaveVocabRequest,
) -> ListeningSaveVocabResponse:
    """Save a listening word into the user's existing VocabSrsCard deck without duplicates."""
    word = payload.word.strip()
    reading = payload.reading.strip() or word

    vocab = db.scalar(
        select(VocabItem).where(
            (VocabItem.word == word) | (VocabItem.reading == reading)
        )
    )
    if vocab is None:
        max_rank = int(db.scalar(select(func.max(VocabItem.frequency_rank))) or 10000)
        vocab = VocabItem(
            word=word,
            reading=reading,
            meaning=payload.meaning.strip() or word,
            part_of_speech="word",
            jlpt_level=payload.jlpt_level,
            category="listening",
            frequency_rank=max_rank + 1,
            source_name="tulumi_listening",
        )
        db.add(vocab)
        db.flush()

    existing_card = db.scalar(
        select(VocabSrsCard).where(
            VocabSrsCard.user_id == user_id,
            VocabSrsCard.vocab_id == vocab.id,
        )
    )
    if existing_card is not None:
        return ListeningSaveVocabResponse(
            saved=True,
            already_existed=True,
            vocab_id=str(vocab.id),
            message="Already in your Vocabulary SRS deck.",
        )

    card = VocabSrsCard(
        user_id=user_id,
        vocab_id=vocab.id,
        state="new",
        repetitions=0,
        interval_days=0,
        ease_factor=2.5,
        due_at=datetime.now(timezone.utc),
    )
    db.add(card)
    db.commit()

    return ListeningSaveVocabResponse(
        saved=True,
        already_existed=False,
        vocab_id=str(vocab.id),
        message="Saved to your Vocabulary SRS deck for review!",
    )


def synthesize_japanese_audio(text: str, rate: float = 1.0) -> tuple[Path, str] | None:
    """Synthesize and disk-cache real Japanese audio using macOS native Kyoko voice when available.

    Validates generated file size (> 1000 bytes) so empty/blocked stubs are never cached or served.
    Returns None when unavailable so the frontend seamlessly uses real browser Web Speech ja-JP.
    """
    cleaned = text.strip()[:300]
    if not cleaned:
        return None

    clamped_rate = max(0.75, min(1.5, round(rate, 2)))
    cache_key = hashlib.sha256(f"kyoko:{clamped_rate}:{cleaned}".encode("utf-8")).hexdigest()[:24]
    AUDIO_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    out_path = AUDIO_CACHE_DIR / f"{cache_key}.m4a"

    if out_path.exists() and out_path.stat().st_size > 1000:
        return out_path, "audio/mp4"

    if sys.platform != "darwin" or not shutil.which("say"):
        return None

    wpm = int(round(175 * clamped_rate))
    try:
        subprocess.run(
            [
                "say",
                "-v",
                "Kyoko",
                "-r",
                str(wpm),
                "--file-format=m4af",
                "--data-format=aac",
                "-o",
                str(out_path),
                cleaned,
            ],
            check=False,
            timeout=10,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    except Exception:
        if out_path.exists():
            out_path.unlink(missing_ok=True)
        return None

    if out_path.exists() and out_path.stat().st_size > 1000:
        return out_path, "audio/mp4"

    if out_path.exists():
        out_path.unlink(missing_ok=True)
    return None
