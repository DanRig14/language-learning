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
PLACEMENT_EASY_COUNT = 10
PLACEMENT_MEDIUM_COUNT = 20
PLACEMENT_HARD_COUNT = 10
PLACEMENT_QUESTION_COUNT = (
    PLACEMENT_EASY_COUNT + PLACEMENT_MEDIUM_COUNT + PLACEMENT_HARD_COUNT
)

EASY_PLACEMENT_TYPES = {
    "kana_recognition",
    "kanji_recognition",
    "character_recognition",
    "multiple_choice",
    "jp_to_en",
}
HARD_PLACEMENT_TYPES = {
    "reading_comprehension",
    "sentence_order",
    "correct_sentence",
    "grammar_identification",
}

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


def _classify_difficulty(q: dict[str, Any]) -> str:
    qt = (q.get("question_type") or "multiple_choice").lower()
    if q.get("passage") or qt in HARD_PLACEMENT_TYPES:
        return "hard"
    if qt in EASY_PLACEMENT_TYPES:
        return "easy"
    return "medium"


def _rotate_list(items: list[dict[str, Any]], seed: int) -> list[dict[str, Any]]:
    if not items:
        return []
    offset = (seed * 37) % len(items)
    return items[offset:] + items[:offset]


def _candidate_pool_for_chapter(ch: dict[str, Any]) -> list[dict[str, Any]]:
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
                    # Avoid leaking exact English/JP answer trivially inside short single-choice prompt
                    if len(correct) >= 3 and f"({correct})" in prompt:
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
                    }
                )
    return out


def build_world_placement_questions(
    world_number: int,
    attempt_seed: int = 0,
    world_override: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Build a deterministic 40-question placement test (10 Easy / 20 Medium / 10 Hard).

    Pulls ONLY from the target world's prerequisite chapters, avoids duplicate prompts,
    and rotates deterministically by `attempt_seed` so retakes serve fresh questions.
    Supports all current worlds (2–4) and any future worlds added to CURRICULUM_WORLDS.
    """
    world = world_override if world_override is not None else WORLD_BY_NUMBER.get(world_number)
    if world is None or not world.get("prerequisite_chapters"):
        return []

    chapter_by_num = {c["chapter_number"]: c for c in GUIDED_CHAPTERS}
    prereq_nums: list[int] = list(world["prerequisite_chapters"])
    pools_by_ch: dict[int, list[dict[str, Any]]] = {}
    for ch_num in prereq_nums:
        ch = chapter_by_num.get(ch_num)
        if not ch:
            continue
        pools_by_ch[ch_num] = _rotate_list(
            _candidate_pool_for_chapter(ch), attempt_seed + ch_num
        )

    targets = {
        "easy": PLACEMENT_EASY_COUNT,
        "medium": PLACEMENT_MEDIUM_COUNT,
        "hard": PLACEMENT_HARD_COUNT,
    }
    counts = {"easy": 0, "medium": 0, "hard": 0}
    selected: list[dict[str, Any]] = []
    seen_prompts: set[str] = set()

    def _try_add(item: dict[str, Any]) -> bool:
        if item["prompt"] in seen_prompts:
            return False
        seen_prompts.add(item["prompt"])
        stamped = dict(item)
        stamped["id"] = _stable_question_id(
            world_number, item["lesson_slug"], item["prompt"]
        )
        selected.append(stamped)
        counts[item["difficulty"]] += 1
        return True

    # Round 1: Fill exact 10 easy / 20 medium / 10 hard quotas round-robin across prerequisite chapters
    for diff in ("easy", "medium", "hard"):
        diff_buckets = [
            [it for it in pools_by_ch.get(cn, []) if it["difficulty"] == diff]
            for cn in prereq_nums
        ]
        if not diff_buckets:
            continue
        cursor = 0
        max_steps = sum(len(b) for b in diff_buckets) + len(diff_buckets) * 4
        while counts[diff] < targets[diff] and cursor < max_steps:
            bucket = diff_buckets[cursor % len(diff_buckets)]
            pos = cursor // len(diff_buckets)
            if pos < len(bucket):
                _try_add(bucket[pos])
            cursor += 1

    # Round 2: Fallback top-up strictly from prerequisite chapters if a difficulty bucket ran short
    if len(selected) < PLACEMENT_QUESTION_COUNT:
        for ch_num in prereq_nums:
            for item in pools_by_ch.get(ch_num, []):
                if len(selected) >= PLACEMENT_QUESTION_COUNT:
                    break
                if item["prompt"] not in seen_prompts:
                    seen_prompts.add(item["prompt"])
                    stamped = dict(item)
                    stamped["id"] = _stable_question_id(
                        world_number, item["lesson_slug"], item["prompt"]
                    )
                    selected.append(stamped)

    return selected[:PLACEMENT_QUESTION_COUNT]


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

    status_map = get_placement_status_by_world(db, user_id)
    info = status_map.get(world_number, {})
    attempt_seed = int(info.get("attempts", 0))
    questions = build_world_placement_questions(world_number, attempt_seed=attempt_seed)
    if not questions:
        return None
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

    diff_counts = {"easy": 0, "medium": 0, "hard": 0}
    sanitized_questions = []
    for q in questions:
        diff_counts[q["difficulty"]] += 1
        sanitized_questions.append(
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
            }
        )

    return {
        "world_number": world_number,
        "world_title": world["title"],
        "world_jp_subtitle": world["jp_subtitle"],
        "entry_chapter_number": world["entry_chapter"],
        "passing_score": PLACEMENT_PASS_SCORE,
        "xp_reward": PLACEMENT_XP_REWARD,
        "attempt_seed": attempt_seed,
        "attempt_number": attempt_seed + 1,
        "total_questions": len(sanitized_questions),
        "difficulty_breakdown": diff_counts,
        "already_passed": bool(info.get("passed", False)),
        "best_score": info.get("best_score"),
        "attempts_count": attempt_seed,
        "prerequisite_chapters": prereq_chapters,
        "questions": sanitized_questions,
    }


def grade_world_placement(
    db: Session,
    user_id: Any,
    world_number: int,
    answers: dict[str, str],
    attempt_seed: int | None = None,
) -> dict[str, Any] | None:
    """Authoritatively grade a 40-question World Placement Challenge and persist unlock on pass."""
    world = WORLD_BY_NUMBER.get(world_number)
    if world is None or world_number <= 1:
        return None

    status_map = get_placement_status_by_world(db, user_id)
    info = status_map.get(world_number, {})
    seed = int(info.get("attempts", 0)) if attempt_seed is None else max(0, attempt_seed)
    questions = build_world_placement_questions(world_number, attempt_seed=seed)
    if not questions:
        return None

    already_passed = bool(info.get("passed", False))
    now = datetime.now(timezone.utc)

    correct_count = 0
    skipped_count = 0
    feedback_items: list[dict[str, Any]] = []
    skill_totals: dict[str, list[int]] = {}
    diff_totals: dict[str, list[int]] = {"easy": [0, 0], "medium": [0, 0], "hard": [0, 0]}
    weak_lessons_map: dict[str, dict[str, Any]] = {}

    for q in questions:
        submitted_raw = str(answers.get(q["id"], "") or "").strip()
        if not submitted_raw:
            skipped_count += 1
            is_right = False
        else:
            is_right = _normalize_answer(submitted_raw) == _normalize_answer(
                q["correct_answer"]
            )
        if is_right:
            correct_count += 1

        diff_totals[q["difficulty"]][1] += 1
        if is_right:
            diff_totals[q["difficulty"]][0] += 1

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
                "difficulty": q["difficulty"],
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
    # Must answer every question AND score >= 80% across all 40 questions
    passed = skipped_count == 0 and score >= PLACEMENT_PASS_SCORE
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
        "skipped_count": skipped_count,
        "passing_score": PLACEMENT_PASS_SCORE,
        "passed": passed,
        "already_passed": already_passed,
        "unlocked_world": passed or already_passed,
        "xp_gained": xp_gained,
        "difficulty_results": {
            d: {
                "correct": vals[0],
                "total": vals[1],
                "accuracy_pct": round((vals[0] / vals[1]) * 100) if vals[1] else 0,
            }
            for d, vals in diff_totals.items()
        },
        "skill_breakdown": skill_breakdown,
        "weak_lessons": list(weak_lessons_map.values()),
        "question_feedback": feedback_items,
        "skipped_lessons_note": (
            f"World {world_number} is now unlocked! Earlier World {world_number - 1} lessons were NOT marked completed so you can review them anytime."
            if passed
            else (
                f"Complete all {len(questions)} questions to unlock World {world_number} ({skipped_count} left unanswered)."
                if skipped_count > 0
                else f"Score {PLACEMENT_PASS_SCORE}%+ across all {len(questions)} questions to unlock World {world_number}. Review the highlighted prerequisite lessons and try again whenever you're ready."
            )
        ),
    }
