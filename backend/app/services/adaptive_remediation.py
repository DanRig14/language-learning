"""Adaptive Mistake Classification, Confusion Pair Engine & Targeted Remediation Builder.

Distinguishes isolated slips from recurring weaknesses, surfaces verified lookalike /
particle / grammar comparisons ONLY after the concepts have been introduced, and builds
structured remediation sequences:
  identify -> re-explain -> compare / worked example -> guided -> independent -> new context
"""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.intelligence import ConceptEvidence, ConceptProgress
from app.models.srs_mistakes import MistakeEntry
from app.services.concept_mastery import (
    derive_legacy_concept_map,
    record_concept_evidence,
)
from app.services.curriculum_graph import (
    CONFUSION_PAIRS,
    CONCEPT_REGISTRY,
    get_concept,
)


def is_recurring_weakness(
    *,
    total_attempts: int,
    correct_count: int,
    consecutive_errors: int,
    miss_count: int,
    ever_mastered: bool,
) -> tuple[bool, str]:
    """Separate an isolated typo/slip from a genuine recurring weakness."""
    if consecutive_errors >= 2:
        return True, f"{consecutive_errors} consecutive misses"
    if miss_count >= 2 and total_attempts >= 2 and (correct_count / max(1, total_attempts)) < 0.75:
        return True, f"Missed {miss_count}× with {round((correct_count / max(1, total_attempts)) * 100)}% accuracy"
    if ever_mastered and miss_count >= 1 and consecutive_errors >= 1:
        return True, "Lapsed after previous mastery"
    return False, "Isolated mistake — monitor on next review"


def get_adaptive_remediation_overview(db: Session, user_id: Any) -> dict[str, Any]:
    """Return recurring weaknesses, isolated errors, mistake breakdown & unlocked confusion pairs."""
    cmap = derive_legacy_concept_map(db, user_id)

    # Observable mistake classification counts from ConceptEvidence
    ev_errors = db.scalars(
        select(ConceptEvidence).where(
            ConceptEvidence.user_id == user_id,
            ConceptEvidence.is_correct.is_(False),
        )
    ).all()
    mistake_type_counts = Counter(e.mistake_type for e in ev_errors if e.mistake_type)
    confused_pairs_hits = Counter(
        tuple(sorted((e.concept_id, e.confused_with_concept_id)))
        for e in ev_errors
        if e.confused_with_concept_id
    )

    # Active MistakeEntry fallback counts so legacy learners get immediate insights
    legacy_mistakes = db.scalars(
        select(MistakeEntry).where(
            MistakeEntry.user_id == user_id,
            MistakeEntry.status.in_(["needs_review", "improving"]),
        )
    ).all()

    weak_concepts: list[dict[str, Any]] = []
    isolated_errors: list[dict[str, Any]] = []

    for cid, state in cmap.items():
        att = state["attempts"]
        cor = state["independent_correct"]
        consec = state["consecutive_errors"]
        if state["state"] == "needs_reinforcement" or consec >= 1:
            is_rec, why = is_recurring_weakness(
                total_attempts=att,
                correct_count=cor,
                consecutive_errors=consec,
                miss_count=max(consec, 2 if state["state"] == "needs_reinforcement" else 1),
                ever_mastered=state["ever_mastered"],
            )
            meta = get_concept(cid)
            entry = {
                "concept_id": cid,
                "name": meta["name"] if meta else cid,
                "category": meta["category"] if meta else cid.split(".")[0],
                "japanese": meta.get("japanese", "") if meta else "",
                "reading": meta.get("reading", "") if meta else "",
                "state": state["state"],
                "confidence_score": state["confidence_score"],
                "attempts": att,
                "reason": why,
                "recommended_route": _route_for_concept(cid),
            }
            if is_rec:
                weak_concepts.append(entry)
            else:
                isolated_errors.append(entry)

    # Also surface MistakeEntry items not already captured in weak_concepts
    seen_cids = {w["concept_id"] for w in weak_concepts} | {i["concept_id"] for i in isolated_errors}
    for m in sorted(legacy_mistakes, key=lambda x: x.miss_count, reverse=True):
        cid = f"lesson.{m.source_item_id}" if m.item_type == "path_lesson" else f"{m.item_type}.{m.source_item_id}"
        if cid in seen_cids:
            continue
        is_rec, why = is_recurring_weakness(
            total_attempts=max(m.miss_count + m.correct_streak, 1),
            correct_count=m.correct_streak,
            consecutive_errors=m.miss_count if m.correct_streak == 0 else 0,
            miss_count=m.miss_count,
            ever_mastered=False,
        )
        entry = {
            "concept_id": cid,
            "name": m.prompt[:72],
            "category": m.item_type,
            "japanese": m.japanese,
            "reading": m.reading,
            "state": "needs_reinforcement" if is_rec else "independent_practice",
            "confidence_score": 30.0 if is_rec else 60.0,
            "attempts": m.miss_count + m.correct_streak,
            "reason": why,
            "recommended_route": "/review?tab=mistakes",
        }
        if is_rec:
            weak_concepts.append(entry)
        else:
            isolated_errors.append(entry)

    # Surface Confusion Pairs ONLY when at least one concept has been introduced/practiced!
    taught_cids = {cid for cid, st in cmap.items() if st["state"] != "not_started"}
    unlocked_pairs = []
    for pair in CONFUSION_PAIRS:
        a, b = pair["concept_a"], pair["concept_b"]
        hits = confused_pairs_hits.get(tuple(sorted((a, b))), 0)
        is_taught = (a in taught_cids) or (b in taught_cids)
        is_active_weak = (
            cmap.get(a, {}).get("state") == "needs_reinforcement"
            or cmap.get(b, {}).get("state") == "needs_reinforcement"
            or hits > 0
        )
        if not is_taught and not hits:
            continue
        unlocked_pairs.append(
            {
                **pair,
                "confusion_hits": hits,
                "priority": 2 if is_active_weak else 1,
                "recommended": is_active_weak,
            }
        )
    unlocked_pairs.sort(key=lambda p: (-p["priority"], -p["confusion_hits"], p["label"]))

    # Evidence-backed natural recommendations (zero generic filler!)
    recs: list[str] = []
    if unlocked_pairs and unlocked_pairs[0]["recommended"]:
        p = unlocked_pairs[0]
        recs.append(f"You have struggled with {p['label']}. Try a short comparison exercise.")
    if any(w["category"] == "particles" for w in weak_concepts):
        recs.append("You understand basic sentence framing, but particle choices need targeted practice in fresh sentences.")
    if any(w["category"] == "vocabulary" for w in weak_concepts):
        recs.append("Some vocabulary words show missed recalls — practice bidirectional recall without hints.")
    if not recs and isolated_errors:
        recs.append(f"Only {len(isolated_errors)} isolated slip(s) recorded — continue normal spaced reviews without over-drilling.")

    return {
        "weak_concepts": weak_concepts[:20],
        "isolated_errors": isolated_errors[:12],
        "mistake_type_breakdown": dict(mistake_type_counts),
        "confusion_pairs": unlocked_pairs[:12],
        "recommendations": recs[:3],
    }


def _route_for_concept(concept_id: str) -> str:
    if concept_id.startswith("kana.hiragana"):
        return "/kana/hiragana"
    if concept_id.startswith("kana.katakana"):
        return "/kana/katakana"
    if concept_id.startswith("lesson."):
        return f"/path/lesson/{concept_id.split('.', 1)[1]}"
    if concept_id.startswith("vocab."):
        return "/vocab"
    if concept_id.startswith("kanji."):
        return "/kanji"
    if concept_id.startswith("grammar."):
        return "/grammar"
    return "/review"


def build_remediation_session(
    db: Session, user_id: Any, *, pair_id: str | None = None, concept_id: str | None = None
) -> dict[str, Any]:
    """Build a structured remediation sequence: explain -> compare -> guided -> independent -> context."""
    # Mode 1: Targeted Confusion Pair comparison exercise
    if pair_id:
        pair = next((p for p in CONFUSION_PAIRS if p["pair_id"] == pair_id), None)
        if pair is None:
            raise ValueError("Confusion pair not found")
        steps = [
            {
                "step_index": 0,
                "stage": "explain",
                "title": f"Compare: {pair['label']}",
                "body": pair["key_difference"],
                "mnemonic": pair["mnemonic_tip"],
                "examples_a": pair["examples_a"],
                "examples_b": pair["examples_b"],
                "concept_id": pair["concept_a"],
            },
            {
                "step_index": 1,
                "stage": "guided_practice",
                "title": "Guided Spot-Check",
                "prompt": f"Which one matches \"{pair['romaji_a']}\"?" if pair["category"] in ("hiragana", "katakana") else f"Which particle fits: {pair['key_difference'][:80]}…",
                "hint": pair["mnemonic_tip"],
                "options": [pair["char_a"], pair["char_b"]],
                "correct_answer": pair["char_a"],
                "concept_id": pair["concept_a"],
                "confused_with_concept_id": pair["concept_b"],
                "question_type": "comparison_guided",
                "used_hint_default": True,
            },
            {
                "step_index": 2,
                "stage": "independent_recall",
                "title": "Independent Check (No Hints)",
                "prompt": f"Without hints, select \"{pair['romaji_b']}\":" if pair["category"] in ("hiragana", "katakana") else f"Select the right option for: {pair['examples_b'][0]}",
                "hint": "",
                "options": [pair["char_b"], pair["char_a"]],
                "correct_answer": pair["char_b"],
                "concept_id": pair["concept_b"],
                "confused_with_concept_id": pair["concept_a"],
                "question_type": "comparison_independent",
                "used_hint_default": False,
            },
            {
                "step_index": 3,
                "stage": "new_context",
                "title": "Contextual Distinction",
                "prompt": f"Spot the sound/role in: {pair['examples_a'][0]}",
                "hint": "",
                "options": [pair["char_a"], pair["char_b"]],
                "correct_answer": pair["char_a"],
                "concept_id": pair["concept_a"],
                "confused_with_concept_id": pair["concept_b"],
                "question_type": "contextual_comparison",
                "used_hint_default": False,
            },
        ]
        return {
            "session_type": "confusion_pair",
            "title": f"Confusion Lab: {pair['label']}",
            "target_concepts": [pair["concept_a"], pair["concept_b"]],
            "steps": steps,
        }

    # Mode 2: Single weak concept remediation sequence
    target_id = concept_id
    if not target_id:
        overview = get_adaptive_remediation_overview(db, user_id)
        if overview["weak_concepts"]:
            target_id = overview["weak_concepts"][0]["concept_id"]
        elif overview["confusion_pairs"]:
            return build_remediation_session(
                db, user_id, pair_id=overview["confusion_pairs"][0]["pair_id"]
            )
        else:
            target_id = "kana.hiragana.a"

    meta = get_concept(target_id) or {
        "id": target_id,
        "name": target_id,
        "category": target_id.split(".")[0],
        "japanese": target_id,
        "reading": "",
        "meaning": "",
        "explanation": "Review this concept carefully, then recall it independently.",
        "examples": [],
    }
    expected = meta.get("reading") or meta.get("meaning") or meta.get("japanese") or target_id
    distractor_pool = [
        c.get("reading") or c.get("meaning") or c.get("japanese")
        for c in CONCEPT_REGISTRY.values()
        if c["category"] == meta["category"] and c["id"] != target_id
    ][:3]
    options = list(dict.fromkeys([expected, *[d for d in distractor_pool if d and d != expected]]))[:4]
    if len(options) < 2:
        options = [expected, "Not sure yet"]

    return {
        "session_type": "concept_remediation",
        "title": f"Targeted Practice: {meta['name']}",
        "target_concepts": [target_id],
        "steps": [
            {
                "step_index": 0,
                "stage": "explain",
                "title": meta["name"],
                "body": meta["explanation"],
                "mnemonic": meta.get("meaning", ""),
                "examples_a": [f"{e.get('jp','')} ({e.get('reading','')}) — {e.get('en','')}" for e in meta.get("examples", [])[:3]],
                "examples_b": [],
                "concept_id": target_id,
            },
            {
                "step_index": 1,
                "stage": "guided_practice",
                "title": "Guided Recall (Hint Available)",
                "prompt": f"Identify 「{meta.get('japanese', meta['name'])}」:",
                "hint": (meta.get("meaning") or meta.get("explanation", ""))[:100],
                "options": options,
                "correct_answer": expected,
                "concept_id": target_id,
                "question_type": "remediation_guided",
                "used_hint_default": True,
            },
            {
                "step_index": 2,
                "stage": "independent_recall",
                "title": "Independent Recall (No Hints)",
                "prompt": f"Without help, recall 「{meta.get('japanese', meta['name'])}」:",
                "hint": "",
                "options": list(reversed(options)),
                "correct_answer": expected,
                "concept_id": target_id,
                "question_type": "remediation_independent",
                "used_hint_default": False,
            },
        ],
    }


def submit_remediation_answer(
    db: Session,
    user_id: Any,
    *,
    concept_id: str,
    question_type: str,
    selected_answer: str,
    expected_answer: str,
    used_hint: bool,
    prompt: str = "",
    confused_with_concept_id: str | None = None,
) -> dict[str, Any]:
    """Grade one remediation answer and persist authoritative ConceptEvidence + ConceptProgress."""
    is_correct = selected_answer.strip().lower() == expected_answer.strip().lower()
    ev_type = (
        "recognition"
        if used_hint
        else ("contextual" if "context" in question_type else "recall")
    )
    cp = record_concept_evidence(
        db,
        user_id,
        concept_id=concept_id,
        evidence_type=ev_type,
        question_type=question_type,
        is_correct=is_correct,
        used_hint=used_hint,
        source_context="adaptive_remediation",
        prompt=prompt,
        selected_answer=selected_answer,
        expected_answer=expected_answer,
        confused_with_concept_id=confused_with_concept_id if not is_correct else None,
        now_utc=datetime.now(timezone.utc),
    )
    db.commit()
    return {
        "is_correct": is_correct,
        "expected_answer": expected_answer,
        "concept_id": concept_id,
        "updated_state": cp.state,
        "confidence_score": cp.confidence_score,
        "used_hint": used_hint,
    }
