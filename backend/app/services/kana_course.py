"""Structured Hiragana & Katakana Course service (Teach -> Practice -> Test >=85% -> Vocab)."""

from __future__ import annotations

import random
import re
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.srs import Sm2State, apply_sm2
from app.data.kana_course_data import KANA_COURSES
from app.data.kana_seed import seed_kana_characters
from app.models.arcade import ItemMastery
from app.models.engagement import LearningPathProgress
from app.models.kana import KanaCharacter, KanaReviewLog, KanaSrsCard
from app.schemas.kana import (
    KanaAssessmentResultItem,
    KanaAssessmentSubmitRequest,
    KanaAssessmentSubmitResponse,
    KanaCharacterStepOut,
    KanaCourseCharacterOut,
    KanaCourseLessonDetailResponse,
    KanaCourseLessonSummaryOut,
    KanaCourseOverviewResponse,
    KanaCourseVocabOut,
    KanaExerciseKind,
    KanaExerciseOut,
    KanaLessonStatus,
    KanaPracticeCheckRequest,
    KanaPracticeCheckResponse,
    KanaScript,
    KanaWeakCharacterOut,
)
from app.services.engagement import get_or_create_profile, record_meaningful_activity
from app.services.srs_mistakes import record_mistake_outcome

PROGRESS_SLUG_PREFIX = "kana_course"

# Accepted alternative romaji spellings (Hepburn + Kunrei-shiki + long vowel variants)
ROMAJI_ALIASES: dict[str, set[str]] = {
    "shi": {"shi", "si"},
    "chi": {"chi", "ti"},
    "tsu": {"tsu", "tu"},
    "fu": {"fu", "hu"},
    "wo": {"wo", "o"},
    "n": {"n", "nn", "n'"},
    "ji": {"ji", "zi", "di"},
    "zu": {"zu", "du"},
    "sha": {"sha", "sya"},
    "shu": {"shu", "syu"},
    "sho": {"sho", "syo"},
    "cha": {"cha", "tya", "cya"},
    "chu": {"chu", "tyu", "cyu"},
    "cho": {"cho", "tyo", "cyo"},
    "ja": {"ja", "zya", "jya"},
    "ju": {"ju", "zyu", "jyu"},
    "jo": {"jo", "zyo", "jyo"},
    "double consonant": {"double consonant", "sokuon", "small tsu", "pause", "tsu", "tt", "kk", "pp"},
    "long vowel": {"long vowel", "chouon", "choon", "dash", "extend", "-"},
    "long vowel (ー)": {"long vowel", "chouon", "choon", "dash", "extend", "-", "ー"},
    "long o (ou)": {"ou", "oo", "o", "long o", "long o (ou)"},
    "long e (ei)": {"ei", "ee", "e", "long e", "long e (ei)"},
}


def _format_breakdown(raw: Any) -> str:
    if isinstance(raw, list):
        return " + ".join(str(x) for x in raw)
    return str(raw)


def _progress_slug(script: KanaScript, slug: str) -> str:
    return f"{PROGRESS_SLUG_PREFIX}:{script}:{slug}"


def _normalize_text(value: str) -> str:
    cleaned = value.strip().lower()
    cleaned = (
        cleaned.replace("ā", "aa")
        .replace("ī", "ii")
        .replace("ū", "uu")
        .replace("ē", "ee")
        .replace("ō", "ou")
    )
    cleaned = re.sub(r"[\s\-_/().,!?'\"「」]+", " ", cleaned).strip()
    return cleaned


def _accepted_romaji_set(romaji: str) -> set[str]:
    base = _normalize_text(romaji)
    accepted = {base}
    if base in ROMAJI_ALIASES:
        accepted |= {_normalize_text(a) for a in ROMAJI_ALIASES[base]}
    # Also allow base without parenthetical notes (e.g. "kya (k+ya)" -> "kya")
    short = re.sub(r"\s*\([^)]*\)", "", romaji).strip().lower()
    if short:
        accepted.add(_normalize_text(short))
        if short in ROMAJI_ALIASES:
            accepted |= {_normalize_text(a) for a in ROMAJI_ALIASES[short]}
    # Also allow matching first token if romaji has "/" like "o / wo"
    for part in re.split(r"[/,]", romaji):
        p = _normalize_text(part)
        if p:
            accepted.add(p)
            if p in ROMAJI_ALIASES:
                accepted |= {_normalize_text(a) for a in ROMAJI_ALIASES[p]}
    return accepted


def _get_course_lessons(script: KanaScript) -> list[dict[str, Any]]:
    lessons = KANA_COURSES.get(script)
    if not lessons:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Unknown kana script: {script}",
        )
    return lessons


def _find_lesson(script: KanaScript, slug: str) -> tuple[int, dict[str, Any], list[dict[str, Any]]]:
    lessons = _get_course_lessons(script)
    for idx, lesson in enumerate(lessons):
        if lesson["slug"] == slug or slug in lesson.get("legacy_slugs", []):
            return idx, lesson, lessons
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"Kana lesson not found: {slug}",
    )


def _load_progress_map(
    db: Session, user_id, script: KanaScript
) -> dict[str, LearningPathProgress]:
    prefix = f"{PROGRESS_SLUG_PREFIX}:{script}:"
    rows = db.scalars(
        select(LearningPathProgress).where(
            LearningPathProgress.user_id == user_id,
            LearningPathProgress.lesson_slug.like(f"{prefix}%"),
        )
    ).all()
    return {row.lesson_slug[len(prefix) :]: row for row in rows}


def _load_mastery_map(db: Session, user_id, script: KanaScript) -> dict[str, ItemMastery]:
    prefix = f"{script}:"
    rows = db.scalars(
        select(ItemMastery).where(
            ItemMastery.user_id == user_id,
            ItemMastery.item_type == "kana",
            ItemMastery.item_id.like(f"{prefix}%"),
        )
    ).all()
    # Aggregate across recognition + recall per character
    by_kana: dict[str, ItemMastery] = {}
    for row in rows:
        kana = row.item_id[len(prefix) :]
        existing = by_kana.get(kana)
        if existing is None or row.attempts > existing.attempts:
            by_kana[kana] = row
    return by_kana


def _progress_for_lesson(
    lesson: dict[str, Any], progress_by_slug: dict[str, LearningPathProgress]
) -> LearningPathProgress | None:
    candidates = [lesson["slug"], *lesson.get("legacy_slugs", [])]
    matches = [progress_by_slug[s] for s in candidates if s in progress_by_slug]
    if not matches:
        return None
    return max(matches, key=lambda r: r.score)


def _lesson_status(
    idx: int,
    lessons: list[dict[str, Any]],
    progress_by_slug: dict[str, LearningPathProgress],
) -> KanaLessonStatus:
    if _progress_for_lesson(lessons[idx], progress_by_slug) is not None:
        return "completed"
    if idx == 0:
        return "current"
    if _progress_for_lesson(lessons[idx - 1], progress_by_slug) is not None:
        return "current"
    return "locked"


def get_kana_preferences(db: Session, user_id) -> bool:
    profile = get_or_create_profile(db, user_id)
    return bool(profile.show_kana_romaji)


def update_kana_preferences(db: Session, user_id, show_kana_romaji: bool) -> bool:
    profile = get_or_create_profile(db, user_id)
    profile.show_kana_romaji = bool(show_kana_romaji)
    db.commit()
    return bool(profile.show_kana_romaji)


def get_kana_course_overview(
    db: Session, user_id, script: KanaScript
) -> KanaCourseOverviewResponse:
    lessons = _get_course_lessons(script)
    progress_by_slug = _load_progress_map(db, user_id, script)
    mastery_by_kana = _load_mastery_map(db, user_id, script)
    show_romaji = get_kana_preferences(db, user_id)

    all_taught_kana: list[str] = []
    summaries: list[KanaCourseLessonSummaryOut] = []
    completed_lessons = 0

    for idx, lesson in enumerate(lessons):
        slug = lesson["slug"]
        prog = _progress_for_lesson(lesson, progress_by_slug)
        st = _lesson_status(idx, lessons, progress_by_slug)
        if st == "completed":
            completed_lessons += 1
        chars = lesson.get("characters", [])
        for c in chars:
            all_taught_kana.append(c["kana"])
        summaries.append(
            KanaCourseLessonSummaryOut(
                lesson_number=lesson["lesson_number"],
                slug=slug,
                title=lesson["title"],
                subtitle=lesson["subtitle"],
                is_vocab_unit=bool(lesson.get("is_vocab_unit", False)),
                passing_score=int(lesson.get("passing_score", 85)),
                xp_reward=int(lesson.get("xp_reward", 30)),
                status=st,
                completed=prog is not None,
                best_score=prog.score if prog else None,
                character_count=len(chars),
                vocab_count=len(lesson.get("vocab", [])),
            )
        )

    unique_kana = list(dict.fromkeys(all_taught_kana))
    mastered_count = sum(
        1
        for k in unique_kana
        if k in mastery_by_kana
        and (mastery_by_kana[k].is_mastered or mastery_by_kana[k].correct >= 2)
    )

    return KanaCourseOverviewResponse(
        script=script,
        show_kana_romaji=show_romaji,
        completed_lessons=completed_lessons,
        total_lessons=len(lessons),
        mastered_characters=mastered_count,
        total_characters=len(unique_kana),
        lessons=summaries,
    )


def _sample_distractors(
    target_val: str, pool_vals: list[str], count: int = 3
) -> list[str]:
    candidates = [v for v in dict.fromkeys(pool_vals) if v != target_val]
    if len(candidates) <= count:
        return candidates
    return random.sample(candidates, k=count)


def _build_char_exercise(
    ex_id: str,
    kind: KanaExerciseKind,
    char_obj: dict[str, Any],
    distractor_pool: list[dict[str, Any]],
    *,
    is_cumulative: bool = False,
) -> KanaExerciseOut:
    kana = char_obj["kana"]
    romaji = char_obj["romaji"]
    all_kana = [c["kana"] for c in distractor_pool]
    all_romaji = [c["romaji"] for c in distractor_pool]

    if kind == "kana_to_sound":
        opts = [romaji, *_sample_distractors(romaji, all_romaji, 3)]
        random.shuffle(opts)
        return KanaExerciseOut(
            id=ex_id,
            kind=kind,
            prompt=f"Which sound matches「{kana}」?",
            prompt_without_romaji=f"Listen or read「{kana}」and choose its sound.",
            target_kana=kana,
            audio_text=kana,
            options=opts,
            is_cumulative=is_cumulative,
        )

    if kind == "audio_to_kana":
        opts = [kana, *_sample_distractors(kana, all_kana, 3)]
        random.shuffle(opts)
        return KanaExerciseOut(
            id=ex_id,
            kind=kind,
            prompt="Listen carefully and select the kana you hear.",
            prompt_without_romaji="Listen carefully and select the kana you hear.",
            target_kana=kana,
            audio_text=kana,
            options=opts,
            is_cumulative=is_cumulative,
        )

    if kind == "sound_to_kana":
        opts = [kana, *_sample_distractors(kana, all_kana, 3)]
        random.shuffle(opts)
        return KanaExerciseOut(
            id=ex_id,
            kind=kind,
            prompt=f'Select the kana for "{romaji}".',
            prompt_without_romaji="Listen to the audio and select the matching kana.",
            target_kana=kana,
            audio_text=kana,
            options=opts,
            is_cumulative=is_cumulative,
        )

    if kind == "lookalike_pick":
        lookalikes = [la for la in char_obj.get("lookalikes", []) if la != kana]
        fallback = [k for k in all_kana if k != kana and k not in lookalikes]
        needed = max(0, 3 - len(lookalikes))
        distractors = lookalikes[:3] + _sample_distractors(kana, fallback, needed)
        opts = list(dict.fromkeys([kana, *distractors]))[:4]
        random.shuffle(opts)
        return KanaExerciseOut(
            id=ex_id,
            kind=kind,
            prompt=f'Look closely! Pick the kana for "{romaji}" (watch out for lookalikes).',
            prompt_without_romaji="Look closely! Listen and pick the exact kana (watch out for lookalikes).",
            target_kana=kana,
            audio_text=kana,
            options=opts,
            is_cumulative=is_cumulative,
        )

    # recall_type
    return KanaExerciseOut(
        id=ex_id,
        kind="recall_type",
        prompt=f"Type the reading for「{kana}」from memory.",
        prompt_without_romaji=f"Type the reading for「{kana}」from memory.",
        target_kana=kana,
        audio_text=kana,
        options=[],
        is_cumulative=is_cumulative,
    )


def _build_vocab_exercises(
    vocab_list: list[dict[str, Any]],
    all_vocab_pool: list[dict[str, Any]],
    prefix: str,
) -> list[KanaExerciseOut]:
    exercises: list[KanaExerciseOut] = []
    meanings_pool = [v["meaning"] for v in all_vocab_pool]
    for i, item in enumerate(vocab_list):
        word = item["word"]
        meaning = item["meaning"]
        distractors = _sample_distractors(meaning, meanings_pool, 3)
        # Ensure at least 3 distractors even on Lesson 1
        fallback_meanings = [
            "water",
            "mountain",
            "river",
            "sky",
            "book",
            "cat",
            "dog",
            "house",
            "tree",
            "sun",
        ]
        for fb in fallback_meanings:
            if len(distractors) >= 3:
                break
            if fb != meaning and fb not in distractors:
                distractors.append(fb)
        opts = [meaning, *distractors[:3]]
        random.shuffle(opts)
        exercises.append(
            KanaExerciseOut(
                id=f"{prefix}-vocab-{i + 1}",
                kind="vocab_read",
                prompt=f"Read「{word}」— what does it mean?",
                prompt_without_romaji=f"Read「{word}」— what does it mean?",
                target_kana=word,
                audio_text=word,
                options=opts,
                is_cumulative=False,
                is_vocab=True,
            )
        )
    return exercises


def get_kana_course_lesson(
    db: Session, user_id, script: KanaScript, slug: str
) -> KanaCourseLessonDetailResponse:
    idx, lesson, lessons = _find_lesson(script, slug)
    progress_by_slug = _load_progress_map(db, user_id, script)
    mastery_by_kana = _load_mastery_map(db, user_id, script)
    show_romaji = get_kana_preferences(db, user_id)

    st = _lesson_status(idx, lessons, progress_by_slug)
    if st == "locked":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Complete the previous kana lesson with at least 85% to unlock this lesson.",
        )

    prog = _progress_for_lesson(lesson, progress_by_slug)
    current_chars: list[dict[str, Any]] = lesson.get("characters", [])
    prior_chars: list[dict[str, Any]] = []
    for prev in lessons[:idx]:
        prior_chars.extend(prev.get("characters", []))
    all_available_chars = prior_chars + current_chars

    all_vocab_pool: list[dict[str, Any]] = []
    for l in lessons:
        all_vocab_pool.extend(l.get("vocab", []))

    # Enrich current lesson characters with mastery stats
    char_outs: list[KanaCourseCharacterOut] = []
    for c in current_chars:
        m = mastery_by_kana.get(c["kana"])
        attempts = m.attempts if m else 0
        correct = m.correct if m else 0
        acc = round((correct / attempts) * 100) if attempts > 0 else 0
        char_outs.append(
            KanaCourseCharacterOut(
                kana=c["kana"],
                romaji=c["romaji"],
                sound_tip=c["sound_tip"],
                mnemonic=c["mnemonic"],
                lookalikes=list(c.get("lookalikes", [])),
                attempts=attempts,
                correct=correct,
                accuracy_pct=acc,
                is_mastered=bool(m and (m.is_mastered or m.correct >= 2)),
            )
        )

    is_vocab_unit = bool(lesson.get("is_vocab_unit", False))
    vocab_items = [
        KanaCourseVocabOut(
            word=v["word"],
            romaji=v["romaji"],
            meaning=v["meaning"],
            breakdown=_format_breakdown(v["breakdown"]),
        )
        for v in lesson.get("vocab", [])
    ]

    # Build Step 1: Quick Vowel Review (あ い う え お or ア イ ウ エ オ)
    vowel_review_outs: list[KanaCourseCharacterOut] = []
    for vc in lessons[0].get("characters", []):
        vm = mastery_by_kana.get(vc["kana"])
        v_att = vm.attempts if vm else 0
        v_cor = vm.correct if vm else 0
        vowel_review_outs.append(
            KanaCourseCharacterOut(
                kana=vc["kana"],
                romaji=vc["romaji"],
                sound_tip=vc["sound_tip"],
                mnemonic=vc["mnemonic"],
                lookalikes=list(vc.get("lookalikes", [])),
                attempts=v_att,
                correct=v_cor,
                accuracy_pct=round((v_cor / v_att) * 100) if v_att > 0 else 0,
                is_mastered=bool(vm and (vm.is_mastered or vm.correct >= 2)),
            )
        )

    practice_exercises: list[KanaExerciseOut] = []
    group1_practice: list[KanaExerciseOut] = []
    group2_practice: list[KanaExerciseOut] = []
    prev_review_questions: list[KanaExerciseOut] = []
    char_steps: list[KanaCharacterStepOut] = []
    assessment_questions: list[KanaExerciseOut] = []
    vocab_exercises: list[KanaExerciseOut] = []

    if is_vocab_unit:
        # Final Vocabulary Unit: practice & 8-question randomized review of real Japanese words
        raw_vocab = lesson.get("vocab", [])
        practice_exercises = _build_vocab_exercises(raw_vocab[:6], all_vocab_pool, "prac")
        for i, v in enumerate(raw_vocab[6:]):
            word = v["word"]
            other_words = [x["word"] for x in raw_vocab if x["word"] != word]
            opts = [word, *random.sample(other_words, k=min(3, len(other_words)))]
            random.shuffle(opts)
            practice_exercises.append(
                KanaExerciseOut(
                    id=f"prac-audio-word-{i + 1}",
                    kind="audio_to_kana",
                    prompt="Listen to the Japanese word and select the matching kana.",
                    prompt_without_romaji="Listen to the Japanese word and select the matching kana.",
                    target_kana=word,
                    audio_text=word,
                    options=opts,
                    is_cumulative=True,
                    is_vocab=True,
                )
            )
        review_sample = random.sample(raw_vocab, k=min(8, len(raw_vocab)))
        assessment_questions = _build_vocab_exercises(review_sample, all_vocab_pool, "review")
        random.shuffle(assessment_questions)
    else:
        # Part 2: Guided recognition practice covering EVERY character in the lesson in mixed order!
        kinds_cycle: list[KanaExerciseKind] = [
            "kana_to_sound",
            "audio_to_kana",
            "sound_to_kana",
            "lookalike_pick",
        ]
        ex_counter = 1
        # Give every character in the group direct recognition practice
        for i, c in enumerate(current_chars):
            kind = kinds_cycle[i % len(kinds_cycle)]
            if kind == "lookalike_pick" and not c.get("lookalikes"):
                kind = "sound_to_kana"
            practice_exercises.append(
                _build_char_exercise(
                    f"prac-{ex_counter}",
                    kind,
                    c,
                    all_available_chars,
                    is_cumulative=False,
                )
            )
            ex_counter += 1

        # Second pass on half the group with a contrasting format (e.g. audio or lookalike)
        for i, c in enumerate(current_chars[: min(5, len(current_chars))]):
            alt_kind: KanaExerciseKind = (
                "audio_to_kana" if i % 2 == 0 else "kana_to_sound"
            )
            practice_exercises.append(
                _build_char_exercise(
                    f"prac-{ex_counter}",
                    alt_kind,
                    c,
                    all_available_chars,
                    is_cumulative=False,
                )
            )
            ex_counter += 1

        # Occasional cumulative review of earlier kana (2 items when prior lessons exist)
        if prior_chars:
            prior_sorted = sorted(
                prior_chars,
                key=lambda ch: (
                    mastery_by_kana[ch["kana"]].mastery_score
                    if ch["kana"] in mastery_by_kana
                    else 0.0
                ),
            )
            cum_sample = prior_sorted[: min(2, len(prior_sorted))]
            for i, c in enumerate(cum_sample):
                k_choice: KanaExerciseKind = (
                    "audio_to_kana" if i % 2 == 0 else "kana_to_sound"
                )
                practice_exercises.append(
                    _build_char_exercise(
                        f"prac-cum-{i + 1}",
                        k_choice,
                        c,
                        all_available_chars,
                        is_cumulative=True,
                    )
                )

        # Mix practice order so learners don't rely on presentation sequence!
        random.shuffle(practice_exercises)

        # Dedicated short recognition practice for Step 2 (first 5 kana) and Step 3 (next 5+ kana)
        group1_chars = current_chars[:5]
        group2_chars = current_chars[5:]
        g1_pool = prior_chars + group1_chars
        for i, c in enumerate(group1_chars):
            g_kind = kinds_cycle[i % len(kinds_cycle)]
            if g_kind == "lookalike_pick" and not c.get("lookalikes"):
                g_kind = "sound_to_kana"
            group1_practice.append(
                _build_char_exercise(
                    f"g1-{i + 1}",
                    g_kind,
                    c,
                    g1_pool,
                    is_cumulative=False,
                )
            )
        random.shuffle(group1_practice)

        if group2_chars:
            for i, c in enumerate(group2_chars):
                g_kind = kinds_cycle[(i + 1) % len(kinds_cycle)]
                if g_kind == "lookalike_pick" and not c.get("lookalikes"):
                    g_kind = "audio_to_kana"
                group2_practice.append(
                    _build_char_exercise(
                        f"g2-{i + 1}",
                        g_kind,
                        c,
                        all_available_chars,
                        is_cumulative=False,
                    )
                )
            random.shuffle(group2_practice)

        # Step 1: Review 3 randomly selected kana from the PREVIOUS lesson (for Lesson 2+)
        if idx > 0:
            prev_lesson_chars = lessons[idx - 1].get("characters", [])
            if prev_lesson_chars:
                rev_sample = random.sample(
                    prev_lesson_chars, k=min(3, len(prev_lesson_chars))
                )
                for r_i, rc in enumerate(rev_sample):
                    r_kind: KanaExerciseKind = (
                        "kana_to_sound"
                        if r_i % 3 == 0
                        else ("audio_to_kana" if r_i % 3 == 1 else "sound_to_kana")
                    )
                    prev_review_questions.append(
                        _build_char_exercise(
                            f"prev-rev-{r_i + 1}",
                            r_kind,
                            rc,
                            prior_chars,
                            is_cumulative=True,
                        )
                    )

        # Alternating per-character Teach -> 2 Immediate Questions (zero vocabulary during teaching!)
        for c_idx, (c_raw, c_out) in enumerate(zip(current_chars, char_outs)):
            # Distractor pool uses only already-taught kana + current lesson kana
            q1_kind: KanaExerciseKind = (
                "sound_to_kana" if c_idx % 2 == 0 else "audio_to_kana"
            )
            q2_kind: KanaExerciseKind = "kana_to_sound"
            step_qs = [
                _build_char_exercise(
                    f"step-{c_idx + 1}-q1",
                    q1_kind,
                    c_raw,
                    all_available_chars,
                    is_cumulative=False,
                ),
                _build_char_exercise(
                    f"step-{c_idx + 1}-q2",
                    q2_kind,
                    c_raw,
                    all_available_chars,
                    is_cumulative=False,
                ),
            ]
            char_steps.append(
                KanaCharacterStepOut(character=c_out, questions=step_qs)
            )

        # Final Kana Review: EXACTLY 6 randomized questions strictly from current lesson's group
        review_kinds: list[KanaExerciseKind] = [
            "kana_to_sound",
            "audio_to_kana",
            "sound_to_kana",
            "lookalike_pick",
        ]
        if len(current_chars) >= 6:
            selected_review_chars = random.sample(current_chars, k=6)
        else:
            # 5-kana lessons (L1 & L8): all 5 distinct kana + 1 contrasting-format bonus question = 6
            shuffled_5 = random.sample(current_chars, k=len(current_chars))
            selected_review_chars = shuffled_5 + [shuffled_5[0]]

        for i, c in enumerate(selected_review_chars):
            r_kind = review_kinds[i % len(review_kinds)]
            if i == 5 and len(current_chars) < 6:
                r_kind = "audio_to_kana"
            elif r_kind == "lookalike_pick" and not c.get("lookalikes"):
                r_kind = "audio_to_kana"
            assessment_questions.append(
                _build_char_exercise(
                    f"review-{i + 1}",
                    r_kind,
                    c,
                    all_available_chars,
                    is_cumulative=False,
                )
            )

        random.shuffle(assessment_questions)
        if lesson.get("vocab"):
            vocab_exercises = _build_vocab_exercises(
                lesson["vocab"], all_vocab_pool, "vocab"
            )[:1]

    next_slug = lessons[idx + 1]["slug"] if idx + 1 < len(lessons) else None

    return KanaCourseLessonDetailResponse(
        script=script,
        lesson_number=lesson["lesson_number"],
        slug=slug,
        title=lesson["title"],
        subtitle=lesson["subtitle"],
        is_vocab_unit=is_vocab_unit,
        passing_score=int(lesson.get("passing_score", 85)),
        xp_reward=int(lesson.get("xp_reward", 30)),
        status=st,
        completed=prog is not None,
        best_score=prog.score if prog else None,
        show_kana_romaji=show_romaji,
        vowel_review=vowel_review_outs,
        prev_review_questions=prev_review_questions,
        char_steps=char_steps,
        characters=char_outs,
        group1_practice=group1_practice,
        group2_practice=group2_practice,
        practice_exercises=practice_exercises,
        assessment_questions=assessment_questions,
        vocab=vocab_items,
        vocab_exercises=vocab_exercises,
        next_lesson_slug=next_slug,
    )


def _lookup_target_info(
    script: KanaScript, target_kana: str
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """Return (char_dict, vocab_dict) matching target_kana in the script course."""
    lessons = _get_course_lessons(script)
    for lesson in lessons:
        for c in lesson.get("characters", []):
            if c["kana"] == target_kana:
                return c, None
        for v in lesson.get("vocab", []):
            if v["word"] == target_kana:
                return None, v
    return None, None


def _evaluate_answer(
    script: KanaScript,
    kind: KanaExerciseKind,
    target_kana: str,
    user_answer: str,
) -> tuple[bool, str, str, str]:
    """Evaluate answer and return (is_correct, expected_answer, romaji, explanation)."""
    char_obj, vocab_obj = _lookup_target_info(script, target_kana)
    user_raw = user_answer.strip()
    user_norm = _normalize_text(user_raw)

    if vocab_obj is not None:
        word = vocab_obj["word"]
        romaji = vocab_obj["romaji"]
        meaning = vocab_obj["meaning"]
        if kind == "audio_to_kana":
            is_correct = user_raw == word
            return (
                is_correct,
                word,
                romaji,
                f"「{word}」means \"{meaning}\" ({_format_breakdown(vocab_obj['breakdown'])}).",
            )
        # vocab_read
        accepted = {
            _normalize_text(meaning),
            _normalize_text(romaji),
            word,
        }
        is_correct = user_raw == word or user_norm in accepted
        return (
            is_correct,
            meaning,
            romaji,
            f"「{word}」means \"{meaning}\" ({_format_breakdown(vocab_obj['breakdown'])}).",
        )

    if char_obj is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown kana target: {target_kana}",
        )

    kana = char_obj["kana"]
    romaji = char_obj["romaji"]

    if kind in ("audio_to_kana", "sound_to_kana", "lookalike_pick"):
        is_correct = user_raw == kana
        return (
            is_correct,
            kana,
            romaji,
            f"「{kana}」is pronounced \"{romaji}\". {char_obj['mnemonic']}",
        )

    # kana_to_sound or recall_type
    accepted = _accepted_romaji_set(romaji)
    is_correct = user_raw == kana or user_norm in accepted
    return (
        is_correct,
        romaji,
        romaji,
        f"「{kana}」is pronounced \"{romaji}\". {char_obj['sound_tip']}",
    )


def _record_kana_mastery_outcome(
    db: Session,
    user_id,
    script: KanaScript,
    target_kana: str,
    romaji: str,
    is_correct: bool,
    skill: str,
    now_utc: datetime,
) -> None:
    """Update ItemMastery, KanaSrsCard (if in 46-char table), and MistakeEntry."""
    item_id = f"{script}:{target_kana}"
    row = db.scalar(
        select(ItemMastery).where(
            ItemMastery.user_id == user_id,
            ItemMastery.item_type == "kana",
            ItemMastery.item_id == item_id,
            ItemMastery.skill == skill,
        )
    )
    today = now_utc.date()
    if row is None:
        row = ItemMastery(
            user_id=user_id,
            item_type="kana",
            item_id=item_id,
            skill=skill,
            attempts=0,
            correct=0,
            mastery_score=0.0,
            streak=0,
            distinct_correct_days=0,
            last_correct_date=None,
            is_mastered=False,
            last_practiced_at=now_utc,
        )
        db.add(row)
        db.flush()

    row.attempts += 1
    row.last_practiced_at = now_utc
    if is_correct:
        row.correct += 1
        row.streak += 1
        if row.last_correct_date != today:
            row.distinct_correct_days += 1
            row.last_correct_date = today
    else:
        row.streak = 0

    acc = row.correct / max(1, row.attempts)
    row.mastery_score = round(min(100.0, acc * 80.0 + min(row.streak, 4) * 5.0), 1)
    row.is_mastered = row.correct >= 2 and acc >= 0.8

    # Sync with KanaSrsCard if this is one of the 46 core characters
    kana_char = db.scalar(
        select(KanaCharacter).where(
            KanaCharacter.script == script,
            KanaCharacter.character == target_kana,
        )
    )
    if kana_char is None:
        # Ensure base 46 characters are seeded once
        existing_any = db.scalar(select(KanaCharacter.id).limit(1))
        if existing_any is None:
            seed_kana_characters(db)
            kana_char = db.scalar(
                select(KanaCharacter).where(
                    KanaCharacter.script == script,
                    KanaCharacter.character == target_kana,
                )
            )

    if kana_char is not None:
        card = db.scalar(
            select(KanaSrsCard).where(
                KanaSrsCard.user_id == user_id,
                KanaSrsCard.kana_id == kana_char.id,
            )
        )
        if card is None:
            card = KanaSrsCard(
                user_id=user_id,
                kana_id=kana_char.id,
                state="new",
                ease_factor=2.5,
                interval_days=0,
                repetitions=0,
                lapses=0,
                due_at=now_utc,
            )
            db.add(card)
            db.flush()
        rating = "good" if is_correct else "again"
        nxt = apply_sm2(
            Sm2State(
                state=card.state,
                ease_factor=card.ease_factor,
                interval_days=card.interval_days,
                repetitions=card.repetitions,
                lapses=card.lapses,
                due_at=card.due_at,
            ),
            rating=rating,
            now=now_utc,
        )
        card.state = nxt.state
        card.ease_factor = nxt.ease_factor
        card.interval_days = nxt.interval_days
        card.repetitions = nxt.repetitions
        card.lapses = nxt.lapses
        card.due_at = nxt.due_at
        card.last_reviewed_at = now_utc
        db.add(
            KanaReviewLog(
                user_id=user_id,
                card_id=card.id,
                is_correct=is_correct,
                rating=rating,
                reviewed_at=now_utc,
            )
        )

    record_mistake_outcome(
        db,
        user_id,
        item_type="kana",
        item_key=f"kana_course:{script}:{target_kana}",
        source_item_id=f"{script}:{target_kana}",
        is_correct=is_correct,
        prompt=f"Reading for {script} 「{target_kana}」",
        japanese=target_kana,
        reading=romaji,
        expected_answer=romaji,
        explanation=f"「{target_kana}」is pronounced '{romaji}' ({script}).",
        jlpt_level=5,
        category=script,
        now_utc=now_utc,
    )


def check_kana_practice_answer(
    db: Session,
    user_id,
    script: KanaScript,
    slug: str,
    payload: KanaPracticeCheckRequest,
) -> KanaPracticeCheckResponse:
    _find_lesson(script, slug)
    is_correct, expected, romaji, explanation = _evaluate_answer(
        script, payload.kind, payload.target_kana, payload.user_answer
    )
    now = datetime.now(timezone.utc)
    skill = "recall" if payload.kind == "recall_type" else "recognition"
    _record_kana_mastery_outcome(
        db,
        user_id,
        script,
        payload.target_kana,
        romaji,
        is_correct,
        skill,
        now,
    )
    db.commit()
    return KanaPracticeCheckResponse(
        is_correct=is_correct,
        expected_answer=expected,
        target_kana=payload.target_kana,
        romaji=romaji,
        explanation=explanation,
    )


def submit_kana_assessment(
    db: Session,
    user_id,
    script: KanaScript,
    slug: str,
    payload: KanaAssessmentSubmitRequest,
) -> KanaAssessmentSubmitResponse:
    idx, lesson, lessons = _find_lesson(script, slug)
    progress_by_slug = _load_progress_map(db, user_id, script)
    st = _lesson_status(idx, lessons, progress_by_slug)
    if st == "locked":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Complete the previous kana lesson first.",
        )
    if not payload.answers:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Assessment submission cannot be empty.",
        )

    now = datetime.now(timezone.utc)
    results: list[KanaAssessmentResultItem] = []
    missed_targets: list[str] = []
    correct_count = 0

    for ans in payload.answers:
        is_correct, expected, romaji, _ = _evaluate_answer(
            script, ans.kind, ans.target_kana, ans.user_answer
        )
        if is_correct:
            correct_count += 1
        else:
            if ans.target_kana not in missed_targets:
                missed_targets.append(ans.target_kana)
        skill = "recall" if ans.kind == "recall_type" else "recognition"
        _record_kana_mastery_outcome(
            db,
            user_id,
            script,
            ans.target_kana,
            romaji,
            is_correct,
            skill,
            now,
        )
        results.append(
            KanaAssessmentResultItem(
                exercise_id=ans.exercise_id,
                target_kana=ans.target_kana,
                user_answer=ans.user_answer,
                expected_answer=expected,
                romaji=romaji,
                is_correct=is_correct,
            )
        )

    total_count = len(payload.answers)
    score = round((correct_count / total_count) * 100)
    passing_score = int(lesson.get("passing_score", 85))
    passed = score >= passing_score

    # Build weak_characters list for targeted review
    weak_characters: list[KanaWeakCharacterOut] = []
    for t in missed_targets:
        char_obj, vocab_obj = _lookup_target_info(script, t)
        if char_obj:
            weak_characters.append(
                KanaWeakCharacterOut(
                    kana=char_obj["kana"],
                    romaji=char_obj["romaji"],
                    sound_tip=char_obj["sound_tip"],
                    mnemonic=char_obj["mnemonic"],
                )
            )
        elif vocab_obj:
            weak_characters.append(
                KanaWeakCharacterOut(
                    kana=vocab_obj["word"],
                    romaji=vocab_obj["romaji"],
                    sound_tip=f"Means \"{vocab_obj['meaning']}\"",
                    mnemonic=_format_breakdown(vocab_obj["breakdown"]),
                )
            )

    existing_prog = _progress_for_lesson(lesson, progress_by_slug)
    best_score: int | None = existing_prog.score if existing_prog else None
    xp_gained = 0
    unlocked_next_slug: str | None = None

    if passed:
        xp_reward = int(lesson.get("xp_reward", 30))
        if existing_prog is None:
            new_prog = LearningPathProgress(
                user_id=user_id,
                chapter_number=0,
                lesson_slug=_progress_slug(script, slug),
                score=score,
                completed_at=now,
            )
            db.add(new_prog)
            best_score = score
            xp_gained = xp_reward
        else:
            # Never erase highest score on retakes
            existing_prog.score = max(existing_prog.score, score)
            best_score = existing_prog.score
            xp_gained = max(10, xp_reward // 3)

        record_meaningful_activity(
            db,
            user_id,
            source_type="kana",
            source_id=f"kana_course:{script}:{slug}",
            xp_amount=xp_gained,
            is_lesson=True,
            now_utc=now,
        )
        if idx + 1 < len(lessons):
            unlocked_next_slug = lessons[idx + 1]["slug"]
    else:
        # Still record small meaningful study XP for effort without unlocking
        record_meaningful_activity(
            db,
            user_id,
            source_type="kana",
            source_id=f"kana_course_attempt:{script}:{slug}",
            xp_amount=5,
            is_review=True,
            now_utc=now,
        )
        xp_gained = 5

    db.commit()

    return KanaAssessmentSubmitResponse(
        score=score,
        passing_score=passing_score,
        passed=passed,
        correct_count=correct_count,
        total_count=total_count,
        best_score=best_score,
        unlocked_next_slug=unlocked_next_slug,
        xp_gained=xp_gained,
        results=results,
        weak_characters=weak_characters,
    )


def complete_kana_course_lesson(
    db: Session,
    user_id,
    script: KanaScript,
    slug: str,
    practice_score: int = 100,
) -> KanaAssessmentSubmitResponse:
    """Mark an individual Kana course lesson complete after Teach -> Practice -> Review
    without requiring a formal per-lesson mastery test, preserving existing highest scores."""
    idx, lesson, lessons = _find_lesson(script, slug)
    progress_by_slug = _load_progress_map(db, user_id, script)
    st = _lesson_status(idx, lessons, progress_by_slug)
    if st == "locked":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Complete the previous kana lesson first.",
        )

    now = datetime.now(timezone.utc)
    clamped_score = max(0, min(100, int(practice_score)))
    existing_prog = _progress_for_lesson(lesson, progress_by_slug)
    xp_reward = int(lesson.get("xp_reward", 30))

    if existing_prog is None:
        db.add(
            LearningPathProgress(
                user_id=user_id,
                chapter_number=0,
                lesson_slug=_progress_slug(script, slug),
                score=clamped_score,
                completed_at=now,
            )
        )
        best_score = clamped_score
        xp_gained = xp_reward
    else:
        existing_prog.score = max(existing_prog.score, clamped_score)
        best_score = existing_prog.score
        xp_gained = max(10, xp_reward // 3)

    record_meaningful_activity(
        db,
        user_id,
        source_type="kana",
        source_id=f"kana_course:{script}:{slug}",
        xp_amount=xp_gained,
        is_lesson=True,
        now_utc=now,
    )
    db.commit()

    unlocked_next_slug = lessons[idx + 1]["slug"] if idx + 1 < len(lessons) else None
    return KanaAssessmentSubmitResponse(
        score=clamped_score,
        passing_score=0,
        passed=True,
        correct_count=clamped_score,
        total_count=100,
        best_score=best_score,
        unlocked_next_slug=unlocked_next_slug,
        xp_gained=xp_gained,
        results=[],
        weak_characters=[],
    )
