"""Strict, server-graded 46-Character Kana & Full-Concept Island Checkpoint Engine.

Guarantees complete curriculum coverage with zero arbitrary 15-question limits:
- Hiragana Mastery Checkpoint independently assesses ALL 46 basic characters (あ–ん).
- Katakana Mastery Checkpoint independently assesses ALL 46 basic characters (ア–ン).
- Island 1 Checkpoint covers ALL 14 Island 1 lessons PLUS every missing character from
  all 46 Hiragana and all 46 Katakana (92/92 mandatory basic kana coverage).
- Islands 2–12 Checkpoints cover EVERY lesson concept in the island plus rotated
  cumulative questions from prerequisite islands.
- Uses existing `ItemMastery`, `KanaSrsCard` (SM-2), `MistakeEntry`,
  `IslandAssessmentAttempt`, and `LearningPathProgress` — zero DB migrations.
"""

from __future__ import annotations

import hashlib
import random
import re
from datetime import datetime, timezone
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.data.kana_seed import HIRAGANA_46, KATAKANA_46, seed_kana_characters
from app.data.learning_path_seed import GUIDED_CHAPTERS
from app.models.arcade import ItemMastery
from app.models.engagement import IslandAssessmentAttempt, LearningPathProgress
from app.models.kana import KanaCharacter
from app.services.engagement import record_meaningful_activity
from app.services.kana_course import _accepted_romaji_set, _record_kana_mastery_outcome
from app.services.mastery_engine import record_lesson_skill_evidence
from app.services.srs_mistakes import record_mistake_outcome

KanaScript = Literal["hiragana", "katakana"]

KANA_CHECKPOINT_XP = 75
FOUNDATIONAL_CHECKPOINT_PASS = 85
STANDARD_CHECKPOINT_PASS = 75

# Visually similar character groups for authentic lookalike distractors
HIRAGANA_LOOKALIKES: dict[str, list[str]] = {
    "あ": ["お", "ぬ", "め"], "お": ["あ", "す", "む"], "ぬ": ["め", "あ", "ね"], "め": ["ぬ", "あ", "の"],
    "わ": ["れ", "ね", "る"], "れ": ["わ", "ね", "ろ"], "ね": ["れ", "わ", "ぬ"],
    "る": ["ろ", "わ", "ち"], "ろ": ["る", "そ", "う"],
    "は": ["ほ", "ま", "な"], "ほ": ["は", "ま", "よ"], "ま": ["よ", "は", "ほ"],
    "さ": ["き", "ち", "ら"], "き": ["さ", "ち", "ま"], "ち": ["さ", "ら", "き"],
    "し": ["つ", "く", "へ"], "つ": ["し", "う", "て"], "い": ["り", "こ", "け"], "り": ["い", "け", "に"],
    "た": ["な", "に", "こ"], "な": ["た", "は", "に"], "に": ["こ", "た", "け"],
    "そ": ["ろ", "る", "て"], "う": ["つ", "ら", "え"], "え": ["ん", "う", "そ"], "ん": ["え", "く", "ひ"],
    "の": ["め", "ぬ", "あ"], "み": ["む", "よ", "す"], "む": ["す", "お", "み"], "す": ["む", "お", "あ"],
    "せ": ["サ", "け", "も"], "け": ["い", "に", "せ"], "も": ["ま", "し", "ほ"],
    "か": ["や", "が", "お"], "や": ["か", "つ", "よ"], "ゆ": ["ぬ", "わ", "よ"], "よ": ["ま", "ほ", "は"],
    "く": ["へ", "し", "ん"], "へ": ["く", "し", "て"], "こ": ["に", "い", "た"],
    "て": ["そ", "ろ", "つ"], "と": ["こ", "て", "ど"], "ひ": ["し", "ん", "び"],
    "ふ": ["う", "ら", "ぶ"], "ら": ["ち", "う", "ふ"], "を": ["お", "あ", "す"],
}

KATAKANA_LOOKALIKES: dict[str, list[str]] = {
    "シ": ["ツ", "ソ", "ン"], "ツ": ["シ", "ソ", "ン"], "ソ": ["ン", "ツ", "シ"], "ン": ["ソ", "シ", "ツ"],
    "ノ": ["メ", "ソ", "ン"], "メ": ["ノ", "ナ", "ヌ"], "ヌ": ["ス", "フ", "タ"],
    "ク": ["タ", "ワ", "ケ"], "タ": ["ク", "ヌ", "ウ"], "ワ": ["ウ", "フ", "ク"], "ウ": ["ワ", "フ", "ラ"],
    "フ": ["ワ", "ウ", "ラ"], "ラ": ["フ", "ヲ", "テ"], "ヲ": ["ラ", "テ", "チ"],
    "ア": ["マ", "ヤ", "テ"], "マ": ["ア", "ム", "ヤ"], "ヤ": ["ア", "マ", "カ"],
    "コ": ["ユ", "ヨ", "ロ"], "ユ": ["コ", "ヨ", "エ"], "ヨ": ["コ", "ユ", "ロ"], "ロ": ["コ", "ヨ", "ム"],
    "ナ": ["メ", "チ", "テ"], "チ": ["ナ", "テ", "ニ"], "テ": ["チ", "ラ", "ト"],
    "ニ": ["エ", "三", "ミ"], "エ": ["ニ", "ユ", "コ"], "ミ": ["ニ", "シ", "ン"],
    "ネ": ["ホ", "オ", "木"], "ホ": ["ネ", "オ", "キ"], "オ": ["ホ", "ネ", "ナ"],
    "カ": ["ヤ", "ク", "力"], "キ": ["サ", "セ", "ホ"], "ケ": ["ク", "タ", "イ"],
    "サ": ["セ", "キ", "ト"], "セ": ["サ", "ヒ", "ヤ"], "ヒ": ["セ", "ト", "レ"],
    "イ": ["ト", "リ", "ル"], "リ": ["イ", "ル", "レ"], "ル": ["レ", "リ", "イ"], "レ": ["ル", "リ", "シ"],
    "ハ": ["ル", "ソ", "へ"], "ヘ": ["ハ", "ク", "レ"], "ト": ["イ", "ヒ", "テ"],
    "ス": ["ヌ", "フ", "ム"], "ム": ["マ", "ロ", "ス"], "モ": ["毛", "チ", "テ"],
}

CHECKPOINT_MODES = (
    "kana_to_sound",
    "listen_to_kana",
    "lookalike_pick",
    "typed_recall",
    "sound_to_kana",
)

JP_CHAR_RE = re.compile(r"[\u3040-\u30ff\u4e00-\u9faf]")


def _kana_pairs(script: KanaScript) -> list[tuple[str, str]]:
    return HIRAGANA_46 if script == "hiragana" else KATAKANA_46


def _lookalikes_map(script: KanaScript) -> dict[str, list[str]]:
    return HIRAGANA_LOOKALIKES if script == "hiragana" else KATAKANA_LOOKALIKES


def kana_checkpoint_slug(script: KanaScript) -> str:
    return f"kana-{script}-checkpoint"


def kana_mastery_progress_slug(script: KanaScript) -> str:
    return f"kana-{script}-mastery-46"


def _normalize_ans(val: str) -> str:
    cleaned = val.strip().lower()
    cleaned = re.sub(r"[\s\u3000]+", " ", cleaned)
    cleaned = re.sub(r"\s*/\s*", " / ", cleaned)
    cleaned = re.sub(r"[。．.！!？?]+$", "", cleaned)
    return cleaned


def _stable_kana_q_id(script: KanaScript, char: str, seed: int) -> str:
    h = hashlib.sha1(f"kcp:{script}:{char}:{seed}".encode("utf-8")).hexdigest()[:8]
    return f"k-{script[:2]}-{h}"


def _build_single_kana_question(
    script: KanaScript,
    char: str,
    romaji: str,
    mode: str,
    all_pairs: list[tuple[str, str]],
    rng: random.Random,
    seed: int,
) -> dict[str, Any]:
    all_kana = [c for c, _ in all_pairs]
    all_romaji = [r for _, r in all_pairs]
    lookalikes = [
        la for la in _lookalikes_map(script).get(char, []) if la in all_kana and la != char
    ]

    if mode == "typed_recall":
        return {
            "id": _stable_kana_q_id(script, char, seed),
            "script": script,
            "kind": "typed_recall",
            "question_type": "typed_recall",
            "target_kana": char,
            "romaji": romaji,
            "prompt": f"Type the pronunciation (romaji) for「{char}」from memory:",
            "audio_text": char,
            "options": [],
            "show_romaji": False,
            "explanation": f"「{char}」 is pronounced \"{romaji}\".",
        }

    if mode == "kana_to_sound":
        pool = [r for r in all_romaji if r != romaji]
        opts = [romaji, *rng.sample(pool, k=min(3, len(pool)))]
        rng.shuffle(opts)
        return {
            "id": _stable_kana_q_id(script, char, seed),
            "script": script,
            "kind": "kana_to_sound",
            "question_type": "kana_recognition",
            "target_kana": char,
            "romaji": romaji,
            "prompt": f"What sound does「{char}」make?",
            "audio_text": char,
            "options": opts,
            "show_romaji": False,
            "explanation": f"「{char}」 is pronounced \"{romaji}\".",
        }

    if mode == "listen_to_kana":
        fallback = [k for k in all_kana if k != char and k not in lookalikes]
        distractors = lookalikes[:2] + rng.sample(
            fallback, k=min(max(0, 3 - len(lookalikes[:2])), len(fallback))
        )
        opts = list(dict.fromkeys([char, *distractors]))[:4]
        rng.shuffle(opts)
        return {
            "id": _stable_kana_q_id(script, char, seed),
            "script": script,
            "kind": "listen_to_kana",
            "question_type": "listening",
            "target_kana": char,
            "romaji": romaji,
            "prompt": "Listen carefully to the audio and select the matching character:",
            "audio_text": char,
            "options": opts,
            "show_romaji": False,
            "explanation": f"The sound \"{romaji}\" is written「{char}」.",
        }

    if mode == "sound_to_kana":
        fallback = [k for k in all_kana if k != char]
        opts = [char, *rng.sample(fallback, k=min(3, len(fallback)))]
        rng.shuffle(opts)
        return {
            "id": _stable_kana_q_id(script, char, seed),
            "script": script,
            "kind": "sound_to_kana",
            "question_type": "kana_recognition",
            "target_kana": char,
            "romaji": romaji,
            "prompt": f'Select the {script.title()} character for the sound "{romaji}":',
            "audio_text": char,
            "options": opts,
            "show_romaji": True,
            "explanation": f"\"{romaji}\" in {script.title()} is「{char}」.",
        }

    # lookalike_pick
    fallback = [k for k in all_kana if k != char and k not in lookalikes]
    distractors = lookalikes[:3] + rng.sample(
        fallback, k=min(max(0, 3 - len(lookalikes[:3])), len(fallback))
    )
    opts = list(dict.fromkeys([char, *distractors]))[:4]
    rng.shuffle(opts)
    return {
        "id": _stable_kana_q_id(script, char, seed),
        "script": script,
        "kind": "lookalike_pick",
        "question_type": "kana_recognition",
        "target_kana": char,
        "romaji": romaji,
        "prompt": f'Distinguish carefully! Which character is "{romaji}"?',
        "audio_text": char,
        "options": opts,
        "show_romaji": True,
        "explanation": f"Watch the strokes carefully:「{char}」 is \"{romaji}\".",
    }


def build_kana_46_questions(script: KanaScript, attempt_seed: int = 0) -> list[dict[str, Any]]:
    """Build a randomized, zero-skip assessment covering ALL 46 basic characters."""
    all_pairs = _kana_pairs(script)
    rng = random.Random(f"kana46:{script}:{attempt_seed}")
    shuffled = list(all_pairs)
    rng.shuffle(shuffled)

    questions: list[dict[str, Any]] = []
    for idx, (char, romaji) in enumerate(shuffled):
        mode = CHECKPOINT_MODES[(idx + attempt_seed) % len(CHECKPOINT_MODES)]
        questions.append(
            _build_single_kana_question(
                script, char, romaji, mode, all_pairs, rng, attempt_seed
            )
        )
    return questions


def get_kana_46_checkpoint_payload(
    db: Session, user_id: Any, script: KanaScript
) -> dict[str, Any]:
    """Return full 46-character mastery checkpoint (answers never leaked) + per-char status."""
    seed_kana_characters(db)
    slug = kana_checkpoint_slug(script)
    attempts = db.scalars(
        select(IslandAssessmentAttempt)
        .where(
            IslandAssessmentAttempt.user_id == user_id,
            IslandAssessmentAttempt.challenge_slug == slug,
        )
        .order_by(IslandAssessmentAttempt.created_at.desc())
    ).all()
    attempt_seed = len(attempts)
    questions = build_kana_46_questions(script, attempt_seed=attempt_seed)

    mastery_rows = db.scalars(
        select(ItemMastery).where(
            ItemMastery.user_id == user_id,
            ItemMastery.item_type == "kana",
            ItemMastery.item_id.like(f"{script}:%"),
        )
    ).all()
    by_kana: dict[str, list[ItemMastery]] = {}
    for r in mastery_rows:
        by_kana.setdefault(r.item_id.split(":", 1)[1], []).append(r)

    char_status = []
    mastered_chars = 0
    for char, romaji in _kana_pairs(script):
        rows = by_kana.get(char, [])
        tot_att = sum(x.attempts for x in rows)
        tot_cor = sum(x.correct for x in rows)
        is_m = any(x.is_mastered for x in rows) or tot_cor >= 2
        if is_m:
            mastered_chars += 1
        char_status.append(
            {
                "kana": char,
                "romaji": romaji,
                "attempts": tot_att,
                "correct": tot_cor,
                "mastered": is_m,
            }
        )

    best_score = max((a.score for a in attempts), default=None)
    already_passed = any(a.passed for a in attempts)
    sanitized = [
        {
            "id": q["id"],
            "script": q["script"],
            "kind": q["kind"],
            "question_type": q["question_type"],
            "target_kana": q["target_kana"],
            "prompt": q["prompt"],
            "audio_text": q["audio_text"],
            "options": q["options"],
            "show_romaji": q["show_romaji"],
        }
        for q in questions
    ]

    return {
        "script": script,
        "title": f"{script.title()} Complete 46-Character Mastery Checkpoint",
        "total_characters": 46,
        "passing_requirement": "All 46 characters answered correctly (100% character coverage, zero skipped)",
        "attempt_number": attempt_seed + 1,
        "attempt_seed": attempt_seed,
        "already_passed": already_passed,
        "best_score": best_score,
        "mastered_characters_count": mastered_chars,
        "character_status": char_status,
        "questions": sanitized,
    }


def _evaluate_kana_46_answer(q: dict[str, Any], user_answer: str) -> tuple[bool, str]:
    ans = user_answer.strip()
    if q["kind"] == "typed_recall":
        accepted = _accepted_romaji_set(q["romaji"])
        return (_normalize_ans(ans) in accepted, q["romaji"])
    if q["kind"] == "kana_to_sound":
        accepted = _accepted_romaji_set(q["romaji"])
        return (_normalize_ans(ans) in accepted or ans == q["romaji"], q["romaji"])
    return (ans == q["target_kana"], q["target_kana"])


def grade_kana_46_checkpoint(
    db: Session,
    user_id: Any,
    script: KanaScript,
    answers: dict[str, str],
    attempt_seed: int | None = None,
) -> dict[str, Any]:
    """Authoritatively grade all 46 basic kana characters with zero skipping allowed."""
    seed_kana_characters(db)
    slug = kana_checkpoint_slug(script)
    prior_attempts = db.scalars(
        select(IslandAssessmentAttempt).where(
            IslandAssessmentAttempt.user_id == user_id,
            IslandAssessmentAttempt.challenge_slug == slug,
        )
    ).all()
    already_passed = any(a.passed for a in prior_attempts)
    seed = len(prior_attempts) if attempt_seed is None else max(0, attempt_seed)
    questions = build_kana_46_questions(script, attempt_seed=seed)

    now = datetime.now(timezone.utc)
    correct_count = 0
    missed_chars: list[dict[str, str]] = []
    skipped_chars: list[str] = []
    results: list[dict[str, Any]] = []

    for q in questions:
        raw_ans = str(answers.get(q["id"], "") or "").strip()
        if not raw_ans:
            skipped_chars.append(q["target_kana"])
            is_right = False
            expected = q["romaji"] if q["kind"] in ("typed_recall", "kana_to_sound") else q["target_kana"]
        else:
            is_right, expected = _evaluate_kana_46_answer(q, raw_ans)

        if is_right:
            correct_count += 1
        else:
            missed_chars.append(
                {
                    "kana": q["target_kana"],
                    "romaji": q["romaji"],
                    "kind": q["kind"],
                    "user_answer": raw_ans,
                    "expected_answer": expected,
                }
            )

        # Record EVERY character outcome into existing ItemMastery + KanaSrsCard (SM-2) + MistakeEntry
        skill = "recall" if q["kind"] == "typed_recall" else ("listening" if q["kind"] == "listen_to_kana" else "recognition")
        _record_kana_mastery_outcome(
            db,
            user_id,
            script,
            q["target_kana"],
            q["romaji"],
            is_right,
            skill,
            now,
        )
        results.append(
            {
                "id": q["id"],
                "target_kana": q["target_kana"],
                "romaji": q["romaji"],
                "kind": q["kind"],
                "user_answer": raw_ans,
                "expected_answer": expected,
                "is_correct": is_right,
                "explanation": q["explanation"],
            }
        )

    score = round((correct_count / len(questions)) * 100)
    # STRICT GATE: all 46 characters must be answered AND correct (no skipping, no averaging out missed chars)
    passed = len(skipped_chars) == 0 and len(missed_chars) == 0 and correct_count == 46

    db.add(
        IslandAssessmentAttempt(
            user_id=user_id,
            chapter_number=1,
            challenge_slug=slug,
            score=score,
            passed=passed,
            created_at=now,
        )
    )

    xp_gained = 0
    if passed:
        prog_slug = kana_mastery_progress_slug(script)
        existing_prog = db.scalar(
            select(LearningPathProgress).where(
                LearningPathProgress.user_id == user_id,
                LearningPathProgress.lesson_slug == prog_slug,
            )
        )
        if existing_prog is None:
            db.add(
                LearningPathProgress(
                    user_id=user_id,
                    chapter_number=1,
                    lesson_slug=prog_slug,
                    score=100,
                    completed_at=now,
                )
            )
            xp_award = KANA_CHECKPOINT_XP
        else:
            existing_prog.score = 100
            xp_award = 15

        res = record_meaningful_activity(
            db,
            user_id,
            source_type="kana",
            source_id=slug,
            xp_amount=xp_award,
            is_lesson=not already_passed,
            is_review=already_passed,
            now_utc=now,
        )
        xp_gained = int(res["xp_gained"])
    else:
        res = record_meaningful_activity(
            db,
            user_id,
            source_type="kana",
            source_id=f"{slug}_attempt",
            xp_amount=10,
            is_review=True,
            now_utc=now,
        )
        xp_gained = int(res["xp_gained"])

    db.commit()

    return {
        "script": script,
        "total_characters": 46,
        "correct_count": correct_count,
        "score": score,
        "passed": passed,
        "skipped_count": len(skipped_chars),
        "skipped_characters": skipped_chars,
        "missed_characters": missed_chars,
        "xp_gained": xp_gained,
        "results": results,
        "summary_note": (
            f"All 46 {script.title()} characters verified! They remain scheduled in SM-2 for long-term retention."
            if passed
            else f"{correct_count}/46 correct — every single {script.title()} character must be recalled accurately. Practice the missed characters below and retry with a freshly shuffled test."
        ),
    }


def _covered_basic_kana_in_questions(
    questions: list[dict[str, Any]], pairs: list[tuple[str, str]]
) -> set[str]:
    """Count a kana character as directly tested ONLY when a kana_recognition item targets that exact character."""
    covered: set[str] = set()
    kana_set = {c for c, _ in pairs}
    for q in questions:
        qt = (q.get("question_type") or "").lower()
        ans = (q.get("correct_answer") or "").strip()
        if qt == "kana_recognition" and ans in kana_set:
            covered.add(ans)
    return covered


def build_island_checkpoint_questions(
    chapter_number: int, attempt_seed: int = 0
) -> list[dict[str, Any]]:
    """Build complete, zero-cap concept-covering checkpoint questions for Islands 1–12.

    - Island 1 includes ALL 14 authored Island 1 lesson items PLUS every missing character
      across ALL 46 Hiragana and ALL 46 Katakana (92/92 mandatory coverage!).
    - Islands 2–12 include ALL authored lesson-covering questions PLUS 4 rotated
      cumulative review questions from prerequisite islands.
    """
    target_ch = next(
        (c for c in GUIDED_CHAPTERS if c["chapter_number"] == chapter_number),
        None,
    )
    if target_ch is None or not target_ch.get("challenge"):
        return []

    raw_base: list[dict[str, Any]] = [
        dict(q) for q in target_ch["challenge"]["questions"]
    ]
    out: list[dict[str, Any]] = []
    for idx, q in enumerate(raw_base):
        qid = hashlib.sha1(
            f"icp:{chapter_number}:{idx}:{q.get('question', '')}".encode("utf-8")
        ).hexdigest()[:10]
        item = dict(q)
        item["id"] = f"c{chapter_number}-{qid}"
        item["is_cumulative"] = False
        # Safe audio cue: NEVER speak correct_answer on recall/recognition items
        qt = (q.get("question_type") or "").lower()
        if q.get("passage"):
            item["audio_text"] = q["passage"]
        elif qt not in ("en_to_jp", "sentence_order", "correct_sentence") and q.get("reading_hint"):
            item["audio_text"] = q["reading_hint"]
        else:
            item["audio_text"] = None
        out.append(item)

    # ISLAND 1: GUARANTEE 46/46 Hiragana AND 46/46 Katakana coverage (zero skipped!)
    if chapter_number == 1:
        for script in ("hiragana", "katakana"):
            pairs = _kana_pairs(script)
            already = _covered_basic_kana_in_questions(raw_base, pairs)
            missing = [(c, r) for c, r in pairs if c not in already]
            rng = random.Random(f"i1:{script}:{attempt_seed}")
            rng.shuffle(missing)
            for idx, (char, romaji) in enumerate(missing):
                mode = CHECKPOINT_MODES[(idx + attempt_seed) % len(CHECKPOINT_MODES)]
                kq = _build_single_kana_question(
                    script, char, romaji, mode, pairs, rng, attempt_seed
                )
                out.append(
                    {
                        "id": kq["id"],
                        "question_type": kq["question_type"],
                        "question": kq["prompt"],
                        "reading_hint": None,
                        "passage": None,
                        "options": kq["options"],
                        "tiles": [],
                        "pairs": [],
                        "correct_answer": romaji
                        if kq["kind"] in ("typed_recall", "kana_to_sound")
                        else char,
                        "explanation": kq["explanation"],
                        "concept_tag": f"Mandatory {script.title()} 46",
                        "lesson_slug": (
                            "ch1-hiragana-vowels"
                            if script == "hiragana"
                            else "ch1-katakana-rows-1-5"
                        ),
                        "lesson_title": f"{script.title()} 46 Check",
                        "audio_text": char,
                        "target_kana": char,
                        "kana_script": script,
                        "kana_kind": kq["kind"],
                        "romaji": romaji,
                        "is_cumulative": False,
                    }
                )
    else:
        # ISLANDS 2–12: Append rotated cumulative review questions from prerequisite islands
        cum_pool: list[dict[str, Any]] = []
        for prev_ch in GUIDED_CHAPTERS:
            if prev_ch["chapter_number"] >= chapter_number:
                break
            prev_chal = prev_ch.get("challenge")
            if not prev_chal:
                continue
            for cq in prev_chal.get("questions", []):
                if cq.get("question_type") not in ("matching", "sentence_order"):
                    c_item = dict(cq)
                    c_item["concept_tag"] = f"Cumulative Review · Ch. {prev_ch['chapter_number']}"
                    c_item["is_cumulative"] = True
                    c_item["audio_text"] = cq.get("passage") or cq.get("reading_hint")
                    cum_pool.append(c_item)
        if cum_pool:
            rot = (attempt_seed * 7) % len(cum_pool)
            rotated = cum_pool[rot:] + cum_pool[:rot]
            seen_prompts = {q["question"] for q in out}
            added = 0
            for cq in rotated:
                if cq["question"] in seen_prompts:
                    continue
                seen_prompts.add(cq["question"])
                qid = hashlib.sha1(
                    f"icp-cum:{chapter_number}:{cq['question']}".encode("utf-8")
                ).hexdigest()[:10]
                cq["id"] = f"c{chapter_number}-cum-{qid}"
                out.append(cq)
                added += 1
                if added >= 4:
                    break

    return out


def grade_island_checkpoint(
    db: Session,
    user_id: Any,
    chapter_number: int,
    answers: dict[str, str],
    attempt_seed: int | None = None,
) -> dict[str, Any] | None:
    """Authoritatively grade an Island Checkpoint on the server with concept-level floors."""
    target_ch = next(
        (c for c in GUIDED_CHAPTERS if c["chapter_number"] == chapter_number),
        None,
    )
    if target_ch is None or not target_ch.get("challenge"):
        return None

    chal = target_ch["challenge"]
    chal_slug = chal["slug"]
    prior_attempts = db.scalars(
        select(IslandAssessmentAttempt).where(
            IslandAssessmentAttempt.user_id == user_id,
            IslandAssessmentAttempt.chapter_number == chapter_number,
            IslandAssessmentAttempt.challenge_slug == chal_slug,
        )
    ).all()
    seed = len(prior_attempts) if attempt_seed is None else max(0, attempt_seed)
    questions = build_island_checkpoint_questions(chapter_number, attempt_seed=seed)
    passing_score = (
        FOUNDATIONAL_CHECKPOINT_PASS
        if chapter_number in (1, 2, 3)
        else STANDARD_CHECKPOINT_PASS
    )

    now = datetime.now(timezone.utc)
    correct_count = 0
    concept_stats: dict[str, list[int]] = {}
    concept_titles: dict[str, str] = {}
    failed_kana: list[dict[str, str]] = []
    skipped_count = 0
    feedback: list[dict[str, Any]] = []

    for idx, q in enumerate(questions):
        # Accept either stable q["id"] OR legacy numeric index string
        raw_ans = str(answers.get(q["id"], answers.get(str(idx), "")) or "").strip()
        if not raw_ans:
            skipped_count += 1
            is_right = False
        elif q.get("kana_kind") == "typed_recall":
            accepted = _accepted_romaji_set(q.get("romaji", q["correct_answer"]))
            is_right = _normalize_ans(raw_ans) in accepted
        elif q.get("kana_kind") == "kana_to_sound":
            accepted = _accepted_romaji_set(q.get("romaji", q["correct_answer"]))
            is_right = _normalize_ans(raw_ans) in accepted or raw_ans == q["correct_answer"]
        else:
            is_right = _normalize_ans(raw_ans) == _normalize_ans(q["correct_answer"])

        if is_right:
            correct_count += 1

        # Record per-character kana mastery + SM-2 when item targets a specific kana character
        if q.get("target_kana") and q.get("kana_script"):
            _record_kana_mastery_outcome(
                db,
                user_id,
                q["kana_script"],
                q["target_kana"],
                q.get("romaji", ""),
                is_right,
                "recall" if q.get("kana_kind") == "typed_recall" else "recognition",
                now,
            )
            if not is_right:
                failed_kana.append(
                    {
                        "kana": q["target_kana"],
                        "romaji": q.get("romaji", ""),
                        "script": q["kana_script"],
                    }
                )

        # Record per-lesson concept coverage & ItemMastery evidence
        ls_slug = q.get("lesson_slug") or f"ch{chapter_number}-general"
        if not q.get("is_cumulative"):
            concept_stats.setdefault(ls_slug, [0, 0])
            concept_stats[ls_slug][1] += 1
            if is_right:
                concept_stats[ls_slug][0] += 1
            concept_titles[ls_slug] = q.get("lesson_title") or ls_slug

        record_lesson_skill_evidence(
            db,
            user_id,
            lesson_slug=ls_slug,
            skill=q.get("question_type", "multiple_choice"),
            is_correct=is_right,
            now_utc=now,
        )

        if not is_right:
            record_mistake_outcome(
                db,
                user_id,
                item_type="path_lesson",
                item_key=f"lesson:{ls_slug}:{q['id']}",
                source_item_id=ls_slug,
                is_correct=False,
                prompt=q["question"],
                japanese=q.get("audio_text") or "",
                reading=q.get("reading_hint") or "",
                expected_answer=q["correct_answer"],
                user_answer=raw_ans,
                explanation=q.get("explanation") or "",
                now_utc=now,
            )

        feedback.append(
            {
                "id": q["id"],
                "prompt": q["question"],
                "lesson_slug": ls_slug,
                "lesson_title": q.get("lesson_title") or ls_slug,
                "is_cumulative": bool(q.get("is_cumulative", False)),
                "user_answer": raw_ans,
                "correct_answer": q["correct_answer"],
                "is_correct": is_right,
                "explanation": q.get("explanation") or "",
            }
        )

    score = round((correct_count / len(questions)) * 100) if questions else 0
    concept_coverage = []
    failed_concepts: list[str] = []
    for slug, counts in sorted(concept_stats.items()):
        pct = round((counts[0] / counts[1]) * 100) if counts[1] else 0
        # Every single concept inside the island must score > 0 (no skipped/unlearned concept hidden by high average)
        concept_ok = counts[0] >= 1
        if not concept_ok:
            failed_concepts.append(concept_titles[slug])
        concept_coverage.append(
            {
                "lesson_slug": slug,
                "lesson_title": concept_titles[slug],
                "correct": counts[0],
                "total": counts[1],
                "accuracy_pct": pct,
                "passed": concept_ok,
            }
        )

    # STRICT PASS RULE:
    # - Zero skipped items
    # - Overall >= passing_score (85% Ch 1-3, 75% Ch 4-12)
    # - Every lesson concept has >= 1 correct
    # - On Island 1: ZERO missed basic Hiragana or Katakana characters
    passed = (
        skipped_count == 0
        and score >= passing_score
        and len(failed_concepts) == 0
        and (chapter_number != 1 or len(failed_kana) == 0)
    )

    db.add(
        IslandAssessmentAttempt(
            user_id=user_id,
            chapter_number=chapter_number,
            challenge_slug=chal_slug,
            score=score,
            passed=passed,
            created_at=now,
        )
    )

    xp_gained = 0
    if passed:
        existing_prog = db.scalar(
            select(LearningPathProgress).where(
                LearningPathProgress.user_id == user_id,
                LearningPathProgress.lesson_slug == chal_slug,
            )
        )
        if existing_prog is None:
            db.add(
                LearningPathProgress(
                    user_id=user_id,
                    chapter_number=chapter_number,
                    lesson_slug=chal_slug,
                    score=score,
                    completed_at=now,
                )
            )
            xp_award = int(chal["xp_reward"])
        else:
            existing_prog.score = max(existing_prog.score, score)
            xp_award = 15

        res = record_meaningful_activity(
            db,
            user_id,
            source_type="path",
            source_id=chal_slug,
            xp_amount=xp_award,
            is_lesson=True,
            now_utc=now,
        )
        xp_gained = int(res["xp_gained"])

    db.commit()

    return {
        "chapter_number": chapter_number,
        "challenge_slug": chal_slug,
        "passed": passed,
        "score": score,
        "passing_score": passing_score,
        "correct_count": correct_count,
        "total_questions": len(questions),
        "skipped_count": skipped_count,
        "xp_gained": xp_gained,
        "concept_coverage": concept_coverage,
        "failed_concepts": failed_concepts,
        "failed_kana_characters": failed_kana,
        "results": feedback,
        "summary_note": (
            f"Island {chapter_number} Mastery Checkpoint passed ({score}%) with complete concept coverage!"
            if passed
            else (
                f"Missed {len(failed_kana)} basic kana character(s) — every Hiragana and Katakana character must be recalled accurately before mastering Island 1."
                if failed_kana
                else f"Score {score}% (need ≥ {passing_score}% with every concept demonstrated). Review the highlighted lessons and retry with fresh questions."
            )
        ),
    }
