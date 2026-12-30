"""Phase 3 Advanced SRS routes: Due, Difficult, Missed, Custom Filtered Reviews & Retention."""

from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.data.grammar_seeder import seed_grammar_knowledge_base
from app.data.kana_seed import seed_kana_characters
from app.data.kanji_seed import seed_kanji_items
from app.data.vocab_seed import seed_vocab_items
from app.models.grammar import GrammarPoint
from app.models.intelligence import ConceptProgress
from app.models.kana import KanaCharacter, KanaReviewLog, KanaSrsCard
from app.models.reading import ReadingBook, ReadingProgress
from app.models.srs_mistakes import GrammarReviewLog, GrammarSrsCard, MistakeEntry
from app.models.user import User
from app.models.vocab_kanji import (
    KanjiItem,
    KanjiReviewLog,
    KanjiSrsCard,
    VocabItem,
    VocabReviewLog,
    VocabSrsCard,
)
from app.routers.auth import get_current_user
from app.schemas.phases import (
    AdvancedSrsOverviewResponse,
    AdvancedSrsQuestion,
    AdvancedSrsReviewRequest,
    AdvancedSrsReviewResponse,
    AdvancedSrsSessionRequest,
    AdvancedSrsSessionResponse,
    DailyReviewStat,
    DomainSrsBreakdown,
    JlptSrsBucket,
)
from app.services.personalized import classify_mastery_tier
from app.services.srs_mistakes import apply_domain_srs_review

router = APIRouter(prefix="/srs", tags=["advanced-srs"])


def _ensure_srs_curriculum_seeded(db: Session) -> None:
    seed_kana_characters(db)
    if (db.scalar(select(func.count(VocabItem.id))) or 0) == 0:
        seed_vocab_items(db)
    if (db.scalar(select(func.count(KanjiItem.id))) or 0) == 0:
        seed_kanji_items(db)
    seed_grammar_knowledge_base(db)


def _is_difficult(ease_factor: float, lapses: int, state: str) -> bool:
    return lapses >= 1 or ease_factor < 2.35 or (state == "learning" and lapses > 0)


def _is_forgotten(lapses: int, repetitions: int, state: str) -> bool:
    """Previously learned/reviewed concept that lapsed back and needs re-anchoring."""
    return lapses >= 1 and (repetitions <= 2 or state == "learning")


def _compute_retention(logs: list, cutoff: datetime | None = None) -> float | None:
    subset = [l for l in logs if cutoff is None or l.reviewed_at >= cutoff]
    if not subset:
        return None
    correct = sum(1 for l in subset if l.is_correct)
    return round((correct / len(subset)) * 100, 1)


@router.get("/overview", response_model=AdvancedSrsOverviewResponse)
def get_advanced_srs_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AdvancedSrsOverviewResponse:
    """Return separate Vocabulary, Kanji & Grammar SRS progress, due/difficult/missed counts & retention."""
    _ensure_srs_curriculum_seeded(db)
    now = datetime.now(timezone.utc)
    cutoff_7d = now - timedelta(days=7)

    # Load user cards
    v_cards = db.scalars(
        select(VocabSrsCard)
        .options(selectinload(VocabSrsCard.vocab))
        .where(VocabSrsCard.user_id == current_user.id)
    ).all()
    k_cards = db.scalars(
        select(KanjiSrsCard)
        .options(selectinload(KanjiSrsCard.kanji))
        .where(KanjiSrsCard.user_id == current_user.id)
    ).all()
    g_cards = db.scalars(
        select(GrammarSrsCard)
        .options(selectinload(GrammarSrsCard.grammar_point))
        .where(GrammarSrsCard.user_id == current_user.id)
    ).all()
    kana_cards = db.scalars(
        select(KanaSrsCard)
        .options(selectinload(KanaSrsCard.kana))
        .where(KanaSrsCard.user_id == current_user.id)
    ).all()

    v_logs = db.scalars(select(VocabReviewLog).where(VocabReviewLog.user_id == current_user.id)).all()
    k_logs = db.scalars(select(KanjiReviewLog).where(KanjiReviewLog.user_id == current_user.id)).all()
    g_logs = db.scalars(select(GrammarReviewLog).where(GrammarReviewLog.user_id == current_user.id)).all()
    kana_logs = db.scalars(select(KanaReviewLog).where(KanaReviewLog.user_id == current_user.id)).all()

    active_mistakes = db.scalars(
        select(MistakeEntry).where(
            MistakeEntry.user_id == current_user.id,
            MistakeEntry.status.in_(["needs_review", "improving"]),
        )
    ).all()
    missed_by_type = {"vocab": 0, "kanji": 0, "grammar": 0, "kana": 0}
    for m in active_mistakes:
        if m.item_type in missed_by_type:
            missed_by_type[m.item_type] += 1

    v_total = db.scalar(select(func.count(VocabItem.id))) or 0
    k_total = db.scalar(select(func.count(KanjiItem.id))) or 0
    g_total = db.scalar(select(func.count(GrammarPoint.id))) or 0
    kana_total = db.scalar(select(func.count(KanaCharacter.id))) or 92

    domains = [
        DomainSrsBreakdown(
            domain="vocab",
            label="Vocabulary SRS",
            total_available=v_total,
            total_cards=len(v_cards),
            learned_cards=sum(1 for c in v_cards if c.repetitions > 0),
            due_count=sum(1 for c in v_cards if c.due_at <= now),
            difficult_count=sum(1 for c in v_cards if _is_difficult(c.ease_factor, c.lapses, c.state)),
            missed_count=missed_by_type["vocab"],
            retention_rate_7d=_compute_retention(v_logs, cutoff_7d),
            retention_rate_all=_compute_retention(v_logs),
        ),
        DomainSrsBreakdown(
            domain="kanji",
            label="Kanji & Radicals SRS",
            total_available=k_total,
            total_cards=len(k_cards),
            learned_cards=sum(1 for c in k_cards if c.repetitions > 0),
            due_count=sum(1 for c in k_cards if c.due_at <= now),
            difficult_count=sum(1 for c in k_cards if _is_difficult(c.ease_factor, c.lapses, c.state)),
            missed_count=missed_by_type["kanji"],
            retention_rate_7d=_compute_retention(k_logs, cutoff_7d),
            retention_rate_all=_compute_retention(k_logs),
        ),
        DomainSrsBreakdown(
            domain="grammar",
            label="Grammar SRS",
            total_available=g_total,
            total_cards=len(g_cards),
            learned_cards=sum(1 for c in g_cards if c.repetitions > 0),
            due_count=sum(1 for c in g_cards if c.due_at <= now),
            difficult_count=sum(1 for c in g_cards if _is_difficult(c.ease_factor, c.lapses, c.state)),
            missed_count=missed_by_type["grammar"],
            retention_rate_7d=_compute_retention(g_logs, cutoff_7d),
            retention_rate_all=_compute_retention(g_logs),
        ),
        DomainSrsBreakdown(
            domain="kana",
            label="Kana SRS",
            total_available=kana_total,
            total_cards=len(kana_cards),
            learned_cards=sum(1 for c in kana_cards if c.repetitions > 0),
            due_count=sum(1 for c in kana_cards if c.due_at <= now),
            difficult_count=sum(1 for c in kana_cards if _is_difficult(c.ease_factor, c.lapses, c.state)),
            missed_count=missed_by_type["kana"],
            retention_rate_7d=_compute_retention(kana_logs, cutoff_7d),
            retention_rate_all=_compute_retention(kana_logs),
        ),
    ]

    all_logs = [*v_logs, *k_logs, *g_logs, *kana_logs]

    # 7-day daily history
    daily_history: list[DailyReviewStat] = []
    for days_ago in range(6, -1, -1):
        day = (now - timedelta(days=days_ago)).date()
        day_logs = [l for l in all_logs if l.reviewed_at.date() == day]
        correct_day = sum(1 for l in day_logs if l.is_correct)
        daily_history.append(
            DailyReviewStat(
                date=day.isoformat(),
                total_reviews=len(day_logs),
                correct_reviews=correct_day,
                retention_pct=round((correct_day / len(day_logs)) * 100, 1) if day_logs else None,
            )
        )

    # JLPT N5-N1 breakdown
    v_counts_by_lvl = dict(
        db.execute(select(VocabItem.jlpt_level, func.count(VocabItem.id)).group_by(VocabItem.jlpt_level)).all()
    )
    k_counts_by_lvl = dict(
        db.execute(select(KanjiItem.jlpt_level, func.count(KanjiItem.id)).group_by(KanjiItem.jlpt_level)).all()
    )
    g_counts_by_lvl = dict(
        db.execute(select(GrammarPoint.jlpt_level, func.count(GrammarPoint.id)).group_by(GrammarPoint.jlpt_level)).all()
    )

    jlpt_breakdown: list[JlptSrsBucket] = []
    for lvl in (5, 4, 3, 2, 1):
        vc_lvl = [c for c in v_cards if c.vocab and c.vocab.jlpt_level == lvl]
        kc_lvl = [c for c in k_cards if c.kanji and c.kanji.jlpt_level == lvl]
        gc_lvl = [c for c in g_cards if c.grammar_point and c.grammar_point.jlpt_level == lvl]
        jlpt_breakdown.append(
            JlptSrsBucket(
                jlpt_level=lvl,
                vocab_total=v_counts_by_lvl.get(lvl, 0),
                vocab_learned=sum(1 for c in vc_lvl if c.repetitions > 0),
                vocab_due=sum(1 for c in vc_lvl if c.due_at <= now),
                kanji_total=k_counts_by_lvl.get(lvl, 0),
                kanji_learned=sum(1 for c in kc_lvl if c.repetitions > 0),
                kanji_due=sum(1 for c in kc_lvl if c.due_at <= now),
                grammar_total=g_counts_by_lvl.get(lvl, 0),
                grammar_learned=sum(1 for c in gc_lvl if c.repetitions > 0),
                grammar_due=sum(1 for c in gc_lvl if c.due_at <= now),
            )
        )

    # Dynamic category list across vocab, kanji & grammar
    v_cats = set(db.scalars(select(VocabItem.category).distinct()).all())
    k_cats = set(db.scalars(select(KanjiItem.category).distinct()).all())
    g_cats = set(db.scalars(select(GrammarPoint.category).distinct()).all())
    available_categories = sorted(v_cats | k_cats | g_cats)

    forgotten_count = (
        sum(1 for c in v_cards if _is_forgotten(c.lapses, c.repetitions, c.state))
        + sum(1 for c in k_cards if _is_forgotten(c.lapses, c.repetitions, c.state))
        + sum(1 for c in g_cards if _is_forgotten(c.lapses, c.repetitions, c.state))
        + sum(1 for c in kana_cards if _is_forgotten(c.lapses, c.repetitions, c.state))
    )

    overdue_count = (
        sum(1 for c in v_cards if c.due_at <= now and (now - c.due_at).days >= 1)
        + sum(1 for c in k_cards if c.due_at <= now and (now - c.due_at).days >= 1)
        + sum(1 for c in g_cards if c.due_at <= now and (now - c.due_at).days >= 1)
        + sum(1 for c in kana_cards if c.due_at <= now and (now - c.due_at).days >= 1)
    )
    reinforcement_count = int(
        db.scalar(
            select(func.count(ConceptProgress.id)).where(
                ConceptProgress.user_id == current_user.id,
                ConceptProgress.state == "needs_reinforcement",
            )
        )
        or 0
    )
    overall_due_n = sum(d.due_count for d in domains)
    if overdue_count > 0:
        next_rec = f"Prioritize {overdue_count} overdue card{'s' if overdue_count != 1 else ''} first to prevent forgetting."
    elif reinforcement_count > 0:
        next_rec = f"{reinforcement_count} concept{'s' if reinforcement_count != 1 else ''} need targeted reinforcement."
    elif overall_due_n > 0:
        next_rec = f"Clear {overall_due_n} due review{'s' if overall_due_n != 1 else ''} today to strengthen SM-2 intervals."
    elif forgotten_count > 0:
        next_rec = f"Re-anchor {forgotten_count} lapsed item{'s' if forgotten_count != 1 else ''} in Forgotten Material mode."
    else:
        next_rec = "All caught up! Try a Balanced Mix or Reading Comprehension review."

    return AdvancedSrsOverviewResponse(
        overall_due=overall_due_n,
        overall_overdue=overdue_count,
        overall_difficult=sum(d.difficult_count for d in domains),
        overall_missed=sum(d.missed_count for d in domains),
        overall_forgotten=forgotten_count,
        overall_reinforcement=reinforcement_count,
        overall_retention_7d=_compute_retention(all_logs, cutoff_7d),
        overall_retention_all=_compute_retention(all_logs),
        next_review_recommendation=next_rec,
        total_reviews_logged=len(all_logs),
        domains=domains,
        jlpt_breakdown=jlpt_breakdown,
        available_categories=available_categories,
        daily_history=daily_history,
    )


@router.post("/session", response_model=AdvancedSrsSessionResponse)
def create_advanced_srs_session(
    payload: AdvancedSrsSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AdvancedSrsSessionResponse:
    """Build custom review session supporting Due, Difficult, Missed, Mixed & JLPT/category filters."""
    _ensure_srs_curriculum_seeded(db)
    now = datetime.now(timezone.utc)
    domains = set(payload.domains or ["vocab", "kanji", "grammar"])
    jlpt_filter = set(payload.jlpt_levels) if payload.jlpt_levels else None
    cat_filter = payload.category.strip().lower() if payload.category and payload.category.strip() else None

    active_mistakes = db.scalars(
        select(MistakeEntry).where(
            MistakeEntry.user_id == current_user.id,
            MistakeEntry.status.in_(["needs_review", "improving"]),
        )
    ).all()
    missed_vocab_ids = {int(m.source_item_id) for m in active_mistakes if m.item_type == "vocab" and m.source_item_id.isdigit()}
    missed_kanji_ids = {int(m.source_item_id) for m in active_mistakes if m.item_type == "kanji" and m.source_item_id.isdigit()}
    missed_grammar_slugs = {m.source_item_id for m in active_mistakes if m.item_type == "grammar"}

    candidates: list[AdvancedSrsQuestion] = []

    # 1. Vocabulary candidates
    if "vocab" in domains:
        v_cards = db.scalars(
            select(VocabSrsCard)
            .options(selectinload(VocabSrsCard.vocab))
            .where(VocabSrsCard.user_id == current_user.id)
        ).all()
        all_vocab_pool = list(
            db.scalars(select(VocabItem).order_by(VocabItem.frequency_rank).limit(250)).all()
        )
        v_card_by_id = {c.vocab_id: c for c in v_cards}

        selected_vocab: list[tuple[VocabItem, VocabSrsCard | None, list[str]]] = []
        for c in v_cards:
            v = c.vocab
            if not v:
                continue
            if jlpt_filter and v.jlpt_level not in jlpt_filter:
                continue
            if cat_filter and v.category.lower() != cat_filter:
                continue
            is_due = c.due_at <= now
            is_overdue = is_due and (now - c.due_at).days >= 1
            is_diff = _is_difficult(c.ease_factor, c.lapses, c.state)
            is_miss = v.id in missed_vocab_ids
            is_forg = _is_forgotten(c.lapses, c.repetitions, c.state)
            if payload.mode == "due" and not is_due:
                continue
            if payload.mode == "overdue" and not is_overdue:
                continue
            if payload.mode == "difficult" and not is_diff:
                continue
            if payload.mode == "missed" and not is_miss:
                continue
            if payload.mode == "forgotten" and not is_forg:
                continue
            tags = []
            if is_overdue:
                tags.append("overdue")
            if is_due:
                tags.append("due")
            if is_diff:
                tags.append("difficult")
            if is_miss:
                tags.append("missed")
            if is_forg:
                tags.append("forgotten")
            selected_vocab.append((v, c, tags))

        # Include missed items without an SRS card or unstudied items in mixed/missed fallback
        if payload.mode in ("missed", "mixed"):
            for vid in missed_vocab_ids:
                if vid not in v_card_by_id:
                    v = db.get(VocabItem, vid)
                    if v and (not jlpt_filter or v.jlpt_level in jlpt_filter) and (not cat_filter or v.category.lower() == cat_filter):
                        selected_vocab.append((v, None, ["missed"]))

        if payload.mode == "mixed" and len(selected_vocab) < (payload.limit or 25):
            for v in all_vocab_pool:
                if v.id in v_card_by_id:
                    continue
                if jlpt_filter and v.jlpt_level not in jlpt_filter:
                    continue
                if cat_filter and v.category.lower() != cat_filter:
                    continue
                selected_vocab.append((v, None, ["new"]))
                if len(selected_vocab) >= 40:
                    break

        for v, c, tags in selected_vocab:
            reps = c.repetitions if c else 0
            has_ex = bool(v.examples and str(v.examples[0].get("ja", "")).strip())
            # Rotate review format so learners cannot rely on memorizing one prompt-answer pair
            fmt_cycle = reps % (3 if has_ex else 2)
            if fmt_cycle == 1:
                review_fmt = "en_to_jp"
                jp_distractors = [d.reading or d.word for d in all_vocab_pool if d.id != v.id]
                picked = random.sample(jp_distractors, k=min(3, len(jp_distractors)))
                correct_ans = v.reading or v.word
                opts = [correct_ans, *picked]
                prompt_text = "Recall the Japanese word for this meaning"
                primary_txt = v.meaning
                reading_txt = None
            elif fmt_cycle == 2 and has_ex:
                review_fmt = "context_sentence"
                distractors = [d.meaning for d in all_vocab_pool if d.id != v.id]
                picked = random.sample(distractors, k=min(3, len(distractors)))
                correct_ans = v.meaning
                opts = [correct_ans, *picked]
                ex_ja = str(v.examples[0].get("ja", ""))
                prompt_text = f"In context: 「{ex_ja}」 — what does 「{v.word}」 mean?"
                primary_txt = v.word
                reading_txt = v.reading
            else:
                review_fmt = "jp_to_en"
                distractors = [d.meaning for d in all_vocab_pool if d.id != v.id]
                picked = random.sample(distractors, k=min(3, len(distractors)))
                correct_ans = v.meaning
                opts = [correct_ans, *picked]
                prompt_text = "Choose the English meaning"
                primary_txt = v.word
                reading_txt = v.reading
            random.shuffle(opts)
            candidates.append(
                AdvancedSrsQuestion(
                    domain="vocab",
                    item_id=str(v.id),
                    jlpt_level=v.jlpt_level,
                    category=v.category,
                    card_state=c.state if c else "new",
                    repetitions=reps,
                    lapses=c.lapses if c else 0,
                    ease_factor=c.ease_factor if c else 2.5,
                    prompt=prompt_text,
                    display_primary=primary_txt,
                    display_secondary=v.part_of_speech,
                    reading=reading_txt,
                    options=opts,
                    correct_answer=correct_ans,
                    explanation=f"{v.word} ({v.reading}) means '{v.meaning}' [{v.part_of_speech}].",
                    review_format=review_fmt,
                    tags=tags,
                )
            )

    # 2. Kanji candidates
    if "kanji" in domains:
        k_cards = db.scalars(
            select(KanjiSrsCard)
            .options(selectinload(KanjiSrsCard.kanji))
            .where(KanjiSrsCard.user_id == current_user.id)
        ).all()
        all_kanji_pool = list(
            db.scalars(select(KanjiItem).order_by(KanjiItem.sort_order).limit(200)).all()
        )
        k_card_by_id = {c.kanji_id: c for c in k_cards}

        selected_kanji: list[tuple[KanjiItem, KanjiSrsCard | None, list[str]]] = []
        for c in k_cards:
            k = c.kanji
            if not k:
                continue
            if jlpt_filter and k.jlpt_level not in jlpt_filter:
                continue
            if cat_filter and k.category.lower() != cat_filter:
                continue
            is_due = c.due_at <= now
            is_overdue = is_due and (now - c.due_at).days >= 1
            is_diff = _is_difficult(c.ease_factor, c.lapses, c.state)
            is_miss = k.id in missed_kanji_ids
            is_forg = _is_forgotten(c.lapses, c.repetitions, c.state)
            if payload.mode == "due" and not is_due:
                continue
            if payload.mode == "overdue" and not is_overdue:
                continue
            if payload.mode == "difficult" and not is_diff:
                continue
            if payload.mode == "missed" and not is_miss:
                continue
            if payload.mode == "forgotten" and not is_forg:
                continue
            tags = []
            if is_overdue:
                tags.append("overdue")
            if is_due:
                tags.append("due")
            if is_diff:
                tags.append("difficult")
            if is_miss:
                tags.append("missed")
            if is_forg:
                tags.append("forgotten")
            selected_kanji.append((k, c, tags))

        if payload.mode == "mixed" and len(selected_kanji) < (payload.limit or 25):
            for k in all_kanji_pool:
                if k.id in k_card_by_id:
                    continue
                if jlpt_filter and k.jlpt_level not in jlpt_filter:
                    continue
                if cat_filter and k.category.lower() != cat_filter:
                    continue
                selected_kanji.append((k, None, ["new"]))
                if len(selected_kanji) >= 35:
                    break

        for k, c, tags in selected_kanji:
            distractors = [d.meaning for d in all_kanji_pool if d.id != k.id]
            picked = random.sample(distractors, k=min(3, len(distractors)))
            opts = [k.meaning, *picked]
            random.shuffle(opts)
            readings = " · ".join(p for p in [k.onyomi, k.kunyomi] if p)
            candidates.append(
                AdvancedSrsQuestion(
                    domain="kanji",
                    item_id=str(k.id),
                    jlpt_level=k.jlpt_level,
                    category=k.category,
                    card_state=c.state if c else "new",
                    repetitions=c.repetitions if c else 0,
                    lapses=c.lapses if c else 0,
                    ease_factor=c.ease_factor if c else 2.5,
                    prompt="Identify the meaning of this Kanji / Radical",
                    display_primary=k.character,
                    display_secondary=f"{k.stroke_count} strokes",
                    reading=readings,
                    options=opts,
                    correct_answer=k.meaning,
                    explanation=k.mnemonic or f"{k.character} ({readings}): {k.meaning}.",
                    tags=tags,
                )
            )

    # 3. Grammar candidates
    if "grammar" in domains:
        g_cards = db.scalars(
            select(GrammarSrsCard)
            .options(selectinload(GrammarSrsCard.grammar_point))
            .where(GrammarSrsCard.user_id == current_user.id)
        ).all()
        all_grammar_pool = list(
            db.scalars(select(GrammarPoint).order_by(GrammarPoint.jlpt_level.desc(), GrammarPoint.id)).all()
        )
        g_card_by_id = {c.grammar_point_id: c for c in g_cards}

        selected_grammar: list[tuple[GrammarPoint, GrammarSrsCard | None, list[str]]] = []
        for c in g_cards:
            gp = c.grammar_point
            if not gp:
                continue
            if jlpt_filter and gp.jlpt_level not in jlpt_filter:
                continue
            if cat_filter and gp.category.lower() != cat_filter:
                continue
            is_due = c.due_at <= now
            is_overdue = is_due and (now - c.due_at).days >= 1
            is_diff = _is_difficult(c.ease_factor, c.lapses, c.state)
            is_miss = gp.slug in missed_grammar_slugs
            is_forg = _is_forgotten(c.lapses, c.repetitions, c.state)
            if payload.mode == "due" and not is_due:
                continue
            if payload.mode == "overdue" and not is_overdue:
                continue
            if payload.mode == "difficult" and not is_diff:
                continue
            if payload.mode == "missed" and not is_miss:
                continue
            if payload.mode == "forgotten" and not is_forg:
                continue
            tags = []
            if is_overdue:
                tags.append("overdue")
            if is_due:
                tags.append("due")
            if is_diff:
                tags.append("difficult")
            if is_miss:
                tags.append("missed")
            if is_forg:
                tags.append("forgotten")
            selected_grammar.append((gp, c, tags))

        if payload.mode in ("missed", "mixed"):
            for gp in all_grammar_pool:
                if gp.id in g_card_by_id:
                    continue
                if jlpt_filter and gp.jlpt_level not in jlpt_filter:
                    continue
                if cat_filter and gp.category.lower() != cat_filter:
                    continue
                is_miss = gp.slug in missed_grammar_slugs
                if payload.mode == "missed" and not is_miss:
                    continue
                selected_grammar.append((gp, None, ["missed"] if is_miss else ["new"]))
                if payload.mode == "mixed" and len(selected_grammar) >= 20:
                    break

        for gp, c, tags in selected_grammar:
            distractors = [d.meaning for d in all_grammar_pool if d.id != gp.id]
            picked = random.sample(distractors, k=min(3, len(distractors)))
            opts = [gp.meaning, *picked]
            random.shuffle(opts)
            candidates.append(
                AdvancedSrsQuestion(
                    domain="grammar",
                    item_id=gp.slug,
                    jlpt_level=gp.jlpt_level,
                    category=gp.category,
                    card_state=c.state if c else "new",
                    repetitions=c.repetitions if c else 0,
                    lapses=c.lapses if c else 0,
                    ease_factor=c.ease_factor if c else 2.5,
                    prompt="What does this grammar pattern express?",
                    display_primary=gp.pattern,
                    display_secondary=gp.category,
                    reading=None,
                    options=opts,
                    correct_answer=gp.meaning,
                    explanation=gp.explanation[:220],
                    tags=tags,
                )
            )

    # 4. Kana candidates
    if "kana" in domains and (not jlpt_filter or 5 in jlpt_filter):
        kana_cards = db.scalars(
            select(KanaSrsCard)
            .options(selectinload(KanaSrsCard.kana))
            .where(KanaSrsCard.user_id == current_user.id)
        ).all()
        all_kana_pool = list(db.scalars(select(KanaCharacter).order_by(KanaCharacter.id)).all())
        kana_card_by_id = {c.kana_id: c for c in kana_cards}
        missed_kana_ids = {
            m.source_item_id
            for m in db.scalars(
                select(MistakeEntry).where(
                    MistakeEntry.user_id == current_user.id,
                    MistakeEntry.item_type == "kana",
                    MistakeEntry.status.in_(["needs_review", "improving"]),
                )
            ).all()
        }

        selected_kana: list[tuple[KanaCharacter, KanaSrsCard | None, list[str]]] = []
        for c in kana_cards:
            kn = c.kana
            if not kn:
                continue
            if cat_filter and kn.script.lower() != cat_filter:
                continue
            is_due = c.due_at <= now
            is_overdue = is_due and (now - c.due_at).days >= 1
            is_diff = _is_difficult(c.ease_factor, c.lapses, c.state)
            is_miss = str(kn.id) in missed_kana_ids
            is_forg = _is_forgotten(c.lapses, c.repetitions, c.state)
            if payload.mode == "due" and not is_due:
                continue
            if payload.mode == "overdue" and not is_overdue:
                continue
            if payload.mode == "difficult" and not is_diff:
                continue
            if payload.mode == "missed" and not is_miss:
                continue
            if payload.mode == "forgotten" and not is_forg:
                continue
            tags = []
            if is_overdue:
                tags.append("overdue")
            if is_due:
                tags.append("due")
            if is_diff:
                tags.append("difficult")
            if is_miss:
                tags.append("missed")
            if is_forg:
                tags.append("forgotten")
            selected_kana.append((kn, c, tags))

        if payload.mode in ("missed", "mixed"):
            for kn in all_kana_pool:
                if kn.id in kana_card_by_id:
                    continue
                if cat_filter and kn.script.lower() != cat_filter:
                    continue
                is_miss = str(kn.id) in missed_kana_ids
                if payload.mode == "missed" and not is_miss:
                    continue
                selected_kana.append((kn, None, ["missed"] if is_miss else ["new"]))
                if payload.mode == "mixed" and len(selected_kana) >= 15:
                    break

        for kn, c, tags in selected_kana:
            same_script = [d.romaji for d in all_kana_pool if d.script == kn.script and d.id != kn.id]
            picked = random.sample(same_script, k=min(3, len(same_script)))
            opts = [kn.romaji, *picked]
            random.shuffle(opts)
            candidates.append(
                AdvancedSrsQuestion(
                    domain="kana",
                    item_id=str(kn.id),
                    jlpt_level=5,
                    category=kn.script,
                    card_state=c.state if c else "new",
                    repetitions=c.repetitions if c else 0,
                    lapses=c.lapses if c else 0,
                    ease_factor=c.ease_factor if c else 2.5,
                    prompt=f"What is the reading of this {kn.script.title()} character?",
                    display_primary=kn.character,
                    display_secondary=kn.script.title(),
                    reading=kn.character,
                    options=opts,
                    correct_answer=kn.romaji,
                    explanation=f"「{kn.character}」 ({kn.script}) is pronounced '{kn.romaji}'.",
                    tags=tags,
                )
            )

    # 5. Reading comprehension review items (real ReadingBook quizzes)
    if "reading" in domains:
        books_with_quiz = db.scalars(
            select(ReadingBook).where(ReadingBook.is_external_only.is_(False))
        ).all()
        read_prog_ids = set(
            db.scalars(
                select(ReadingProgress.book_id).where(
                    ReadingProgress.user_id == current_user.id
                )
            ).all()
        )
        for bk in books_with_quiz:
            if not bk.quiz:
                continue
            if payload.mode in ("due", "overdue") and bk.id not in read_prog_ids:
                continue
            if jlpt_filter and bk.jlpt_level and bk.jlpt_level not in jlpt_filter:
                continue
            q0 = bk.quiz[0]
            opts = list(q0.get("options") or [])
            correct = str(q0.get("correct_answer") or "").strip()
            if len(opts) < 2 or not correct or correct not in opts:
                continue
            candidates.append(
                AdvancedSrsQuestion(
                    domain="reading",
                    item_id=bk.slug,
                    jlpt_level=bk.jlpt_level if isinstance(bk.jlpt_level, int) else 5,
                    category=bk.difficulty,
                    card_state="review" if bk.id in read_prog_ids else "new",
                    repetitions=1 if bk.id in read_prog_ids else 0,
                    lapses=0,
                    ease_factor=2.5,
                    prompt=str(q0.get("question") or q0.get("prompt") or f"From 「{bk.title}」:"),
                    display_primary=bk.title,
                    display_secondary=bk.english_title,
                    reading=None,
                    options=opts,
                    correct_answer=correct,
                    explanation=str(q0.get("explanation") or f"From reading passage 「{bk.title}」."),
                    review_format="context_sentence",
                    tags=["reading"],
                )
            )

    # Stamp transparent 5-tier mastery level on every candidate
    for q in candidates:
        q.mastery_tier = classify_mastery_tier(
            repetitions=q.repetitions,
            interval_days=0 if q.repetitions == 0 else (1 if q.repetitions == 1 else q.repetitions * 6),
            ease_factor=q.ease_factor,
            lapses=q.lapses,
        )

    random.shuffle(candidates)
    total_matching = len(candidates)
    final_list = candidates if payload.limit == 0 else candidates[: payload.limit]

    return AdvancedSrsSessionResponse(
        mode=payload.mode,
        total_matching=total_matching,
        questions=final_list,
    )


@router.post("/review", response_model=AdvancedSrsReviewResponse)
def submit_advanced_srs_review(
    payload: AdvancedSrsReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AdvancedSrsReviewResponse:
    """Grade any Vocab, Kanji, or Grammar SRS item, update SM-2 & log mistakes/improvement."""
    _ensure_srs_curriculum_seeded(db)
    try:
        res = apply_domain_srs_review(
            db,
            current_user.id,
            domain=payload.domain,
            item_id=payload.item_id,
            is_correct=payload.is_correct,
            rating=payload.rating,
            user_answer=payload.user_answer,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)
        ) from exc

    db.commit()
    return AdvancedSrsReviewResponse(**res)
