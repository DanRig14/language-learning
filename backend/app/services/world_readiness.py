"""World Preparation Readiness Engine, Personalized World Review & Unified Knowledge Profile.

Strictly separates 5 non-combined learner indicators:
  1. Curriculum Completion
  2. Concept Mastery
  3. Retention (SM-2)
  4. Current Review Workload
  5. Reading Development

Computes honest 4-state World Readiness:
  not_ready | needs_review | almost_ready | ready
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.data.kana_seed import HIRAGANA_46, KATAKANA_46
from app.data.learning_path_seed import GUIDED_CHAPTERS
from app.models.engagement import IslandAssessmentAttempt, LearningPathProgress
from app.models.grammar import GrammarPoint
from app.models.intelligence import ConceptEvidence, ConceptProgress, WorldReadinessSnapshot
from app.models.kana import KanaReviewLog, KanaSrsCard
from app.models.listening import ListeningAttemptLog
from app.models.reading import ReadingBook, ReadingProgress, ReadingQuizAttempt
from app.models.srs_mistakes import GrammarReviewLog, GrammarSrsCard, MistakeEntry
from app.models.vocab_kanji import (
    KanjiItem,
    KanjiReviewLog,
    KanjiSrsCard,
    VocabItem,
    VocabReviewLog,
    VocabSrsCard,
)
from app.services.adaptive_remediation import get_adaptive_remediation_overview
from app.services.concept_mastery import derive_legacy_concept_map
from app.services.curriculum_graph import (
    EXTENDED_KANA_RULES,
    HIRAGANA_COMBOS,
    HIRAGANA_DAKUTEN,
    HIRAGANA_HANDAKUTEN,
    KATAKANA_COMBOS,
    KATAKANA_DAKUTEN,
    KATAKANA_HANDAKUTEN,
    get_world_core_concepts,
)
from app.services.world_exams import build_world_exam_questions
from app.services.world_placement import WORLD_BY_NUMBER

ReadinessState = Literal["not_ready", "needs_review", "almost_ready", "ready"]


def compute_world_preparation(
    db: Session, user_id: Any, world_number: int, *, save_snapshot: bool = True
) -> dict[str, Any] | None:
    """Compute honest World Preparation overview & 4-state readiness from REAL user evidence."""
    world = WORLD_BY_NUMBER.get(world_number)
    if world is None:
        return None

    now = datetime.now(timezone.utc)
    cmap = derive_legacy_concept_map(db, user_id)
    ch_nums: list[int] = list(world["chapter_numbers"])
    ch_map = {c["chapter_number"]: c for c in GUIDED_CHAPTERS}

    completed_slugs = set(
        db.scalars(
            select(LearningPathProgress.lesson_slug).where(
                LearningPathProgress.user_id == user_id
            )
        ).all()
    )

    total_lessons = 0
    done_lessons = 0
    islands_total = len(ch_nums)
    islands_done = 0
    for cn in ch_nums:
        ch = ch_map.get(cn)
        if not ch:
            continue
        ch_done = 0
        for les in ch.get("lessons", []):
            total_lessons += 1
            if any(s in completed_slugs for s in [les["slug"], *les.get("legacy_slugs", [])]):
                done_lessons += 1
                ch_done += 1
        if ch.get("challenge") and ch["challenge"]["slug"] in completed_slugs:
            islands_done += 1
        elif ch_done == len(ch.get("lessons", [])) and len(ch.get("lessons", [])) > 0:
            islands_done += 1

    completion_pct = round((done_lessons / total_lessons) * 100) if total_lessons else 0

    core_concepts = get_world_core_concepts(world_number)
    introduced_n = 0
    mastered_n = 0
    provisional_n = 0
    weak_list: list[dict[str, Any]] = []
    due_n = 0
    weak_vocab = 0
    weak_grammar = 0
    weak_kana_kanji = 0

    for c in core_concepts:
        st = cmap.get(c["id"], {"state": "not_started", "confidence_score": 0.0, "due_for_review": False})
        state_val = st["state"]
        if state_val != "not_started":
            introduced_n += 1
        if state_val == "mastered":
            mastered_n += 1
        elif state_val == "provisional_mastery":
            provisional_n += 1
        if st.get("due_for_review") or state_val == "due_for_review":
            due_n += 1
        if state_val == "needs_reinforcement":
            cat = c["category"]
            if cat == "vocabulary":
                weak_vocab += 1
            elif cat in ("grammar", "particles", "verb_conjugation", "adjective_conjugation", "sentence_patterns"):
                weak_grammar += 1
            elif cat in ("hiragana", "katakana", "extended_kana", "kanji"):
                weak_kana_kanji += 1
            weak_list.append(
                {
                    "concept_id": c["id"],
                    "name": c["name"],
                    "category": cat,
                    "confidence_score": st["confidence_score"],
                    "reason": st.get("reinforcement_reason") or "Missed recently",
                }
            )

    mastery_coverage_pct = round((mastered_n / len(core_concepts)) * 100) if core_concepts else 0
    effective_mastery_pct = (
        round(((mastered_n + provisional_n * 0.6) / len(core_concepts)) * 100)
        if core_concepts
        else 0
    )

    # Real retention from review logs (honest None when zero logs exist)
    total_logs = 0
    correct_logs = 0
    for model in (KanaReviewLog, VocabReviewLog, KanjiReviewLog, GrammarReviewLog):
        t = int(db.scalar(select(func.count(model.id)).where(model.user_id == user_id)) or 0)
        ok = int(
            db.scalar(
                select(func.count(model.id)).where(
                    model.user_id == user_id, model.is_correct.is_(True)
                )
            )
            or 0
        )
        total_logs += t
        correct_logs += ok
    retention_pct = round((correct_logs / total_logs) * 100) if total_logs > 0 else None

    reading_done = int(
        db.scalar(
            select(func.count(ReadingProgress.id)).where(
                ReadingProgress.user_id == user_id, ReadingProgress.completed.is_(True)
            )
        )
        or 0
    )
    listening_avg = db.scalar(
        select(func.avg(ListeningAttemptLog.accuracy_pct)).where(
            ListeningAttemptLog.user_id == user_id
        )
    )
    listening_pct = int(round(listening_avg)) if listening_avg is not None else None

    # Transparent 4-state readiness — NEVER derived from lesson completion alone!
    reasons: list[str] = []
    if completion_pct < 40 or introduced_n < max(1, len(core_concepts) * 0.35):
        readiness_state: ReadinessState = "not_ready"
        reasons.append(f"Only {completion_pct}% of World {world_number} lessons completed and {mastery_coverage_pct}% of concepts mastered.")
    elif len(weak_list) >= 3 or (retention_pct is not None and retention_pct < 70) or due_n >= 15:
        readiness_state = "needs_review"
        if len(weak_list) >= 3:
            reasons.append(f"{len(weak_list)} concepts currently need reinforcement.")
        if retention_pct is not None and retention_pct < 70:
            reasons.append(f"Spaced review retention is {retention_pct}% (target ≥ 75%).")
        if due_n >= 15:
            reasons.append(f"{due_n} reviews are currently due.")
    elif effective_mastery_pct >= 75 and len(weak_list) == 0 and (retention_pct is None or retention_pct >= 80) and completion_pct >= 85:
        readiness_state = "ready"
        reasons.append("Strong concept mastery, minimal unresolved errors, and healthy retention.")
    else:
        readiness_state = "almost_ready"
        if mastery_coverage_pct < 75:
            reasons.append(f"Concept mastery is {mastery_coverage_pct}% — review weak or provisional items to lock it in.")
        if len(weak_list) > 0:
            reasons.append(f"Clear {len(weak_list)} weak concept(s) before taking the 40-question World Exam.")
        if completion_pct < 100:
            reasons.append(f"{total_lessons - done_lessons} lesson(s) remaining in this world.")

    payload = {
        "world_number": world_number,
        "world_title": world["title"],
        "readiness_state": readiness_state,
        "readiness_reasons": reasons,
        "islands_completed": islands_done,
        "islands_total": islands_total,
        "lessons_completed": done_lessons,
        "lessons_total": total_lessons,
        "completion_pct": completion_pct,
        "concepts_total": len(core_concepts),
        "concepts_introduced": introduced_n,
        "concepts_mastered": mastered_n,
        "concepts_provisional": provisional_n,
        "concepts_needing_reinforcement": len(weak_list),
        "mastery_coverage_pct": mastery_coverage_pct,
        "due_reviews": due_n,
        "retention_pct": retention_pct,
        "weak_breakdown": {
            "vocabulary": weak_vocab,
            "grammar": weak_grammar,
            "kana_and_kanji": weak_kana_kanji,
        },
        "weak_concepts": weak_list[:15],
        "reading_passages_completed": reading_done,
        "listening_accuracy_pct": listening_pct,
        "exam_question_count": 40,
    }

    if save_snapshot:
        db.add(
            WorldReadinessSnapshot(
                user_id=user_id,
                world_number=world_number,
                readiness_state=readiness_state,
                mastery_coverage_pct=mastery_coverage_pct,
                completion_pct=completion_pct,
                retention_pct=retention_pct,
                weak_concept_count=len(weak_list),
                due_review_count=due_n,
                breakdown=payload["weak_breakdown"],
                created_at=now,
            )
        )
        db.commit()

    return payload


def build_personalized_world_review(
    db: Session, user_id: Any, world_number: int, limit: int = 16
) -> dict[str, Any] | None:
    """Build a fresh mixed World Preparation Review session DISJOINT from the 40Q final exam set!"""
    world = WORLD_BY_NUMBER.get(world_number)
    if world is None:
        return None

    # Exclude exact prompts reserved for the current 40Q World Exam
    exam_qs = build_world_exam_questions(world_number, attempt_seed=0)
    exam_prompts = {q["prompt"].strip() for q in exam_qs}

    cmap = derive_legacy_concept_map(db, user_id)
    ch_nums = set(world["chapter_numbers"])
    prior_nums = {c["chapter_number"] for c in GUIDED_CHAPTERS if c["chapter_number"] < min(ch_nums)}

    weak_items: list[dict[str, Any]] = []
    world_items: list[dict[str, Any]] = []
    cumulative_items: list[dict[str, Any]] = []
    seen: set[str] = set()

    for ch in GUIDED_CHAPTERS:
        cn = ch["chapter_number"]
        if cn not in ch_nums and cn not in prior_nums:
            continue
        for les in ch.get("lessons", []):
            is_weak = cmap.get(f"lesson.{les['slug']}", {}).get("state") == "needs_reinforcement"
            for q in [*les.get("practice", []), *les.get("quiz", [])]:
                qt = (q.get("question_type") or "multiple_choice").lower()
                if qt in ("matching", "sentence_order"):
                    continue
                prompt = (q.get("question") or "").strip()
                correct = (q.get("correct_answer") or "").strip()
                opts = list(q.get("options") or [])
                if not prompt or not correct or correct not in opts or len(opts) < 2:
                    continue
                if prompt in exam_prompts or prompt in seen:
                    continue
                seen.add(prompt)
                item = {
                    "id": f"wr-{hashlib.sha1(prompt.encode()).hexdigest()[:10]}",
                    "concept_id": f"lesson.{les['slug']}",
                    "chapter_number": cn,
                    "lesson_slug": les["slug"],
                    "lesson_title": les["title"],
                    "question_type": qt,
                    "prompt": prompt,
                    "options": opts,
                    "correct_answer": correct,
                    "explanation": q.get("explanation", ""),
                    "reason": (
                        "Weak concept reinforcement"
                        if is_weak
                        else (f"Cumulative earlier review (Ch. {cn})" if cn in prior_nums else f"World {world_number} review (Ch. {cn})")
                    ),
                }
                if is_weak:
                    weak_items.append(item)
                elif cn in prior_nums:
                    cumulative_items.append(item)
                else:
                    world_items.append(item)

    selected = weak_items[:6]
    remaining = max(0, limit - len(selected))
    cum_take = min(4, len(cumulative_items), max(1, remaining // 3)) if cumulative_items else 0
    selected.extend(cumulative_items[:cum_take])
    selected.extend(world_items[: max(0, limit - len(selected))])

    return {
        "world_number": world_number,
        "world_title": world["title"],
        "total_items": len(selected),
        "disjoint_from_exam": True,
        "weak_items_included": sum(1 for s in selected if s["reason"] == "Weak concept reinforcement"),
        "cumulative_items_included": sum(1 for s in selected if "Cumulative" in s["reason"]),
        "questions": selected,
    }


def _kana_matrix(pairs: list[tuple[str, str]], script: str, cmap: dict[str, dict[str, Any]], is_ext: bool = False, kind: str = "") -> list[dict[str, Any]]:
    out = []
    for char, romaji in pairs:
        cid = f"kana.{script}.{kind}.{romaji}" if is_ext and kind else f"kana.{script}.{romaji}"
        st = cmap.get(cid, {"state": "not_started", "confidence_score": 0.0, "attempts": 0})
        out.append(
            {
                "concept_id": cid,
                "char": char,
                "romaji": romaji,
                "state": st["state"],
                "confidence_score": st["confidence_score"],
                "attempts": st["attempts"],
            }
        )
    return out


def build_learner_knowledge_profile(db: Session, user_id: Any) -> dict[str, Any]:
    """Unified Learner Knowledge Profile strictly separating 5 non-combined indicators."""
    now = datetime.now(timezone.utc)
    cmap = derive_legacy_concept_map(db, user_id)

    # 1. Curriculum Completion
    completed_slugs = set(
        db.scalars(
            select(LearningPathProgress.lesson_slug).where(
                LearningPathProgress.user_id == user_id
            )
        ).all()
    )
    total_lessons = sum(len(ch.get("lessons", [])) for ch in GUIDED_CHAPTERS)
    done_lessons = sum(
        1
        for ch in GUIDED_CHAPTERS
        for les in ch.get("lessons", [])
        if any(s in completed_slugs for s in [les["slug"], *les.get("legacy_slugs", [])])
    )
    completion_pct = round((done_lessons / total_lessons) * 100) if total_lessons else 0

    # 2. Concept Mastery (strictly separate from completion!)
    state_counts = {
        "not_started": 0,
        "introduced": 0,
        "guided_practice": 0,
        "independent_practice": 0,
        "provisional_mastery": 0,
        "mastered": 0,
        "due_for_review": 0,
        "needs_reinforcement": 0,
    }
    for st in cmap.values():
        key = st["state"]
        if key in state_counts:
            state_counts[key] += 1
    total_concepts = len(cmap)
    mastered_total = state_counts["mastered"] + state_counts["due_for_review"]
    mastery_pct = round((mastered_total / total_concepts) * 100) if total_concepts else 0

    # 3. Retention (real SM-2 review logs — None when no reviews yet!)
    total_logs = 0
    correct_logs = 0
    logs_7d = 0
    correct_7d = 0
    cutoff_7d = now - timedelta(days=7)
    for model in (KanaReviewLog, VocabReviewLog, KanjiReviewLog, GrammarReviewLog):
        rows = db.scalars(select(model).where(model.user_id == user_id)).all()
        for r in rows:
            total_logs += 1
            if r.is_correct:
                correct_logs += 1
            if r.reviewed_at >= cutoff_7d:
                logs_7d += 1
                if r.is_correct:
                    correct_7d += 1
    retention_all = round((correct_logs / total_logs) * 100, 1) if total_logs > 0 else None
    retention_7d = round((correct_7d / logs_7d) * 100, 1) if logs_7d > 0 else None

    # 4. Current Review Workload (actual SM-2 cards due / overdue / forgotten)
    due_total = 0
    overdue_total = 0
    forgotten_total = 0
    for card_model in (KanaSrsCard, VocabSrsCard, KanjiSrsCard, GrammarSrsCard):
        cards = db.scalars(select(card_model).where(card_model.user_id == user_id)).all()
        for c in cards:
            if c.due_at <= now:
                due_total += 1
                if (now - c.due_at).days >= 1:
                    overdue_total += 1
            if c.lapses >= 1 and (c.repetitions <= 2 or c.state == "learning"):
                forgotten_total += 1

    # 5. Reading Development
    total_books = int(db.scalar(select(func.count(ReadingBook.id))) or 0)
    read_done = int(
        db.scalar(
            select(func.count(ReadingProgress.id)).where(
                ReadingProgress.user_id == user_id, ReadingProgress.completed.is_(True)
            )
        )
        or 0
    )
    quiz_rows = db.scalars(
        select(ReadingQuizAttempt).where(ReadingQuizAttempt.user_id == user_id)
    ).all()
    reading_acc = (
        round(sum(q.score for q in quiz_rows) / len(quiz_rows))
        if quiz_rows
        else None
    )

    # Kana matrices (Basic 46 Hiragana, Basic 46 Katakana, Extended Kana separate!)
    hira_matrix = _kana_matrix(HIRAGANA_46, "hiragana", cmap)
    kata_matrix = _kana_matrix(KATAKANA_46, "katakana", cmap)
    ext_hira_dak = _kana_matrix(HIRAGANA_DAKUTEN, "hiragana", cmap, is_ext=True, kind="dakuten")
    ext_hira_han = _kana_matrix(HIRAGANA_HANDAKUTEN, "hiragana", cmap, is_ext=True, kind="handakuten")
    ext_hira_cmb = _kana_matrix(HIRAGANA_COMBOS, "hiragana", cmap, is_ext=True, kind="combo")
    ext_kata_dak = _kana_matrix(KATAKANA_DAKUTEN, "katakana", cmap, is_ext=True, kind="dakuten")
    ext_kata_han = _kana_matrix(KATAKANA_HANDAKUTEN, "katakana", cmap, is_ext=True, kind="handakuten")
    ext_kata_cmb = _kana_matrix(KATAKANA_COMBOS, "katakana", cmap, is_ext=True, kind="combo")

    hira_mastered = sum(1 for x in hira_matrix if x["state"] in ("mastered", "due_for_review"))
    kata_mastered = sum(1 for x in kata_matrix if x["state"] in ("mastered", "due_for_review"))
    ext_all = [*ext_hira_dak, *ext_hira_han, *ext_hira_cmb, *ext_kata_dak, *ext_kata_han, *ext_kata_cmb]
    ext_mastered = sum(1 for x in ext_all if x["state"] in ("mastered", "due_for_review"))

    # Domain counts (Vocab / Kanji / Grammar / Listening)
    v_cards = db.scalars(select(VocabSrsCard).where(VocabSrsCard.user_id == user_id)).all()
    k_cards = db.scalars(select(KanjiSrsCard).where(KanjiSrsCard.user_id == user_id)).all()
    g_cards = db.scalars(select(GrammarSrsCard).where(GrammarSrsCard.user_id == user_id)).all()
    l_logs = db.scalars(select(ListeningAttemptLog).where(ListeningAttemptLog.user_id == user_id)).all()

    # Honest trend history from persisted WorldReadinessSnapshot (empty list for brand new users!)
    snapshots = db.scalars(
        select(WorldReadinessSnapshot)
        .where(WorldReadinessSnapshot.user_id == user_id)
        .order_by(WorldReadinessSnapshot.created_at.desc())
        .limit(12)
    ).all()
    trend_history = [
        {
            "world_number": s.world_number,
            "readiness_state": s.readiness_state,
            "mastery_coverage_pct": s.mastery_coverage_pct,
            "completion_pct": s.completion_pct,
            "retention_pct": s.retention_pct,
            "weak_concept_count": s.weak_concept_count,
            "recorded_at": s.created_at.isoformat(),
        }
        for s in reversed(snapshots)
    ]

    # Adaptive top 1–2 concise next actions (grounded in real data!)
    adaptive = get_adaptive_remediation_overview(db, user_id)
    next_actions: list[dict[str, str]] = []
    if overdue_total > 0:
        next_actions.append(
            {
                "title": f"Review {overdue_total} overdue SRS item{'s' if overdue_total != 1 else ''}",
                "reason": "Returning to overdue cards restores long-term retention before intervals reset.",
                "route": "/review",
                "cta": "Open Review Studio",
            }
        )
    if adaptive["weak_concepts"]:
        top_w = adaptive["weak_concepts"][0]
        next_actions.append(
            {
                "title": f"Reinforce: {top_w['name']}",
                "reason": top_w["reason"],
                "route": top_w["recommended_route"],
                "cta": "Practice Now",
            }
        )
    elif due_total > 0:
        next_actions.append(
            {
                "title": f"Clear {due_total} due review{'s' if due_total != 1 else ''}",
                "reason": "Keep your mastered concepts locked in across spaced intervals.",
                "route": "/review",
                "cta": "Start Reviews",
            }
        )
    if len(next_actions) < 2:
        next_actions.append(
            {
                "title": "Read a level-matched Japanese passage",
                "reason": "Reading reinforces kana, vocabulary, and grammar together in real context.",
                "route": "/reading",
                "cta": "Open Library",
            }
        )

    return {
        # 5 strictly separate top-level indicators (never collapsed into one fake score!)
        "indicators": {
            "curriculum_completion": {
                "completed": done_lessons,
                "total": total_lessons,
                "pct": completion_pct,
            },
            "concept_mastery": {
                "mastered": mastered_total,
                "provisional": state_counts["provisional_mastery"],
                "needing_reinforcement": state_counts["needs_reinforcement"],
                "total": total_concepts,
                "pct": mastery_pct,
            },
            "retention": {
                "retention_7d_pct": retention_7d,
                "retention_all_pct": retention_all,
                "reviews_logged": total_logs,
            },
            "review_workload": {
                "due_now": due_total,
                "overdue": overdue_total,
                "forgotten": forgotten_total,
                "needing_reinforcement": state_counts["needs_reinforcement"],
            },
            "reading_development": {
                "passages_completed": read_done,
                "passages_total": total_books,
                "avg_comprehension_pct": reading_acc,
            },
        },
        "state_counts": state_counts,
        "domains": {
            "hiragana_basic_46": {
                "mastered": hira_mastered,
                "total": 46,
                "matrix": hira_matrix,
            },
            "katakana_basic_46": {
                "mastered": kata_mastered,
                "total": 46,
                "matrix": kata_matrix,
            },
            "extended_kana": {
                "mastered": ext_mastered,
                "total": len(ext_all) + len(EXTENDED_KANA_RULES),
                "hiragana_dakuten": ext_hira_dak,
                "hiragana_handakuten": ext_hira_han,
                "hiragana_combos": ext_hira_cmb,
                "katakana_dakuten": ext_kata_dak,
                "katakana_handakuten": ext_kata_han,
                "katakana_combos": ext_kata_cmb,
                "rules": [
                    {
                        "concept_id": r["id"],
                        "name": r["name"],
                        "japanese": r["japanese"],
                        "state": cmap.get(r["id"], {}).get("state", "not_started"),
                    }
                    for r in EXTENDED_KANA_RULES
                ],
            },
            "vocabulary": {
                "introduced": len(v_cards),
                "recognized": sum(1 for c in v_cards if c.repetitions >= 1),
                "recalled": sum(1 for c in v_cards if c.repetitions >= 3),
                "mastered": sum(1 for c in v_cards if c.repetitions >= 5 and c.interval_days >= 21 and c.lapses == 0),
                "needing_reinforcement": sum(1 for c in v_cards if c.lapses >= 1),
            },
            "kanji": {
                "introduced": len(k_cards),
                "recognized": sum(1 for c in k_cards if c.repetitions >= 1),
                "mastered": sum(1 for c in k_cards if c.repetitions >= 4 and c.interval_days >= 14 and c.lapses == 0),
                "due_for_review": sum(1 for c in k_cards if c.due_at <= now),
            },
            "grammar": {
                "introduced": len(g_cards),
                "practiced": sum(1 for c in g_cards if c.repetitions >= 1),
                "mastered": sum(1 for c in g_cards if c.repetitions >= 4 and c.interval_days >= 14 and c.lapses == 0),
                "due_for_review": sum(1 for c in g_cards if c.due_at <= now),
            },
            "listening": {
                "attempts": len(l_logs),
                "avg_accuracy_pct": (
                    round(sum(x.accuracy_pct for x in l_logs) / len(l_logs))
                    if l_logs
                    else None
                ),
            },
        },
        "trend_history": trend_history,
        "next_actions": next_actions[:2],
        "adaptive_summary": {
            "weak_count": len(adaptive["weak_concepts"]),
            "isolated_error_count": len(adaptive["isolated_errors"]),
            "confusion_pairs_unlocked": len(adaptive["confusion_pairs"]),
            "recommendations": adaptive["recommendations"],
        },
    }
