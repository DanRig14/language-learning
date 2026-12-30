"""Comprehensive 40-Question World Examination Engine (10 Easy / 20 Medium / 10 Hard).

Also provides Pre-Lesson Cumulative Warm-Up questions and fresh-rotation cumulative
questions for Island Checkpoints so earlier material continually returns throughout
the learner's entire Japanese journey.

Reuses `island_assessment_attempts` with `challenge_slug = "world-{n}-exam"` (zero
database migrations). Requires BOTH overall >= 80% AND >= 50% per island inside the
world to prevent passing by acing one easy topic and guessing the rest.
"""

from __future__ import annotations

import hashlib
import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.data.learning_path_seed import GUIDED_CHAPTERS
from app.models.engagement import IslandAssessmentAttempt, LearningPathProgress
from app.models.srs_mistakes import MistakeEntry
from app.services.engagement import record_meaningful_activity
from app.services.mastery_engine import record_lesson_skill_evidence
from app.services.srs_mistakes import record_mistake_outcome
from app.services.world_placement import (
    WORLD_BY_NUMBER,
    _normalize_answer,
    _safe_audio_text,
    _skill_label_for,
)

WORLD_EXAM_EASY_COUNT = 10
WORLD_EXAM_MEDIUM_COUNT = 20
WORLD_EXAM_HARD_COUNT = 10
WORLD_EXAM_TOTAL = 40
WORLD_EXAM_PASS_SCORE = 80
WORLD_EXAM_ISLAND_FLOOR = 50
WORLD_EXAM_XP_REWARD = 120

EASY_TYPES = {
    "kana_recognition",
    "kanji_recognition",
    "character_recognition",
    "multiple_choice",
    "jp_to_en",
}
HARD_TYPES = {
    "reading_comprehension",
    "sentence_order",
    "correct_sentence",
    "grammar_identification",
}


def world_exam_slug(world_number: int) -> str:
    return f"world-{world_number}-exam"


def _exam_question_id(world_number: int, lesson_slug: str, prompt: str) -> str:
    digest = hashlib.sha1(
        f"exam-w{world_number}:{lesson_slug}:{prompt}".encode("utf-8")
    ).hexdigest()[:10]
    return f"we{world_number}-{digest}"


def _classify_difficulty(q: dict[str, Any]) -> str:
    qt = (q.get("question_type") or "multiple_choice").lower()
    if q.get("passage") or qt in HARD_TYPES:
        return "hard"
    if qt in EASY_TYPES:
        return "easy"
    return "medium"


def _chapter_question_pool(ch: dict[str, Any]) -> list[dict[str, Any]]:
    ch_num = ch["chapter_number"]
    out: list[dict[str, Any]] = []
    for les in ch.get("lessons", []):
        for source_list in (les.get("quiz", []), les.get("practice", [])):
            for q in source_list:
                qt = (q.get("question_type") or "multiple_choice").strip()
                if qt == "matching":
                    continue
                prompt = (q.get("question") or "").strip()
                correct = (q.get("correct_answer") or "").strip()
                opts = list(q.get("options") or [])
                tiles = list(q.get("tiles") or [])
                if not prompt or not correct:
                    continue
                if qt == "sentence_order":
                    if len(tiles) < 2:
                        continue
                else:
                    if len(opts) < 2 or correct not in opts:
                        continue
                out.append(
                    {
                        "question_type": qt,
                        "difficulty": _classify_difficulty(q),
                        "skill": _skill_label_for(ch_num, qt),
                        "prompt": prompt,
                        "passage": q.get("passage"),
                        "reading_hint": q.get("reading_hint"),
                        "options": opts,
                        "tiles": tiles,
                        "correct_answer": correct,
                        "explanation": (q.get("explanation") or "").strip(),
                        "audio_text": _safe_audio_text(q),
                        "chapter_number": ch_num,
                        "lesson_slug": les["slug"],
                        "lesson_title": les["title"],
                        "is_cumulative": False,
                    }
                )
    return out


def _rotate_list(items: list[dict[str, Any]], seed: int) -> list[dict[str, Any]]:
    if not items:
        return []
    offset = (seed * 37) % len(items)
    return items[offset:] + items[:offset]


def build_world_exam_questions(
    world_number: int, attempt_seed: int = 0
) -> list[dict[str, Any]]:
    """Build a fresh 40-question World Examination (10 easy / 20 medium / 10 hard).

    Rotates slices deterministically by `attempt_seed` so retakes serve fresh questions,
    covers EVERY island in the world, and mixes cumulative questions from earlier worlds.
    """
    world = WORLD_BY_NUMBER.get(world_number)
    if world is None:
        return []

    chapter_by_num = {c["chapter_number"]: c for c in GUIDED_CHAPTERS}
    target_ch_nums: list[int] = list(world["chapter_numbers"])
    prior_ch_nums: list[int] = [
        c["chapter_number"]
        for c in GUIDED_CHAPTERS
        if c["chapter_number"] < min(target_ch_nums)
    ]

    pools_by_diff: dict[str, list[dict[str, Any]]] = {
        "easy": [],
        "medium": [],
        "hard": [],
    }
    island_pools: dict[int, list[dict[str, Any]]] = {}

    for cn in target_ch_nums:
        ch = chapter_by_num.get(cn)
        if not ch:
            continue
        raw = _rotate_list(_chapter_question_pool(ch), attempt_seed + cn)
        island_pools[cn] = raw
        for item in raw:
            pools_by_diff[item["difficulty"]].append(item)

    # Interleave cumulative questions balanced across ALL prior worlds (rotated per attempt)
    prior_items: list[dict[str, Any]] = []
    if prior_ch_nums:
        prior_pools = [
            _rotate_list(_chapter_question_pool(chapter_by_num[cn]), attempt_seed + cn + 13)
            for cn in prior_ch_nums
            if cn in chapter_by_num
        ]
        if prior_pools:
            rot_pools = prior_pools[attempt_seed % len(prior_pools) :] + prior_pools[: attempt_seed % len(prior_pools)]
            for rank in range(4):
                for p in rot_pools:
                    if rank < len(p):
                        c_it = dict(p[rank])
                        c_it["is_cumulative"] = True
                        prior_items.append(c_it)

    selected: list[dict[str, Any]] = []
    seen_prompts: set[str] = set()
    chosen_counts = {"easy": 0, "medium": 0, "hard": 0}
    targets = {
        "easy": WORLD_EXAM_EASY_COUNT,
        "medium": WORLD_EXAM_MEDIUM_COUNT,
        "hard": WORLD_EXAM_HARD_COUNT,
    }

    def _try_add(item: dict[str, Any]) -> bool:
        if item["prompt"] in seen_prompts:
            return False
        seen_prompts.add(item["prompt"])
        stamped = dict(item)
        stamped["id"] = _exam_question_id(
            world_number, item["lesson_slug"], item["prompt"]
        )
        selected.append(stamped)
        chosen_counts[item["difficulty"]] += 1
        return True

    # 1. Guarantee minimum coverage from every island in this world (at least 4 per island)
    for cn in target_ch_nums:
        added_for_ch = 0
        for diff in ("easy", "medium", "hard"):
            for item in island_pools.get(cn, []):
                if item["difficulty"] != diff:
                    continue
                if chosen_counts[diff] >= targets[diff]:
                    continue
                if _try_add(item):
                    added_for_ch += 1
                    break
        for item in island_pools.get(cn, []):
            if added_for_ch >= 4:
                break
            if chosen_counts[item["difficulty"]] >= targets[item["difficulty"]]:
                continue
            if _try_add(item):
                added_for_ch += 1

    # 2. Include cumulative retention items from earlier worlds (up to 6)
    cum_added = 0
    for item in _rotate_list(prior_items, attempt_seed):
        if cum_added >= 6:
            break
        if chosen_counts[item["difficulty"]] >= targets[item["difficulty"]]:
            continue
        if _try_add(item):
            cum_added += 1

    # 3. Fill exact 10 easy / 20 medium / 10 hard quotas round-robin across world islands
    for diff in ("easy", "medium", "hard"):
        idx = 0
        diff_by_ch = [
            [it for it in island_pools.get(cn, []) if it["difficulty"] == diff]
            for cn in target_ch_nums
        ]
        while chosen_counts[diff] < targets[diff] and idx < 400:
            bucket = diff_by_ch[idx % len(diff_by_ch)]
            pos = idx // len(diff_by_ch)
            if pos < len(bucket):
                _try_add(bucket[pos])
            idx += 1

    # 4. Fallback top-up from any remaining unique item if a specific world lacked enough of one difficulty
    if len(selected) < WORLD_EXAM_TOTAL:
        for cn in target_ch_nums + prior_ch_nums:
            ch = chapter_by_num.get(cn)
            if not ch:
                continue
            for item in _rotate_list(_chapter_question_pool(ch), attempt_seed):
                if len(selected) >= WORLD_EXAM_TOTAL:
                    break
                if item["prompt"] not in seen_prompts:
                    seen_prompts.add(item["prompt"])
                    stamped = dict(item)
                    stamped["id"] = _exam_question_id(
                        world_number, item["lesson_slug"], item["prompt"]
                    )
                    if cn not in target_ch_nums:
                        stamped["is_cumulative"] = True
                    selected.append(stamped)

    return selected[:WORLD_EXAM_TOTAL]


def get_world_exam_status_map(db: Session, user_id: Any) -> dict[int, dict[str, Any]]:
    slugs = [world_exam_slug(w["world_number"]) for w in WORLD_BY_NUMBER.values()]
    rows = db.scalars(
        select(IslandAssessmentAttempt)
        .where(
            IslandAssessmentAttempt.user_id == user_id,
            IslandAssessmentAttempt.challenge_slug.in_(slugs),
        )
        .order_by(IslandAssessmentAttempt.created_at.desc())
    ).all()
    out: dict[int, dict[str, Any]] = {}
    for r in rows:
        try:
            w_num = int(r.challenge_slug.split("-")[1])
        except (IndexError, ValueError):
            continue
        entry = out.setdefault(
            w_num, {"passed": False, "best_score": None, "attempts": 0}
        )
        entry["attempts"] += 1
        if entry["best_score"] is None or r.score > entry["best_score"]:
            entry["best_score"] = r.score
        if r.passed:
            entry["passed"] = True
    return out


def get_world_exam_payload(
    db: Session, user_id: Any, world_number: int
) -> dict[str, Any] | None:
    world = WORLD_BY_NUMBER.get(world_number)
    if world is None:
        return None

    status_map = get_world_exam_status_map(db, user_id)
    w_status = status_map.get(world_number, {"passed": False, "best_score": None, "attempts": 0})
    attempt_seed = int(w_status["attempts"])

    # Compute readiness (no guessing-based progression bypass!)
    completed_slugs = set(
        db.scalars(
            select(LearningPathProgress.lesson_slug).where(
                LearningPathProgress.user_id == user_id
            )
        ).all()
    )
    chapter_by_num = {c["chapter_number"]: c for c in GUIDED_CHAPTERS}
    total_lessons = 0
    done_lessons = 0
    checkpoints_total = 0
    checkpoints_passed = 0
    for cn in world["chapter_numbers"]:
        ch = chapter_by_num.get(cn)
        if not ch:
            continue
        for les in ch["lessons"]:
            total_lessons += 1
            if any(
                s in completed_slugs for s in [les["slug"], *les.get("legacy_slugs", [])]
            ):
                done_lessons += 1
        if ch.get("challenge"):
            checkpoints_total += 1
            if ch["challenge"]["slug"] in completed_slugs:
                checkpoints_passed += 1

    questions = build_world_exam_questions(world_number, attempt_seed=attempt_seed)
    diff_counts = {"easy": 0, "medium": 0, "hard": 0}
    sanitized = []
    for q in questions:
        diff_counts[q["difficulty"]] += 1
        sanitized.append(
            {
                "id": q["id"],
                "question_type": q["question_type"],
                "difficulty": q["difficulty"],
                "skill": q["skill"],
                "prompt": q["prompt"],
                "passage": q.get("passage"),
                "options": q["options"],
                "tiles": q["tiles"],
                "audio_text": q.get("audio_text"),
                "chapter_number": q["chapter_number"],
                "lesson_slug": q["lesson_slug"],
                "lesson_title": q["lesson_title"],
                "is_cumulative": bool(q.get("is_cumulative", False)),
            }
        )

    readiness = {
        "lessons_completed": done_lessons,
        "lessons_total": total_lessons,
        "lessons_pct": round((done_lessons / total_lessons) * 100) if total_lessons else 0,
        "checkpoints_passed": checkpoints_passed,
        "checkpoints_total": checkpoints_total,
        "all_requirements_met": (
            done_lessons >= total_lessons and checkpoints_passed >= checkpoints_total
        ),
    }

    return {
        "world_number": world_number,
        "world_title": world["title"],
        "world_jp_subtitle": world["jp_subtitle"],
        "passing_score": WORLD_EXAM_PASS_SCORE,
        "island_floor_score": WORLD_EXAM_ISLAND_FLOOR,
        "xp_reward": WORLD_EXAM_XP_REWARD,
        "attempt_number": attempt_seed + 1,
        "already_passed": bool(w_status["passed"]),
        "best_score": w_status["best_score"],
        "difficulty_breakdown": diff_counts,
        "readiness": readiness,
        "questions": sanitized,
    }


def grade_world_exam(
    db: Session,
    user_id: Any,
    world_number: int,
    answers: dict[str, str],
    attempt_seed: int | None = None,
) -> dict[str, Any] | None:
    world = WORLD_BY_NUMBER.get(world_number)
    if world is None:
        return None

    status_map = get_world_exam_status_map(db, user_id)
    w_status = status_map.get(world_number, {"passed": False, "best_score": None, "attempts": 0})
    seed = int(w_status["attempts"]) if attempt_seed is None else max(0, attempt_seed)
    questions = build_world_exam_questions(world_number, attempt_seed=seed)
    if not questions:
        return None

    now = datetime.now(timezone.utc)
    correct_count = 0
    island_stats: dict[int, list[int]] = {}
    diff_stats: dict[str, list[int]] = {
        "easy": [0, 0],
        "medium": [0, 0],
        "hard": [0, 0],
    }
    weak_lessons_map: dict[str, dict[str, Any]] = {}
    feedback: list[dict[str, Any]] = []

    for q in questions:
        submitted = str(answers.get(q["id"], "") or "")
        is_right = _normalize_answer(submitted) == _normalize_answer(
            q["correct_answer"]
        )
        if is_right:
            correct_count += 1

        cn = q["chapter_number"]
        island_stats.setdefault(cn, [0, 0])
        island_stats[cn][1] += 1
        if is_right:
            island_stats[cn][0] += 1

        diff_stats[q["difficulty"]][1] += 1
        if is_right:
            diff_stats[q["difficulty"]][0] += 1

        # Record real mastery evidence on every question (drives `mastered` & `needs_reinforcement`!)
        record_lesson_skill_evidence(
            db,
            user_id,
            lesson_slug=q["lesson_slug"],
            skill=q["question_type"],
            is_correct=is_right,
            now_utc=now,
        )

        if not is_right:
            weak_lessons_map.setdefault(
                q["lesson_slug"],
                {
                    "lesson_slug": q["lesson_slug"],
                    "lesson_title": q["lesson_title"],
                    "chapter_number": cn,
                    "skill": q["skill"],
                },
            )
            record_mistake_outcome(
                db,
                user_id,
                item_type="path_lesson",
                item_key=f"lesson:{q['lesson_slug']}:{q['id']}",
                source_item_id=q["lesson_slug"],
                is_correct=False,
                prompt=q["prompt"],
                japanese=q.get("audio_text") or "",
                reading=q.get("reading_hint") or "",
                expected_answer=q["correct_answer"],
                user_answer=submitted,
                explanation=q.get("explanation") or "",
                now_utc=now,
            )

        feedback.append(
            {
                "id": q["id"],
                "difficulty": q["difficulty"],
                "skill": q["skill"],
                "chapter_number": cn,
                "is_cumulative": bool(q.get("is_cumulative", False)),
                "prompt": q["prompt"],
                "submitted": submitted,
                "correct_answer": q["correct_answer"],
                "is_correct": is_right,
                "explanation": q.get("explanation") or "",
                "lesson_slug": q["lesson_slug"],
                "lesson_title": q["lesson_title"],
            }
        )

    score = round((correct_count / len(questions)) * 100)
    island_breakdown = []
    failed_islands: list[int] = []
    world_ch_set = set(world["chapter_numbers"])
    for cn, counts in sorted(island_stats.items()):
        acc = round((counts[0] / counts[1]) * 100) if counts[1] else 0
        passed_floor = acc >= WORLD_EXAM_ISLAND_FLOOR
        if cn in world_ch_set and not passed_floor:
            failed_islands.append(cn)
        island_breakdown.append(
            {
                "chapter_number": cn,
                "correct": counts[0],
                "total": counts[1],
                "accuracy_pct": acc,
                "meets_floor": passed_floor,
                "is_cumulative": cn not in world_ch_set,
            }
        )

    # Anti-guessing: must hit >= 80% overall AND >= 50% on every island inside the world
    passed = score >= WORLD_EXAM_PASS_SCORE and len(failed_islands) == 0
    slug = world_exam_slug(world_number)

    db.add(
        IslandAssessmentAttempt(
            user_id=user_id,
            chapter_number=world["chapter_numbers"][-1],
            challenge_slug=slug,
            score=score,
            passed=passed,
            created_at=now,
        )
    )

    xp_gained = 0
    if passed and not w_status["passed"]:
        res = record_meaningful_activity(
            db,
            user_id,
            source_type="path",
            source_id=slug,
            xp_amount=WORLD_EXAM_XP_REWARD,
            is_lesson=False,
            now_utc=now,
        )
        xp_gained = int(res["xp_gained"])

    db.commit()

    return {
        "world_number": world_number,
        "world_title": world["title"],
        "score": score,
        "correct_count": correct_count,
        "total_questions": len(questions),
        "passing_score": WORLD_EXAM_PASS_SCORE,
        "island_floor_score": WORLD_EXAM_ISLAND_FLOOR,
        "failed_islands": failed_islands,
        "passed": passed,
        "already_passed": bool(w_status["passed"]),
        "xp_gained": xp_gained,
        "difficulty_results": {
            d: {
                "correct": vals[0],
                "total": vals[1],
                "accuracy_pct": round((vals[0] / vals[1]) * 100) if vals[1] else 0,
            }
            for d, vals in diff_stats.items()
        },
        "island_breakdown": island_breakdown,
        "weak_lessons": list(weak_lessons_map.values()),
        "question_feedback": feedback,
        "summary_note": (
            f"World {world_number} Examination passed with balanced mastery across every island!"
            if passed
            else (
                f"Overall score {score}% — strengthen Island {', '.join(map(str, failed_islands))} (need ≥ {WORLD_EXAM_ISLAND_FLOOR}% per island) and retake with fresh questions."
                if failed_islands
                else f"Score {score}% (need ≥ {WORLD_EXAM_PASS_SCORE}%). Review the highlighted lessons and retake with fresh questions."
            )
        ),
    }


def build_lesson_warmup(
    db: Session, user_id: Any, lesson_slug: str, chapter_number: int
) -> list[dict[str, Any]]:
    """Build 4 targeted cumulative warm-up questions from prior lessons & active mistakes."""
    items: list[dict[str, Any]] = []
    seen_prompts: set[str] = set()

    # 1. Prioritize active unresolved mistakes from Review Studio / earlier lessons
    mistakes = db.scalars(
        select(MistakeEntry)
        .where(
            MistakeEntry.user_id == user_id,
            MistakeEntry.status.in_(["needs_review", "improving"]),
            MistakeEntry.item_type == "path_lesson",
        )
        .order_by(MistakeEntry.last_missed_at.desc())
        .limit(4)
    ).all()

    # Build lookup of authored options from GUIDED_CHAPTERS for clean MCQs
    prompt_options: dict[str, dict[str, Any]] = {}
    for ch in GUIDED_CHAPTERS:
        if ch["chapter_number"] <= chapter_number:
            for les in ch.get("lessons", []):
                if les["slug"] == lesson_slug:
                    continue
                for q in les.get("quiz", []):
                    if q.get("options") and q.get("question"):
                        prompt_options[q["question"].strip()] = {
                            "options": list(q["options"]),
                            "correct_answer": q["correct_answer"],
                            "explanation": q.get("explanation", ""),
                            "question_type": q.get("question_type", "multiple_choice"),
                            "lesson_slug": les["slug"],
                            "lesson_title": les["title"],
                            "chapter_number": ch["chapter_number"],
                        }

    for m in mistakes:
        if len(items) >= 2:
            break
        match = prompt_options.get(m.prompt.strip())
        if match and m.prompt.strip() not in seen_prompts:
            seen_prompts.add(m.prompt.strip())
            items.append(
                {
                    "id": f"wu-m-{m.id}",
                    "reason": "Weak area review",
                    "prompt": m.prompt.strip(),
                    **match,
                }
            )

    # 2. Add prerequisite / earlier-island cumulative recall items
    candidates: list[dict[str, Any]] = []
    for ch in GUIDED_CHAPTERS:
        if ch["chapter_number"] > chapter_number:
            break
        for les in ch.get("lessons", []):
            if les["slug"] == lesson_slug:
                break
            for q in les.get("quiz", []):
                if (
                    q.get("question_type") not in ("matching", "sentence_order")
                    and q.get("options")
                    and q.get("correct_answer") in q.get("options", [])
                ):
                    candidates.append(
                        {
                            "id": f"wu-{ch['chapter_number']}-{hashlib.sha1(q['question'].encode()).hexdigest()[:8]}",
                            "reason": f"Earlier island review (Ch. {ch['chapter_number']})",
                            "prompt": q["question"],
                            "options": list(q["options"]),
                            "correct_answer": q["correct_answer"],
                            "explanation": q.get("explanation", ""),
                            "question_type": q.get("question_type", "multiple_choice"),
                            "lesson_slug": les["slug"],
                            "lesson_title": les["title"],
                            "chapter_number": ch["chapter_number"],
                        }
                    )

    if candidates:
        seed = int(hashlib.sha1(lesson_slug.encode()).hexdigest()[:6], 16)
        rotated = _rotate_list(candidates, seed)
        for c in rotated:
            if len(items) >= 4:
                break
            if c["prompt"] not in seen_prompts:
                seen_prompts.add(c["prompt"])
                items.append(c)

    return items
