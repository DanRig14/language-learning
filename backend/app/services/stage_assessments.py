"""Cumulative Stage Assessment builder & grader (Stages 1–10).

Reuses real authored quiz questions from GUIDED_CHAPTERS without duplicating content
or altering any existing lesson slugs or user progress.

Persistence reuses existing LearningPathProgress (lesson_slug='stage-{n}-assessment')
and idempotent XpEvent (source_type='stage_assessment', source_id='stage-{n}').
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.data.curriculum_stages import CURRICULUM_STAGES
from app.data.learning_path_seed import GUIDED_CHAPTERS
from app.models.engagement import LearningPathProgress, XpEvent
from app.services.engagement import record_meaningful_activity
from app.services.srs_mistakes import record_mistake_outcome

STAGE_ASSESSMENT_PASS_SCORE = 75
STAGE_ASSESSMENT_XP = 40
STAGE_ASSESSMENT_QUESTION_LIMIT = 10


def _get_stage(stage_number: int) -> dict[str, Any] | None:
    return next((s for s in CURRICULUM_STAGES if s["stage_number"] == stage_number), None)


def _assessment_slug(stage_number: int) -> str:
    return f"stage-{stage_number}-assessment"


def build_stage_questions(stage_number: int) -> list[dict[str, Any]]:
    """Deterministically gather up to 10 diverse multiple-choice questions across the stage."""
    stage = _get_stage(stage_number)
    if stage is None:
        return []

    chapter_by_num = {c["chapter_number"]: c for c in GUIDED_CHAPTERS}
    target_lessons: list[dict[str, Any]] = []

    if stage.get("lesson_slugs"):
        allowed = set(stage["lesson_slugs"])
        for ch_num in stage["chapter_numbers"]:
            ch = chapter_by_num.get(ch_num)
            if ch:
                for les in ch.get("lessons", []):
                    if les["slug"] in allowed:
                        target_lessons.append(les)
    else:
        for ch_num in stage["chapter_numbers"]:
            ch = chapter_by_num.get(ch_num)
            if ch:
                target_lessons.extend(ch.get("lessons", []))

    seen_prompts: set[str] = set()
    candidates: list[dict[str, Any]] = []
    for les in target_lessons:
        for q in les.get("quiz", []):
            opts = q.get("options") or []
            correct = q.get("correct_answer") or ""
            prompt = (q.get("question") or "").strip()
            if (
                not prompt
                or len(opts) < 2
                or correct not in opts
                or prompt in seen_prompts
                or q.get("question_type") in ("matching", "sentence_order")
            ):
                continue
            seen_prompts.add(prompt)
            candidates.append(
                {
                    "id": f"st{stage_number}-q{len(candidates)}",
                    "lesson_slug": les["slug"],
                    "lesson_title": les["title"],
                    "question_type": q.get("question_type", "multiple_choice"),
                    "prompt": prompt,
                    "reading_hint": q.get("reading_hint") or "",
                    "passage": q.get("passage") or None,
                    "options": list(opts),
                    "correct_answer": correct,
                    "explanation": q.get("explanation", ""),
                }
            )

    if len(candidates) <= STAGE_ASSESSMENT_QUESTION_LIMIT:
        return candidates

    # Spread selection evenly across the stage so early and late lessons are both tested
    step = (len(candidates) - 1) / (STAGE_ASSESSMENT_QUESTION_LIMIT - 1)
    picked: list[dict[str, Any]] = []
    used_indices: set[int] = set()
    for i in range(STAGE_ASSESSMENT_QUESTION_LIMIT):
        idx = round(i * step)
        if idx not in used_indices:
            used_indices.add(idx)
            item = dict(candidates[idx])
            item["id"] = f"st{stage_number}-q{len(picked)}"
            picked.append(item)
    return picked


def get_stage_assessment_payload(db: Session, user_id: Any, stage_number: int) -> dict[str, Any] | None:
    """Return assessment questions (without leaking correct answers) + saved progress."""
    stage = _get_stage(stage_number)
    if stage is None:
        return None

    questions = build_stage_questions(stage_number)
    slug = _assessment_slug(stage_number)
    prog = db.scalar(
        select(LearningPathProgress).where(
            LearningPathProgress.user_id == user_id,
            LearningPathProgress.lesson_slug == slug,
        )
    )

    public_questions = [
        {
            "id": q["id"],
            "lesson_slug": q["lesson_slug"],
            "lesson_title": q["lesson_title"],
            "question_type": q["question_type"],
            "prompt": q["prompt"],
            "reading_hint": q["reading_hint"],
            "passage": q["passage"],
            "options": q["options"],
        }
        for q in questions
    ]

    return {
        "stage_number": stage["stage_number"],
        "stage_title": stage["title"],
        "jp_subtitle": stage["jp_subtitle"],
        "progression_phase": stage["progression_phase"],
        "passing_score": STAGE_ASSESSMENT_PASS_SCORE,
        "xp_reward": STAGE_ASSESSMENT_XP,
        "completed": prog is not None and prog.score >= STAGE_ASSESSMENT_PASS_SCORE,
        "best_score": prog.score if prog else None,
        "questions": public_questions,
    }


def grade_stage_assessment(
    db: Session,
    user_id: Any,
    stage_number: int,
    answers: dict[str, str],
    *,
    now_utc: datetime | None = None,
) -> dict[str, Any] | None:
    """Grade a cumulative stage assessment, record mistakes, persist best score, and grant XP once."""
    stage = _get_stage(stage_number)
    if stage is None:
        return None

    questions = build_stage_questions(stage_number)
    if not questions:
        return None

    now = now_utc or datetime.now(timezone.utc)
    correct_count = 0
    results: list[dict[str, Any]] = []
    weak_lessons_map: dict[str, str] = {}

    for q in questions:
        user_ans = (answers.get(q["id"]) or "").strip()
        is_right = user_ans == q["correct_answer"]
        if is_right:
            correct_count += 1
        else:
            weak_lessons_map[q["lesson_slug"]] = q["lesson_title"]
            record_mistake_outcome(
                db,
                user_id,
                item_type="grammar" if stage_number >= 5 else "kana",
                item_key=f"stage:{stage_number}:{q['lesson_slug']}:{q['id']}",
                source_item_id=q["lesson_slug"],
                is_correct=False,
                prompt=q["prompt"],
                japanese=q["reading_hint"] or q["correct_answer"],
                reading=q["reading_hint"],
                expected_answer=q["correct_answer"],
                user_answer=user_ans,
                explanation=q["explanation"],
                jlpt_level=5 if stage_number <= 8 else 4,
                category=f"stage-{stage_number}",
                now_utc=now,
            )
        results.append(
            {
                "id": q["id"],
                "lesson_slug": q["lesson_slug"],
                "lesson_title": q["lesson_title"],
                "prompt": q["prompt"],
                "user_answer": user_ans,
                "correct_answer": q["correct_answer"],
                "is_correct": is_right,
                "explanation": q["explanation"],
            }
        )

    score = round((correct_count / len(questions)) * 100)
    passed = score >= STAGE_ASSESSMENT_PASS_SCORE
    slug = _assessment_slug(stage_number)

    prog = db.scalar(
        select(LearningPathProgress).where(
            LearningPathProgress.user_id == user_id,
            LearningPathProgress.lesson_slug == slug,
        )
    )
    if prog is None:
        prog = LearningPathProgress(
            user_id=user_id,
            chapter_number=stage_number,
            lesson_slug=slug,
            score=score,
            completed_at=now,
        )
        db.add(prog)
    else:
        prog.score = max(prog.score, score)
        prog.completed_at = now

    xp_gained = 0
    if passed:
        existing_xp = db.scalar(
            select(XpEvent.id).where(
                XpEvent.user_id == user_id,
                XpEvent.source_type == "stage_assessment",
                XpEvent.source_id == f"stage-{stage_number}",
            )
        )
        if existing_xp is None:
            res = record_meaningful_activity(
                db,
                user_id,
                source_type="stage_assessment",
                source_id=f"stage-{stage_number}",
                xp_amount=STAGE_ASSESSMENT_XP,
                is_lesson=True,
                now_utc=now,
            )
            xp_gained = int(res["xp_gained"])

    db.commit()

    return {
        "stage_number": stage_number,
        "stage_title": stage["title"],
        "score": score,
        "best_score": prog.score,
        "passing_score": STAGE_ASSESSMENT_PASS_SCORE,
        "passed": passed,
        "correct_count": correct_count,
        "total_questions": len(questions),
        "xp_gained": xp_gained,
        "weak_lessons": [
            {"slug": s, "title": t} for s, t in weak_lessons_map.items()
        ],
        "results": results,
    }
