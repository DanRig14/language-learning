"""Smart Learning Engine: adaptive mastery classification, prioritized Smart Practice sessions,
and comparative mistake explanations. Reuses existing SRS cards, MistakeEntry, and XP systems.
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timezone
from typing import Any, Literal

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.srs import Sm2State, apply_sm2
from app.data.kana_seed import seed_kana_characters
from app.models.arcade import ItemMastery
from app.models.grammar import GrammarPoint
from app.models.kana import KanaCharacter, KanaReviewLog, KanaSrsCard
from app.models.listening import ListeningAttemptLog
from app.models.speaking import SpeakingSessionLog
from app.models.srs_mistakes import GrammarReviewLog, GrammarSrsCard, MistakeEntry
from app.models.vocab_kanji import (
    KanjiItem,
    KanjiReviewLog,
    KanjiSrsCard,
    VocabItem,
    VocabReviewLog,
    VocabSrsCard,
)
from app.schemas.phases import (
    SkillHealthItem,
    SmartPracticeAnswerRequest,
    SmartPracticeAnswerResponse,
    SmartPracticeQuestion,
    SmartPracticeResponse,
)
from app.services.engagement import record_meaningful_activity
from app.services.srs_mistakes import record_mistake_outcome

MasteryStatus = Literal["new", "learning", "developing", "familiar", "mastered"]

PRESET_META: dict[str, tuple[str, str, int, int]] = {
    # preset -> (title, purpose, estimated_minutes, target_count)
    "quick_5": (
        "5-Minute Quick Practice",
        "Targets your highest-priority overdue cards and recent mistakes for fast daily momentum.",
        5,
        8,
    ),
    "balanced_10": (
        "10-Minute Balanced Practice",
        "Mixes overdue reviews, active mistakes, recently learned items, and items near mastery.",
        10,
        14,
    ),
    "focused_15": (
        "15-Minute Focused Improvement",
        "Deep adaptive session weighting your weakest items and recurring confusions.",
        15,
        20,
    ),
    "weakest_skills": (
        "Weakest Skills Practice",
        "Concentrates directly on the items you have missed most often or recalled slowly.",
        8,
        10,
    ),
    "mixed_review": (
        "Mixed Format Review",
        "Blends recognition, listening cues, vocabulary recall, and grammar checks.",
        9,
        12,
    ),
    "listening": (
        "Listening Recognition Challenge",
        "Trains your ear first on kana and vocabulary you have already seen.",
        6,
        8,
    ),
}


def map_card_mastery_status(
    *, repetitions: int, interval_days: int, ease_factor: float, lapses: int
) -> MasteryStatus:
    """5-tier adaptive status. Never marks an item mastered after one correct answer."""
    if repetitions <= 0 and lapses == 0:
        return "new"
    if repetitions <= 1 or (lapses >= 2 and interval_days < 3):
        return "learning"
    if repetitions == 2 or (lapses >= 1 and interval_days < 7):
        return "developing"
    if repetitions <= 4 or interval_days < 21 or ease_factor < 2.2:
        return "familiar"
    return "mastered"


def _det_shuffle(seed_key: str, items: list[str]) -> list[str]:
    return sorted(
        dict.fromkeys(items),
        key=lambda val: hashlib.sha256(f"{seed_key}:{val}".encode("utf-8")).hexdigest(),
    )


def _priority_score_and_reason(
    *,
    is_overdue: bool,
    overdue_days: int,
    miss_count: int,
    repetitions: int,
    interval_days: int,
    status: MasteryStatus,
) -> tuple[int, str]:
    """Rank review candidates cleanly:
    1. Overdue reviews
    2. Frequently missed items
    3. Recently learned material
    4. Items close to mastery
    5. Older mastered reinforcement
    """
    if is_overdue:
        score = 100 + min(40, overdue_days * 5) + min(30, miss_count * 10)
        label = f"Overdue ({overdue_days}d)" if overdue_days >= 1 else "Due for review now"
        return score, label
    if miss_count > 0:
        return 85 + min(30, miss_count * 8), f"Missed {miss_count}× — high priority"
    if status in ("learning", "developing"):
        return 68, "Recently learned — lock it in"
    if status == "familiar":
        return 52, "Close to mastery"
    return 30 + min(15, interval_days // 7), "Long-term reinforcement"


def compute_skill_health(
    db: Session, user_id: Any
) -> tuple[list[SkillHealthItem], SkillHealthItem | None, SkillHealthItem | None, int]:
    """Compute per-skill health across real database logs (kana, vocab, kanji, grammar, listening, speaking)."""

    def _agg(log_model) -> tuple[int, int]:
        total = int(
            db.scalar(select(func.count(log_model.id)).where(log_model.user_id == user_id)) or 0
        )
        ok = int(
            db.scalar(
                select(func.count(log_model.id)).where(
                    log_model.user_id == user_id, log_model.is_correct.is_(True)
                )
            )
            or 0
        )
        return total, ok

    def _to_status(attempts: int, acc: int | None) -> MasteryStatus:
        if attempts == 0 or acc is None:
            return "new"
        if attempts < 3 or acc < 55:
            return "learning"
        if acc < 72:
            return "developing"
        if acc < 88 or attempts < 8:
            return "familiar"
        return "mastered"

    k_tot, k_ok = _agg(KanaReviewLog)
    v_tot, v_ok = _agg(VocabReviewLog)
    j_tot, j_ok = _agg(KanjiReviewLog)
    g_tot, g_ok = _agg(GrammarReviewLog)

    listen_rows = db.execute(
        select(
            func.sum(ListeningAttemptLog.total_questions),
            func.sum(ListeningAttemptLog.correct_count),
        ).where(ListeningAttemptLog.user_id == user_id)
    ).first()
    l_tot = int(listen_rows[0] or 0) if listen_rows else 0
    l_ok = int(listen_rows[1] or 0) if listen_rows else 0

    speak_rows = db.execute(
        select(
            func.count(SpeakingSessionLog.id),
            func.avg(SpeakingSessionLog.avg_match_score),
        ).where(SpeakingSessionLog.user_id == user_id)
    ).first()
    s_tot = int(speak_rows[0] or 0) if speak_rows else 0
    s_acc = int(round(speak_rows[1])) if speak_rows and speak_rows[1] is not None and s_tot > 0 else None

    def _make(skill: str, label: str, tot: int, ok: int, route: str, override_acc: int | None = None) -> SkillHealthItem:
        acc = override_acc if override_acc is not None else (round((ok / tot) * 100) if tot > 0 else None)
        return SkillHealthItem(
            skill=skill,
            label=label,
            accuracy_pct=acc,
            attempts=tot,
            mastery_status=_to_status(tot, acc),
            target_route=route,
        )

    items = [
        _make("kana", "Kana Recognition", k_tot, k_ok, "/kana/hiragana"),
        _make("vocab", "Vocabulary Meaning", v_tot, v_ok, "/vocab"),
        _make("kanji", "Kanji Recognition", j_tot, j_ok, "/kanji"),
        _make("grammar", "Grammar Understanding", g_tot, g_ok, "/grammar"),
        _make("listening", "Listening Comprehension", l_tot, l_ok, "/listening"),
        _make("speaking", "Speaking Confidence", s_tot, 0, "/speaking", override_acc=s_acc),
    ]

    practiced = [it for it in items if it.attempts > 0 and it.accuracy_pct is not None]
    strongest = max(practiced, key=lambda it: (it.accuracy_pct or 0, it.attempts)) if practiced else None
    weakest = min(practiced, key=lambda it: (it.accuracy_pct or 0, -it.attempts)) if len(practiced) >= 2 else (practiced[0] if practiced else None)

    recent_improvements = int(
        db.scalar(
            select(func.count(MistakeEntry.id)).where(
                MistakeEntry.user_id == user_id,
                MistakeEntry.status.in_(["improving", "mastered"]),
            )
        )
        or 0
    )

    return items, strongest, weakest, recent_improvements


def build_smart_practice_session(
    db: Session, user_id: Any, preset: str
) -> SmartPracticeResponse:
    """Create an adaptive, mixed-format Smart Practice session using strictly taught/tracked items."""
    title, purpose, est_min, target_count = PRESET_META.get(preset, PRESET_META["quick_5"])
    now = datetime.now(timezone.utc)
    seed_kana_characters(db)

    # Load mistake miss counts indexed by (item_type, source_item_id)
    mistake_rows = db.scalars(
        select(MistakeEntry).where(
            MistakeEntry.user_id == user_id,
            MistakeEntry.status.in_(["needs_review", "improving"]),
        )
    ).all()
    miss_map: dict[tuple[str, str], int] = {
        (m.item_type, str(m.source_item_id)): int(m.miss_count) for m in mistake_rows
    }

    # Distractor pools strictly from real DB records
    kana_pool = db.scalars(select(KanaCharacter).order_by(KanaCharacter.sort_order.asc())).all()
    kana_romaji_all = [k.romaji for k in kana_pool]
    kana_chars_all = [k.character for k in kana_pool]

    vocab_cards = db.scalars(
        select(VocabSrsCard).options(selectinload(VocabSrsCard.vocab)).where(VocabSrsCard.user_id == user_id)
    ).all()
    kanji_cards = db.scalars(
        select(KanjiSrsCard).options(selectinload(KanjiSrsCard.kanji)).where(KanjiSrsCard.user_id == user_id)
    ).all()
    kana_cards = db.scalars(
        select(KanaSrsCard).options(selectinload(KanaSrsCard.kana)).where(KanaSrsCard.user_id == user_id)
    ).all()
    grammar_cards = db.scalars(
        select(GrammarSrsCard)
        .options(selectinload(GrammarSrsCard.grammar_point))
        .where(GrammarSrsCard.user_id == user_id)
    ).all()

    vocab_distractors = [c.vocab.meaning for c in vocab_cards if c.vocab] or [
        "water", "book", "house", "friend", "school", "morning"
    ]
    kanji_distractors = [c.kanji.meaning for c in kanji_cards if c.kanji] or [
        "sun", "moon", "water", "mountain", "person", "tree"
    ]
    grammar_distractors = [c.grammar_point.meaning for c in grammar_cards if c.grammar_point] or [
        "topic marker", "direct object", "destination", "polite past", "ability"
    ]

    candidates: list[tuple[int, SmartPracticeQuestion]] = []

    def _add_kana_card(kc: KanaSrsCard, q_idx: int) -> None:
        if not kc.kana:
            return
        k = kc.kana
        status = map_card_mastery_status(
            repetitions=kc.repetitions,
            interval_days=kc.interval_days,
            ease_factor=kc.ease_factor,
            lapses=kc.lapses,
        )
        is_overdue = kc.due_at <= now
        overdue_days = max(0, (now - kc.due_at).days)
        misses = miss_map.get(("kana", str(k.id)), kc.lapses)
        score, reason = _priority_score_and_reason(
            is_overdue=is_overdue,
            overdue_days=overdue_days,
            miss_count=misses,
            repetitions=kc.repetitions,
            interval_days=kc.interval_days,
            status=status,
        )
        if preset == "weakest_skills":
            score += misses * 20 + (15 if status in ("learning", "developing") else 0)
        use_listening = preset == "listening" or (preset == "mixed_review" and q_idx % 2 == 0)

        if use_listening:
            dist = [c for c in kana_chars_all if c != k.character][:6]
            opts = _det_shuffle(f"sp-kl-{k.id}-{q_idx}", [k.character, *_det_shuffle(f"sp-kld-{k.id}", dist)[:3]])
            q_fmt: Literal["multiple_choice", "kana_recognition", "listening", "vocab_recall"] = "listening"
            prompt = "Listen to the sound and choose the matching kana:"
            expected = k.character
        else:
            dist = [r for r in kana_romaji_all if r != k.romaji][:6]
            opts = _det_shuffle(f"sp-kr-{k.id}-{q_idx}", [k.romaji, *_det_shuffle(f"sp-krd-{k.id}", dist)[:3]])
            q_fmt = "kana_recognition"
            prompt = f"Which sound does 「{k.character}」 make?"
            expected = k.romaji

        candidates.append(
            (
                score,
                SmartPracticeQuestion(
                    id=f"sp-kana-{k.id}",
                    domain="kana",
                    item_id=str(k.id),
                    question_format=q_fmt,
                    prompt=prompt,
                    japanese=k.character,
                    reading=k.romaji,
                    audio_text=k.character,
                    options=opts,
                    correct_answer=expected,
                    explanation=f"「{k.character}」 ({k.script}) makes the \"{k.romaji}\" sound.",
                    priority_reason=reason,
                    priority_score=score,
                    mastery_status=status,
                    jlpt_level=5,
                ),
            )
        )

    for idx, kc in enumerate(kana_cards):
        _add_kana_card(kc, idx)

    for idx, vc in enumerate(vocab_cards):
        if not vc.vocab:
            continue
        v = vc.vocab
        status = map_card_mastery_status(
            repetitions=vc.repetitions,
            interval_days=vc.interval_days,
            ease_factor=vc.ease_factor,
            lapses=vc.lapses,
        )
        is_overdue = vc.due_at <= now
        overdue_days = max(0, (now - vc.due_at).days)
        misses = miss_map.get(("vocab", str(v.id)), vc.lapses)
        score, reason = _priority_score_and_reason(
            is_overdue=is_overdue,
            overdue_days=overdue_days,
            miss_count=misses,
            repetitions=vc.repetitions,
            interval_days=vc.interval_days,
            status=status,
        )
        if preset == "weakest_skills":
            score += misses * 20
        if preset == "listening":
            score += 12

        dist_pool = [m for m in vocab_distractors if m != v.meaning]
        extra = ["to eat", "to go", "today", "friend", "water", "book"]
        for e in extra:
            if len(dist_pool) >= 4:
                break
            if e != v.meaning and e not in dist_pool:
                dist_pool.append(e)
        opts = _det_shuffle(f"sp-v-{v.id}-{idx}", [v.meaning, *_det_shuffle(f"sp-vd-{v.id}", dist_pool)[:3]])
        q_fmt = "listening" if preset == "listening" else ("vocab_recall" if idx % 2 == 0 else "multiple_choice")
        candidates.append(
            (
                score,
                SmartPracticeQuestion(
                    id=f"sp-vocab-{v.id}",
                    domain="vocab",
                    item_id=str(v.id),
                    question_format=q_fmt,
                    prompt=(
                        "Listen carefully and choose the correct meaning:"
                        if q_fmt == "listening"
                        else f"What does 「{v.reading or v.word}」 mean?"
                    ),
                    japanese=v.word,
                    reading=v.reading,
                    audio_text=v.reading or v.word,
                    options=opts,
                    correct_answer=v.meaning,
                    explanation=f"「{v.word}」 ({v.reading}) means \"{v.meaning}\".",
                    priority_reason=reason,
                    priority_score=score,
                    mastery_status=status,
                    jlpt_level=v.jlpt_level,
                ),
            )
        )

    if preset != "listening":
        for idx, jc in enumerate(kanji_cards):
            if not jc.kanji:
                continue
            j = jc.kanji
            status = map_card_mastery_status(
                repetitions=jc.repetitions,
                interval_days=jc.interval_days,
                ease_factor=jc.ease_factor,
                lapses=jc.lapses,
            )
            is_overdue = jc.due_at <= now
            overdue_days = max(0, (now - jc.due_at).days)
            misses = miss_map.get(("kanji", str(j.id)), jc.lapses)
            score, reason = _priority_score_and_reason(
                is_overdue=is_overdue,
                overdue_days=overdue_days,
                miss_count=misses,
                repetitions=jc.repetitions,
                interval_days=jc.interval_days,
                status=status,
            )
            if preset == "weakest_skills":
                score += misses * 20
            dist_pool = [m for m in kanji_distractors if m != j.meaning]
            for e in ["sun", "moon", "water", "mountain", "person", "tree"]:
                if len(dist_pool) >= 4:
                    break
                if e != j.meaning and e not in dist_pool:
                    dist_pool.append(e)
            opts = _det_shuffle(f"sp-j-{j.id}-{idx}", [j.meaning, *_det_shuffle(f"sp-jd-{j.id}", dist_pool)[:3]])
            candidates.append(
                (
                    score,
                    SmartPracticeQuestion(
                        id=f"sp-kanji-{j.id}",
                        domain="kanji",
                        item_id=str(j.id),
                        question_format="multiple_choice",
                        prompt=f"What is the meaning of 「{j.character}」?",
                        japanese=j.character,
                        reading=j.kunyomi or j.onyomi or "",
                        audio_text="",
                        options=opts,
                        correct_answer=j.meaning,
                        explanation=f"「{j.character}」 means \"{j.meaning}\" (On: {j.onyomi or '—'} · Kun: {j.kunyomi or '—'}).",
                        priority_reason=reason,
                        priority_score=score,
                        mastery_status=status,
                        jlpt_level=j.jlpt_level,
                    ),
                )
            )

        for idx, gc in enumerate(grammar_cards):
            if not gc.grammar_point:
                continue
            gp = gc.grammar_point
            status = map_card_mastery_status(
                repetitions=gc.repetitions,
                interval_days=gc.interval_days,
                ease_factor=gc.ease_factor,
                lapses=gc.lapses,
            )
            is_overdue = gc.due_at <= now
            overdue_days = max(0, (now - gc.due_at).days)
            misses = miss_map.get(("grammar", str(gp.id)), gc.lapses)
            score, reason = _priority_score_and_reason(
                is_overdue=is_overdue,
                overdue_days=overdue_days,
                miss_count=misses,
                repetitions=gc.repetitions,
                interval_days=gc.interval_days,
                status=status,
            )
            if preset == "weakest_skills":
                score += misses * 20
            dist_pool = [m for m in grammar_distractors if m != gp.meaning]
            for e in ["topic marker", "direct object", "polite past", "destination"]:
                if len(dist_pool) >= 4:
                    break
                if e != gp.meaning and e not in dist_pool:
                    dist_pool.append(e)
            opts = _det_shuffle(f"sp-g-{gp.id}-{idx}", [gp.meaning, *_det_shuffle(f"sp-gd-{gp.id}", dist_pool)[:3]])
            candidates.append(
                (
                    score,
                    SmartPracticeQuestion(
                        id=f"sp-grammar-{gp.id}",
                        domain="grammar",
                        item_id=str(gp.id),
                        question_format="multiple_choice",
                        prompt=f"What does the pattern 「{gp.pattern}」 express?",
                        japanese=gp.pattern,
                        reading="",
                        audio_text="",
                        options=opts,
                        correct_answer=gp.meaning,
                        explanation=f"「{gp.pattern}」 ({gp.meaning}) — {gp.summary}",
                        priority_reason=reason,
                        priority_score=score,
                        mastery_status=status,
                        jlpt_level=gp.jlpt_level,
                    ),
                )
            )

    # Starter fallback for brand-new accounts with zero SRS cards yet (first 5 Hiragana vowels only!)
    if not candidates and kana_pool:
        vowels = [k for k in kana_pool if k.script == "hiragana"][:5]
        v_romaji = [v.romaji for v in vowels]
        v_chars = [v.character for v in vowels]
        for idx, k in enumerate(vowels):
            if preset == "listening":
                opts = _det_shuffle(f"sp-init-l-{k.id}", [k.character, *[c for c in v_chars if c != k.character][:3]])
                q_fmt = "listening"
                prompt = "Listen to the vowel sound and select the matching Hiragana:"
                expected = k.character
            else:
                opts = _det_shuffle(f"sp-init-r-{k.id}", [k.romaji, *[r for r in v_romaji if r != k.romaji][:3]])
                q_fmt = "kana_recognition"
                prompt = f"Which sound does 「{k.character}」 make?"
                expected = k.romaji
            candidates.append(
                (
                    50 - idx,
                    SmartPracticeQuestion(
                        id=f"sp-kana-{k.id}",
                        domain="kana",
                        item_id=str(k.id),
                        question_format=q_fmt,
                        prompt=prompt,
                        japanese=k.character,
                        reading=k.romaji,
                        audio_text=k.character,
                        options=opts,
                        correct_answer=expected,
                        explanation=f"「{k.character}」 makes the \"{k.romaji}\" vowel sound.",
                        priority_reason="Starter warm-up (first 5 vowels)",
                        priority_score=50 - idx,
                        mastery_status="new",
                        jlpt_level=5,
                    ),
                )
            )

    candidates.sort(key=lambda pair: -pair[0])
    selected = [q for _, q in candidates[:target_count]]

    return SmartPracticeResponse(
        preset=preset,
        title=title,
        purpose=purpose,
        estimated_minutes=est_min,
        questions=selected,
    )


def submit_smart_practice_answer(
    db: Session, user_id: Any, payload: SmartPracticeAnswerRequest
) -> SmartPracticeAnswerResponse:
    """Grade answer, update real SRS card & MistakeEntry, award XP, and generate a helpful comparison tip."""
    now = datetime.now(timezone.utc)
    is_correct = payload.user_answer.strip() == payload.expected_answer.strip()
    comparison_tip = ""
    updated_status: MasteryStatus = "learning"

    def _apply_to_card(card, rating: Literal["again", "good"]):
        next_st = apply_sm2(
            Sm2State(
                state=card.state,
                ease_factor=card.ease_factor,
                interval_days=card.interval_days,
                repetitions=card.repetitions,
                lapses=card.lapses,
                due_at=card.due_at,
            ),
            rating=rating,
            now=now,
        )
        card.state = next_st.state
        card.ease_factor = next_st.ease_factor
        card.interval_days = next_st.interval_days
        card.repetitions = next_st.repetitions
        card.lapses = next_st.lapses
        card.due_at = next_st.due_at
        card.last_reviewed_at = now
        return map_card_mastery_status(
            repetitions=card.repetitions,
            interval_days=card.interval_days,
            ease_factor=card.ease_factor,
            lapses=card.lapses,
        )

    rating: Literal["again", "good"] = "good" if is_correct else "again"

    if payload.domain == "kana" and payload.item_id.isdigit():
        kid = int(payload.item_id)
        kana = db.get(KanaCharacter, kid)
        card = db.scalar(
            select(KanaSrsCard).where(KanaSrsCard.user_id == user_id, KanaSrsCard.kana_id == kid)
        )
        if card is None and kana is not None:
            card = KanaSrsCard(user_id=user_id, kana_id=kid, state="new", ease_factor=2.5, interval_days=0, repetitions=0, lapses=0, due_at=now)
            db.add(card)
            db.flush()
        if card is not None:
            updated_status = _apply_to_card(card, rating)
            db.add(KanaReviewLog(user_id=user_id, card_id=card.id, is_correct=is_correct, rating=rating))

        # Build helpful comparison if user picked another kana or romaji
        if not is_correct:
            picked_kana = db.scalar(
                select(KanaCharacter).where(
                    (KanaCharacter.character == payload.user_answer)
                    | (KanaCharacter.romaji == payload.user_answer)
                ).limit(1)
            )
            if picked_kana and kana:
                comparison_tip = (
                    f"You picked 「{picked_kana.character}」 (\"{picked_kana.romaji}\"). "
                    f"「{kana.character}」 makes the \"{kana.romaji}\" sound."
                )

    elif payload.domain == "vocab" and payload.item_id.isdigit():
        vid = int(payload.item_id)
        card = db.scalar(
            select(VocabSrsCard).where(VocabSrsCard.user_id == user_id, VocabSrsCard.vocab_id == vid)
        )
        if card is not None:
            updated_status = _apply_to_card(card, rating)
            db.add(VocabReviewLog(user_id=user_id, card_id=card.id, is_correct=is_correct, rating=rating))
        if not is_correct:
            picked_vocab = db.scalar(
                select(VocabItem).where(VocabItem.meaning == payload.user_answer).limit(1)
            )
            if picked_vocab:
                comparison_tip = (
                    f"\"{payload.user_answer}\" actually means 「{picked_vocab.reading or picked_vocab.word}」, "
                    f"whereas 「{payload.reading or payload.japanese}」 means \"{payload.expected_answer}\"."
                )

    elif payload.domain == "kanji" and payload.item_id.isdigit():
        jid = int(payload.item_id)
        card = db.scalar(
            select(KanjiSrsCard).where(KanjiSrsCard.user_id == user_id, KanjiSrsCard.kanji_id == jid)
        )
        if card is not None:
            updated_status = _apply_to_card(card, rating)
            db.add(KanjiReviewLog(user_id=user_id, card_id=card.id, is_correct=is_correct, rating=rating))
        if not is_correct:
            picked_k = db.scalar(
                select(KanjiItem).where(KanjiItem.meaning == payload.user_answer).limit(1)
            )
            if picked_k:
                comparison_tip = (
                    f"\"{payload.user_answer}\" belongs to 「{picked_k.character}」, "
                    f"while 「{payload.japanese}」 means \"{payload.expected_answer}\"."
                )

    elif payload.domain == "grammar" and payload.item_id.isdigit():
        gid = int(payload.item_id)
        card = db.scalar(
            select(GrammarSrsCard).where(
                GrammarSrsCard.user_id == user_id, GrammarSrsCard.grammar_point_id == gid
            )
        )
        if card is not None:
            updated_status = _apply_to_card(card, rating)
            db.add(GrammarReviewLog(user_id=user_id, card_id=card.id, is_correct=is_correct, rating=rating))
        if not is_correct:
            picked_g = db.scalar(
                select(GrammarPoint).where(GrammarPoint.meaning == payload.user_answer).limit(1)
            )
            if picked_g:
                comparison_tip = (
                    f"\"{payload.user_answer}\" describes 「{picked_g.pattern}」, "
                    f"not 「{payload.japanese}」."
                )

    if not is_correct and not comparison_tip:
        comparison_tip = (
            f"You selected \"{payload.user_answer}\". The expected answer is \"{payload.expected_answer}\"."
        )

    record_mistake_outcome(
        db,
        user_id,
        item_type=payload.domain,
        item_key=f"{payload.domain}:{payload.item_id}",
        source_item_id=payload.item_id,
        is_correct=is_correct,
        prompt=payload.prompt,
        japanese=payload.japanese,
        reading=payload.reading,
        expected_answer=payload.expected_answer,
        user_answer=payload.user_answer,
        explanation=payload.explanation,
        now_utc=now,
    )

    # Update ItemMastery streak / attempts if record exists
    im = db.scalar(
        select(ItemMastery).where(
            ItemMastery.user_id == user_id,
            ItemMastery.item_type == payload.domain,
            ItemMastery.item_id == payload.item_id,
            ItemMastery.skill == "recognition",
        )
    )
    if im is None:
        im = ItemMastery(
            user_id=user_id,
            item_type=payload.domain,
            item_id=payload.item_id,
            skill="recognition",
            attempts=1,
            correct=1 if is_correct else 0,
            mastery_score=20.0 if is_correct else 0.0,
            streak=1 if is_correct else 0,
            last_practiced_at=now,
        )
        db.add(im)
    else:
        im.attempts += 1
        if is_correct:
            im.correct += 1
            im.streak += 1
            im.mastery_score = min(100.0, im.mastery_score + 12.0)
        else:
            im.streak = 0
            im.mastery_score = max(0.0, im.mastery_score - 10.0)
        im.last_practiced_at = now

    xp_amount = 8 if is_correct else 2
    xp_res = record_meaningful_activity(
        db,
        user_id,
        source_type="smart_practice",
        source_id=f"{payload.domain}:{payload.item_id}",
        xp_amount=xp_amount,
        is_review=True,
        now_utc=now,
    )
    db.commit()

    return SmartPracticeAnswerResponse(
        is_correct=is_correct,
        correct_answer=payload.expected_answer,
        explanation=payload.explanation,
        comparison_tip=comparison_tip,
        updated_mastery_status=updated_status,
        xp_gained=xp_res["xp_gained"],
        should_retry=not is_correct,
    )
