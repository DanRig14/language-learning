"""Centralized 8-State Concept-Level Mastery Engine & Policy Configuration.

Strictly separates:
  - Completion  (lesson/activity finished)
  - Understanding (passed initial assessment)
  - Mastery     (consistent independent evidence across multiple formats + delayed recall)
  - Retention   (ongoing SM-2 recall over time)

Enforces all 8 canonical learning states:
  not_started | introduced | guided_practice | independent_practice |
  provisional_mastery | mastered | due_for_review | needs_reinforcement

Anti-false-mastery guarantees:
  - Hinted answers NEVER count as independent recall.
  - Repeating the exact same memorized prompt in immediate succession cannot grant mastery.
  - Lesson completion alone NEVER grants mastery.
  - Repeated misses after mastery transition to `needs_reinforcement` while preserving
    `ever_mastered=True` and `mastered_at`.
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timezone
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.arcade import ItemMastery
from app.models.engagement import LearningPathProgress
from app.models.intelligence import ConceptEvidence, ConceptProgress
from app.models.kana import KanaCharacter, KanaSrsCard
from app.models.srs_mistakes import GrammarSrsCard, MistakeEntry
from app.models.vocab_kanji import KanjiSrsCard, VocabSrsCard
from app.services.curriculum_graph import (
    CONCEPT_REGISTRY,
    get_concept,
    kana_concept_id,
)

ConceptState = Literal[
    "not_started",
    "introduced",
    "guided_practice",
    "independent_practice",
    "provisional_mastery",
    "mastered",
    "due_for_review",
    "needs_reinforcement",
]

STATE_LABELS: dict[str, str] = {
    "not_started": "Not Started",
    "introduced": "Introduced",
    "guided_practice": "Guided Practice",
    "independent_practice": "Independent Practice",
    "provisional_mastery": "Provisional Mastery",
    "mastered": "Mastered",
    "due_for_review": "Due for Review",
    "needs_reinforcement": "Needs Reinforcement",
}

EVIDENCE_TYPES: tuple[str, ...] = (
    "recognition",
    "recall",
    "reverse_recall",
    "reading",
    "listening",
    "contextual",
    "sentence_construction",
    "application",
    "delayed_review",
    "assessment",
)

MISTAKE_TYPES: tuple[str, ...] = (
    "character_recognition",
    "pronunciation",
    "vocab_meaning",
    "reading",
    "grammar",
    "particle",
    "conjugation",
    "sentence_order",
    "contextual_interpretation",
    "listening",
    "writing",
)

# Centralized category-specific mastery policies (never hardcoded in routers or UI!)
MASTERY_POLICIES: dict[str, dict[str, Any]] = {
    "hiragana": {
        "min_independent_attempts": 4,
        "min_accuracy": 0.85,
        "min_formats": 2,
        "min_distinct_days": 2,
        "required_evidence": ["recognition", "recall"],
    },
    "katakana": {
        "min_independent_attempts": 4,
        "min_accuracy": 0.85,
        "min_formats": 2,
        "min_distinct_days": 2,
        "required_evidence": ["recognition", "recall"],
    },
    "extended_kana": {
        "min_independent_attempts": 3,
        "min_accuracy": 0.85,
        "min_formats": 2,
        "min_distinct_days": 2,
        "required_evidence": ["recognition"],
    },
    "vocabulary": {
        "min_independent_attempts": 4,
        "min_accuracy": 0.80,
        "min_formats": 2,
        "min_distinct_days": 2,
        "required_evidence": ["recognition", "recall"],
    },
    "kanji": {
        "min_independent_attempts": 4,
        "min_accuracy": 0.80,
        "min_formats": 2,
        "min_distinct_days": 2,
        "required_evidence": ["recognition", "reading"],
    },
    "grammar": {
        "min_independent_attempts": 4,
        "min_accuracy": 0.80,
        "min_formats": 2,
        "min_distinct_days": 2,
        "required_evidence": ["application"],
    },
    "particles": {
        "min_independent_attempts": 4,
        "min_accuracy": 0.80,
        "min_formats": 2,
        "min_distinct_days": 2,
        "required_evidence": ["application"],
    },
    "verb_conjugation": {
        "min_independent_attempts": 4,
        "min_accuracy": 0.80,
        "min_formats": 2,
        "min_distinct_days": 2,
        "required_evidence": ["application"],
    },
    "adjective_conjugation": {
        "min_independent_attempts": 4,
        "min_accuracy": 0.80,
        "min_formats": 2,
        "min_distinct_days": 2,
        "required_evidence": ["application"],
    },
    "sentence_patterns": {
        "min_independent_attempts": 3,
        "min_accuracy": 0.80,
        "min_formats": 2,
        "min_distinct_days": 2,
        "required_evidence": ["sentence_construction"],
    },
    "reading_comprehension": {
        "min_independent_attempts": 3,
        "min_accuracy": 0.75,
        "min_formats": 1,
        "min_distinct_days": 2,
        "required_evidence": ["reading"],
    },
    "contextual_usage": {
        "min_independent_attempts": 3,
        "min_accuracy": 0.80,
        "min_formats": 2,
        "min_distinct_days": 2,
        "required_evidence": ["contextual"],
    },
    "default": {
        "min_independent_attempts": 3,
        "min_accuracy": 0.80,
        "min_formats": 2,
        "min_distinct_days": 2,
        "required_evidence": ["recognition"],
    },
}


def get_policy(category: str) -> dict[str, Any]:
    return MASTERY_POLICIES.get(category, MASTERY_POLICIES["default"])


def classify_observable_mistake(
    *,
    category: str,
    question_type: str,
    evidence_type: str,
) -> str:
    """Classify an incorrect response purely from observable answer context."""
    qt = (question_type or "").lower()
    et = (evidence_type or "").lower()
    cat = (category or "").lower()

    if qt in ("listening", "audio_recognition") or et == "listening":
        return "listening"
    if qt in ("writing", "handwriting", "stroke_order"):
        return "writing"
    if qt in ("sentence_order", "order_tiles"):
        return "sentence_order"
    if qt in ("typed_recall", "pronunciation") and cat in ("hiragana", "katakana", "extended_kana"):
        return "pronunciation"
    if cat in ("hiragana", "katakana", "extended_kana"):
        return "character_recognition"
    if qt in ("particle_selection",) or cat == "particles":
        return "particle"
    if cat in ("verb_conjugation", "adjective_conjugation"):
        return "conjugation"
    if qt in ("reading_comprehension",) or cat == "reading_comprehension" or et == "contextual":
        return "contextual_interpretation"
    if et == "reading" or cat == "kanji":
        return "reading"
    if cat == "vocabulary":
        return "vocab_meaning"
    return "grammar"


def _compute_concept_state(
    row: ConceptProgress,
    *,
    is_due_in_srs: bool = False,
    now: datetime,
) -> tuple[ConceptState, float, str]:
    """Derive canonical 8-state mastery & confidence score strictly from evidence."""
    policy = get_policy(row.category)
    ind_att = int(row.independent_attempts or 0)
    ind_cor = int(row.independent_correct or 0)
    ind_acc = (ind_cor / ind_att) if ind_att > 0 else 0.0
    formats_n = len(set(row.formats_passed or []))
    days_n = int(row.distinct_correct_days or 0)
    consec_err = int(row.consecutive_errors or 0)

    # Confidence blends independent accuracy (60%), format breadth (20%), cross-day consistency (20%)
    acc_part = ind_acc * 60.0 if ind_att > 0 else (20.0 if row.attempts > 0 else 0.0)
    fmt_part = min(1.0, formats_n / max(1, policy["min_formats"])) * 20.0
    day_part = min(1.0, days_n / max(1, policy["min_distinct_days"])) * 20.0
    confidence = round(max(0.0, min(100.0, acc_part + fmt_part + day_part)), 1)

    if row.attempts == 0 and row.state == "introduced":
        return "introduced", 5.0, ""
    if row.attempts == 0:
        return "not_started", 0.0, ""

    # Decay & Reinforcement: repeated errors OR active lapse AFTER prior mastery
    if consec_err >= 2 or (row.ever_mastered and consec_err >= 1 and ind_att >= 2):
        reason = (
            f"Missed {consec_err} time(s) recently"
            + (" after earlier mastery" if row.ever_mastered else "")
            + " — targeted practice recommended."
        )
        return "needs_reinforcement", max(10.0, confidence - 15.0), reason

    if row.ever_mastered and is_due_in_srs:
        return "due_for_review", confidence, "Scheduled SM-2 review is ready to lock in long-term retention."

    # Check full mastery policy (strict — hinted answers & single-format reps NEVER qualify!)
    meets_attempts = ind_att >= policy["min_independent_attempts"]
    meets_acc = ind_acc >= policy["min_accuracy"]
    meets_formats = formats_n >= policy["min_formats"]
    meets_days = days_n >= policy["min_distinct_days"]

    if meets_attempts and meets_acc and meets_formats and meets_days and consec_err == 0:
        if is_due_in_srs:
            return "due_for_review", confidence, "Due for spaced retention review."
        return "mastered", confidence, ""

    if ind_att >= max(2, policy["min_independent_attempts"] - 1) and meets_acc and (meets_formats or formats_n >= 1):
        return "provisional_mastery", confidence, ""

    if ind_att >= 1:
        return "independent_practice", confidence, ""

    if row.hinted_attempts > 0 or row.attempts > 0:
        return "guided_practice", confidence, ""

    return "introduced", confidence, ""


def record_concept_evidence(
    db: Session,
    user_id: Any,
    *,
    concept_id: str,
    category: str | None = None,
    evidence_type: str = "recognition",
    question_type: str = "multiple_choice",
    is_correct: bool,
    used_hint: bool = False,
    difficulty: str = "medium",
    source_context: str = "lesson",
    prompt: str = "",
    selected_answer: str = "",
    expected_answer: str = "",
    confused_with_concept_id: str | None = None,
    is_due_in_srs: bool = False,
    now_utc: datetime | None = None,
) -> ConceptProgress:
    """Authoritatively record an observable evidence event and recompute ConceptProgress."""
    now = now_utc or datetime.now(timezone.utc)
    meta = get_concept(concept_id)
    safe_cat = category or (meta["category"] if meta else (concept_id.split(".")[0] if "." in concept_id else "grammar"))
    safe_ev = evidence_type if evidence_type in EVIDENCE_TYPES else "recognition"
    prompt_hash = hashlib.sha1(prompt.strip().encode("utf-8")).hexdigest()[:16] if prompt.strip() else ""

    mistake_type = (
        ""
        if is_correct
        else classify_observable_mistake(
            category=safe_cat,
            question_type=question_type,
            evidence_type=safe_ev,
        )
    )

    # Append-only evidence log
    db.add(
        ConceptEvidence(
            user_id=user_id,
            concept_id=concept_id,
            evidence_type=safe_ev,
            question_type=question_type[:40],
            is_correct=is_correct,
            used_hint=bool(used_hint),
            difficulty=difficulty[:16],
            source_context=source_context[:64],
            prompt_hash=prompt_hash,
            mistake_type=mistake_type,
            selected_answer=selected_answer[:240],
            expected_answer=expected_answer[:240],
            confused_with_concept_id=confused_with_concept_id,
            created_at=now,
        )
    )

    row = db.scalar(
        select(ConceptProgress).where(
            ConceptProgress.user_id == user_id,
            ConceptProgress.concept_id == concept_id,
        )
    )
    if row is None:
        row = ConceptProgress(
            user_id=user_id,
            concept_id=concept_id,
            category=safe_cat,
            state="not_started",
            attempts=0,
            correct=0,
            independent_attempts=0,
            independent_correct=0,
            hinted_attempts=0,
            formats_passed=[],
            evidence_types_passed=[],
            recent_prompt_hashes=[],
            distinct_correct_days=0,
            consecutive_errors=0,
            confidence_score=0.0,
            ever_mastered=False,
            reinforcement_reason="",
            last_practiced_at=now,
        )
        db.add(row)
        db.flush()

    # Check anti-memorization guard: repeating exact same prompt immediately doesn't count as new independent evidence
    recent_hashes = list(row.recent_prompt_hashes or [])
    is_immediate_repeat = bool(prompt_hash) and len(recent_hashes) > 0 and recent_hashes[-1] == prompt_hash

    row.attempts += 1
    row.last_practiced_at = now
    if is_correct:
        row.correct += 1

    if used_hint:
        row.hinted_attempts += 1
    else:
        # Independent evidence ONLY counts when unhinted AND not an immediate identical-prompt replay
        if not is_immediate_repeat:
            row.independent_attempts += 1
            if is_correct:
                row.independent_correct += 1
                formats = list(row.formats_passed or [])
                if question_type not in formats:
                    formats.append(question_type)
                    row.formats_passed = formats
                evs = list(row.evidence_types_passed or [])
                if safe_ev not in evs:
                    evs.append(safe_ev)
                    row.evidence_types_passed = evs
                today = now.date()
                if row.last_correct_date != today:
                    row.distinct_correct_days += 1
                    row.last_correct_date = today

    if is_correct:
        if not used_hint:
            row.consecutive_errors = 0
    else:
        row.consecutive_errors += 1

    if prompt_hash:
        recent_hashes.append(prompt_hash)
        row.recent_prompt_hashes = recent_hashes[-8:]

    new_state, confidence, reason = _compute_concept_state(
        row, is_due_in_srs=is_due_in_srs, now=now
    )
    row.state = new_state
    row.confidence_score = confidence
    row.reinforcement_reason = reason
    if new_state == "mastered":
        row.ever_mastered = True
        if row.mastered_at is None:
            row.mastered_at = now

    return row


def mark_concept_introduced(
    db: Session, user_id: Any, concept_id: str, category: str | None = None
) -> ConceptProgress:
    """Record exposure/teaching without granting practice or mastery credit."""
    row = db.scalar(
        select(ConceptProgress).where(
            ConceptProgress.user_id == user_id,
            ConceptProgress.concept_id == concept_id,
        )
    )
    if row is None:
        meta = get_concept(concept_id)
        row = ConceptProgress(
            user_id=user_id,
            concept_id=concept_id,
            category=category or (meta["category"] if meta else "grammar"),
            state="introduced",
            attempts=0,
            correct=0,
            independent_attempts=0,
            independent_correct=0,
            hinted_attempts=0,
            formats_passed=[],
            evidence_types_passed=[],
            recent_prompt_hashes=[],
            distinct_correct_days=0,
            consecutive_errors=0,
            confidence_score=5.0,
            ever_mastered=False,
            reinforcement_reason="",
        )
        db.add(row)
        db.flush()
    return row


def derive_legacy_concept_map(db: Session, user_id: Any) -> dict[str, dict[str, Any]]:
    """Build an honest read-through concept state map merging ConceptProgress + existing SRS/Mastery tables.

    Ensures existing learners immediately see accurate mastery across all previously studied
    kana, vocabulary, kanji, grammar, and lessons WITHOUT migrating away or resetting legacy tables.
    """
    now = datetime.now(timezone.utc)
    result: dict[str, dict[str, Any]] = {}

    # 1. Existing KanaSrsCard + ItemMastery
    kana_by_id = {k.id: k for k in db.scalars(select(KanaCharacter)).all()}
    kana_cards = db.scalars(
        select(KanaSrsCard).where(KanaSrsCard.user_id == user_id)
    ).all()
    kana_card_by_cid: dict[str, KanaSrsCard] = {}
    for kc in kana_cards:
        ch = kana_by_id.get(kc.kana_id)
        if not ch:
            continue
        cid = kana_concept_id(ch.script, ch.character)
        kana_card_by_cid[cid] = kc

    # 2. Existing ItemMastery rows
    im_rows = db.scalars(
        select(ItemMastery).where(ItemMastery.user_id == user_id)
    ).all()
    im_by_cid: dict[str, list[ItemMastery]] = {}
    for r in im_rows:
        if r.item_type == "kana" and ":" in r.item_id:
            script, ch = r.item_id.split(":", 1)
            cid = kana_concept_id(script, ch)
        elif r.item_type == "path_lesson":
            cid = f"lesson.{r.item_id}"
        else:
            cid = f"{r.item_type}.{r.item_id}"
        im_by_cid.setdefault(cid, []).append(r)

    # 3. Existing LearningPathProgress (completion != mastery!)
    completed_slugs = set(
        db.scalars(
            select(LearningPathProgress.lesson_slug).where(
                LearningPathProgress.user_id == user_id
            )
        ).all()
    )

    # 4. Active MistakeEntry counts
    mistake_counts: dict[str, int] = {}
    for m in db.scalars(
        select(MistakeEntry).where(
            MistakeEntry.user_id == user_id,
            MistakeEntry.status.in_(["needs_review", "improving"]),
        )
    ).all():
        if m.item_type == "path_lesson":
            cid = f"lesson.{m.source_item_id}"
        elif m.item_type == "kana" and m.source_item_id.isdigit():
            kn = kana_by_id.get(int(m.source_item_id))
            cid = kana_concept_id(kn.script, kn.character) if kn else f"kana.{m.source_item_id}"
        else:
            cid = f"{m.item_type}.{m.source_item_id}"
        mistake_counts[cid] = mistake_counts.get(cid, 0) + max(1, m.miss_count)

    # 5. Authoritative ConceptProgress rows (override derived defaults when present)
    cp_rows = {
        cp.concept_id: cp
        for cp in db.scalars(
            select(ConceptProgress).where(ConceptProgress.user_id == user_id)
        ).all()
    }

    # Merge every registry concept
    for cid, meta in CONCEPT_REGISTRY.items():
        cp = cp_rows.get(cid)
        kc = kana_card_by_cid.get(cid)
        is_due = bool(kc and kc.due_at <= now)
        if cp is not None:
            st = cp.state
            if st == "mastered" and is_due:
                st = "due_for_review"
            result[cid] = {
                "concept_id": cid,
                "state": st,
                "state_label": STATE_LABELS.get(st, st),
                "confidence_score": cp.confidence_score,
                "attempts": cp.attempts,
                "independent_attempts": cp.independent_attempts,
                "independent_correct": cp.independent_correct,
                "hinted_attempts": cp.hinted_attempts,
                "formats_passed": list(cp.formats_passed or []),
                "distinct_correct_days": cp.distinct_correct_days,
                "ever_mastered": cp.ever_mastered,
                "consecutive_errors": cp.consecutive_errors,
                "reinforcement_reason": cp.reinforcement_reason,
                "due_for_review": is_due,
                "source": "concept_progress",
            }
            continue

        # Fallback: derive honestly from existing ItemMastery + SRS + completion + mistakes
        ims = im_by_cid.get(cid, [])
        tot_att = sum(x.attempts for x in ims)
        tot_cor = sum(x.correct for x in ims)
        max_days = max((x.distinct_correct_days for x in ims), default=0)
        distinct_skills = len({x.skill for x in ims if x.correct > 0})
        miss_n = mistake_counts.get(cid, 0)
        lesson_done = cid.startswith("lesson.") and cid.split(".", 1)[1] in completed_slugs

        if tot_att == 0 and not kc and not lesson_done:
            st = "not_started"
            conf = 0.0
            reason = ""
        elif miss_n >= 2 or (kc and kc.lapses >= 2):
            st = "needs_reinforcement"
            conf = 35.0
            reason = f"Missed {max(miss_n, kc.lapses if kc else 0)}× — review recommended."
        elif (
            tot_att >= 4
            and (tot_cor / tot_att) >= 0.85
            and max_days >= 2
            and distinct_skills >= 2
            and miss_n == 0
        ) or (kc and kc.repetitions >= 4 and kc.interval_days >= 14 and kc.lapses == 0):
            if is_due:
                st = "due_for_review"
                reason = "SM-2 review due now."
            else:
                st = "mastered"
                reason = ""
            conf = round((tot_cor / tot_att) * 100, 1) if tot_att > 0 else 88.0
        elif (tot_att >= 2 and (tot_cor / tot_att) >= 0.80) or (kc and kc.repetitions >= 2):
            st = "provisional_mastery"
            conf = round((tot_cor / tot_att) * 100, 1) if tot_att > 0 else 72.0
            reason = ""
        elif tot_att >= 1 or (kc and kc.repetitions >= 1):
            st = "independent_practice"
            conf = round((tot_cor / tot_att) * 100, 1) if tot_att > 0 else 45.0
            reason = ""
        elif lesson_done:
            # Completing a lesson alone NEVER marks it mastered!
            st = "guided_practice"
            conf = 40.0
            reason = "Completed lesson — independent recall & delayed review build mastery."
        else:
            st = "introduced"
            conf = 10.0
            reason = ""

        result[cid] = {
            "concept_id": cid,
            "state": st,
            "state_label": STATE_LABELS.get(st, st),
            "confidence_score": conf,
            "attempts": tot_att,
            "independent_attempts": tot_att,
            "independent_correct": tot_cor,
            "hinted_attempts": 0,
            "formats_passed": sorted({x.skill for x in ims if x.correct > 0}),
            "distinct_correct_days": max_days,
            "ever_mastered": st in ("mastered", "due_for_review"),
            "consecutive_errors": 0,
            "reinforcement_reason": reason,
            "due_for_review": is_due,
            "source": "legacy_derived",
        }

    # Include extra dynamic ConceptProgress entries (vocab.*, kanji.*, grammar.*, reading.*)
    for cid, cp in cp_rows.items():
        if cid in result:
            continue
        result[cid] = {
            "concept_id": cid,
            "state": cp.state,
            "state_label": STATE_LABELS.get(cp.state, cp.state),
            "confidence_score": cp.confidence_score,
            "attempts": cp.attempts,
            "independent_attempts": cp.independent_attempts,
            "independent_correct": cp.independent_correct,
            "hinted_attempts": cp.hinted_attempts,
            "formats_passed": list(cp.formats_passed or []),
            "distinct_correct_days": cp.distinct_correct_days,
            "ever_mastered": cp.ever_mastered,
            "consecutive_errors": cp.consecutive_errors,
            "reinforcement_reason": cp.reinforcement_reason,
            "due_for_review": False,
            "source": "concept_progress",
        }

    return result
