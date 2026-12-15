"""Service layer for Tulumi Speaking Studio: speech evaluation, AI conversation/roleplay, and mastery."""

from __future__ import annotations

from datetime import datetime, timezone
from difflib import SequenceMatcher
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.data.speaking_curriculum import (
    CONVERSATION_BY_SLUG,
    CONVERSATION_SCENARIOS,
    PICTURE_PROMPTS,
    PRONUNCIATION_ITEMS,
    QA_PROMPTS,
    ROLEPLAY_BY_ID,
    ROLEPLAY_CHARACTERS,
    SHADOWING_DRILLS,
)
from app.models.arcade import ItemMastery
from app.models.speaking import SpeakingScenarioProgress, SpeakingSessionLog
from app.models.vocab_kanji import VocabItem, VocabSrsCard
from app.schemas.speaking import (
    ConversationScenarioOut,
    ConversationTurnRequest,
    ConversationTurnResponse,
    PicturePromptOut,
    PronunciationItemOut,
    QaPromptOut,
    RoleplayCharacterOut,
    ShadowingDrillOut,
    SpeakingEvaluateRequest,
    SpeakingEvaluateResponse,
    SpeakingFeedbackOut,
    SpeakingOverviewResponse,
    SpeakingStatsOut,
    SpeakingVocabRefOut,
)
from app.services.audio import normalize_japanese_key, to_hiragana
from app.services.engagement import get_or_create_profile, local_today, record_meaningful_activity
from app.services.srs_mistakes import record_mistake_outcome

HONEST_LIMITATION_NOTE = (
    "Feedback is generated from Japanese speech-to-text transcript comparison, grammar/particle "
    "checks, and utterance length. Acoustic pitch-accent and phoneme-level scoring are not yet "
    "implemented—listen back to your recording alongside the native speaker to refine intonation."
)

LEVEL_TO_JLPT = {"beginner": 5, "n5": 5, "n4": 4, "n3": 3}


def _update_speaking_mastery(
    db: Session,
    user_id: Any,
    *,
    item_type: str,
    item_id: str,
    is_correct: bool,
    today_date,
) -> None:
    """Track speaking mastery separately under skill='speaking' in ItemMastery."""
    norm_type = item_type if item_type in ("kana", "vocab", "kanji", "grammar", "sentence") else "sentence"
    trimmed = item_id[:96]
    row = db.scalar(
        select(ItemMastery).where(
            ItemMastery.user_id == user_id,
            ItemMastery.item_type == norm_type,
            ItemMastery.item_id == trimmed,
            ItemMastery.skill == "speaking",
        )
    )
    now = datetime.now(timezone.utc)
    if row is None:
        row = ItemMastery(
            user_id=user_id,
            item_type=norm_type,
            item_id=trimmed,
            skill="speaking",
            attempts=0,
            correct=0,
            mastery_score=0.0,
            streak=0,
            distinct_correct_days=0,
            last_correct_date=None,
            is_mastered=False,
            last_practiced_at=now,
        )
        db.add(row)
        db.flush()

    row.attempts += 1
    row.last_practiced_at = now
    if is_correct:
        row.correct += 1
        row.streak += 1
        if row.last_correct_date != today_date:
            row.distinct_correct_days += 1
            row.last_correct_date = today_date
    else:
        row.streak = 0

    acc = row.correct / max(1, row.attempts)
    row.mastery_score = round(min(1.0, acc * 0.7 + min(row.streak, 5) * 0.06), 3)
    row.is_mastered = row.attempts >= 2 and acc >= 0.75


def _build_structured_feedback(
    *,
    recognized: str,
    target_japanese: str,
    target_reading: str,
    expected_keywords: list[str],
    expected_particles: list[str],
    expected_register: str,
    mode: str,
    speaking_seconds: int,
) -> tuple[int, list[str], list[str], SpeakingFeedbackOut]:
    """Produce honest, actionable 6-axis feedback from the recognized Japanese transcript."""
    norm_rec = normalize_japanese_key(recognized)
    hira_rec = to_hiragana(norm_rec)
    norm_target = normalize_japanese_key(target_japanese)
    hira_target = to_hiragana(normalize_japanese_key(target_reading or target_japanese))

    # 1. Similarity / keyword coverage score
    matched_kw: list[str] = []
    missed_kw: list[str] = []
    for kw in expected_keywords:
        h_kw = to_hiragana(normalize_japanese_key(kw))
        if not h_kw:
            continue
        if h_kw in hira_rec or normalize_japanese_key(kw) in norm_rec:
            matched_kw.append(kw)
        else:
            missed_kw.append(kw)

    if mode == "pronunciation" and hira_target:
        sim_hira = SequenceMatcher(None, hira_rec, hira_target).ratio()
        sim_exact = SequenceMatcher(None, norm_rec, norm_target).ratio() if norm_target else sim_hira
        match_score = round(max(sim_hira, sim_exact) * 100)
    else:
        # Open-ended modes (conversation, roleplay, picture, qa): combine keyword hits + Japanese sentence structure
        has_polite = any(end in hira_rec for end in ("です", "ます", "ました", "ません", "ください", "でしょう"))
        has_particle = any(p in hira_rec for p in ("は", "が", "を", "に", "で", "へ", "と", "の", "も"))
        base = 55 if len(norm_rec) >= 4 else 35
        if has_polite:
            base += 15
        if has_particle:
            base += 15
        if expected_keywords:
            kw_ratio = len(matched_kw) / len(expected_keywords)
            base = round(base * 0.55 + kw_ratio * 100 * 0.45)
        elif len(norm_rec) >= 10:
            base += 10
        match_score = min(100, max(20, base))

    # 2. Grammar & particle feedback
    missing_particles = [
        p for p in expected_particles if p not in norm_rec and p not in hira_rec
    ]
    if missing_particles:
        grammar_fb = (
            f"Check your particles: {'、'.join(missing_particles)} did not appear in the recognized speech. "
            "Pronounce particles clearly right after the noun."
        )
    elif any(p in hira_rec for p in ("は", "が", "を", "に", "で", "と", "の")):
        grammar_fb = "Nice particle usage—your sentence connects nouns and actions naturally."
    else:
        grammar_fb = "Try connecting your ideas with a core particle (は, を, に, or で) to form a complete sentence."

    # 3. Vocabulary feedback
    if expected_keywords:
        if matched_kw and not missed_kw:
            vocab_fb = f"Great vocabulary coverage! You used all target words: {', '.join(matched_kw)}."
        elif matched_kw:
            vocab_fb = (
                f"Good use of {', '.join(matched_kw)}. "
                f"Next time try weaving in: {', '.join(missed_kw[:3])}."
            )
        else:
            vocab_fb = f"Try incorporating key vocabulary from the prompt such as {', '.join(missed_kw[:3])}."
    else:
        vocab_fb = (
            "Good lexical variety for your level."
            if len(norm_rec) >= 8
            else "Try adding one descriptive word (adjective, time, or place) to expand your vocabulary."
        )

    # 4. Word choice & politeness register
    is_polite = any(end in hira_rec for end in ("です", "ます", "ました", "ません", "ください", "ございます"))
    if expected_register in ("polite", "keigo") and not is_polite and len(norm_rec) >= 4:
        word_choice_fb = (
            "This scenario expects polite Japanese (です/ます form). Try finishing your verb or noun with です or ます."
        )
    elif expected_register == "casual" and is_polite:
        word_choice_fb = (
            "Polite です/ます is always safe, though with a close Japanese friend you can also practice casual plain form!"
        )
    else:
        word_choice_fb = f"Natural register choice for a {expected_register} Japanese conversation."

    # 5. Sentence structure
    if len(norm_rec) < 4:
        structure_fb = "Very short utterance—try building a full [Topic + は + Object/Place + Verb] sentence."
    elif is_polite or any(end in hira_rec for end in ("よ", "ね", "か", "た", "る", "い")):
        structure_fb = "Solid Japanese sentence framing with a clear predicate ending."
    else:
        structure_fb = "Your phrase is understandable; try closing with a clear verb or です predicate."

    # 6. Pronunciation (strictly honest transcript-clarity feedback)
    if mode == "pronunciation":
        if match_score >= 85:
            pron_fb = (
                f"Speech recognition matched {match_score}% of the target Japanese—very clear articulation! "
                "Replay your recording beside the native voice to check vowel lengths and rhythm."
            )
        else:
            pron_fb = (
                f"Speech recognition matched {match_score}% of the target. "
                "Slow down slightly on long vowels and small っ pauses, then listen to the native recording and try again."
            )
    else:
        pron_fb = (
            f"Japanese speech recognition captured 「{recognized}」 cleanly. "
            "Use the playback button to compare your cadence with the native audio."
        )

    # 7. Fluency
    if speaking_seconds > 0 and len(norm_rec) >= 8:
        chars_per_sec = len(norm_rec) / max(1, speaking_seconds)
        if chars_per_sec >= 2.2:
            fluency_fb = "Smooth, natural speaking pace with good phrase continuity."
        else:
            fluency_fb = "Steady, careful pace—try shadowing the model phrase once to build smoother rhythm."
    else:
        fluency_fb = "Good start! Speaking full multi-word clauses aloud builds conversational fluency fastest."

    return (
        match_score,
        matched_kw,
        missed_kw,
        SpeakingFeedbackOut(
            grammar=grammar_fb,
            vocabulary=vocab_fb,
            word_choice=word_choice_fb,
            sentence_structure=structure_fb,
            pronunciation=pron_fb,
            fluency=fluency_fb,
            limitation_note=HONEST_LIMITATION_NOTE,
        ),
    )


def get_speaking_overview(db: Session, user_id: Any) -> SpeakingOverviewResponse:
    """Return all 6 Speaking Studio modes, studied-vocab pronunciation items, and speaking stats."""
    prog_rows = db.scalars(
        select(SpeakingScenarioProgress).where(SpeakingScenarioProgress.user_id == user_id)
    ).all()
    prog_by_slug = {r.scenario_slug: r for r in prog_rows}

    # Pull up to 4 recently studied vocab items from VocabSrsCard so Speaking builds on what user studied!
    studied_vocab_rows = db.execute(
        select(VocabItem)
        .join(VocabSrsCard, VocabSrsCard.vocab_id == VocabItem.id)
        .where(VocabSrsCard.user_id == user_id, VocabSrsCard.repetitions > 0)
        .order_by(VocabSrsCard.last_reviewed_at.desc().nullslast())
        .limit(4)
    ).scalars().all()

    pron_items: list[PronunciationItemOut] = []
    for v in studied_vocab_rows:
        lvl = "n5" if v.jlpt_level >= 5 else ("n4" if v.jlpt_level == 4 else "n3")
        pron_items.append(
            PronunciationItemOut(
                id=f"studied-vocab-{v.id}",
                level=lvl,  # type: ignore[arg-type]
                japanese=v.word,
                reading=v.reading or v.word,
                english=v.meaning,
                focus="From your studied vocabulary—speak it clearly and check your recording!",
                expected_particles=[],
                from_studied_vocab=True,
            )
        )
    for item in PRONUNCIATION_ITEMS:
        pron_items.append(PronunciationItemOut(**item))

    # Saved vocab lookup for conversation key_vocab
    saved_terms = set(
        db.scalars(
            select(VocabItem.word)
            .join(VocabSrsCard, VocabSrsCard.vocab_id == VocabItem.id)
            .where(VocabSrsCard.user_id == user_id)
        ).all()
    )

    conv_out: list[ConversationScenarioOut] = []
    for sc in CONVERSATION_SCENARIOS:
        p = prog_by_slug.get(sc["slug"])
        conv_out.append(
            ConversationScenarioOut(
                slug=sc["slug"],
                title=sc["title"],
                jp_title=sc["jp_title"],
                level=sc["level"],
                register=sc["register"],
                description=sc["description"],
                opening_japanese=sc["opening_japanese"],
                opening_reading=sc["opening_reading"],
                opening_english=sc["opening_english"],
                key_vocab=[
                    SpeakingVocabRefOut(
                        word=v["word"],
                        reading=v["reading"],
                        meaning=v["meaning"],
                        jlpt=v.get("jlpt", 5),
                        saved_to_srs=v["word"] in saved_terms,
                    )
                    for v in sc.get("key_vocab", [])
                ],
                total_turns=len(sc["turns"]),
                completed=bool(p and p.completed),
                best_score=p.best_score if p else 0,
            )
        )

    roleplay_out: list[RoleplayCharacterOut] = []
    for ch in ROLEPLAY_CHARACTERS:
        p = prog_by_slug.get(ch["id"])
        roleplay_out.append(
            RoleplayCharacterOut(
                id=ch["id"],
                name=ch["name"],
                jp_name=ch["jp_name"],
                role=ch["role"],
                register=ch["register"],
                level=ch["level"],
                avatar_emoji=ch["avatar_emoji"],
                description=ch["description"],
                opening_japanese=ch["opening_japanese"],
                opening_reading=ch["opening_reading"],
                opening_english=ch["opening_english"],
                total_turns=len(ch["turns"]),
                completed=bool(p and p.completed),
                best_score=p.best_score if p else 0,
            )
        )

    pic_out: list[PicturePromptOut] = []
    for pic in PICTURE_PROMPTS:
        p = prog_by_slug.get(pic["slug"])
        pic_out.append(
            PicturePromptOut(
                **pic,
                completed=bool(p and p.completed),
                best_score=p.best_score if p else 0,
            )
        )

    logs = db.scalars(
        select(SpeakingSessionLog).where(SpeakingSessionLog.user_id == user_id)
    ).all()
    total_sessions = len(logs)
    total_seconds = sum(l.speaking_seconds for l in logs)
    avg_match = (
        round(sum(l.avg_match_score for l in logs) / total_sessions)
        if total_sessions > 0
        else 0
    )
    completed_scenarios = sum(1 for r in prog_rows if r.completed)
    spoken_mastered = int(
        db.scalar(
            select(func.count(ItemMastery.id)).where(
                ItemMastery.user_id == user_id,
                ItemMastery.skill == "speaking",
                ItemMastery.correct > 0,
            )
        )
        or 0
    )

    return SpeakingOverviewResponse(
        pronunciation_items=pron_items,
        conversation_scenarios=conv_out,
        roleplay_characters=roleplay_out,
        picture_prompts=pic_out,
        qa_prompts=[QaPromptOut(**q) for q in QA_PROMPTS],
        shadowing_drills=[ShadowingDrillOut(**s) for s in SHADOWING_DRILLS],
        stats=SpeakingStatsOut(
            total_sessions=total_sessions,
            total_speaking_seconds=total_seconds,
            avg_match_score=avg_match,
            completed_scenarios=completed_scenarios,
            spoken_items_mastered=spoken_mastered,
        ),
    )


def evaluate_speaking_attempt(
    db: Session, user_id: Any, payload: SpeakingEvaluateRequest
) -> SpeakingEvaluateResponse:
    """Evaluate a spoken attempt (Pronunciation, Picture Speaking, Q&A, Shadowing) and update speaking mastery."""
    profile = get_or_create_profile(db, user_id)
    today = local_today(profile.timezone)

    match_score, matched_kw, missed_kw, feedback = _build_structured_feedback(
        recognized=payload.recognized_text,
        target_japanese=payload.target_japanese,
        target_reading=payload.target_reading,
        expected_keywords=payload.expected_keywords,
        expected_particles=payload.expected_particles,
        expected_register=payload.expected_register,
        mode=payload.mode,
        speaking_seconds=payload.speaking_seconds,
    )
    passed = match_score >= 70

    item_key = f"speaking:{payload.mode}:{payload.item_id}"
    _update_speaking_mastery(
        db,
        user_id,
        item_type="sentence",
        item_id=item_key,
        is_correct=passed,
        today_date=today,
    )

    if not passed and payload.target_japanese:
        record_mistake_outcome(
            db,
            user_id,
            item_type="sentence",
            item_key=item_key,
            source_item_id=payload.item_id,
            is_correct=False,
            prompt=f"Speaking ({payload.mode.title()})",
            japanese=payload.target_japanese,
            reading=payload.target_reading or payload.target_japanese,
            expected_answer=payload.target_japanese,
            user_answer=payload.recognized_text,
            explanation=feedback.grammar,
            jlpt_level=LEVEL_TO_JLPT.get(payload.level, 5),
            category="speaking",
        )
    elif passed and payload.target_japanese:
        record_mistake_outcome(
            db,
            user_id,
            item_type="sentence",
            item_key=item_key,
            source_item_id=payload.item_id,
            is_correct=True,
            prompt=f"Speaking ({payload.mode.title()})",
            japanese=payload.target_japanese,
            reading=payload.target_reading or payload.target_japanese,
            expected_answer=payload.target_japanese,
            user_answer=payload.recognized_text,
            explanation=feedback.grammar,
            jlpt_level=LEVEL_TO_JLPT.get(payload.level, 5),
            category="speaking",
        )

    # Update scenario progress for picture prompts
    prog = db.scalar(
        select(SpeakingScenarioProgress).where(
            SpeakingScenarioProgress.user_id == user_id,
            SpeakingScenarioProgress.scenario_slug == payload.item_id,
        )
    )
    first_pass = False
    if prog is None:
        prog = SpeakingScenarioProgress(
            user_id=user_id,
            scenario_slug=payload.item_id,
            mode=payload.mode,
            level=payload.level,
            completed=False,
            best_score=0,
            attempts=0,
            speaking_seconds=0,
        )
        db.add(prog)
        db.flush()

    prog.attempts += 1
    prog.best_score = max(prog.best_score, match_score)
    prog.speaking_seconds += payload.speaking_seconds
    if passed and not prog.completed:
        prog.completed = True
        prog.completed_at = datetime.now(timezone.utc)
        first_pass = True

    xp_awarded = 15 if first_pass else (5 if passed else 0)
    db.add(
        SpeakingSessionLog(
            user_id=user_id,
            mode=payload.mode,
            scenario_slug=payload.item_id,
            level=payload.level,
            turns_completed=1,
            avg_match_score=match_score,
            speaking_seconds=payload.speaking_seconds,
            xp_awarded=xp_awarded,
            feedback_summary={"grammar": feedback.grammar, "match_score": match_score},
        )
    )

    record_meaningful_activity(
        db,
        user_id,
        source_type="speaking_practice",
        source_id=item_key,
        xp_amount=xp_awarded,
        is_review=True,
    )
    db.commit()
    db.refresh(profile)

    return SpeakingEvaluateResponse(
        match_score=match_score,
        passed=passed,
        recognized_text=payload.recognized_text,
        matched_keywords=matched_kw,
        missed_keywords=missed_kw,
        feedback=feedback,
        xp_awarded=xp_awarded,
        total_xp=profile.total_xp,
        current_streak=profile.current_streak,
    )


def handle_conversation_turn(
    db: Session, user_id: Any, payload: ConversationTurnRequest
) -> ConversationTurnResponse | None:
    """Process one spoken turn in AI Conversation or Roleplay and return a contextual Japanese reply."""
    if payload.mode == "roleplay":
        spec = ROLEPLAY_BY_ID.get(payload.slug_or_character_id)
    else:
        spec = CONVERSATION_BY_SLUG.get(payload.slug_or_character_id)

    if spec is None:
        return None

    turns = spec["turns"]
    turn_idx = min(payload.turn_index, len(turns) - 1)
    turn_data = turns[turn_idx]
    is_final = payload.turn_index >= len(turns) - 1

    expected_kw = [v["word"] for v in spec.get("key_vocab", [])]
    turn_score, _, _, feedback = _build_structured_feedback(
        recognized=payload.user_transcript,
        target_japanese="",
        target_reading="",
        expected_keywords=expected_kw,
        expected_particles=[],
        expected_register=spec.get("register", "polite"),
        mode=payload.mode,
        speaking_seconds=payload.speaking_seconds,
    )

    profile = get_or_create_profile(db, user_id)
    today = local_today(profile.timezone)
    _update_speaking_mastery(
        db,
        user_id,
        item_type="sentence",
        item_id=f"speaking:{payload.mode}:{payload.slug_or_character_id}:t{turn_idx}",
        is_correct=turn_score >= 65,
        today_date=today,
    )

    xp_awarded = 5
    if is_final:
        prog = db.scalar(
            select(SpeakingScenarioProgress).where(
                SpeakingScenarioProgress.user_id == user_id,
                SpeakingScenarioProgress.scenario_slug == payload.slug_or_character_id,
            )
        )
        first_complete = False
        if prog is None:
            prog = SpeakingScenarioProgress(
                user_id=user_id,
                scenario_slug=payload.slug_or_character_id,
                mode=payload.mode,
                level=spec["level"],
                completed=False,
                best_score=0,
                attempts=0,
                speaking_seconds=0,
            )
            db.add(prog)
            db.flush()
        prog.attempts += 1
        prog.best_score = max(prog.best_score, turn_score)
        prog.speaking_seconds += payload.speaking_seconds
        if not prog.completed:
            prog.completed = True
            prog.completed_at = datetime.now(timezone.utc)
            first_complete = True
        xp_awarded = 25 if first_complete else 10

        db.add(
            SpeakingSessionLog(
                user_id=user_id,
                mode=payload.mode,
                scenario_slug=payload.slug_or_character_id,
                level=spec["level"],
                turns_completed=len(turns),
                avg_match_score=turn_score,
                speaking_seconds=payload.speaking_seconds * len(turns),
                xp_awarded=xp_awarded,
                feedback_summary={"register": spec.get("register", "polite")},
            )
        )

    record_meaningful_activity(
        db,
        user_id,
        source_type="speaking_conversation",
        source_id=f"{payload.slug_or_character_id}:t{turn_idx}",
        xp_amount=xp_awarded,
        is_lesson=is_final,
    )
    db.commit()
    db.refresh(profile)

    saved_terms = set(
        db.scalars(
            select(VocabItem.word)
            .join(VocabSrsCard, VocabSrsCard.vocab_id == VocabItem.id)
            .where(VocabSrsCard.user_id == user_id)
        ).all()
    )
    suggested_vocab = [
        SpeakingVocabRefOut(
            word=v["word"],
            reading=v["reading"],
            meaning=v["meaning"],
            jlpt=v.get("jlpt", 5),
            saved_to_srs=v["word"] in saved_terms,
        )
        for v in spec.get("key_vocab", [])
    ]

    return ConversationTurnResponse(
        reply_japanese=turn_data["reply_japanese"],
        reply_reading=turn_data["reply_reading"],
        reply_english=turn_data["reply_english"],
        hint=turn_data.get("hint"),
        is_final_turn=is_final,
        turn_score=turn_score,
        feedback=feedback,
        suggested_vocab=suggested_vocab,
        xp_awarded=xp_awarded,
        total_xp=profile.total_xp,
        current_streak=profile.current_streak,
    )
