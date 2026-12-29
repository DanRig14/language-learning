"""Cumulative Stage Examination Engine (Stages 1–10) & Persistent Assessment History.

Connects all existing Tulumi curriculum sections into meaningful, multi-skill exams:
- Pulls real authored questions from the target stage AND cumulative prior stages
- Prioritizes active weak items from the learner's MistakeEntry notebook
- Mixes multiple question types (multiple choice, sentence ordering, reading passages,
  listening audio clips, kanji/kana/vocab/grammar checks)
- Grades authoritatively server-side with normalized answer matching
- Persists every attempt in existing IslandAssessmentAttempt (zero DB migrations)
- Returns skill breakdown, strongest/weakest areas, attempt delta, weak lessons,
  and targeted remediation links into Review Studio / Hiragana / Vocab / Grammar /
  Reading / Listening
- Awards XP idempotently once per passed stage via XpEvent
"""

from __future__ import annotations

import hashlib
import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.data.curriculum_stages import CURRICULUM_STAGES
from app.data.learning_path_seed import GUIDED_CHAPTERS
from app.models.engagement import IslandAssessmentAttempt, LearningPathProgress, XpEvent
from app.models.srs_mistakes import MistakeEntry
from app.services.engagement import record_meaningful_activity
from app.services.srs_mistakes import record_mistake_outcome

STAGE_ASSESSMENT_PASS_SCORE = 75
STAGE_ASSESSMENT_XP = 40
JP_CHAR_RE = re.compile(r"[\u3040-\u30ff\u4e00-\u9faf]+")

SKILL_REMEDIATION: dict[str, dict[str, str]] = {
    "kana": {"label": "Hiragana & Katakana", "route": "/kana/hiragana", "action": "Practice Kana Drills"},
    "vocabulary": {"label": "Vocabulary", "route": "/vocab", "action": "Review Vocabulary Decks"},
    "kanji": {"label": "Kanji", "route": "/kanji", "action": "Practice Kanji Readings"},
    "grammar": {"label": "Grammar & Particles", "route": "/grammar", "action": "Open Grammar Guide"},
    "sentence_order": {"label": "Sentence Construction", "route": "/sentences", "action": "Build Sentences"},
    "reading": {"label": "Reading Comprehension", "route": "/reading", "action": "Read Graded Stories"},
    "listening": {"label": "Listening Comprehension", "route": "/listening", "action": "Practice Listening"},
}


def _get_stage(stage_number: int) -> dict[str, Any] | None:
    return next((s for s in CURRICULUM_STAGES if s["stage_number"] == stage_number), None)


def _stable_question_id(stage_number: int, lesson_slug: str, prompt: str) -> str:
    digest = hashlib.sha1(f"{stage_number}:{lesson_slug}:{prompt}".encode("utf-8")).hexdigest()[:10]
    return f"st{stage_number}-{digest}"


def _add_qid(item: dict[str, Any], stage_number: int) -> dict[str, Any]:
    item["id"] = _stable_question_id(stage_number, item["lesson_slug"], item["prompt"])
    return item


def _assessment_slug(stage_number: int) -> str:
    return f"stage-{stage_number}-assessment"


def _question_limit_for_stage(stage_number: int) -> int:
    if stage_number == 1:
        return 10
    if stage_number <= 3:
        return 15
    if stage_number <= 7:
        return 16
    return 18


def _infer_skill(chapter_num: int, q: dict[str, Any]) -> str:
    qt = (q.get("question_type") or "").lower()
    if qt == "sentence_order":
        return "sentence_order"
    if qt == "reading_comprehension" or q.get("passage"):
        return "reading"
    if qt in ("kana_recognition", "character_recognition") or chapter_num == 1:
        return "kana"
    if qt == "kanji_recognition" or chapter_num == 3:
        return "kanji"
    if chapter_num == 2:
        return "vocabulary"
    return "grammar"


def _normalize_answer(value: str) -> str:
    cleaned = value.strip()
    cleaned = re.sub(r"[\s\u3000]+", " ", cleaned)
    cleaned = re.sub(r"\s*/\s*", " / ", cleaned)
    cleaned = re.sub(r"[。．.！!？?]+$", "", cleaned)
    return cleaned.lower()


def _extract_audio_text(q: dict[str, Any]) -> str | None:
    rh = (q.get("reading_hint") or "").strip()
    if rh and JP_CHAR_RE.search(rh):
        return rh
    matches = JP_CHAR_RE.findall(q.get("prompt") or "")
    if matches:
        longest = max(matches, key=len)
        if len(longest) >= 2:
            return longest
    return None


def _collect_stage_lesson_questions(stage_number: int) -> list[dict[str, Any]]:
    stage = _get_stage(stage_number)
    if stage is None:
        return []

    chapter_by_num = {c["chapter_number"]: c for c in GUIDED_CHAPTERS}
    target_entries: list[tuple[int, dict[str, Any]]] = []

    if stage.get("lesson_slugs"):
        allowed = set(stage["lesson_slugs"])
        for ch_num in stage["chapter_numbers"]:
            ch = chapter_by_num.get(ch_num)
            if ch:
                for les in ch.get("lessons", []):
                    if les["slug"] in allowed:
                        target_entries.append((ch_num, les))
    else:
        for ch_num in stage["chapter_numbers"]:
            ch = chapter_by_num.get(ch_num)
            if ch:
                for les in ch.get("lessons", []):
                    target_entries.append((ch_num, les))

    out: list[dict[str, Any]] = []
    for ch_num, les in target_entries:
        for q in les.get("quiz", []):
            qt = q.get("question_type") or "multiple_choice"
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

            skill = _infer_skill(ch_num, q)
            audio_text = _extract_audio_text(q)
            out.append(
                {
                    "lesson_slug": les["slug"],
                    "lesson_title": les["title"],
                    "chapter_number": ch_num,
                    "source_stage": stage_number,
                    "question_type": qt,
                    "skill": skill,
                    "difficulty": "foundation" if stage_number <= 3 else ("core" if stage_number <= 7 else "challenge"),
                    "prompt": prompt,
                    "reading_hint": q.get("reading_hint") or "",
                    "passage": q.get("passage") or None,
                    "options": opts,
                    "tiles": tiles,
                    "audio_text": audio_text,
                    "correct_answer": correct,
                    "explanation": q.get("explanation", ""),
                }
            )
    return out


def build_stage_questions(
    stage_number: int,
    *,
    db: Session | None = None,
    user_id: Any | None = None,
) -> list[dict[str, Any]]:
    """Build a substantial, deterministic, cumulative multi-skill exam for the given stage.

    Includes:
    - Core questions spread evenly across the target stage
    - Cumulative review questions from earlier completed/prerequisite stages
    - Up to 1 playable listening-style question when audio text is available
    - Personalized prioritization hint from active MistakeEntry records when db/user_id passed
    """
    stage = _get_stage(stage_number)
    if stage is None:
        return []

    limit = _question_limit_for_stage(stage_number)
    seen_prompts: set[str] = set()
    picked: list[dict[str, Any]] = []

    def _add_candidate(item: dict[str, Any], force_type: str | None = None) -> bool:
        if item["prompt"] in seen_prompts:
            return False
        seen_prompts.add(item["prompt"])
        copy = dict(item)
        if force_type:
            copy["question_type"] = force_type
            copy["skill"] = "listening"
        copy["id"] = _stable_question_id(stage_number, copy["lesson_slug"], copy["prompt"])
        picked.append(copy)
        return True

    # 1. Collect target stage candidates
    target_pool = _collect_stage_lesson_questions(stage_number)

    # 2. Collect cumulative prior-stage candidates (up to 3 items for Stages 2–10)
    prior_quota = 0 if stage_number == 1 else min(3, max(2, limit // 6))
    prior_pool: list[dict[str, Any]] = []
    for prev_num in range(1, stage_number):
        prev_items = _collect_stage_lesson_questions(prev_num)
        if prev_items:
            prior_pool.append(prev_items[len(prev_items) // 2])

    # Reserve slots for 1 sentence_order and 1 reading_comprehension if available in target_pool
    so_items = [q for q in target_pool if q["question_type"] == "sentence_order"]
    rc_items = [q for q in target_pool if q["question_type"] == "reading_comprehension"]
    if so_items:
        _add_candidate(so_items[0])
    if rc_items:
        _add_candidate(rc_items[0])

    # Reserve 1 listening question when a clean JP audio prompt exists
    listen_candidates = [q for q in target_pool if q.get("audio_text") and q["question_type"] not in ("sentence_order", "reading_comprehension")]
    if listen_candidates:
        _add_candidate(listen_candidates[0], force_type="listening")

    # Add learner-missed items from MistakeEntry when matching prompt exists in target/prior pools
    if db is not None and user_id is not None:
        missed_prompts = set(
            db.scalars(
                select(MistakeEntry.prompt).where(
                    MistakeEntry.user_id == user_id,
                    MistakeEntry.status.in_(["needs_review", "improving"]),
                )
            ).all()
        )
        if missed_prompts:
            for item in [*target_pool, *prior_pool]:
                if len(picked) >= limit - prior_quota:
                    break
                if item["prompt"] in missed_prompts:
                    _add_candidate(item)

    # Add cumulative prior-stage review items
    for item in prior_pool[:prior_quota]:
        if len(picked) >= limit:
            break
        _add_candidate(item)

    # Fill remaining slots evenly across target_pool
    remaining_needed = limit - len(picked)
    if remaining_needed > 0 and target_pool:
        step = max(1, len(target_pool) / remaining_needed)
        idx_f = 0.0
        while len(picked) < limit and idx_f < len(target_pool):
            _add_candidate(target_pool[int(idx_f)])
            idx_f += step
        for item in target_pool:
            if len(picked) >= limit:
                break
            _add_candidate(item)

    # Keep stable content-derived IDs so GET and POST always align even if MistakeEntry updates
    for item in picked:
        _add_qid(item, stage_number)
    return picked


def _attempt_history_for_slug(db: Session, user_id: Any, slug: str) -> list[dict[str, Any]]:
    rows = list(
        db.scalars(
            select(IslandAssessmentAttempt)
            .where(
                IslandAssessmentAttempt.user_id == user_id,
                IslandAssessmentAttempt.challenge_slug == slug,
            )
            .order_by(IslandAssessmentAttempt.created_at.desc())
        ).all()
    )
    total = len(rows)
    return [
        {
            "attempt_number": total - idx,
            "score": r.score,
            "passed": r.passed,
            "created_at": r.created_at.isoformat(),
        }
        for idx, r in enumerate(rows)
    ]


def get_stage_assessment_payload(db: Session, user_id: Any, stage_number: int) -> dict[str, Any] | None:
    """Return cumulative stage exam questions (answers NEVER leaked) + persistent attempt history."""
    stage = _get_stage(stage_number)
    if stage is None:
        return None

    questions = build_stage_questions(stage_number, db=db, user_id=user_id)
    slug = _assessment_slug(stage_number)
    prog = db.scalar(
        select(LearningPathProgress).where(
            LearningPathProgress.user_id == user_id,
            LearningPathProgress.lesson_slug == slug,
        )
    )
    history = _attempt_history_for_slug(db, user_id, slug)

    skill_counts: dict[str, int] = {}
    for q in questions:
        sk = q["skill"]
        skill_counts[sk] = skill_counts.get(sk, 0) + 1

    public_questions = [
        {
            "id": q["id"],
            "lesson_slug": q["lesson_slug"],
            "lesson_title": q["lesson_title"],
            "source_stage": q["source_stage"],
            "question_type": q["question_type"],
            "skill": q["skill"],
            "difficulty": q["difficulty"],
            "prompt": q["prompt"],
            "reading_hint": q["reading_hint"],
            "passage": q["passage"],
            "options": q["options"],
            "tiles": q["tiles"],
            "audio_text": q["audio_text"] if q["question_type"] == "listening" else None,
        }
        for q in questions
    ]

    attempted = len(history) > 0
    passed = prog is not None and prog.score >= STAGE_ASSESSMENT_PASS_SCORE
    status_label = "passed" if passed else ("attempted" if attempted else "not_started")

    return {
        "stage_number": stage["stage_number"],
        "stage_title": stage["title"],
        "jp_subtitle": stage["jp_subtitle"],
        "progression_phase": stage["progression_phase"],
        "passing_score": STAGE_ASSESSMENT_PASS_SCORE,
        "xp_reward": STAGE_ASSESSMENT_XP,
        "completed": passed,
        "status_label": status_label,
        "best_score": prog.score if prog else None,
        "attempt_count": len(history),
        "attempts_history": history[:10],
        "skills_tested": [
            {"skill": sk, "label": SKILL_REMEDIATION.get(sk, {}).get("label", sk.title()), "count": cnt}
            for sk, cnt in skill_counts.items()
        ],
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
    """Authoritatively grade a cumulative stage exam, store attempt history, compute skill breakdown & remediation."""
    stage = _get_stage(stage_number)
    if stage is None:
        return None

    questions = build_stage_questions(stage_number, db=db, user_id=user_id)
    if not questions:
        return None

    now = now_utc or datetime.now(timezone.utc)
    slug = _assessment_slug(stage_number)

    # Previous best for improvement delta calculation
    prev_attempt = db.scalar(
        select(IslandAssessmentAttempt)
        .where(
            IslandAssessmentAttempt.user_id == user_id,
            IslandAssessmentAttempt.challenge_slug == slug,
        )
        .order_by(IslandAssessmentAttempt.created_at.desc())
    )
    prev_score = prev_attempt.score if prev_attempt else None

    correct_count = 0
    results: list[dict[str, Any]] = []
    weak_lessons_map: dict[str, str] = {}
    skill_stats: dict[str, dict[str, int]] = {}

    for q in questions:
        raw_user_ans = (answers.get(q["id"]) or "").strip()
        is_right = bool(raw_user_ans) and (
            _normalize_answer(raw_user_ans) == _normalize_answer(q["correct_answer"])
        )
        sk = q["skill"]
        stat = skill_stats.setdefault(sk, {"correct": 0, "total": 0})
        stat["total"] += 1
        if is_right:
            stat["correct"] += 1
            correct_count += 1
        else:
            weak_lessons_map[q["lesson_slug"]] = q["lesson_title"]
            mapped_type = (
                "kana" if sk == "kana"
                else "kanji" if sk == "kanji"
                else "vocab" if sk == "vocabulary"
                else "sentence" if sk in ("reading", "sentence_order")
                else "grammar"
            )
            record_mistake_outcome(
                db,
                user_id,
                item_type=mapped_type,
                item_key=f"stage:{stage_number}:{q['lesson_slug']}:{q['id']}",
                source_item_id=q["lesson_slug"],
                is_correct=False,
                prompt=q["prompt"],
                japanese=q["reading_hint"] or q["audio_text"] or q["correct_answer"],
                reading=q["reading_hint"],
                expected_answer=q["correct_answer"],
                user_answer=raw_user_ans,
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
                "question_type": q["question_type"],
                "skill": sk,
                "prompt": q["prompt"],
                "user_answer": raw_user_ans,
                "correct_answer": q["correct_answer"],
                "is_correct": is_right,
                "explanation": q["explanation"],
            }
        )

    score = round((correct_count / len(questions)) * 100)
    passed = score >= STAGE_ASSESSMENT_PASS_SCORE
    score_delta = score - prev_score if prev_score is not None else None

    # Save persistent attempt history in existing IslandAssessmentAttempt table
    db.add(
        IslandAssessmentAttempt(
            user_id=user_id,
            chapter_number=stage_number,
            challenge_slug=slug,
            score=score,
            passed=passed,
            created_at=now,
        )
    )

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

    # Strict anti-duplicate XP: award once per stage upon passing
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

    # Build skill breakdown, strongest/weakest areas & personalized remediation links
    skill_breakdown = []
    for sk, st in skill_stats.items():
        pct = round((st["correct"] / st["total"]) * 100) if st["total"] else 0
        meta = SKILL_REMEDIATION.get(sk, {"label": sk.title(), "route": "/review", "action": "Practice"})
        skill_breakdown.append(
            {
                "skill": sk,
                "label": meta["label"],
                "correct": st["correct"],
                "total": st["total"],
                "pct": pct,
                "route": meta["route"],
                "action": meta["action"],
            }
        )
    skill_breakdown.sort(key=lambda x: x["pct"])

    weakest_skills = [s for s in skill_breakdown if s["pct"] < 80]
    strongest_skills = [s for s in reversed(skill_breakdown) if s["pct"] >= 80]

    remediation_links = [
        {"label": f"{s['action']} ({s['label']})", "route": s["route"]}
        for s in weakest_skills[:3]
    ]
    if correct_count < len(questions):
        remediation_links.append({"label": "Practice Missed Items in Review Studio", "route": "/review"})

    history = _attempt_history_for_slug(db, user_id, slug)

    return {
        "stage_number": stage_number,
        "stage_title": stage["title"],
        "attempt_number": len(history),
        "score": score,
        "previous_score": prev_score,
        "score_delta": score_delta,
        "best_score": prog.score,
        "passing_score": STAGE_ASSESSMENT_PASS_SCORE,
        "passed": passed,
        "correct_count": correct_count,
        "total_questions": len(questions),
        "xp_gained": xp_gained,
        "skill_breakdown": skill_breakdown,
        "strongest_skills": strongest_skills[:2],
        "weakest_skills": weakest_skills[:2],
        "weak_lessons": [{"slug": s, "title": t} for s, t in weak_lessons_map.items()],
        "remediation_links": remediation_links,
        "attempts_history": history[:10],
        "results": results,
    }


def get_all_assessments_history(db: Session, user_id: Any) -> dict[str, Any]:
    """Return persistent assessment history across all Destination & Cumulative Stage exams."""
    rows = list(
        db.scalars(
            select(IslandAssessmentAttempt)
            .where(IslandAssessmentAttempt.user_id == user_id)
            .order_by(IslandAssessmentAttempt.created_at.desc())
        ).all()
    )
    stage_titles = {s["stage_number"]: s["title"] for s in CURRICULUM_STAGES}
    chapter_titles = {c["chapter_number"]: c["title"] for c in GUIDED_CHAPTERS}

    items = []
    passed_slugs: set[str] = set()
    for r in rows:
        is_stage = r.challenge_slug.startswith("stage-") and r.challenge_slug.endswith("-assessment")
        if r.passed:
            passed_slugs.add(r.challenge_slug)
        items.append(
            {
                "id": str(r.id),
                "assessment_type": "stage" if is_stage else "destination",
                "number": r.chapter_number,
                "slug": r.challenge_slug,
                "title": (
                    f"Stage {r.chapter_number}: {stage_titles.get(r.chapter_number, '')}"
                    if is_stage
                    else f"Destination {r.chapter_number}: {chapter_titles.get(r.chapter_number, '')}"
                ),
                "score": r.score,
                "passed": r.passed,
                "created_at": r.created_at.isoformat(),
            }
        )

    return {
        "total_attempts": len(items),
        "unique_passed": len(passed_slugs),
        "latest_score": items[0]["score"] if items else None,
        "attempts": items[:50],
    }
