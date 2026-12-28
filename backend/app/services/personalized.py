"""Phase 5 Personalized Learning & Adaptive Recommendation Engine."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.data.grammar_seeder import seed_grammar_knowledge_base
from app.data.kana_seed import seed_kana_characters
from app.data.kanji_seed import seed_kanji_items
from app.data.learning_path_seed import GUIDED_CHAPTERS
from app.data.vocab_seed import seed_vocab_items
from app.models.engagement import LearningPathProgress
from app.models.grammar import GrammarExample, GrammarPoint, UserGrammarProgress
from app.models.kana import KanaCharacter, KanaReviewLog, KanaSrsCard
from app.models.reading import ReadingBook, ReadingProgress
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
    DailyStudyPlanStep,
    LearnerKnowledgeSnapshot,
    MasteryTierCounts,
    PersonalizedLearningResponse,
    PersonalizedRecommendation,
    PersonalizedSentenceItem,
    RecentlyLearnedItem,
    WeakTopicItem,
)


def classify_mastery_tier(
    *,
    repetitions: int,
    interval_days: int,
    ease_factor: float,
    lapses: int,
) -> str:
    """Transparent 5-tier mastery classification earned through performance over time.

    1. new      — never reviewed successfully yet
    2. learning — initial recall stage or recently lapsed
    3. familiar — recalled 2-3 times across multi-day spacing
    4. strong   — recalled 4-5 times with 2+ week retention
    5. mastered — 6+ successful recalls, 30+ day interval, and healthy ease factor
    """
    if repetitions <= 0 and lapses == 0:
        return "new"
    if repetitions <= 1 or (lapses >= 3 and interval_days < 7):
        return "learning"
    if repetitions <= 3 or interval_days < 14:
        return "familiar"
    if repetitions <= 5 or interval_days < 30 or ease_factor < 2.2:
        return "strong"
    return "mastered"


def _is_hiragana_or_katakana(ch: str) -> bool:
    code = ord(ch)
    return (0x3040 <= code <= 0x309F) or (0x30A0 <= code <= 0x30FF)


def _is_kanji(ch: str) -> bool:
    code = ord(ch)
    return 0x4E00 <= code <= 0x9FAF


def _base_kana(ch: str) -> str:
    # Map common small kana/diacritics gracefully or check exact character
    small_map = {"ゃ": "や", "ゅ": "ゆ", "ょ": "よ", "っ": "つ", "ャ": "ヤ", "ュ": "ユ", "ョ": "ヨ", "ッ": "ツ"}
    return small_map.get(ch, ch)


def build_personalized_learning_response(
    db: Session, user_id: Any
) -> PersonalizedLearningResponse:
    """Compute cross-domain learner profile, prioritized next actions, and adaptive sentences."""
    seed_kana_characters(db)
    if (db.scalar(select(func.count(VocabItem.id))) or 0) == 0:
        seed_vocab_items(db)
    if (db.scalar(select(func.count(KanjiItem.id))) or 0) == 0:
        seed_kanji_items(db)
    seed_grammar_knowledge_base(db)

    now = datetime.now(timezone.utc)

    # 1. Kana learned
    learned_kana_rows = db.scalars(
        select(KanaCharacter)
        .join(KanaSrsCard, KanaSrsCard.kana_id == KanaCharacter.id)
        .where(KanaSrsCard.user_id == user_id, KanaSrsCard.repetitions > 0)
    ).all()
    learned_kana_chars = {k.character for k in learned_kana_rows}
    kana_total = db.scalar(select(func.count(KanaCharacter.id))) or 92

    # 2. Vocab learned & due
    vocab_cards = db.scalars(
        select(VocabSrsCard).options(selectinload(VocabSrsCard.vocab)).where(VocabSrsCard.user_id == user_id)
    ).all()
    learned_vocab_words = {c.vocab.word for c in vocab_cards if c.repetitions > 0 and c.vocab}
    learned_vocab_readings = {c.vocab.reading for c in vocab_cards if c.repetitions > 0 and c.vocab}
    due_vocab = sum(1 for c in vocab_cards if c.due_at <= now)

    # 3. Kanji learned & due
    kanji_cards = db.scalars(
        select(KanjiSrsCard).options(selectinload(KanjiSrsCard.kanji)).where(KanjiSrsCard.user_id == user_id)
    ).all()
    learned_kanji_chars = {
        c.kanji.character
        for c in kanji_cards
        if c.repetitions > 0 and c.kanji and c.kanji.item_type == "kanji"
    }
    due_kanji = sum(1 for c in kanji_cards if c.due_at <= now)

    # 4. Grammar studied & SRS due
    grammar_cards = db.scalars(
        select(GrammarSrsCard).where(GrammarSrsCard.user_id == user_id)
    ).all()
    grammar_prog_rows = db.scalars(
        select(UserGrammarProgress).where(UserGrammarProgress.user_id == user_id)
    ).all()
    studied_grammar_ids = {
        g.grammar_point_id for g in grammar_prog_rows if g.times_studied > 0
    } | {c.grammar_point_id for c in grammar_cards if c.repetitions > 0}
    due_grammar = sum(1 for c in grammar_cards if c.due_at <= now)
    grammar_total = db.scalar(select(func.count(GrammarPoint.id))) or 53

    # 5. SRS retention & accuracy across review logs
    total_logs = 0
    correct_logs = 0
    for log_model in (VocabReviewLog, KanjiReviewLog, KanaReviewLog, GrammarReviewLog):
        t = db.scalar(select(func.count(log_model.id)).where(log_model.user_id == user_id)) or 0
        c = (
            db.scalar(
                select(func.count(log_model.id)).where(
                    log_model.user_id == user_id, log_model.is_correct.is_(True)
                )
            )
            or 0
        )
        total_logs += t
        correct_logs += c
    retention_pct = round((correct_logs / total_logs) * 100, 1) if total_logs > 0 else None
    overall_accuracy_pct = retention_pct if retention_pct is not None else 100.0

    # 6. Active unresolved mistakes
    active_mistakes_count = (
        db.scalar(
            select(func.count(MistakeEntry.id)).where(
                MistakeEntry.user_id == user_id,
                MistakeEntry.status.in_(["needs_review", "improving"]),
            )
        )
        or 0
    )

    due_srs_total = due_vocab + due_kanji + due_grammar

    # 7. Estimate current JLPT target
    vocab_count = len(learned_vocab_words)
    kanji_count = len(learned_kanji_chars)
    grammar_count = len(studied_grammar_ids)
    if vocab_count >= 1500 and kanji_count >= 300 and grammar_count >= 35:
        est_jlpt = 3
    elif vocab_count >= 450 and kanji_count >= 80 and grammar_count >= 15:
        est_jlpt = 4
    else:
        est_jlpt = 5

    # 8. Guided path next lesson & Reading progress
    completed_path_slugs = set(
        db.scalars(
            select(LearningPathProgress.lesson_slug).where(
                LearningPathProgress.user_id == user_id
            )
        ).all()
    )
    next_path_lesson = None
    for ch in GUIDED_CHAPTERS:
        for les in ch.get("lessons", []):
            if les["slug"] not in completed_path_slugs:
                next_path_lesson = (ch["chapter_number"], ch["title"], les)
                break
        if next_path_lesson:
            break

    in_progress_book = db.scalar(
        select(ReadingBook)
        .join(ReadingProgress, ReadingProgress.book_id == ReadingBook.id)
        .where(ReadingProgress.user_id == user_id, ReadingProgress.completed.is_(False))
        .order_by(ReadingProgress.last_read_at.desc())
        .limit(1)
    )

    # Build prioritized personalized recommendations
    recs: list[PersonalizedRecommendation] = []
    if due_srs_total > 0:
        recs.append(
            PersonalizedRecommendation(
                id="due-srs",
                priority=1,
                category="srs",
                title=f"Clear {due_srs_total} due SRS reviews",
                reason=(
                    f"You have {due_vocab} vocab, {due_kanji} kanji, and {due_grammar} grammar cards due now. "
                    + (
                        f"Your current retention is {retention_pct}%."
                        if retention_pct is not None
                        else "Consistent timely review locks new cards into long-term memory."
                    )
                ),
                action_label="Start Due Review",
                target_route="/review",
                estimated_minutes=max(3, min(20, due_srs_total)),
                badge=f"{due_srs_total} Due",
            )
        )

    if active_mistakes_count > 0:
        recs.append(
            PersonalizedRecommendation(
                id="mistake-notebook",
                priority=2,
                category="mistakes",
                title=f"Drill {active_mistakes_count} Mistake Notebook item{'s' if active_mistakes_count == 1 else 's'}",
                reason=(
                    f"You have {active_mistakes_count} previously missed question{'s' if active_mistakes_count == 1 else 's'} "
                    "awaiting mastery reinforcement."
                ),
                action_label="Review Mistakes",
                target_route="/review?tab=mistakes",
                estimated_minutes=max(3, min(15, active_mistakes_count * 2)),
                badge="Improve Retention",
            )
        )

    if len(learned_kana_chars) < 25:
        recs.append(
            PersonalizedRecommendation(
                id="kana-foundation",
                priority=3,
                category="vocab",
                title=f"Learn more Kana ({len(learned_kana_chars)}/92 learned)",
                reason="Reaching 25+ Kana unlocks dozens of everyday Japanese words and beginner reading passages naturally.",
                action_label="Practice Hiragana",
                target_route="/kana/hiragana",
                estimated_minutes=6,
                badge="Foundation",
            )
        )

    if next_path_lesson:
        ch_num, ch_title, les = next_path_lesson
        recs.append(
            PersonalizedRecommendation(
                id=f"path-{les['slug']}",
                priority=4,
                category="path",
                title=f"Island {ch_num}: {les['title']}",
                reason=f"Your next guided milestone in 「{ch_title}」 builds directly on what you have already unlocked.",
                action_label="Continue Path",
                target_route="/path",
                estimated_minutes=les.get("estimated_minutes", 12),
                badge=f"Island {ch_num}",
            )
        )

    # Suggest unstudied grammar point near user's JLPT readiness
    unstudied_gp = db.scalar(
        select(GrammarPoint)
        .where(
            GrammarPoint.jlpt_level >= est_jlpt,
            ~GrammarPoint.id.in_(studied_grammar_ids) if studied_grammar_ids else True,
        )
        .order_by(GrammarPoint.jlpt_level.desc(), GrammarPoint.difficulty.asc(), GrammarPoint.id.asc())
        .limit(1)
    )
    if unstudied_gp:
        recs.append(
            PersonalizedRecommendation(
                id=f"grammar-{unstudied_gp.slug}",
                priority=5,
                category="grammar",
                title=f"Study Grammar: {unstudied_gp.pattern}",
                reason=f"JLPT N{unstudied_gp.jlpt_level} ({unstudied_gp.meaning}) matches your current readiness ({grammar_count}/{grammar_total} studied).",
                action_label="Open Grammar Pattern",
                target_route=f"/grammar?slug={unstudied_gp.slug}",
                estimated_minutes=8,
                badge=f"N{unstudied_gp.jlpt_level} Grammar",
            )
        )

    if in_progress_book:
        recs.append(
            PersonalizedRecommendation(
                id=f"reading-{in_progress_book.slug}",
                priority=6,
                category="reading",
                title=f"Continue Reading: {in_progress_book.title}",
                reason="Seeing your studied vocabulary and grammar inside a real story boosts comprehension.",
                action_label="Resume Book",
                target_route=f"/reading/{in_progress_book.slug}",
                estimated_minutes=in_progress_book.estimated_minutes,
                badge=in_progress_book.difficulty.upper(),
            )
        )
    else:
        recs.append(
            PersonalizedRecommendation(
                id="reading-explore",
                priority=6,
                category="reading",
                title="Try a graded Japanese story",
                reason=f"Explore N{est_jlpt}-level passages with toggleable furigana and one-tap SRS saving.",
                action_label="Open Library",
                target_route="/reading",
                estimated_minutes=8,
                badge=f"N{est_jlpt} Reading",
            )
        )

    if len(learned_vocab_words) < 15:
        recs.append(
            PersonalizedRecommendation(
                id="vocab-starter",
                priority=7,
                category="vocab",
                title="Grow your Core Vocabulary",
                reason="Building 20+ core N5 words makes sentences and beginner reading passages immediately readable.",
                action_label="Study Vocab",
                target_route="/vocab",
                estimated_minutes=7,
                badge="N5 Core",
            )
        )

    recs.sort(key=lambda r: r.priority)

    # Build Adaptive Personalized Sentences from GrammarExamples ranked by learner readiness
    candidate_examples = db.scalars(
        select(GrammarExample)
        .join(GrammarPoint, GrammarPoint.id == GrammarExample.grammar_point_id)
        .options(selectinload(GrammarExample.grammar_point))
        .where(GrammarPoint.jlpt_level >= max(3, est_jlpt))
        .order_by(GrammarPoint.jlpt_level.desc(), GrammarExample.id.asc())
        .limit(90)
    ).all()

    scored_sentences: list[tuple[int, PersonalizedSentenceItem]] = []
    seen_jp: set[str] = set()
    for ex in candidate_examples:
        gp = ex.grammar_point
        if not gp or ex.japanese in seen_jp:
            continue
        seen_jp.add(ex.japanese)

        # Evaluate kana + kanji + vocab + grammar familiarity for this sentence
        chars_in_reading = [c for c in (ex.reading or ex.japanese) if _is_hiragana_or_katakana(c)]
        kana_known_count = sum(
            1 for c in chars_in_reading if c in learned_kana_chars or _base_kana(c) in learned_kana_chars
        )
        kana_ratio = (kana_known_count / len(chars_in_reading)) if chars_in_reading else 0.5

        kanji_in_sent = [c for c in ex.japanese if _is_kanji(c)]
        kanji_known_count = sum(1 for c in kanji_in_sent if c in learned_kanji_chars)
        kanji_ratio = (kanji_known_count / len(kanji_in_sent)) if kanji_in_sent else 1.0

        matched_words: list[str] = []
        new_words: list[str] = []
        for token in (ex.breakdown or []):
            surface = str(token.get("japanese") or token.get("word") or "").strip()
            if not surface or len(surface) <= 1 and _is_hiragana_or_katakana(surface):
                continue
            if surface in learned_vocab_words or surface in learned_vocab_readings:
                matched_words.append(surface)
            else:
                new_words.append(surface)

        grammar_bonus = 25 if gp.id in studied_grammar_ids else 0
        vocab_bonus = min(30, len(matched_words) * 12)
        readiness = min(
            99,
            max(
                15,
                round(kana_ratio * 30 + kanji_ratio * 15 + vocab_bonus + grammar_bonus + (10 if gp.jlpt_level == 5 else 0)),
            ),
        )

        # Ideal Zone: prefers sentences where user knows foundations & has 1-2 new words to grow
        zone_score = readiness + (12 if 1 <= len(new_words) <= 3 else 0) + (8 if gp.id in studied_grammar_ids else 0)
        scored_sentences.append(
            (
                zone_score,
                PersonalizedSentenceItem(
                    id=f"gp-ex-{ex.id}",
                    japanese=ex.japanese,
                    reading=ex.reading,
                    english=ex.english,
                    jlpt_level=gp.jlpt_level,
                    grammar_slug=gp.slug,
                    grammar_pattern=gp.pattern,
                    readiness_pct=readiness,
                    matched_known_words=matched_words[:5],
                    target_new_words=new_words[:4],
                    source_label=f"N{gp.jlpt_level} · {gp.pattern}",
                ),
            )
        )

    scored_sentences.sort(key=lambda item: -item[0])

    # 9. Transparent 5-tier Mastery Distribution across Kana, Vocab, Kanji & Grammar SRS cards
    kana_srs_cards = db.scalars(
        select(KanaSrsCard).where(KanaSrsCard.user_id == user_id)
    ).all()
    tier_counts = {"new": 0, "learning": 0, "familiar": 0, "strong": 0, "mastered": 0}
    for card in (*kana_srs_cards, *vocab_cards, *kanji_cards, *grammar_cards):
        tier = classify_mastery_tier(
            repetitions=card.repetitions,
            interval_days=card.interval_days,
            ease_factor=card.ease_factor,
            lapses=card.lapses,
        )
        tier_counts[tier] += 1
    mastery_breakdown = MasteryTierCounts(
        **tier_counts,
        total_tracked=sum(tier_counts.values()),
    )

    # 10. Weakest Topics ranked from unresolved MistakeEntry records
    active_mistake_rows = db.scalars(
        select(MistakeEntry)
        .where(
            MistakeEntry.user_id == user_id,
            MistakeEntry.status.in_(["needs_review", "improving"]),
        )
        .order_by(MistakeEntry.miss_count.desc())
        .limit(60)
    ).all()
    weak_bucket: dict[tuple[str, str], int] = {}
    for m in active_mistake_rows:
        cat_label = (m.category or m.item_type).replace("_", " ").title()
        key = (m.item_type, cat_label)
        weak_bucket[key] = weak_bucket.get(key, 0) + max(1, m.miss_count)

    route_by_type = {
        "vocab": ("/review?tab=mistakes", "Drill Vocab Mistakes"),
        "kanji": ("/kanji", "Review Kanji"),
        "grammar": ("/grammar", "Study Grammar"),
        "kana": ("/kana/hiragana", "Practice Kana"),
        "sentence": ("/sentences", "Practice Sentences"),
    }
    weakest_topics = [
        WeakTopicItem(
            topic=cat_label,
            category=item_type,
            miss_count=miss_sum,
            action_route=route_by_type.get(item_type, ("/review?tab=mistakes", "Review Now"))[0],
            action_label=route_by_type.get(item_type, ("/review?tab=mistakes", "Review Now"))[1],
        )
        for (item_type, cat_label), miss_sum in sorted(
            weak_bucket.items(), key=lambda kv: -kv[1]
        )[:4]
    ]

    # 11. Recently Learned / Practiced Items
    recent_items: list[tuple[datetime, RecentlyLearnedItem]] = []
    for c in vocab_cards:
        if c.repetitions > 0 and c.vocab and c.last_reviewed_at:
            recent_items.append(
                (
                    c.last_reviewed_at,
                    RecentlyLearnedItem(
                        domain="vocab",
                        japanese=c.vocab.word,
                        reading=c.vocab.reading,
                        meaning=c.vocab.meaning,
                        mastery_tier=classify_mastery_tier(
                            repetitions=c.repetitions,
                            interval_days=c.interval_days,
                            ease_factor=c.ease_factor,
                            lapses=c.lapses,
                        ),
                        interval_days=c.interval_days,
                    ),
                )
            )
    for c in kanji_cards:
        if c.repetitions > 0 and c.kanji and c.last_reviewed_at:
            recent_items.append(
                (
                    c.last_reviewed_at,
                    RecentlyLearnedItem(
                        domain="kanji",
                        japanese=c.kanji.character,
                        reading=c.kanji.kunyomi or c.kanji.onyomi or "",
                        meaning=c.kanji.meaning,
                        mastery_tier=classify_mastery_tier(
                            repetitions=c.repetitions,
                            interval_days=c.interval_days,
                            ease_factor=c.ease_factor,
                            lapses=c.lapses,
                        ),
                        interval_days=c.interval_days,
                    ),
                )
            )
    recent_items.sort(key=lambda pair: pair[0], reverse=True)
    recently_learned = [item for _, item in recent_items[:6]]

    # 12. Adaptive Today's Study Plan (3-5 concise, realistic daily steps)
    daily_plan: list[DailyStudyPlanStep] = []
    step_no = 1
    if due_srs_total > 0:
        cap = min(due_srs_total, 20)
        daily_plan.append(
            DailyStudyPlanStep(
                step_number=step_no,
                title=f"Review {cap} due SRS cards",
                subtitle=f"{due_vocab} vocab · {due_kanji} kanji · {due_grammar} grammar ready for recall",
                category="srs",
                estimated_minutes=max(3, round(cap * 0.4)),
                target_route="/review",
                priority_tag="Memory First",
            )
        )
        step_no += 1

    if active_mistakes_count > 0:
        daily_plan.append(
            DailyStudyPlanStep(
                step_number=step_no,
                title=f"Clear {min(active_mistakes_count, 8)} active mistakes",
                subtitle="Turn recurring errors into strong recall before adding new items",
                category="mistakes",
                estimated_minutes=4,
                target_route="/review?tab=mistakes",
                priority_tag="Weak Area",
            )
        )
        step_no += 1

    if next_path_lesson is not None:
        ch_num, _ch_title, les = next_path_lesson
        daily_plan.append(
            DailyStudyPlanStep(
                step_number=step_no,
                title=f"Complete Path Lesson: {les['title']}",
                subtitle=f"Chapter {ch_num} · Guided concept, examples & mastery check",
                category="path",
                estimated_minutes=les.get("estimated_minutes", 8),
                target_route=f"/path/lesson/{les['slug']}",
                priority_tag="Core Lesson",
            )
        )
        step_no += 1

    if len(learned_kana_chars) < 46:
        daily_plan.append(
            DailyStudyPlanStep(
                step_number=step_no,
                title="Practice 5 Hiragana characters & lookalikes",
                subtitle=f"{len(learned_kana_chars)}/46 core kana learned — build instant recognition",
                category="kana",
                estimated_minutes=4,
                target_route="/kana/hiragana",
                priority_tag="Foundation",
            )
        )
        step_no += 1
    elif vocab_count < 30:
        daily_plan.append(
            DailyStudyPlanStep(
                step_number=step_no,
                title="Learn 5 new N5 vocabulary words in context",
                subtitle="Build high-frequency everyday words with native audio",
                category="vocab",
                estimated_minutes=5,
                target_route="/vocab",
                priority_tag="Vocab Growth",
            )
        )
        step_no += 1

    if len(daily_plan) < 4:
        daily_plan.append(
            DailyStudyPlanStep(
                step_number=step_no,
                title="Short Listening or Immersion Practice",
                subtitle="Train your ear with natural spoken Japanese without relying on text",
                category="listening",
                estimated_minutes=5,
                target_route="/listening",
                priority_tag="Active Listening",
            )
        )

    from app.services.smart_practice import compute_skill_health

    skill_health, strongest_skill, weakest_skill, recent_improvements = compute_skill_health(
        db, user_id
    )

    if active_mistake_rows:
        sample_names = [m.japanese for m in active_mistake_rows[:2] if m.japanese]
        if len(sample_names) >= 2:
            recommended_reason = (
                f"Practice {sample_names[0]} and {sample_names[1]} today — you missed these in recent sessions."
            )
        elif sample_names:
            recommended_reason = (
                f"Revisit {sample_names[0]} today to turn a recent mistake into confident recall."
            )
        else:
            recommended_reason = f"You have {active_mistakes_count} active mistakes waiting for reinforcement."
    elif due_srs_total > 0:
        recommended_reason = (
            f"{due_srs_total} due review card{'s are' if due_srs_total != 1 else ' is'} ready right now to prevent forgetting."
        )
    elif weakest_skill and weakest_skill.accuracy_pct is not None and weakest_skill.accuracy_pct < 85:
        recommended_reason = (
            f"Your {weakest_skill.label.lower()} accuracy is {weakest_skill.accuracy_pct}% — a short Smart Practice session will lift it."
        )
    elif next_path_lesson is not None:
        recommended_reason = (
            f"Everything is caught up! Take the next step with \"{next_path_lesson[2]['title']}\"."
        )
    else:
        recommended_reason = "Keep your Japanese fresh with a 5-minute Smart Practice session."

    return PersonalizedLearningResponse(
        snapshot=LearnerKnowledgeSnapshot(
            kana_learned=len(learned_kana_chars),
            kana_total=kana_total,
            vocab_learned=vocab_count,
            kanji_learned=kanji_count,
            grammar_studied=grammar_count,
            grammar_total=grammar_total,
            srs_retention_pct=retention_pct,
            overall_accuracy_pct=overall_accuracy_pct,
            due_srs_total=due_srs_total,
            active_mistakes_count=active_mistakes_count,
            estimated_jlpt_level=est_jlpt,
        ),
        recommendations=recs[:6],
        adaptive_sentences=[item for _, item in scored_sentences[:8]],
        mastery_breakdown=mastery_breakdown,
        daily_plan=daily_plan[:5],
        weakest_topics=weakest_topics,
        recently_learned=recently_learned,
        skill_health=skill_health,
        strongest_skill=strongest_skill,
        weakest_skill=weakest_skill,
        recommended_reason=recommended_reason,
        recent_improvements_count=recent_improvements,
    )
