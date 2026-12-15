"""Service layer for Tulumi Writing Studio: separate skill tracking, evaluator, SRS, and Journal."""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.data.writing_curriculum import (
    GUIDED_PROMPT_BY_SLUG,
    GUIDED_WRITING_PROMPTS,
    JOURNAL_DAILY_PROMPTS,
    SENTENCE_CONSTRUCTION_ITEMS,
    SENTENCE_ITEM_BY_ID,
)
from app.models.arcade import ItemMastery
from app.models.vocab_kanji import VocabItem, VocabSrsCard
from app.models.writing import WritingJournalEntry, WritingPracticeLog
from app.schemas.writing import (
    GuidedVocabSuggestionOut,
    GuidedWritingEvaluateRequest,
    GuidedWritingEvaluateResponse,
    GuidedWritingPromptOut,
    HandwritingSubmitRequest,
    HandwritingSubmitResponse,
    JournalDailyPromptOut,
    JournalEntryCreateRequest,
    JournalEntryOut,
    SentenceCheckRequest,
    SentenceCheckResponse,
    SentenceConstructionItemOut,
    VocabSpellingSubmitRequest,
    VocabSpellingSubmitResponse,
    WritingCorrectionMistakeOut,
    WritingOverviewResponse,
    WritingStatsOut,
    WritingVocabDrillItemOut,
)
from app.services.audio import normalize_japanese_key, to_hiragana
from app.services.engagement import get_or_create_profile, local_today, record_meaningful_activity
from app.services.srs_mistakes import record_mistake_outcome


def _update_writing_mastery(
    db: Session,
    user_id: Any,
    *,
    skill: str,
    item_type: str,
    item_id: str,
    is_correct: bool,
    today_date,
) -> None:
    """Track handwriting, spelling, and sentence_construction separately in ItemMastery."""
    trimmed_skill = skill[:24]
    trimmed_id = item_id[:96]
    row = db.scalar(
        select(ItemMastery).where(
            ItemMastery.user_id == user_id,
            ItemMastery.item_type == item_type,
            ItemMastery.item_id == trimmed_id,
            ItemMastery.skill == trimmed_skill,
        )
    )
    now = datetime.now(timezone.utc)
    if row is None:
        row = ItemMastery(
            user_id=user_id,
            item_type=item_type,
            item_id=trimmed_id,
            skill=trimmed_skill,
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


def _analyze_japanese_writing(
    text: str, prompt_slug: str | None = None
) -> tuple[str, list[WritingCorrectionMistakeOut], list[str], list[GuidedVocabSuggestionOut], str]:
    """Analyze learner Japanese writing without discarding their voice.

    Returns (corrected_sentence, mistakes, natural_alternatives, vocab_suggestions, encouragement).
    """
    original = text.strip()
    corrected = original
    mistakes: list[WritingCorrectionMistakeOut] = []

    # 1. Common beginner mistake: writing わ instead of topic particle は after pronouns/common nouns
    topic_wa_pattern = re.compile(r"(わたし|私|ぼく|僕|これ|それ|あれ|きょう|今日|きのう|昨日|あした|明日|かぞく|家族|しゅみ|趣味)わ")
    if topic_wa_pattern.search(corrected):
        corrected = topic_wa_pattern.sub(r"\1は", corrected)
        mistakes.append(
            WritingCorrectionMistakeOut(
                issue="Topic particle 「は」 written as 「わ」",
                explanation="Even though the topic particle is pronounced 'wa', it is always spelled with the hiragana は (ha).",
            )
        )

    # 2. Common beginner mistake: writing お instead of object particle を before common verbs
    obj_o_pattern = re.compile(r"([ぁ-んァ-ヶ一-龯]+)お(たべ|食べ|のみ|飲|み|見|きき|聞|よみ|読|べんきょう|勉強|し)")
    if obj_o_pattern.search(corrected):
        corrected = obj_o_pattern.sub(r"\1を\2", corrected)
        mistakes.append(
            WritingCorrectionMistakeOut(
                issue="Object particle 「を」 written as 「お」",
                explanation="The direct-object particle before a verb is spelled を (wo), not お.",
            )
        )

    # 3. Common い-adjective mistake: いい -> いかった instead of よかった
    if "いかった" in corrected:
        corrected = corrected.replace("いかった", "よかった")
        mistakes.append(
            WritingCorrectionMistakeOut(
                issue="Past tense of いい (good)",
                explanation="いい conjugates from its older stem よ- in past/negative forms: よかった (was good), よくない (not good).",
            )
        )

    # 4. Double copula いです after な-adjectives / nouns (e.g. すきいです -> すきです)
    if "すきいです" in corrected or "きれいでした" not in corrected and "きれいいです" in corrected:
        corrected = corrected.replace("すきいです", "すきです").replace("きれいいです", "きれいです")
        mistakes.append(
            WritingCorrectionMistakeOut(
                issue="Extra 「い」 before です",
                explanation="すき and きれい are な-adjectives—attach です directly (すきです / きれいです).",
            )
        )

    # 5. Missing Japanese sentence-ending punctuation
    if corrected and not corrected.endswith(("。", "！", "？", "!", "?")):
        corrected = f"{corrected}。"
        mistakes.append(
            WritingCorrectionMistakeOut(
                issue="Missing Japanese period 「。」",
                explanation="Standard Japanese sentences close with a full-width period 。.",
            )
        )

    # 6. Check if text contains any core particles
    if len(original) >= 6 and not any(p in corrected for p in ("は", "が", "を", "に", "で", "へ", "と", "の", "も")):
        mistakes.append(
            WritingCorrectionMistakeOut(
                issue="No connecting particles detected",
                explanation="Use particles like は (topic), を (object), に (time/destination), or で (place of action) to link words clearly.",
            )
        )

    prompt = GUIDED_PROMPT_BY_SLUG.get(prompt_slug or "")
    alternatives = list(prompt["natural_alternatives"]) if prompt else [
        "とてもよく書けています！接続詞（それから、でも、だから）を足すとさらに自然になります。",
    ]
    suggestions = (
        [GuidedVocabSuggestionOut(**v) for v in prompt["suggested_vocab"]]
        if prompt
        else [
            GuidedVocabSuggestionOut(word="それから", reading="それから", meaning="and then / after that", jlpt=5),
            GuidedVocabSuggestionOut(word="とても", reading="とても", meaning="very", jlpt=5),
            GuidedVocabSuggestionOut(word="毎日", reading="まいにち", meaning="every day", jlpt=5),
        ]
    )

    if not mistakes:
        encouragement = (
            "Great Japanese writing! Your particles, spelling, and sentence endings look clean and natural."
        )
    else:
        encouragement = (
            f"Nice work expressing your own ideas in Japanese! Review the {len(mistakes)} focused tip"
            f"{'s' if len(mistakes) != 1 else ''} below while keeping your original meaning intact."
        )

    return corrected, mistakes, alternatives, suggestions, encouragement


def get_writing_overview(db: Session, user_id: Any) -> WritingOverviewResponse:
    """Return Writing Studio drills, prompts, and separate stats for handwriting/spelling/sentences."""
    # Pull learner's studied vocab first, then top N5 vocab for Vocabulary Writing drills
    studied = db.execute(
        select(VocabItem)
        .join(VocabSrsCard, VocabSrsCard.vocab_id == VocabItem.id)
        .where(VocabSrsCard.user_id == user_id)
        .order_by(VocabSrsCard.due_at.asc())
        .limit(8)
    ).scalars().all()
    vocab_list = list(studied)
    if len(vocab_list) < 10:
        existing_ids = {v.id for v in vocab_list}
        extras = db.scalars(
            select(VocabItem)
            .where(VocabItem.jlpt_level == 5)
            .order_by(VocabItem.frequency_rank.asc())
            .limit(15)
        ).all()
        for ex in extras:
            if ex.id not in existing_ids and len(vocab_list) < 12:
                vocab_list.append(ex)

    vocab_drills = [
        WritingVocabDrillItemOut(
            vocab_id=v.id,
            word=v.word,
            reading=v.reading or v.word,
            meaning=v.meaning,
            jlpt_level=v.jlpt_level,
        )
        for v in vocab_list
    ]

    # Compute separate statistics for handwriting, spelling, sentence_construction, and journal
    hw_mastered = int(
        db.scalar(
            select(func.count(ItemMastery.id)).where(
                ItemMastery.user_id == user_id,
                ItemMastery.skill == "handwriting",
                ItemMastery.correct > 0,
            )
        )
        or 0
    )

    logs = db.scalars(
        select(WritingPracticeLog).where(WritingPracticeLog.user_id == user_id)
    ).all()

    hw_logs = [l for l in logs if l.skill_domain == "handwriting"]
    sp_logs = [l for l in logs if l.skill_domain == "spelling"]
    sc_logs = [l for l in logs if l.skill_domain == "sentence_construction"]

    sp_acc = (
        round((sum(1 for l in sp_logs if l.passed) / len(sp_logs)) * 100)
        if sp_logs
        else 0
    )
    sc_acc = (
        round((sum(1 for l in sc_logs if l.passed) / len(sc_logs)) * 100)
        if sc_logs
        else 0
    )

    journal_count = int(
        db.scalar(
            select(func.count(WritingJournalEntry.id)).where(
                WritingJournalEntry.user_id == user_id
            )
        )
        or 0
    )

    if hw_mastered < 5:
        rec_stage = "Kana Handwriting"
    elif len(sp_logs) < 3:
        rec_stage = "Vocabulary Writing"
    elif len(sc_logs) < 3:
        rec_stage = "Sentence Construction"
    else:
        rec_stage = "Guided Writing & Journal"

    return WritingOverviewResponse(
        vocab_drills=vocab_drills,
        sentence_items=[SentenceConstructionItemOut(**s) for s in SENTENCE_CONSTRUCTION_ITEMS],
        guided_prompts=[GuidedWritingPromptOut(**p) for p in GUIDED_WRITING_PROMPTS],
        journal_prompts=[JournalDailyPromptOut(**j) for j in JOURNAL_DAILY_PROMPTS],
        stats=WritingStatsOut(
            handwriting_mastered=hw_mastered,
            handwriting_attempts=len(hw_logs),
            spelling_accuracy_pct=sp_acc,
            spelling_attempts=len(sp_logs),
            sentence_accuracy_pct=sc_acc,
            sentence_attempts=len(sc_logs),
            journal_entries_count=journal_count,
            recommended_stage=rec_stage,
        ),
    )


def submit_handwriting(
    db: Session, user_id: Any, payload: HandwritingSubmitRequest
) -> HandwritingSubmitResponse:
    """Record a Kana or Kanji handwriting attempt with stroke-order feedback."""
    profile = get_or_create_profile(db, user_id)
    today = local_today(profile.timezone)

    base_pct = round((payload.correct_strokes / max(1, payload.stroke_count)) * 100)
    penalty = min(30, payload.wrong_order_count * 10)
    score_pct = max(0, min(100, base_pct - penalty))
    passed = payload.correct_strokes >= payload.stroke_count and score_pct >= 75

    item_type = "kanji" if payload.script_type == "kanji" else "kana"
    _update_writing_mastery(
        db,
        user_id,
        skill="handwriting",
        item_type=item_type,
        item_id=f"hw:{payload.script_type}:{payload.character}",
        is_correct=passed,
        today_date=today,
    )

    if not passed:
        record_mistake_outcome(
            db,
            user_id,
            item_type=item_type,
            item_key=f"writing:hw:{payload.character}",
            source_item_id=payload.character,
            is_correct=False,
            prompt=f"Handwriting ({payload.script_type})",
            japanese=payload.character,
            reading=payload.character,
            expected_answer=f"{payload.stroke_count} strokes in order",
            user_answer=f"{payload.correct_strokes}/{payload.stroke_count} strokes",
            explanation="Practice the stroke animation once more, focusing on stroke direction and order.",
            jlpt_level=5,
            category="writing",
        )

    xp_awarded = 15 if (passed and payload.mode == "independent") else (10 if passed else 0)
    db.add(
        WritingPracticeLog(
            user_id=user_id,
            skill_domain="handwriting",
            item_id=payload.character,
            level=payload.level,
            score_pct=score_pct,
            passed=passed,
            xp_awarded=xp_awarded,
            details={
                "script_type": payload.script_type,
                "mode": payload.mode,
                "wrong_order_count": payload.wrong_order_count,
            },
        )
    )
    record_meaningful_activity(
        db,
        user_id,
        source_type="writing_handwriting",
        source_id=payload.character,
        xp_amount=xp_awarded,
        is_review=True,
    )
    db.commit()
    db.refresh(profile)

    if passed and payload.wrong_order_count == 0:
        fb = f"Excellent! Every stroke of 「{payload.character}」 followed the proper Japanese stroke order."
    elif passed:
        fb = f"Completed 「{payload.character}」! Try one clean pass without stroke-order slips to lock in muscle memory."
    else:
        fb = f"Keep practicing 「{payload.character}」—watch the numbered stroke guide and follow each arrow direction."

    return HandwritingSubmitResponse(
        character=payload.character,
        score_pct=score_pct,
        passed=passed,
        feedback=fb,
        xp_awarded=xp_awarded,
        total_xp=profile.total_xp,
        current_streak=profile.current_streak,
    )


def submit_vocab_spelling(
    db: Session, user_id: Any, payload: VocabSpellingSubmitRequest
) -> VocabSpellingSubmitResponse | None:
    """Validate kana/kanji vocabulary writing and reinforce missed words in VocabSrsCard."""
    vocab = db.get(VocabItem, payload.vocab_id)
    if vocab is None:
        return None

    profile = get_or_create_profile(db, user_id)
    today = local_today(profile.timezone)

    given_norm = normalize_japanese_key(payload.user_input)
    given_hira = to_hiragana(given_norm)
    expected_word_norm = normalize_japanese_key(vocab.word)
    expected_read_hira = to_hiragana(normalize_japanese_key(vocab.reading or vocab.word))

    correct = given_norm == expected_word_norm or given_hira == expected_read_hira

    _update_writing_mastery(
        db,
        user_id,
        skill="spelling",
        item_type="vocab",
        item_id=f"vocab:{vocab.id}",
        is_correct=correct,
        today_date=today,
    )

    reinforced_in_srs = False
    if not correct:
        # Reinforce difficult vocabulary directly in VocabSrsCard (due immediately)
        card = db.scalar(
            select(VocabSrsCard).where(
                VocabSrsCard.user_id == user_id,
                VocabSrsCard.vocab_id == vocab.id,
            )
        )
        now = datetime.now(timezone.utc)
        if card is None:
            db.add(
                VocabSrsCard(
                    user_id=user_id,
                    vocab_id=vocab.id,
                    state="learning",
                    repetitions=0,
                    interval_days=0,
                    ease_factor=2.5,
                    due_at=now,
                )
            )
        else:
            card.due_at = now
        reinforced_in_srs = True

        record_mistake_outcome(
            db,
            user_id,
            item_type="vocab",
            item_key=f"writing:spelling:{vocab.id}",
            source_item_id=str(vocab.id),
            is_correct=False,
            prompt=f"Vocabulary Writing ({vocab.meaning})",
            japanese=vocab.word,
            reading=vocab.reading,
            expected_answer=vocab.reading or vocab.word,
            user_answer=payload.user_input,
            explanation=f"Expected {vocab.word} ({vocab.reading}). Added to your SRS queue for reinforcement.",
            jlpt_level=vocab.jlpt_level,
            category="writing",
        )

    xp_awarded = 10 if correct else 0
    db.add(
        WritingPracticeLog(
            user_id=user_id,
            skill_domain="spelling",
            item_id=str(vocab.id),
            level=f"n{vocab.jlpt_level}" if vocab.jlpt_level in (3, 4, 5) else "n5",
            score_pct=100 if correct else 0,
            passed=correct,
            xp_awarded=xp_awarded,
            details={"mode": payload.mode, "given": payload.user_input},
        )
    )
    record_meaningful_activity(
        db,
        user_id,
        source_type="writing_spelling",
        source_id=str(vocab.id),
        xp_amount=xp_awarded,
        is_review=True,
    )
    db.commit()
    db.refresh(profile)

    if correct:
        fb = f"Correct! {vocab.word} ({vocab.reading}) — {vocab.meaning}."
    elif "っ" in expected_read_hira and "っ" not in given_hira:
        fb = f"Check the small っ (double consonant) in {vocab.reading} ({vocab.word}). Added to SRS for review!"
    elif "う" in expected_read_hira and "う" not in given_hira:
        fb = f"Watch the long vowel う in {vocab.reading} ({vocab.word}). Added to SRS for review!"
    else:
        fb = f"Expected 「{vocab.reading}」 ({vocab.word}). Reinforced in your Vocabulary SRS deck!"

    return VocabSpellingSubmitResponse(
        correct=correct,
        expected_word=vocab.word,
        expected_reading=vocab.reading,
        feedback=fb,
        reinforced_in_srs=reinforced_in_srs,
        xp_awarded=xp_awarded,
        total_xp=profile.total_xp,
    )


def check_sentence_construction(
    db: Session, user_id: Any, payload: SentenceCheckRequest
) -> SentenceCheckResponse | None:
    """Validate word-order, particle fill-in-the-blank, or free sentence construction."""
    item = SENTENCE_ITEM_BY_ID.get(payload.item_id)
    if item is None:
        return None

    profile = get_or_create_profile(db, user_id)
    today = local_today(profile.timezone)

    given_norm = normalize_japanese_key(payload.user_answer)
    given_hira = to_hiragana(given_norm)
    accepted = item.get("accepted_answers") or [item["correct_japanese"]]

    correct = any(
        given_norm == normalize_japanese_key(ans)
        or given_hira == to_hiragana(normalize_japanese_key(ans))
        for ans in accepted
    )

    _update_writing_mastery(
        db,
        user_id,
        skill="sentence_construction",
        item_type="sentence",
        item_id=f"sc:{item['id']}",
        is_correct=correct,
        today_date=today,
    )

    if not correct:
        record_mistake_outcome(
            db,
            user_id,
            item_type="sentence",
            item_key=f"writing:sc:{item['id']}",
            source_item_id=item["id"],
            is_correct=False,
            prompt=f"Sentence Construction ({item['english']})",
            japanese=item["correct_japanese"],
            reading=item["correct_japanese"],
            expected_answer=item["correct_japanese"],
            user_answer=payload.user_answer,
            explanation=item["grammar_explanation"],
            jlpt_level=5 if item["level"] in ("beginner", "n5") else 4,
            category="writing",
        )

    xp_awarded = 12 if correct else 0
    db.add(
        WritingPracticeLog(
            user_id=user_id,
            skill_domain="sentence_construction",
            item_id=item["id"],
            level=item["level"],
            score_pct=100 if correct else 0,
            passed=correct,
            xp_awarded=xp_awarded,
            details={"kind": item["kind"], "given": payload.user_answer},
        )
    )
    record_meaningful_activity(
        db,
        user_id,
        source_type="writing_sentence",
        source_id=item["id"],
        xp_amount=xp_awarded,
        is_review=True,
    )
    db.commit()
    db.refresh(profile)

    return SentenceCheckResponse(
        correct=correct,
        expected_japanese=item["correct_japanese"],
        grammar_explanation=item["grammar_explanation"],
        xp_awarded=xp_awarded,
        total_xp=profile.total_xp,
    )


def evaluate_guided_writing(
    db: Session, user_id: Any, payload: GuidedWritingEvaluateRequest
) -> GuidedWritingEvaluateResponse:
    """Evaluate free learner Japanese writing with targeted corrections and natural alternatives."""
    profile = get_or_create_profile(db, user_id)
    corrected, mistakes, alternatives, suggestions, encouragement = _analyze_japanese_writing(
        payload.text_japanese, payload.prompt_slug
    )
    has_corrections = corrected != payload.text_japanese.strip() or len(mistakes) > 0

    xp_awarded = 20
    db.add(
        WritingPracticeLog(
            user_id=user_id,
            skill_domain="guided_writing",
            item_id=payload.prompt_slug or "free",
            level=payload.level,
            score_pct=100 if not mistakes else max(65, 100 - len(mistakes) * 12),
            passed=True,
            xp_awarded=xp_awarded,
            details={"mistakes_count": len(mistakes)},
        )
    )
    record_meaningful_activity(
        db,
        user_id,
        source_type="writing_guided",
        source_id=payload.prompt_slug or "free",
        xp_amount=xp_awarded,
        is_lesson=True,
    )
    db.commit()
    db.refresh(profile)

    return GuidedWritingEvaluateResponse(
        original_sentence=payload.text_japanese.strip(),
        corrected_sentence=corrected,
        has_corrections=has_corrections,
        mistakes=mistakes,
        natural_alternatives=alternatives,
        vocab_suggestions=suggestions,
        encouragement=encouragement,
        xp_awarded=xp_awarded,
        total_xp=profile.total_xp,
    )


def _to_journal_out(entry: WritingJournalEntry) -> JournalEntryOut:
    return JournalEntryOut(
        id=str(entry.id),
        title=entry.title,
        prompt_slug=entry.prompt_slug,
        level=entry.level,
        content_japanese=entry.content_japanese,
        corrected_japanese=entry.corrected_japanese,
        feedback_json=entry.feedback_json or {},
        character_count=entry.character_count,
        created_at=entry.created_at,
        updated_at=entry.updated_at,
    )


def list_journal_entries(db: Session, user_id: Any) -> list[JournalEntryOut]:
    rows = db.scalars(
        select(WritingJournalEntry)
        .where(WritingJournalEntry.user_id == user_id)
        .order_by(WritingJournalEntry.created_at.desc())
    ).all()
    return [_to_journal_out(r) for r in rows]


def create_journal_entry(
    db: Session, user_id: Any, payload: JournalEntryCreateRequest
) -> JournalEntryOut:
    """Save a Japanese journal entry together with its evaluated corrections & history."""
    corrected, mistakes, alternatives, suggestions, encouragement = _analyze_japanese_writing(
        payload.content_japanese, payload.prompt_slug
    )
    feedback_json = {
        "mistakes": [m.model_dump() for m in mistakes],
        "natural_alternatives": alternatives,
        "vocab_suggestions": [v.model_dump() for v in suggestions],
        "encouragement": encouragement,
    }
    entry = WritingJournalEntry(
        user_id=user_id,
        title=payload.title.strip(),
        prompt_slug=payload.prompt_slug,
        level=payload.level,
        content_japanese=payload.content_japanese.strip(),
        corrected_japanese=corrected,
        feedback_json=feedback_json,
        character_count=len(normalize_japanese_key(payload.content_japanese)),
    )
    db.add(entry)
    db.flush()

    db.add(
        WritingPracticeLog(
            user_id=user_id,
            skill_domain="journal",
            item_id=str(entry.id),
            level=payload.level,
            score_pct=100,
            passed=True,
            xp_awarded=20,
            details={"title": entry.title},
        )
    )
    record_meaningful_activity(
        db,
        user_id,
        source_type="writing_journal",
        source_id=str(entry.id),
        xp_amount=20,
        is_lesson=True,
    )
    db.commit()
    db.refresh(entry)
    return _to_journal_out(entry)


def delete_journal_entry(db: Session, user_id: Any, entry_id: str) -> bool:
    try:
        parsed = uuid.UUID(entry_id)
    except ValueError:
        return False
    entry = db.get(WritingJournalEntry, parsed)
    if entry is None or entry.user_id != user_id:
        return False
    db.delete(entry)
    db.commit()
    return True
