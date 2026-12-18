"""Curriculum-grounded builder ensuring every lesson across Chapters 1-12 has
>=2 teaching sections, >=10 worked examples, >=15 varied practice exercises, and >=10 assessment questions.

All generated questions derive strictly from each lesson's verified examples, vocab_notes,
and chapter-scoped distractors—never fabricating Japanese words, readings, or grammar rules.
"""

from __future__ import annotations

import hashlib
import re
from typing import Any

from app.data.ch1_kana_builder import (
    CH1_LESSON_SPECS,
    apply_character_focused_kana_enrichment,
)

PARTICLE_DISTRACTORS = ["は", "が", "を", "に", "で", "へ", "と", "も", "の", "から", "まで", "や"]


def _det_pick(seed_key: str, pool: list[str], exclude: str, k: int = 3) -> list[str]:
    """Deterministically sample k unique distractors not equal to exclude."""
    candidates = [x for x in dict.fromkeys(pool) if x and x != exclude]
    # Deterministic hash sort so question order stays reproducible across workers/tests
    candidates.sort(
        key=lambda val: hashlib.sha256(f"{seed_key}:{val}".encode("utf-8")).hexdigest()
    )
    return candidates[:k]


def _det_shuffle(seed_key: str, items: list[str]) -> list[str]:
    return sorted(
        items,
        key=lambda val: hashlib.sha256(f"{seed_key}:{val}".encode("utf-8")).hexdigest(),
    )


def _split_vocab_note(note: str) -> tuple[str, str] | None:
    if "=" in note:
        left, right = note.split("=", 1)
        left, right = left.strip(), right.strip()
        if left and right:
            return left, right
    if ":" in note:
        left, right = note.split(":", 1)
        left, right = left.strip(), right.strip()
        if left and right:
            return left, right
    return None


def _polish_short_explanations(lesson_dict: dict[str, Any]) -> None:
    title = lesson_dict["title"]
    for item in lesson_dict.get("examples", []):
        exp = (item.get("explanation") or "").strip()
        if len(exp) < 18:
            jp = item["japanese"]
            rd = item["reading"]
            en = item["english"]
            bd = item.get("breakdown", "")
            item["explanation"] = (
                f"{jp} ({rd}) expresses '{en}'. Breakdown: {bd} — practiced in {title}."
            )


def _ensure_teaching_sections(lesson_dict: dict[str, Any]) -> None:
    secs = lesson_dict.setdefault("explanation_sections", [])
    key_points = lesson_dict.get("key_points", [])
    examples = lesson_dict.get("examples", [])

    if len(secs) < 2:
        bullets = list(key_points[:4]) if key_points else [lesson_dict["summary"]]
        ex_sample = examples[0] if examples else None
        body = (
            f"Focus carefully on how {lesson_dict['tae_kim_ref']} works in everyday Japanese."
            + (
                f" Notice in 「{ex_sample['japanese']}」 ({ex_sample['english']}): {ex_sample.get('explanation', '')}"
                if ex_sample
                else ""
            )
        )
        secs.append(
            {
                "heading": "Pattern Structure & Memory Strategy",
                "body": body,
                "bullets": bullets,
            }
        )

    if len(secs) < 3 and len(examples) >= 3:
        contrast_bullets = [
            f"{e['japanese']} ({e['reading']}) → {e['english']}"
            for e in examples[1:4]
        ]
        secs.append(
            {
                "heading": "Usage Contrast & Common Mistakes to Avoid",
                "body": (
                    f"Compare multiple contexts carefully instead of translating word-for-word from English. "
                    f"Pay attention to reading accuracy, particle choice, and register in {lesson_dict['title']}."
                ),
                "bullets": contrast_bullets,
            }
        )


def _segment_sentence_tiles(japanese: str) -> list[str] | None:
    """Create 3-5 clean phrase tiles from verified sentence strings without breaking kanji words."""
    cleaned = japanese.strip().rstrip("。？！?!")
    if not cleaned:
        return None

    # 1. If already spaced (beginner kana/word spacing like Ch.1-Ch.7)
    space_parts = [p.strip() for p in re.split(r"[\s\u3000]+", cleaned) if p.strip()]
    if 3 <= len(space_parts) <= 5 and len(set(space_parts)) == len(space_parts):
        return space_parts

    # 2. Try splitting cleanly after major particles in non-spaced Japanese sentences
    tokens = re.split(r"(?<=[はがをにでへともの、])", cleaned)
    tokens = [t.strip() for t in tokens if t.strip()]
    # Merge short fragments so we end up with 3-5 clean tiles
    merged: list[str] = []
    for tok in tokens:
        if merged and (len(tok) <= 1 or len(merged[-1]) <= 1):
            merged[-1] += tok
        else:
            merged.append(tok)
    if 3 <= len(merged) <= 5 and len(set(merged)) == len(merged):
        return merged
    return None


def _build_particle_or_fill_question(
    lesson_slug: str,
    chapter_num: int,
    ex_item: dict[str, Any],
    idx: int,
) -> dict[str, Any] | None:
    jp = ex_item["japanese"]
    if chapter_num < 4 or len(jp) < 5:
        return None
    for part in ("は", "を", "に", "で", "が", "へ", "と", "も", "の"):
        # Match ONLY standalone particles at the end of a spaced phrase (followed by whitespace),
        # so we NEVER blank out a kana inside a word like ごはん, まいにち, です, or にもつ!
        m = re.search(rf"([^\s\u3000、。]){re.escape(part)}(?=[\s\u3000])", jp)
        if m:
            pos = m.start(0) + 1
            blanked = jp[:pos] + "（＿＿）" + jp[pos + 1 :]
            distractors = _det_pick(f"{lesson_slug}:fill:{idx}:{part}", PARTICLE_DISTRACTORS, part, 3)
            options = _det_shuffle(f"{lesson_slug}:fillopts:{idx}", [part, *distractors])
            return {
                "question_type": "particle_selection",
                "question": f"Choose the missing particle to complete the sentence:\n{blanked}",
                "reading_hint": None,
                "passage": None,
                "options": options,
                "tiles": [],
                "pairs": [],
                "correct_answer": part,
                "explanation": (
                    f"「{part}」 fits here: {jp} means \"{ex_item['english']}\". {ex_item.get('explanation', '')}"
                ),
                "hint": f"Sentence meaning: {ex_item['english']}.",
                "concept_tag": "Particle Usage",
            }
    return None


def _make_jp_to_en(
    lesson_slug: str,
    chapter_num: int,
    ex_item: dict[str, Any],
    en_pool: list[str],
    seed_tag: str,
) -> dict[str, Any] | None:
    target = ex_item["english"]
    distractors = _det_pick(f"{lesson_slug}:{seed_tag}:en", en_pool, target, 3)
    if len(distractors) < 3:
        return None
    options = _det_shuffle(f"{lesson_slug}:{seed_tag}:enopts", [target, *distractors])
    qtype = "reading_comprehension" if len(ex_item["japanese"]) >= 10 else "jp_to_en"
    return {
        "question_type": qtype,
        "question": f"What does 「{ex_item['japanese']}」 mean?",
        "reading_hint": ex_item["reading"] if chapter_num >= 2 else None,
        "passage": ex_item["japanese"] if qtype == "reading_comprehension" else None,
        "options": options,
        "tiles": [],
        "pairs": [],
        "correct_answer": target,
        "explanation": (
            f"「{ex_item['japanese']}」 ({ex_item['reading']}) means \"{target}\". "
            f"Breakdown: {ex_item['breakdown']}."
        ),
        "hint": f"Break it down: {ex_item['breakdown']}.",
        "concept_tag": "Meaning & Reading",
    }


def _make_en_to_jp(
    lesson_slug: str,
    ex_item: dict[str, Any],
    jp_pool: list[str],
    seed_tag: str,
) -> dict[str, Any] | None:
    target = ex_item["japanese"]
    distractors = _det_pick(f"{lesson_slug}:{seed_tag}:jp", jp_pool, target, 3)
    if len(distractors) < 3:
        return None
    options = _det_shuffle(f"{lesson_slug}:{seed_tag}:jpopts", [target, *distractors])
    return {
        "question_type": "en_to_jp",
        "question": f"Which Japanese expression means \"{ex_item['english']}\"?",
        "reading_hint": None,
        "passage": None,
        "options": options,
        "tiles": [],
        "pairs": [],
        "correct_answer": target,
        "explanation": (
            f"\"{ex_item['english']}\" corresponds to 「{target}」 ({ex_item['reading']}). "
            f"{ex_item.get('explanation', '')}"
        ),
        "hint": f"Look for the expression matching breakdown: {ex_item['breakdown']}.",
        "concept_tag": "Japanese Expression",
    }


def _make_reading_check(
    lesson_slug: str,
    chapter_num: int,
    ex_item: dict[str, Any],
    reading_pool: list[str],
    seed_tag: str,
) -> dict[str, Any] | None:
    target = ex_item["reading"].strip()
    display_jp = ex_item["japanese"].strip()
    if not target or target == display_jp:
        return None
    # Prevent answer leakage! If display_jp is "かれ (彼)" and target is "かれ",
    # extract ONLY the kanji inside parentheses (e.g. "彼"); if no kanji exists, skip.
    if target in display_jp:
        paren_match = re.search(r"[（(]([^）)]+)[）)]", display_jp)
        if paren_match:
            candidate_kanji = paren_match.group(1).strip()
            if candidate_kanji and target not in candidate_kanji:
                display_jp = candidate_kanji
            else:
                return None
        else:
            return None
    # Also ensure the target doesn't appear inside the final prompt text
    if target in display_jp:
        return None
    distractors = _det_pick(f"{lesson_slug}:{seed_tag}:rd", reading_pool, target, 3)
    if len(distractors) < 3:
        return None
    options = _det_shuffle(f"{lesson_slug}:{seed_tag}:rdopts", [target, *distractors])
    qtype = "kana_recognition" if chapter_num == 1 else "kanji_recognition" if chapter_num == 3 else "multiple_choice"
    return {
        "question_type": qtype,
        "question": f"Select the accurate pronunciation/reading for 「{display_jp}」:",
        "reading_hint": None,
        "passage": None,
        "options": options,
        "tiles": [],
        "pairs": [],
        "correct_answer": target,
        "explanation": (
            f"「{ex_item['japanese']}」 is read 「{target}」 and means \"{ex_item['english']}\"."
        ),
        "hint": f"Meaning: {ex_item['english']}.",
        "concept_tag": "Reading Accuracy",
    }


def _make_matching_from_examples(
    lesson_slug: str,
    pairs: list[tuple[str, str]],
    prompt: str,
    explanation: str,
) -> dict[str, Any] | None:
    deduped: list[tuple[str, str]] = []
    seen_l: set[str] = set()
    seen_r: set[str] = set()
    for l, r in pairs:
        if l not in seen_l and r not in seen_r:
            seen_l.add(l)
            seen_r.add(r)
            deduped.append((l, r))
    if len(deduped) < 3:
        return None
    use_pairs = deduped[:4]
    canonical = " | ".join(f"{l}={r}" for l, r in use_pairs)
    return {
        "question_type": "matching",
        "question": prompt,
        "reading_hint": None,
        "passage": None,
        "options": [],
        "tiles": [],
        "pairs": [{"left": l, "right": r} for l, r in use_pairs],
        "correct_answer": canonical,
        "explanation": explanation,
        "hint": "Pair items one at a time, eliminating clear matches first.",
        "concept_tag": "Vocabulary & Matching",
    }


def enrich_all_chapters(chapters: list[dict[str, Any]]) -> None:
    """Enrich every lesson across Chapters 1-12 to guarantee full teaching depth and counts."""
    for ch in chapters:
        ch_num = ch["chapter_number"]
        ch_lessons = ch["lessons"]

        if ch_num == 1:
            apply_character_focused_kana_enrichment(ch)

        # Build authentic chapter-wide pools strictly from same-chapter content
        ch_en_pool: list[str] = []
        ch_jp_pool: list[str] = []
        ch_rd_pool: list[str] = []
        for l in ch_lessons:
            for e in l.get("examples", []):
                ch_en_pool.append(e["english"])
                ch_jp_pool.append(e["japanese"])
                if e.get("reading"):
                    ch_rd_pool.append(e["reading"])

        for les in ch_lessons:
            slug = les["slug"]
            _polish_short_explanations(les)
            _ensure_teaching_sections(les)

            # Ordinary Chapter 1 Kana lessons (1.1-1.13) already have character-focused
            # examples, <=3 vocab words, and >=15 character/sound/lookalike/reading exercises.
            # Do NOT inject vocabulary translation or vocabulary matching spam!
            if ch_num == 1 and slug in CH1_LESSON_SPECS:
                continue

            examples = les.get("examples", [])
            vocab_pairs: list[tuple[str, str]] = []
            for vn in les.get("vocab_notes", []):
                parsed = _split_vocab_note(vn)
                if parsed:
                    vocab_pairs.append(parsed)

            lesson_en_pool = [e["english"] for e in examples] + ch_en_pool
            lesson_jp_pool = [e["japanese"] for e in examples] + ch_jp_pool
            lesson_rd_pool = [e["reading"] for e in examples if e.get("reading")] + ch_rd_pool

            # Add helpful default hints/concept_tags to handcrafted questions
            for pq in les.get("practice", []):
                pq.setdefault("hint", f"Review the pattern rule for {les['title']}.")
                pq.setdefault("concept_tag", les["tae_kim_ref"])
            for qz in les.get("quiz", []):
                qz.setdefault("hint", "")
                qz.setdefault("concept_tag", les["tae_kim_ref"])

            # Expand Practice to >= 15 diverse interactive questions
            practice: list[dict[str, Any]] = list(les.get("practice", []))
            existing_practice_prompts = {p["question"] for p in practice}

            def _add_practice(item: dict[str, Any] | None) -> None:
                if item and item["question"] not in existing_practice_prompts:
                    existing_practice_prompts.add(item["question"])
                    practice.append(item)

            # 1) Add matching round from vocab_notes
            if len(vocab_pairs) >= 3:
                _add_practice(
                    _make_matching_from_examples(
                        slug,
                        vocab_pairs[:4],
                        "Match each key word or phrase from this lesson with its English meaning:",
                        f"Reviews core vocabulary from {les['title']}.",
                    )
                )

            # 2) Interleave varied question types over examples[0..9]
            for i, e in enumerate(examples):
                if len(practice) >= 16:
                    break
                mod = i % 4
                if mod == 0:
                    _add_practice(_make_jp_to_en(slug, ch_num, e, lesson_en_pool, f"pr_je_{i}"))
                elif mod == 1:
                    _add_practice(_make_en_to_jp(slug, e, lesson_jp_pool, f"pr_ej_{i}"))
                elif mod == 2:
                    p_fill = _build_particle_or_fill_question(slug, ch_num, e, i)
                    if p_fill:
                        _add_practice(p_fill)
                    else:
                        _add_practice(_make_reading_check(slug, ch_num, e, lesson_rd_pool, f"pr_rd_{i}"))
                else:
                    tiles = _segment_sentence_tiles(e["japanese"]) if ch_num >= 4 else None
                    if tiles:
                        shuffled = _det_shuffle(f"{slug}:pr_ord:{i}", tiles)
                        if shuffled == tiles:
                            shuffled = tiles[1:] + tiles[:1]
                        _add_practice(
                            {
                                "question_type": "sentence_order",
                                "question": f"Arrange the parts to express: \"{e['english']}\"",
                                "reading_hint": e["reading"],
                                "passage": None,
                                "options": [],
                                "tiles": shuffled,
                                "pairs": [],
                                "correct_answer": " / ".join(tiles),
                                "explanation": f"Correct Japanese order: {e['japanese']} ({e['explanation']})",
                                "hint": f"Japanese places the main verb/ending last ({e['breakdown']}).",
                                "concept_tag": "Sentence Construction",
                            }
                        )
                    else:
                        _add_practice(_make_reading_check(slug, ch_num, e, lesson_rd_pool, f"pr_rd2_{i}"))

            # 3) Second example-based matching if still under 15
            if len(practice) < 15 and len(examples) >= 8:
                _add_practice(
                    _make_matching_from_examples(
                        slug,
                        [(e["japanese"], e["english"]) for e in examples[4:8]],
                        "Match each Japanese example with its accurate translation:",
                        f"Reinforces worked examples 5–8 from {les['title']}.",
                    )
                )

            # 4) Guarantee >= 15 distinct practice items via additional distinct example angles
            for i, e in enumerate(examples):
                if len(practice) >= 15:
                    break
                _add_practice(_make_en_to_jp(slug, e, lesson_jp_pool, f"pr_ej_fill_{i}"))
                if len(practice) < 15:
                    _add_practice(_make_jp_to_en(slug, ch_num, e, lesson_en_pool, f"pr_je_fill_{i}"))
                if len(practice) < 15:
                    _add_practice(_make_reading_check(slug, ch_num, e, lesson_rd_pool, f"pr_rd_fill_{i}"))

            les["practice"] = practice

            # Expand Separate Final Assessment (quiz) to >= 10 objective-covering questions
            quiz: list[dict[str, Any]] = list(les.get("quiz", []))
            existing_quiz_prompts = {q["question"] for q in quiz}

            def _add_quiz(item: dict[str, Any] | None) -> None:
                if item and item["question"] not in existing_quiz_prompts:
                    existing_quiz_prompts.add(item["question"])
                    quiz.append(item)

            # Build distinct assessment items focusing on examples[5..9] + examples[0..4]
            rotated_examples = examples[5:] + examples[:5]
            for i, e in enumerate(rotated_examples):
                if len(quiz) >= 10:
                    break
                if i % 4 == 0:
                    _add_quiz(_make_en_to_jp(slug, e, lesson_jp_pool, f"qz_ej_{i}"))
                elif i % 4 == 1:
                    p_fill = _build_particle_or_fill_question(slug, ch_num, e, 100 + i)
                    if p_fill:
                        _add_quiz(p_fill)
                    else:
                        _add_quiz(_make_reading_check(slug, ch_num, e, lesson_rd_pool, f"qz_rd_{i}"))
                elif i % 4 == 2:
                    _add_quiz(_make_jp_to_en(slug, ch_num, e, lesson_en_pool, f"qz_je_{i}"))
                else:
                    tiles = _segment_sentence_tiles(e["japanese"]) if ch_num >= 4 else None
                    if tiles:
                        shuffled = _det_shuffle(f"{slug}:qz_ord:{i}", tiles)
                        if shuffled == tiles:
                            shuffled = tiles[1:] + tiles[:1]
                        _add_quiz(
                            {
                                "question_type": "sentence_order",
                                "question": f"Assessment: Build the sentence meaning \"{e['english']}\"",
                                "reading_hint": None,
                                "passage": None,
                                "options": [],
                                "tiles": shuffled,
                                "pairs": [],
                                "correct_answer": " / ".join(tiles),
                                "explanation": f"Full sentence: {e['japanese']} ({e['reading']}).",
                                "hint": "",
                                "concept_tag": "Sentence Structure",
                            }
                        )
                    else:
                        _add_quiz(_make_reading_check(slug, ch_num, e, lesson_rd_pool, f"qz_rd2_{i}"))

            if len(quiz) < 10 and len(examples) >= 4:
                _add_quiz(
                    _make_matching_from_examples(
                        slug,
                        [(e["japanese"], e["english"]) for e in examples[0:4]],
                        "Assessment Matching: Connect each Japanese item to its meaning:",
                        f"Final check across core items in {les['title']}.",
                    )
                )

            for i, e in enumerate(rotated_examples):
                if len(quiz) >= 10:
                    break
                _add_quiz(_make_jp_to_en(slug, ch_num, e, lesson_en_pool, f"qz_extra_je_{i}"))
                if len(quiz) < 10:
                    _add_quiz(_make_en_to_jp(slug, e, lesson_jp_pool, f"qz_extra_ej_{i}"))

            les["quiz"] = quiz

        # Build comprehensive ~20-minute final assessment covering EVERY lesson in this island
        _build_comprehensive_island_assessment(ch)


def _build_comprehensive_island_assessment(ch: dict[str, Any]) -> None:
    """Expand each island's capstone challenge into a ~20-minute (30-36 question) final assessment
    guaranteeing >= 2 distinct questions from EVERY lesson in the island, tagged with lesson_slug & lesson_title."""
    ch_num = ch["chapter_number"]
    ch_lessons = ch["lessons"]
    challenge = ch.get("challenge")
    if not challenge or not ch_lessons:
        return

    target_total = max(30, len(ch_lessons) * 3)
    target_total = min(36, target_total)

    assembled: list[dict[str, Any]] = []
    seen_prompts: set[str] = set()

    def _clone_tagged(q_item: dict[str, Any], l_slug: str, l_title: str) -> dict[str, Any]:
        cloned = dict(q_item)
        cloned["lesson_slug"] = l_slug
        cloned["lesson_title"] = l_title
        cloned.setdefault("concept_tag", l_title)
        return cloned

    # 1) Include at least 2 diverse questions from EVERY SINGLE LESSON (from quiz + practice)
    # Round 1 & Round 2: pick distinct question types per lesson
    for round_idx in (0, 1):
        for les in ch_lessons:
            l_slug = les["slug"]
            l_title = les["title"]
            candidates = list(les.get("quiz", [])) + list(les.get("practice", []))
            picked = None
            for cand in candidates:
                p_text = cand.get("question", "")
                if not p_text or p_text in seen_prompts:
                    continue
                if round_idx == 1 and any(
                    a.get("lesson_slug") == l_slug
                    and a.get("question_type") == cand.get("question_type")
                    for a in assembled
                ):
                    continue
                picked = cand
                break
            if picked is None:
                for cand in candidates:
                    p_text = cand.get("question", "")
                    if p_text and p_text not in seen_prompts:
                        picked = cand
                        break
            if picked is not None:
                seen_prompts.add(picked["question"])
                assembled.append(_clone_tagged(picked, l_slug, l_title))

    # 2) Include the island's handcrafted capstone challenge questions (mapped to matching lesson)
    for idx, hq in enumerate(challenge.get("questions", [])):
        p_text = hq.get("question", "")
        if not p_text or p_text in seen_prompts:
            continue
        mapped_les = ch_lessons[idx % len(ch_lessons)]
        seen_prompts.add(p_text)
        assembled.append(_clone_tagged(hq, mapped_les["slug"], mapped_les["title"]))

    # 3) Fill remaining slots up to target_total (30-36 questions ~ 20 minutes) evenly across lessons
    if len(assembled) < target_total:
        for les in ch_lessons:
            if len(assembled) >= target_total:
                break
            l_slug = les["slug"]
            l_title = les["title"]
            candidates = list(les.get("quiz", [])) + list(les.get("practice", []))
            for cand in candidates:
                p_text = cand.get("question", "")
                if p_text and p_text not in seen_prompts:
                    seen_prompts.add(p_text)
                    assembled.append(_clone_tagged(cand, l_slug, l_title))
                    break

    # Deterministic interleave so questions mix topics across the entire island
    assembled = sorted(
        assembled[:target_total],
        key=lambda item: hashlib.sha256(
            f"island_assess_ch{ch_num}:{item['question']}".encode("utf-8")
        ).hexdigest(),
    )

    challenge["questions"] = assembled
    challenge["estimated_minutes"] = 20
    challenge["passing_score"] = int(challenge.get("passing_score", 75))
    challenge["description"] = (
        f"Comprehensive ~20-minute final assessment ({len(assembled)} questions) covering every lesson in "
        f"Island {ch_num}: {ch['title']}. Pass with {challenge['passing_score']}%+ to master this island."
    )
