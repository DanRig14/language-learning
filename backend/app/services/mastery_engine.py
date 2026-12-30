"""Authoritative 6-State Lesson Mastery Engine built on existing Tulumi tables.

Separates lesson completion (`LearningPathProgress`) from demonstrated mastery
(`ItemMastery` + cross-day recall + active `MistakeEntry` weakness tracking):

  1. not_started         — No study session or completion record yet
  2. learning            — In progress or low accuracy / minimal question variety
  3. practiced           — Completed the lesson, below mastery threshold or variety
  4. provisional_mastery — High score + multiple question types, awaiting later-day recall
  5. mastered            — Completed + high accuracy + 2+ question types + cross-day
                           recall (or passed later checkpoint/world exam) + no active misses
  6. needs_reinforcement — Previously practiced/mastered item now has active unresolved
                           mistakes from later reviews, checkpoints, placement, or exams

Reuses `item_mastery`, `learning_path_progress`, `lesson_session_states`,
`mistake_entries`, and `island_assessment_attempts` — zero extra tables or migrations.
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timezone
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.arcade import ItemMastery
from app.models.engagement import (
    IslandAssessmentAttempt,
    LearningPathProgress,
    LessonSessionState,
)
from app.models.srs_mistakes import MistakeEntry
from app.services.mastery_sync import ALLOWED_MASTERY_SKILLS, record_skill_mastery

MasteryState = Literal[
    "not_started",
    "learning",
    "practiced",
    "provisional_mastery",
    "mastered",
    "needs_reinforcement",
]

MASTERY_LABELS: dict[MasteryState, str] = {
    "not_started": "Not Started",
    "learning": "Learning",
    "practiced": "Practiced",
    "provisional_mastery": "Provisional Mastery",
    "mastered": "Mastered",
    "needs_reinforcement": "Needs Reinforcement",
}

# Foundational chapters (Kana, Core Vocab, Core Kanji) demand higher accuracy for mastery
FOUNDATIONAL_CHAPTERS = {1, 2, 3}
FOUNDATIONAL_MASTERY_THRESHOLD = 85
STANDARD_MASTERY_THRESHOLD = 80


def normalize_question_skill(question_type: str | None) -> str:
    """Map lesson/exam question types onto existing ItemMastery allowed skill buckets."""
    qt = (question_type or "multiple_choice").strip().lower()
    if qt in ("kana_recognition", "kanji_recognition", "character_recognition"):
        return "recognition"
    if qt in ("listening", "audio_recognition"):
        return "listening"
    if qt in ("typing", "dictation"):
        return "typing"
    if qt in ("jp_to_en", "matching"):
        return "meaning"
    if qt in ("en_to_jp", "fill_blank"):
        return "recall"
    if qt in ("sentence_order", "correct_sentence"):
        return "sentence"
    if qt in ("reading_comprehension", "reading"):
        return "reading"
    if qt in ("particle_selection", "grammar_identification"):
        return "grammar"
    if qt in ALLOWED_MASTERY_SKILLS:
        return qt
    return "application"


def record_lesson_skill_evidence(
    db: Session,
    user_id: Any,
    *,
    lesson_slug: str,
    skill: str,
    is_correct: bool,
    now_utc: datetime | None = None,
) -> ItemMastery:
    """Record per-lesson, per-skill evidence inside the existing ItemMastery table."""
    safe_skill = normalize_question_skill(skill)
    return record_skill_mastery(
        db,
        user_id,
        item_type="path_lesson",
        item_id=lesson_slug,
        skill=safe_skill,
        is_correct=is_correct,
        now_utc=now_utc,
    )


def mastery_threshold_for_chapter(chapter_number: int) -> int:
    return (
        FOUNDATIONAL_MASTERY_THRESHOLD
        if chapter_number in FOUNDATIONAL_CHAPTERS
        else STANDARD_MASTERY_THRESHOLD
    )


def load_user_mastery_context(db: Session, user_id: Any) -> dict[str, Any]:
    """Batch-load all real user mastery evidence in 3 lightweight indexed queries."""
    mastery_rows = db.scalars(
        select(ItemMastery).where(
            ItemMastery.user_id == user_id,
            ItemMastery.item_type == "path_lesson",
        )
    ).all()
    mastery_by_slug: dict[str, list[ItemMastery]] = {}
    for row in mastery_rows:
        mastery_by_slug.setdefault(row.item_id, []).append(row)

    session_slugs = {
        s.lesson_slug
        for s in db.scalars(
            select(LessonSessionState).where(LessonSessionState.user_id == user_id)
        ).all()
        if (s.current_step > 0 or bool(s.practice_answers) or bool(s.assessment_answers))
    }

    active_mistake_slugs: dict[str, int] = {}
    for m in db.scalars(
        select(MistakeEntry).where(
            MistakeEntry.user_id == user_id,
            MistakeEntry.status.in_(["needs_review", "improving"]),
            MistakeEntry.item_type == "path_lesson",
        )
    ).all():
        if m.source_item_id:
            active_mistake_slugs[m.source_item_id] = (
                active_mistake_slugs.get(m.source_item_id, 0) + 1
            )

    passed_checkpoints: set[int] = set()
    passed_world_exams: set[int] = set()
    for a in db.scalars(
        select(IslandAssessmentAttempt).where(
            IslandAssessmentAttempt.user_id == user_id,
            IslandAssessmentAttempt.passed.is_(True),
        )
    ).all():
        if a.challenge_slug.endswith("-exam") and a.challenge_slug.startswith("world-"):
            try:
                w_num = int(a.challenge_slug.split("-")[1])
                passed_world_exams.add(w_num)
            except (IndexError, ValueError):
                pass
        elif not a.challenge_slug.endswith("-placement") and not a.challenge_slug.startswith(
            "stage-"
        ):
            passed_checkpoints.add(a.chapter_number)

    return {
        "mastery_by_slug": mastery_by_slug,
        "session_slugs": session_slugs,
        "active_mistake_slugs": active_mistake_slugs,
        "passed_checkpoints": passed_checkpoints,
        "passed_world_exams": passed_world_exams,
    }


def compute_lesson_mastery_snapshot(
    *,
    chapter_number: int,
    world_number: int,
    lesson_slug: str,
    progress_row: LearningPathProgress | None,
    context: dict[str, Any],
) -> dict[str, Any]:
    """Compute the authoritative 6-state mastery summary for one lesson."""
    threshold = mastery_threshold_for_chapter(chapter_number)
    rows: list[ItemMastery] = context["mastery_by_slug"].get(lesson_slug, [])
    has_session = lesson_slug in context["session_slugs"]
    active_weak_count = int(context["active_mistake_slugs"].get(lesson_slug, 0))
    later_exam_passed = (
        chapter_number in context["passed_checkpoints"]
        or world_number in context["passed_world_exams"]
    )

    attempts = sum(r.attempts for r in rows)
    correct = sum(r.correct for r in rows)
    accuracy_pct = (
        round((correct / attempts) * 100)
        if attempts > 0
        else (progress_row.score if progress_row is not None else 0)
    )
    distinct_skills_passed = len([r for r in rows if r.correct > 0])
    # Cross-day retention evidence requires distinct calendar days with correct recalls
    max_distinct_days = max((r.distinct_correct_days for r in rows), default=0)

    is_completed = progress_row is not None
    best_score = progress_row.score if progress_row is not None else None
    effective_score = max(best_score or 0, accuracy_pct) if is_completed else accuracy_pct

    # Determine evidence-backed requirements
    met: list[str] = []
    remaining: list[str] = []

    if is_completed:
        met.append("Lesson teaching & completion finished")
    else:
        remaining.append("Complete the lesson")

    if effective_score >= threshold and (is_completed or attempts >= 2):
        met.append(f"Reached {threshold}%+ accuracy ({effective_score}%)")
    else:
        remaining.append(f"Reach {threshold}%+ accuracy")

    if distinct_skills_passed >= 2:
        met.append(f"Passed {distinct_skills_passed} question types")
    else:
        remaining.append("Answer correctly across 2+ question types")

    has_retention_recall = max_distinct_days >= 2 or (later_exam_passed and is_completed and best_score is not None and best_score >= threshold)
    if has_retention_recall:
        met.append(
            "Verified by later checkpoint/exam"
            if later_exam_passed and max_distinct_days < 2
            else f"Recalled across {max_distinct_days} separate days"
        )
    else:
        remaining.append("Recall again on another day or pass the island checkpoint")

    if active_weak_count > 0:
        remaining.append(
            f"Clear {active_weak_count} active mistake{'s' if active_weak_count != 1 else ''} in Review Studio"
        )

    # State resolution (strict — completing once NEVER grants `mastered` alone!)
    if not is_completed and attempts == 0 and not has_session:
        state: MasteryState = "not_started"
        next_hint = "Open the lesson to begin learning."
    elif active_weak_count > 0 and (is_completed or attempts > 0):
        state = "needs_reinforcement"
        next_hint = "Missed during a later check — review weak items to restore mastery."
    elif not is_completed:
        state = "learning"
        next_hint = "Finish the lesson and practice exercises to build mastery."
    elif effective_score >= threshold and distinct_skills_passed >= 2 and has_retention_recall:
        state = "mastered"
        next_hint = "Maintained via spaced reviews — keep revisiting periodically."
    elif effective_score >= threshold and distinct_skills_passed >= 2:
        state = "provisional_mastery"
        next_hint = "Great work! Revisit on another day or pass the island checkpoint to lock in mastery."
    else:
        state = "practiced"
        next_hint = (
            f"Aim for {threshold}%+ across 2+ question types to reach provisional mastery."
        )

    return {
        "state": state,
        "label": MASTERY_LABELS[state],
        "threshold_pct": threshold,
        "best_score": best_score,
        "accuracy_pct": effective_score,
        "attempts": attempts,
        "correct": correct,
        "distinct_skills_passed": distinct_skills_passed,
        "distinct_correct_days": max_distinct_days,
        "has_active_weaknesses": active_weak_count > 0,
        "active_weakness_count": active_weak_count,
        "requirements_met": met,
        "requirements_remaining": remaining,
        "next_review_hint": next_hint,
    }


def summarize_mastery_counts(lessons: list[dict[str, Any]] | list[Any]) -> dict[str, int]:
    counts = {
        "not_started": 0,
        "learning": 0,
        "practiced": 0,
        "provisional_mastery": 0,
        "mastered": 0,
        "needs_reinforcement": 0,
    }
    for les in lessons:
        m = les.mastery if hasattr(les, "mastery") else les.get("mastery")
        st = m.state if hasattr(m, "state") else (m.get("state") if isinstance(m, dict) else "not_started")
        if st in counts:
            counts[st] += 1
    return counts


def record_completion_evidence(
    db: Session,
    user_id: Any,
    *,
    lesson_slug: str,
    chapter_number: int,
    question_types_passed: list[str],
    missed_questions: list[dict[str, Any]],
    score: int,
    now_utc: datetime | None = None,
) -> None:
    """Persist multi-skill evidence & mistakes from a finished guided lesson."""
    now = now_utc or datetime.now(timezone.utc)
    seen_skills: set[str] = set()
    for qt in question_types_passed:
        norm = normalize_question_skill(qt)
        seen_skills.add(norm)
        record_skill_mastery(
            db,
            user_id,
            item_type="path_lesson",
            item_id=lesson_slug,
            skill=norm,
            is_correct=True,
            now_utc=now,
        )

    # Record misses into MistakeEntry + ItemMastery so weak areas trigger `needs_reinforcement`
    for idx, miss in enumerate(missed_questions[:12]):
        prompt = str(miss.get("prompt") or "").strip()
        expected = str(miss.get("expected_answer") or "").strip()
        if not prompt or not expected:
            continue
        q_type = str(miss.get("question_type") or "multiple_choice")
        norm = normalize_question_skill(q_type)
        record_skill_mastery(
            db,
            user_id,
            item_type="path_lesson",
            item_id=lesson_slug,
            skill=norm,
            is_correct=False,
            now_utc=now,
        )
        # Deterministic stable key per lesson + prompt across server restarts
        prompt_hash = hashlib.sha1(prompt.encode("utf-8")).hexdigest()[:10]
        item_key = f"lesson:{lesson_slug}:{prompt_hash}"
        existing = db.scalar(
            select(MistakeEntry).where(
                MistakeEntry.user_id == user_id,
                MistakeEntry.item_key == item_key,
            )
        )
        if existing is None:
            db.add(
                MistakeEntry(
                    user_id=user_id,
                    item_type="path_lesson",
                    item_key=item_key,
                    source_item_id=lesson_slug,
                    prompt=prompt,
                    japanese=str(miss.get("japanese") or ""),
                    reading=str(miss.get("reading") or ""),
                    expected_answer=expected,
                    last_user_answer=str(miss.get("user_answer") or ""),
                    explanation=str(miss.get("explanation") or ""),
                    jlpt_level=5 if chapter_number <= 8 else 4,
                    category=f"chapter_{chapter_number}",
                    miss_count=1,
                    correct_streak=0,
                    status="needs_review",
                    first_missed_at=now,
                    last_missed_at=now,
                    last_reviewed_at=now,
                )
            )
        else:
            existing.miss_count += 1
            existing.correct_streak = 0
            existing.status = "needs_review"
            existing.last_user_answer = str(miss.get("user_answer") or "")
            existing.last_missed_at = now
            existing.last_reviewed_at = now

    # Backwards compatibility: if an older caller only sent `score` with no skill breakdown,
    # record ONE summary recognition attempt so completion does NOT falsely create multi-skill mastery.
    if not seen_skills and not missed_questions:
        record_skill_mastery(
            db,
            user_id,
            item_type="path_lesson",
            item_id=lesson_slug,
            skill="recognition",
            is_correct=score >= mastery_threshold_for_chapter(chapter_number),
            now_utc=now,
        )
