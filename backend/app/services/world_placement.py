"""World grouping metadata and server-graded World Placement (Skip) Challenges.

Organizes Tulumi's 12 existing Guided Path chapters (134 lessons) into 4 cohesive
learning worlds WITHOUT modifying any chapter numbers, lesson slugs, or user progress:

  World 1 (Ch 1–3):  Foundations & First Script
  World 2 (Ch 4–6):  Core Sentences & N5 Grammar     (placement tests Ch 1–3)
  World 3 (Ch 7–8):  Everyday Japanese & N5 Reading  (placement tests Ch 4–6)
  World 4 (Ch 9–12): Introductory N4 & Nuance        (placement tests Ch 7–8)

Uses the existing `island_assessment_attempts` table with `challenge_slug =
"world-{n}-placement"` so zero database migrations are required. Passing a placement
challenge unlocks the target world's entry chapter WITHOUT writing fake
`LearningPathProgress` rows or falsely marking skipped lessons as completed.
"""

from __future__ import annotations

import hashlib
import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.data.learning_path_seed import GUIDED_CHAPTERS
from app.models.engagement import IslandAssessmentAttempt
from app.services.engagement import record_meaningful_activity
from app.services.srs_mistakes import record_mistake_outcome

PLACEMENT_PASS_SCORE = 80
PLACEMENT_XP_REWARD = 60
PLACEMENT_QUESTION_COUNT = 12

JP_TEXT_RE = re.compile(r"[\u3040-\u30ff\u4e00-\u9faf]+")

CURRICULUM_WORLDS: list[dict[str, Any]] = [
    {
        "world_number": 1,
        "slug": "world-1-foundations",
        "title": "Foundations & First Script",
        "jp_subtitle": "はじめの世界",
        "description": "Master Hiragana & Katakana, build essential first words, and learn foundational kanji in peaceful beginner islands.",
        "environment": "Cherry gardens, lantern village lanes, and cedar shrine forests",
        "chapter_numbers": [1, 2, 3],
        "entry_chapter": 1,
        "prerequisite_chapters": [],
        "accent": "pink",
        "jlpt_label": "Foundations · N5 Prep",
        "skip_prompt": "",
    },
    {
        "world_number": 2,
        "slug": "world-2-n5-core",
        "title": "Core Sentences & N5 Grammar",
        "jp_subtitle": "文法の世界",
        "description": "Connect words with particles, conjugate verbs and adjectives, and unlock te-form across coastal harbors and meadows.",
        "environment": "Dusty-blue lighthouse harbor, stone-arch valley, and study meadow",
        "chapter_numbers": [4, 5, 6],
        "entry_chapter": 4,
        "prerequisite_chapters": [1, 2, 3],
        "accent": "blue",
        "jlpt_label": "JLPT N5 Core",
        "skip_prompt": "Already comfortable reading kana, basic vocabulary, and starter kanji?",
    },
    {
        "world_number": 3,
        "slug": "world-3-everyday-n5",
        "title": "Everyday Japanese & Reading",
        "jp_subtitle": "日常の世界",
        "description": "Apply core grammar in natural conversations, real-world scenarios, and complete JLPT N5 reading comprehension.",
        "environment": "Tea-house town streets and cliffside reading coast",
        "chapter_numbers": [7, 8],
        "entry_chapter": 7,
        "prerequisite_chapters": [4, 5, 6],
        "accent": "teal",
        "jlpt_label": "JLPT N5 Fluency",
        "skip_prompt": "Already confident with N5 particles, verb tenses, and te-form?",
    },
    {
        "world_number": 4,
        "slug": "world-4-intro-n4",
        "title": "Introductory N4 & Nuance",
        "jp_subtitle": "発展の世界",
        "description": "Climb toward independent Japanese with potential forms, conditionals, favors, nuanced clauses, and summit reading.",
        "environment": "Misty mountain passes, alpine ridge, waterfall river, and golden summit",
        "chapter_numbers": [9, 10, 11, 12],
        "entry_chapter": 9,
        "prerequisite_chapters": [7, 8],
        "accent": "purple",
        "jlpt_label": "Intro JLPT N4",
        "skip_prompt": "Already read everyday N5 dialogues and short passages comfortably?",
    },
]

WORLD_BY_NUMBER: dict[int, dict[str, Any]] = {
    w["world_number"]: w for w in CURRICULUM_WORLDS
}
PLACEMENT_SLUG_TO_WORLD: dict[str, int] = {
    f"world-{w['world_number']}-placement": w["world_number"]
    for w in CURRICULUM_WORLDS
    if w["world_number"] > 1
}


def placement_slug_for_world(world_number: int) -> str:
    return f"world-{world_number}-placement"


def get_world_for_chapter(chapter_number: int) -> int:
    for w in CURRICULUM_WORLDS:
        if chapter_number in w["chapter_numbers"]:
            return int(w["world_number"])
    return 1


def _normalize_answer(value: str) -> str:
    cleaned = value.strip()
    cleaned = re.sub(r"[\s\u3000]+", " ", cleaned)
    cleaned = re.sub(r"\s*/\s*", " / ", cleaned)
    cleaned = re.sub(r"[。．.！!？?]+$", "", cleaned)
    return cleaned.lower()


def _stable_question_id(world_number: int, lesson_slug: str, prompt: str) -> str:
    digest = hashlib.sha1(
        f"world-{world_number}:{lesson_slug}:{prompt}".encode("utf-8")
    ).hexdigest()[:10]
    return f"w{world_number}-{digest}"


def _safe_audio_text(q: dict[str, Any]) -> str | None:
    """Return Japanese audio cue ONLY when it does not leak the multiple-choice answer."""
    qt = (q.get("question_type") or "").lower()
    correct = (q.get("correct_answer") or "").strip()
    # Never speak the answer directly on English-to-Japanese or sentence-ordering prompts
    if qt in ("en_to_jp", "sentence_order", "correct_sentence"):
        return None
    rh = (q.get("reading_hint") or "").strip()
    if rh and JP_TEXT_RE.search(rh) and _normalize_answer(rh) != _normalize_answer(correct):
        return rh
    prompt = (q.get("question") or "").strip()
    # Do not extract audio if the prompt has blanks or quotes only English
    if "___" in prompt or "（　）" in prompt or "(  )" in prompt:
        return None
    matches = JP_TEXT_RE.findall(prompt)
    if matches:
        longest = max(matches, key=len)
        if len(longest) >= 1 and _normalize_answer(longest) != _normalize_answer(correct):
            return longest
    return None


def _skill_label_for(chapter_num: int, question_type: str) -> str:
    qt = (question_type or "").lower()
    if qt == "sentence_order":
        return "Sentence Structure"
    if qt == "reading_comprehension":
        return "Reading"
    if qt == "kana_recognition" or chapter_num == 1:
        return "Kana"
    if qt == "kanji_recognition" or chapter_num == 3:
        return "Kanji"
    if chapter_num == 2:
        return "Vocabulary"
    if qt == "particle_selection":
        return "Particles"
    return "Grammar & Meaning"


def _candidate_pool_for_chapter(ch: dict[str, Any]) -> list[dict[str, Any]]:
    ch_num = ch["chapter_number"]
    out: list[dict[str, Any]] = []
    for les in ch.get("lessons", []):
        for q in les.get("quiz", []):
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
                # Avoid leaking exact English/JP answer trivially inside short single-choice prompt
                if len(correct) >= 3 and f"({correct})" in prompt:
                    continue

            out.append(
                {
                    "question_type": qt,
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
                }
            )
    return out


def build_world_placement_questions(world_number: int) -> list[dict[str, Any]]:
    """Build a deterministic, balanced 12-question placement assessment for World >= 2."""
    world = WORLD_BY_NUMBER.get(world_number)
    if world is None or not world["prerequisite_chapters"]:
        return []

    chapter_by_num = {c["chapter_number"]: c for c in GUIDED_CHAPTERS}
    prereq_nums: list[int] = list(world["prerequisite_chapters"])
    per_chapter_quota = max(2, PLACEMENT_QUESTION_COUNT // len(prereq_nums))

    selected: list[dict[str, Any]] = []
    seen_prompts: set[str] = set()

    # Round 1: pick diverse question types from each prerequisite chapter evenly
    pools: dict[int, list[dict[str, Any]]] = {}
    for ch_num in prereq_nums:
        ch = chapter_by_num.get(ch_num)
        if not ch:
            continue
        pool = _candidate_pool_for_chapter(ch)
        pools[ch_num] = pool

        picked_for_ch = 0
        used_types: set[str] = set()
        # First pass: maximize question-type diversity & listening-enabled prompts
        stride = max(1, len(pool) // max(1, per_chapter_quota))
        ordered_indices = list(range(0, len(pool), stride)) + [
            i for i in range(len(pool)) if i % stride != 0
        ]
        for idx in ordered_indices:
            if picked_for_ch >= per_chapter_quota:
                break
            item = pool[idx]
            if item["prompt"] in seen_prompts:
                continue
            if len(used_types) < 3 and item["question_type"] in used_types:
                continue
            seen_prompts.add(item["prompt"])
            used_types.add(item["question_type"])
            selected.append(item)
            picked_for_ch += 1

        # Second pass if chapter still short of quota
        if picked_for_ch < per_chapter_quota:
            for item in pool:
                if picked_for_ch >= per_chapter_quota:
                    break
                if item["prompt"] in seen_prompts:
                    continue
                seen_prompts.add(item["prompt"])
                selected.append(item)
                picked_for_ch += 1

    # Round 2: top up to PLACEMENT_QUESTION_COUNT round-robin across prerequisite chapters
    idx_cursor = 0
    while len(selected) < PLACEMENT_QUESTION_COUNT and prereq_nums:
        ch_num = prereq_nums[idx_cursor % len(prereq_nums)]
        pool = pools.get(ch_num, [])
        added = False
        for item in pool:
            if item["prompt"] not in seen_prompts:
                seen_prompts.add(item["prompt"])
                selected.append(item)
                added = True
                break
        if not added and idx_cursor >= len(prereq_nums) * 3:
            break
        idx_cursor += 1

    # Stamp deterministic IDs
    result: list[dict[str, Any]] = []
    for item in selected[:PLACEMENT_QUESTION_COUNT]:
        stamped = dict(item)
        stamped["id"] = _stable_question_id(
            world_number, item["lesson_slug"], item["prompt"]
        )
        result.append(stamped)
    return result


def get_placement_status_by_world(
    db: Session, user_id: Any
) -> dict[int, dict[str, Any]]:
    """Return placement attempt summary keyed by world_number (2, 3, 4)."""
    slugs = list(PLACEMENT_SLUG_TO_WORLD.keys())
    rows = db.scalars(
        select(IslandAssessmentAttempt)
        .where(
            IslandAssessmentAttempt.user_id == user_id,
            IslandAssessmentAttempt.challenge_slug.in_(slugs),
        )
        .order_by(IslandAssessmentAttempt.created_at.desc())
    ).all()

    summary: dict[int, dict[str, Any]] = {}
    for row in rows:
        w_num = PLACEMENT_SLUG_TO_WORLD.get(row.challenge_slug)
        if w_num is None:
            continue
        entry = summary.setdefault(
            w_num,
            {
                "passed": False,
                "best_score": None,
                "attempts": 0,
                "latest_at": row.created_at,
            },
        )
        entry["attempts"] += 1
        if entry["best_score"] is None or row.score > entry["best_score"]:
            entry["best_score"] = row.score
        if row.passed:
            entry["passed"] = True
    return summary


def get_passed_placement_worlds(db: Session, user_id: Any) -> set[int]:
    """Return the set of world numbers (e.g. {2, 3}) unlocked via passing placement tests."""
    status = get_placement_status_by_world(db, user_id)
    return {w_num for w_num, info in status.items() if info["passed"]}


def get_world_placement_payload(
    db: Session, user_id: Any, world_number: int
) -> dict[str, Any] | None:
    """Return sanitized placement challenge payload (never exposes correct answers)."""
    world = WORLD_BY_NUMBER.get(world_number)
    if world is None or world_number <= 1:
        return None

    questions = build_world_placement_questions(world_number)
    if not questions:
        return None

    status_map = get_placement_status_by_world(db, user_id)
    info = status_map.get(world_number, {})
    prereq_chapters = []
    for ch in GUIDED_CHAPTERS:
        if ch["chapter_number"] in world["prerequisite_chapters"]:
            prereq_chapters.append(
                {
                    "chapter_number": ch["chapter_number"],
                    "title": ch["title"],
                    "first_lesson_slug": ch["lessons"][0]["slug"],
                }
            )

    sanitized_questions = [
        {
            "id": q["id"],
            "question_type": q["question_type"],
            "skill": q["skill"],
            "prompt": q["prompt"],
            "passage": q.get("passage"),
            "options": q["options"],
            "tiles": q["tiles"],
            "audio_text": q.get("audio_text"),
            "chapter_number": q["chapter_number"],
            "lesson_slug": q["lesson_slug"],
            "lesson_title": q["lesson_title"],
        }
        for q in questions
    ]

    return {
        "world_number": world_number,
        "world_title": world["title"],
        "world_jp_subtitle": world["jp_subtitle"],
        "entry_chapter_number": world["entry_chapter"],
        "passing_score": PLACEMENT_PASS_SCORE,
        "xp_reward": PLACEMENT_XP_REWARD,
        "already_passed": bool(info.get("passed", False)),
        "best_score": info.get("best_score"),
        "attempts_count": int(info.get("attempts", 0)),
        "prerequisite_chapters": prereq_chapters,
        "questions": sanitized_questions,
    }


def grade_world_placement(
    db: Session, user_id: Any, world_number: int, answers: dict[str, str]
) -> dict[str, Any] | None:
    """Authoritatively grade a World Placement Challenge and persist unlock on pass."""
    world = WORLD_BY_NUMBER.get(world_number)
    if world is None or world_number <= 1:
        return None

    questions = build_world_placement_questions(world_number)
    if not questions:
        return None

    already_passed = world_number in get_passed_placement_worlds(db, user_id)
    now = datetime.now(timezone.utc)

    correct_count = 0
    feedback_items: list[dict[str, Any]] = []
    skill_totals: dict[str, list[int]] = {}
    weak_lessons_map: dict[str, dict[str, Any]] = {}

    for q in questions:
        submitted_raw = str(answers.get(q["id"], "") or "")
        is_right = _normalize_answer(submitted_raw) == _normalize_answer(
            q["correct_answer"]
        )
        if is_right:
            correct_count += 1

        sk = q["skill"]
        skill_totals.setdefault(sk, [0, 0])
        skill_totals[sk][1] += 1
        if is_right:
            skill_totals[sk][0] += 1
        else:
            weak_lessons_map.setdefault(
                q["lesson_slug"],
                {
                    "lesson_slug": q["lesson_slug"],
                    "lesson_title": q["lesson_title"],
                    "chapter_number": q["chapter_number"],
                    "skill": sk,
                },
            )
            record_mistake_outcome(
                db,
                user_id,
                item_type="path_lesson",
                item_key=f"placement:w{world_number}:{q['id']}",
                source_item_id=q["lesson_slug"],
                is_correct=False,
                prompt=q["prompt"],
                japanese=q.get("audio_text") or "",
                reading=q.get("reading_hint") or "",
                expected_answer=q["correct_answer"],
                user_answer=submitted_raw,
                explanation=q.get("explanation") or "",
                now_utc=now,
            )

        feedback_items.append(
            {
                "id": q["id"],
                "prompt": q["prompt"],
                "skill": sk,
                "submitted": submitted_raw,
                "correct_answer": q["correct_answer"],
                "is_correct": is_right,
                "explanation": q.get("explanation") or "",
                "lesson_slug": q["lesson_slug"],
                "lesson_title": q["lesson_title"],
                "chapter_number": q["chapter_number"],
            }
        )

    score = round((correct_count / len(questions)) * 100)
    passed = score >= PLACEMENT_PASS_SCORE
    slug = placement_slug_for_world(world_number)

    db.add(
        IslandAssessmentAttempt(
            user_id=user_id,
            chapter_number=world["entry_chapter"],
            challenge_slug=slug,
            score=score,
            passed=passed,
            created_at=now,
        )
    )

    xp_gained = 0
    if passed and not already_passed:
        res = record_meaningful_activity(
            db,
            user_id,
            source_type="path",
            source_id=slug,
            xp_amount=PLACEMENT_XP_REWARD,
            is_lesson=False,
            now_utc=now,
        )
        xp_gained = int(res["xp_gained"])

    db.commit()

    skill_breakdown = [
        {
            "skill": sk,
            "correct": counts[0],
            "total": counts[1],
            "accuracy_pct": round((counts[0] / counts[1]) * 100) if counts[1] else 0,
        }
        for sk, counts in sorted(skill_totals.items())
    ]

    return {
        "world_number": world_number,
        "world_title": world["title"],
        "entry_chapter_number": world["entry_chapter"],
        "score": score,
        "correct_count": correct_count,
        "total_questions": len(questions),
        "passing_score": PLACEMENT_PASS_SCORE,
        "passed": passed,
        "already_passed": already_passed,
        "unlocked_world": passed or already_passed,
        "xp_gained": xp_gained,
        "skill_breakdown": skill_breakdown,
        "weak_lessons": list(weak_lessons_map.values()),
        "question_feedback": feedback_items,
        "skipped_lessons_note": (
            f"World {world_number} is now unlocked! Earlier World {world_number - 1} lessons were NOT marked completed so you can review them anytime."
            if passed
            else f"Score {PLACEMENT_PASS_SCORE}%+ to unlock World {world_number}. Review the highlighted prerequisite lessons and try again whenever you're ready."
        ),
    }
