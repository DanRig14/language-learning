"""Service layer for Tulumi JLPT Preparation Center, Exam Simulator, Adaptive Engine & SRS."""

from __future__ import annotations

import random
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.data.jlpt_question_bank import CURATED_JLPT_QUESTIONS
from app.data.jlpt_specs import JLPT_LEVEL_SPECS, ROADMAP_TEMPLATE
from app.models.grammar import GrammarPoint, UserGrammarProgress
from app.models.jlpt import (
    JlptExamAttempt,
    JlptExamResponse,
    JlptQuestion,
    JlptQuestionStat,
    UserJlptProfile,
)
from app.models.listening import ListeningLessonProgress
from app.models.vocab_kanji import KanjiItem, KanjiSrsCard, VocabItem, VocabSrsCard
from app.schemas.jlpt import (
    ExamResponseSaveRequest,
    ExamSectionResultOut,
    ExamStartRequest,
    ExamSubmitRequest,
    JlptAnalyticsResponse,
    JlptExamDetailResponse,
    JlptExamSummaryOut,
    JlptLevelCardOut,
    JlptLevelDashboardResponse,
    JlptMistakeItemOut,
    JlptOverviewResponse,
    JlptQuestionClientOut,
    JlptRecommendationOut,
    JlptRoadmapStepOut,
    JlptSectionSpecOut,
    PracticeAnswerRequest,
    PracticeAnswerResponse,
    PracticeStartRequest,
    PracticeStartResponse,
)
from app.services.engagement import get_or_create_profile, local_today, record_meaningful_activity
from app.services.srs_mistakes import record_mistake_outcome

SCORING_DISCLAIMER = (
    "Simulated / Estimated Score: The official JLPT uses Item Response Theory (IRT) scaled scoring. "
    "Raw accuracy and simulated 180-point estimates here are for study guidance and are not official JLPT scores."
)

CATEGORIES = ("vocab", "kanji", "grammar", "reading", "listening")


def ensure_jlpt_question_bank_seeded(db: Session) -> int:
    """Idempotently seed all 75 curated questions + augment from verified PostgreSQL Vocab & Kanji."""
    existing_codes = set(db.scalars(select(JlptQuestion.question_code)).all())
    added = 0

    for item in CURATED_JLPT_QUESTIONS:
        if item["question_code"] in existing_codes:
            continue
        db.add(JlptQuestion(**item))
        existing_codes.add(item["question_code"])
        added += 1

    # Dynamically augment with verified VocabItem & KanjiItem records across N5-N1
    # (only if the DB has them seeded, never fabricating Japanese!)
    for lvl in (5, 4, 3, 2, 1):
        vocab_rows = db.scalars(
            select(VocabItem)
            .where(VocabItem.jlpt_level == lvl)
            .order_by(VocabItem.frequency_rank.asc())
            .limit(40)
        ).all()
        if len(vocab_rows) >= 8:
            for idx, v in enumerate(vocab_rows[:12]):
                code = f"n{lvl}-dbvoc-{v.id}"
                if code in existing_codes:
                    continue
                distractors = [
                    d.meaning
                    for d in vocab_rows
                    if d.id != v.id and d.meaning.strip().lower() != v.meaning.strip().lower()
                ]
                unique_dist = list(dict.fromkeys(distractors))[:3]
                if len(unique_dist) < 3:
                    continue
                opts = [v.meaning] + unique_dist
                db.add(
                    JlptQuestion(
                        question_code=code,
                        jlpt_level=lvl,
                        category="vocab",
                        sub_type="meaning",
                        topic=v.category or "general",
                        difficulty=1 if idx < 4 else (2 if idx < 8 else 3),
                        prompt=f"Choose the closest English meaning for 「{v.word}」 ({v.reading}).",
                        options=opts,
                        correct_index=0,
                        explanation=f"「{v.word}」 ({v.reading}) means '{v.meaning}' ({v.part_of_speech}).",
                        related_vocab=[v.word],
                        estimated_seconds=30,
                        provenance="tulumi_jmdict_verified",
                        review_status="verified",
                    )
                )
                existing_codes.add(code)
                added += 1

        kanji_rows = db.scalars(
            select(KanjiItem)
            .where(KanjiItem.jlpt_level == lvl, KanjiItem.item_type == "kanji")
            .limit(30)
        ).all()
        if len(kanji_rows) >= 6:
            for idx, k in enumerate(kanji_rows[:8]):
                code = f"n{lvl}-dbkan-{k.id}"
                if code in existing_codes or not k.meaning:
                    continue
                distractors = [
                    d.meaning
                    for d in kanji_rows
                    if d.id != k.id and d.meaning and d.meaning.strip().lower() != k.meaning.strip().lower()
                ]
                unique_dist = list(dict.fromkeys(distractors))[:3]
                if len(unique_dist) < 3:
                    continue
                opts = [k.meaning] + unique_dist
                reading_hint = " / ".join(x for x in (k.onyomi, k.kunyomi) if x) or "—"
                db.add(
                    JlptQuestion(
                        question_code=code,
                        jlpt_level=lvl,
                        category="kanji",
                        sub_type="meaning",
                        topic="kanji_core",
                        difficulty=1 if idx < 3 else 2,
                        prompt=f"What is the core meaning of the JLPT N{lvl} kanji 「{k.character}」?",
                        options=opts,
                        correct_index=0,
                        explanation=f"「{k.character}」 means '{k.meaning}'. Readings: {reading_hint}.",
                        related_kanji=[k.character],
                        estimated_seconds=30,
                        provenance="tulumi_kanjidic2_verified",
                        review_status="verified",
                    )
                )
                existing_codes.add(code)
                added += 1

    if added > 0:
        db.commit()
    return int(db.scalar(select(func.count(JlptQuestion.id))) or 0)


def get_or_create_jlpt_profile(db: Session, user_id: Any) -> UserJlptProfile:
    prof = db.get(UserJlptProfile, user_id)
    if prof is None:
        prof = UserJlptProfile(user_id=user_id, target_level=5, daily_challenge_streak=0)
        db.add(prof)
        db.flush()
    return prof


def update_target_level(db: Session, user_id: Any, target_level: int) -> UserJlptProfile:
    prof = get_or_create_jlpt_profile(db, user_id)
    prof.target_level = target_level
    db.commit()
    db.refresh(prof)
    return prof


def _classify_readiness(
    avg_accuracy: int, completed_exams: int, passed_exams: int
) -> str:
    if completed_exams == 0 and avg_accuracy == 0:
        return "Needs significant preparation"
    if completed_exams >= 2 and passed_exams >= 2 and avg_accuracy >= 80:
        return "Consistently performing well"
    if avg_accuracy >= 70 or passed_exams >= 1:
        return "Approaching readiness"
    if avg_accuracy >= 45:
        return "Developing"
    return "Needs significant preparation"


def _build_level_card(
    db: Session,
    user_id: Any,
    level: int,
    q_counts_by_level: dict[int, int],
    stats_by_level_cat: dict[tuple[int, str], tuple[int, int]],
    exams_by_level: dict[int, list[JlptExamAttempt]],
) -> JlptLevelCardOut:
    spec = JLPT_LEVEL_SPECS[level]

    # Real progress from existing Tulumi Vocab, Kanji, Grammar, and JLPT question stats
    total_v = int(db.scalar(select(func.count(VocabItem.id)).where(VocabItem.jlpt_level == level)) or 0)
    learned_v = int(
        db.scalar(
            select(func.count(VocabSrsCard.id))
            .join(VocabItem, VocabItem.id == VocabSrsCard.vocab_id)
            .where(VocabSrsCard.user_id == user_id, VocabSrsCard.repetitions > 0, VocabItem.jlpt_level == level)
        )
        or 0
    )
    vocab_pct = min(100, round((learned_v / max(1, min(total_v, 100))) * 100)) if total_v > 0 else 0

    total_k = int(
        db.scalar(
            select(func.count(KanjiItem.id)).where(
                KanjiItem.jlpt_level == level, KanjiItem.item_type == "kanji"
            )
        )
        or 0
    )
    learned_k = int(
        db.scalar(
            select(func.count(KanjiSrsCard.id))
            .join(KanjiItem, KanjiItem.id == KanjiSrsCard.kanji_id)
            .where(
                KanjiSrsCard.user_id == user_id,
                KanjiSrsCard.repetitions > 0,
                KanjiItem.jlpt_level == level,
            )
        )
        or 0
    )
    kanji_pct = min(100, round((learned_k / max(1, min(total_k, 80))) * 100)) if total_k > 0 else 0

    total_g = int(db.scalar(select(func.count(GrammarPoint.id)).where(GrammarPoint.jlpt_level == level)) or 0)
    learned_g = int(
        db.scalar(
            select(func.count(UserGrammarProgress.id))
            .join(GrammarPoint, GrammarPoint.id == UserGrammarProgress.grammar_point_id)
            .where(
                UserGrammarProgress.user_id == user_id,
                UserGrammarProgress.mastery_level > 0,
                GrammarPoint.jlpt_level == level,
            )
        )
        or 0
    )
    grammar_pct = min(100, round((learned_g / max(1, total_g)) * 100)) if total_g > 0 else 0

    # Blend JLPT question accuracy for reading & listening
    def cat_pct(cat: str, base_pct: int) -> int:
        att, cor = stats_by_level_cat.get((level, cat), (0, 0))
        q_acc = round((cor / att) * 100) if att > 0 else 0
        return max(base_pct, q_acc)

    vocab_pct = cat_pct("vocab", vocab_pct)
    kanji_pct = cat_pct("kanji", kanji_pct)
    grammar_pct = cat_pct("grammar", grammar_pct)
    reading_pct = cat_pct("reading", 0)

    lvl_str = f"n{level}"
    listen_done = int(
        db.scalar(
            select(func.count(ListeningLessonProgress.id)).where(
                ListeningLessonProgress.user_id == user_id,
                ListeningLessonProgress.level == lvl_str,
                ListeningLessonProgress.completed.is_(True),
            )
        )
        or 0
    )
    listening_pct = cat_pct("listening", min(100, listen_done * 35))

    overall_pct = round((vocab_pct + kanji_pct + grammar_pct + reading_pct + listening_pct) / 5)

    lvl_exams = [e for e in exams_by_level.get(level, []) if e.status == "submitted"]
    passed_exams = sum(1 for e in lvl_exams if e.passed_simulated)
    avg_exam_acc = (
        round(sum(e.raw_accuracy_pct for e in lvl_exams) / len(lvl_exams))
        if lvl_exams
        else overall_pct
    )
    readiness = _classify_readiness(avg_exam_acc, len(lvl_exams), passed_exams)

    return JlptLevelCardOut(
        level=level,
        code=spec["code"],
        name=spec["name"],
        jp_name=spec["jp_name"],
        difficulty_label=spec["difficulty_label"],
        description=spec["description"],
        prerequisites=spec["prerequisites"],
        estimated_vocab_scope=spec["estimated_vocab_scope"],
        estimated_kanji_scope=spec["estimated_kanji_scope"],
        total_minutes=spec["total_minutes"],
        overall_pass_score=spec["overall_pass_score"],
        max_score=spec["max_score"],
        vocab_progress_pct=vocab_pct,
        kanji_progress_pct=kanji_pct,
        grammar_progress_pct=grammar_pct,
        reading_progress_pct=reading_pct,
        listening_progress_pct=listening_pct,
        overall_completion_pct=overall_pct,
        readiness_status=readiness,
        question_bank_count=q_counts_by_level.get(level, 0),
    )


def _to_exam_summary(e: JlptExamAttempt) -> JlptExamSummaryOut:
    return JlptExamSummaryOut(
        id=str(e.id),
        jlpt_level=e.jlpt_level,
        code=f"N{e.jlpt_level}",
        exam_type=e.exam_type,
        status=e.status,
        total_questions=e.total_questions,
        correct_count=e.correct_count,
        raw_accuracy_pct=e.raw_accuracy_pct,
        estimated_scaled_score=e.estimated_scaled_score,
        passed_simulated=e.passed_simulated,
        readiness_classification=e.readiness_classification,
        elapsed_seconds=e.elapsed_seconds,
        started_at=e.started_at,
        submitted_at=e.submitted_at,
    )


def _generate_recommendations(
    target_level: int,
    cat_stats: dict[str, tuple[int, int]],
    recent_exams: list[JlptExamAttempt],
) -> list[JlptRecommendationOut]:
    recs: list[JlptRecommendationOut] = []
    code = f"N{target_level}"

    # Only flag a skill as weak if the learner has >= 2 attempts on it
    weak_cats = [
        (cat, round((cor / att) * 100), att)
        for cat, (att, cor) in cat_stats.items()
        if att >= 2 and (cor / att) < 0.72
    ]
    weak_cats.sort(key=lambda x: x[1])

    route_map = {
        "vocab": "/vocab",
        "kanji": "/kanji",
        "grammar": "/grammar",
        "reading": "/reading",
        "listening": "/listening",
    }

    for cat, acc, att in weak_cats[:2]:
        recs.append(
            JlptRecommendationOut(
                title=f"Strengthen {code} {cat.title()} ({acc}% accuracy)",
                message=(
                    f"Across {att} {code} {cat} questions your accuracy is {acc}%. "
                    f"Review {cat} fundamentals and run a focused JLPT {code} {cat} drill."
                ),
                action_label=f"Study {cat.title()} →",
                action_route=route_map.get(cat, "/jlpt"),
                category=cat,
                level=target_level,
            )
        )

    if not any(e.jlpt_level == target_level and e.status == "submitted" for e in recent_exams):
        recs.append(
            JlptRecommendationOut(
                title=f"Take Your {code} Diagnostic Exam",
                message=(
                    f"Complete a short timed {code} diagnostic exam to benchmark your current "
                    "section readiness across Vocabulary, Kanji, Grammar, Reading, and Listening."
                ),
                action_label=f"Launch {code} Diagnostic",
                action_route="/jlpt",
                category="mixed",
                level=target_level,
            )
        )

    if not recs:
        recs.append(
            JlptRecommendationOut(
                title=f"Build Momentum Toward {code} Mastery",
                message=(
                    f"Your {code} accuracy is trending well. Challenge yourself with a full simulated "
                    f"{code} mock examination or daily mixed JLPT challenge."
                ),
                action_label=f"Start {code} Mock Exam",
                action_route="/jlpt",
                category="mixed",
                level=target_level,
            )
        )

    return recs[:3]


def _collect_user_jlpt_aggregates(db: Session, user_id: Any):
    total_bank = ensure_jlpt_question_bank_seeded(db)
    q_counts_by_level = dict(
        db.execute(
            select(JlptQuestion.jlpt_level, func.count(JlptQuestion.id)).group_by(
                JlptQuestion.jlpt_level
            )
        ).all()
    )

    stat_rows = db.execute(
        select(
            JlptQuestion.jlpt_level,
            JlptQuestion.category,
            func.sum(JlptQuestionStat.attempts),
            func.sum(JlptQuestionStat.correct),
        )
        .join(JlptQuestion, JlptQuestion.id == JlptQuestionStat.question_id)
        .where(JlptQuestionStat.user_id == user_id)
        .group_by(JlptQuestion.jlpt_level, JlptQuestion.category)
    ).all()

    stats_by_level_cat: dict[tuple[int, str], tuple[int, int]] = {}
    stats_by_cat: dict[str, tuple[int, int]] = {}
    total_answered = 0
    total_correct = 0
    for lvl, cat, att, cor in stat_rows:
        att_i, cor_i = int(att or 0), int(cor or 0)
        stats_by_level_cat[(int(lvl), str(cat))] = (att_i, cor_i)
        prev_a, prev_c = stats_by_cat.get(str(cat), (0, 0))
        stats_by_cat[str(cat)] = (prev_a + att_i, prev_c + cor_i)
        total_answered += att_i
        total_correct += cor_i

    exams = db.scalars(
        select(JlptExamAttempt)
        .where(JlptExamAttempt.user_id == user_id)
        .order_by(JlptExamAttempt.started_at.desc())
        .limit(20)
    ).all()
    exams_by_level: dict[int, list[JlptExamAttempt]] = {}
    for ex in exams:
        exams_by_level.setdefault(ex.jlpt_level, []).append(ex)

    return (
        total_bank,
        {int(k): int(v) for k, v in q_counts_by_level.items()},
        stats_by_level_cat,
        stats_by_cat,
        total_answered,
        total_correct,
        list(exams),
        exams_by_level,
    )


def get_jlpt_overview(db: Session, user_id: Any) -> JlptOverviewResponse:
    """Return the main JLPT Preparation Center dashboard across all 5 levels."""
    jlpt_prof = get_or_create_jlpt_profile(db, user_id)
    eng_prof = get_or_create_profile(db, user_id)
    today_str = str(local_today(eng_prof.timezone))

    (
        total_bank,
        q_counts_by_level,
        stats_by_level_cat,
        stats_by_cat,
        total_answered,
        total_correct,
        exams,
        exams_by_level,
    ) = _collect_user_jlpt_aggregates(db, user_id)

    levels = [
        _build_level_card(db, user_id, lvl, q_counts_by_level, stats_by_level_cat, exams_by_level)
        for lvl in (5, 4, 3, 2, 1)
    ]

    target_card = next((c for c in levels if c.level == jlpt_prof.target_level), levels[0])

    # Strongest / weakest skills (requiring >= 2 attempts)
    eligible = [
        (cat, round((cor / att) * 100))
        for cat, (att, cor) in stats_by_cat.items()
        if att >= 2
    ]
    strongest = max(eligible, key=lambda x: x[1])[0] if eligible else None
    weakest = min(eligible, key=lambda x: x[1])[0] if len(eligible) >= 2 else None

    target_cat_stats = {
        cat: stats_by_level_cat.get((jlpt_prof.target_level, cat), (0, 0))
        for cat in CATEGORIES
    }
    recs = _generate_recommendations(jlpt_prof.target_level, target_cat_stats, exams)

    return JlptOverviewResponse(
        target_level=jlpt_prof.target_level,
        target_code=f"N{jlpt_prof.target_level}",
        study_streak=eng_prof.current_streak,
        daily_challenge_completed_today=(jlpt_prof.daily_challenge_date == today_str),
        daily_challenge_streak=jlpt_prof.daily_challenge_streak,
        overall_readiness=target_card.readiness_status,
        strongest_skill=strongest,
        weakest_skill=weakest,
        total_questions_answered=total_answered,
        overall_accuracy_pct=round((total_correct / total_answered) * 100) if total_answered > 0 else 0,
        total_question_bank_size=total_bank,
        levels=levels,
        recent_exams=[_to_exam_summary(e) for e in exams[:6]],
        recommendations=recs,
    )


def get_jlpt_level_dashboard(
    db: Session, user_id: Any, level: int
) -> JlptLevelDashboardResponse | None:
    if level not in JLPT_LEVEL_SPECS:
        return None
    (
        _,
        q_counts_by_level,
        stats_by_level_cat,
        _,
        _,
        _,
        exams,
        exams_by_level,
    ) = _collect_user_jlpt_aggregates(db, user_id)

    card = _build_level_card(db, user_id, level, q_counts_by_level, stats_by_level_cat, exams_by_level)
    spec = JLPT_LEVEL_SPECS[level]

    cat_counts_rows = db.execute(
        select(JlptQuestion.category, func.count(JlptQuestion.id))
        .where(JlptQuestion.jlpt_level == level)
        .group_by(JlptQuestion.category)
    ).all()
    category_counts = {str(c): int(n) for c, n in cat_counts_rows}

    category_accuracy: dict[str, int] = {}
    target_cat_stats: dict[str, tuple[int, int]] = {}
    for cat in CATEGORIES:
        att, cor = stats_by_level_cat.get((level, cat), (0, 0))
        target_cat_stats[cat] = (att, cor)
        category_accuracy[cat] = round((cor / att) * 100) if att > 0 else 0

    lvl_exams = [e for e in exams_by_level.get(level, []) if e.status == "submitted"]
    pct_by_step = {
        "vocab": card.vocab_progress_pct,
        "kanji": card.kanji_progress_pct,
        "grammar": card.grammar_progress_pct,
        "reading": card.reading_progress_pct,
        "listening": card.listening_progress_pct,
        "mock": 100 if any(e.passed_simulated for e in lvl_exams) else (50 if lvl_exams else 0),
    }

    roadmap: list[JlptRoadmapStepOut] = []
    for item in ROADMAP_TEMPLATE:
        pct = pct_by_step.get(item["step"], 0)
        status = (
            "mastered"
            if pct >= 80
            else "practiced"
            if pct >= 40
            else "started"
            if pct > 0
            else "not_started"
        )
        roadmap.append(
            JlptRoadmapStepOut(
                step=item["step"],
                title=item["title"],
                objective=item["objective"],
                status=status,
                progress_pct=pct,
                tulumi_route=item["tulumi_route"],
                practice_category=item["practice_category"],
            )
        )

    return JlptLevelDashboardResponse(
        card=card,
        test_sections=[JlptSectionSpecOut(**s) for s in spec["test_sections"]],
        scoring_sections=[JlptSectionSpecOut(**s) for s in spec["scoring_sections"]],
        roadmap=roadmap,
        category_counts=category_counts,
        category_accuracy=category_accuracy,
        recent_exams=[_to_exam_summary(e) for e in exams_by_level.get(level, [])[:6]],
        recommendations=_generate_recommendations(level, target_cat_stats, exams),
    )


def _question_to_client_out(
    q: JlptQuestion,
    *,
    shuffle_options: bool = False,
    reveal_solution: bool = False,
    section_key: str | None = None,
    question_order: int | None = None,
    selected_index: int | None = None,
    is_correct: bool | None = None,
    flagged: bool = False,
    audio_plays: int = 0,
    max_audio_plays: int | None = None,
) -> JlptQuestionClientOut:
    opts = list(q.options or [])
    if shuffle_options and len(opts) > 1:
        random.shuffle(opts)
    return JlptQuestionClientOut(
        id=str(q.id),
        question_code=q.question_code,
        jlpt_level=q.jlpt_level,
        category=q.category,  # type: ignore[arg-type]
        sub_type=q.sub_type,
        topic=q.topic,
        difficulty=q.difficulty,
        prompt=q.prompt,
        passage_title=q.passage_title,
        passage=q.passage,
        passage_reading=q.passage_reading,
        audio_text=q.audio_text,
        audio_reading=q.audio_reading,
        options=opts,
        estimated_seconds=q.estimated_seconds,
        provenance=q.provenance,
        section_key=section_key,
        question_order=question_order,
        selected_index=selected_index,
        flagged=flagged,
        audio_plays=audio_plays,
        max_audio_plays=max_audio_plays,
        correct_index=q.correct_index if reveal_solution else None,
        is_correct=is_correct if reveal_solution else None,
        explanation=q.explanation if reveal_solution else None,
        related_vocab=list(q.related_vocab or []) if reveal_solution else [],
        related_kanji=list(q.related_kanji or []) if reveal_solution else [],
        related_grammar=q.related_grammar if reveal_solution else None,
    )


def start_practice_session(
    db: Session, user_id: Any, payload: PracticeStartRequest
) -> PracticeStartResponse:
    """Adaptively select JLPT practice questions across any of the 6 practice modes."""
    ensure_jlpt_question_bank_seeded(db)

    query = select(JlptQuestion).where(JlptQuestion.jlpt_level == payload.jlpt_level)
    if payload.categories:
        query = query.where(JlptQuestion.category.in_(payload.categories))
    if payload.difficulty:
        query = query.where(JlptQuestion.difficulty == payload.difficulty)

    pool = list(db.scalars(query).all())
    stat_rows = db.scalars(
        select(JlptQuestionStat).where(JlptQuestionStat.user_id == user_id)
    ).all()
    stat_by_qid = {r.question_id: r for r in stat_rows}

    if payload.mode == "weak_area" or payload.filter_by == "incorrect":
        weak = [q for q in pool if q.id in stat_by_qid and not stat_by_qid[q.id].last_correct]
        if weak:
            pool = weak
    elif payload.filter_by == "unseen":
        unseen = [q for q in pool if q.id not in stat_by_qid]
        if unseen:
            pool = unseen
    elif payload.filter_by == "mastered":
        mastered = [q for q in pool if q.id in stat_by_qid and stat_by_qid[q.id].mastered]
        if mastered:
            pool = mastered

    # Prioritize unseen & previously missed questions adaptively
    def priority(q: JlptQuestion) -> tuple[int, float]:
        st = stat_by_qid.get(q.id)
        if st is None:
            return (0, random.random())
        if not st.last_correct:
            return (0, random.random() * 0.5)
        if not st.mastered:
            return (1, random.random())
        return (2, random.random())

    pool.sort(key=priority)
    selected = pool[: payload.count]

    return PracticeStartResponse(
        mode=payload.mode,
        jlpt_level=payload.jlpt_level,
        questions=[_question_to_client_out(q, shuffle_options=True) for q in selected],
    )


def _reinforce_srs_for_question(
    db: Session, user_id: Any, q: JlptQuestion
) -> list[str]:
    """Reinforce existing VocabSrsCard / KanjiSrsCard items linked to a missed JLPT question."""
    reinforced: list[str] = []
    now = datetime.now(timezone.utc)

    for term in (q.related_vocab or [])[:2]:
        vocab = db.scalar(
            select(VocabItem).where((VocabItem.word == term) | (VocabItem.reading == term))
        )
        if vocab is None:
            continue
        card = db.scalar(
            select(VocabSrsCard).where(
                VocabSrsCard.user_id == user_id, VocabSrsCard.vocab_id == vocab.id
            )
        )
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
        reinforced.append(vocab.word)

    for ch in (q.related_kanji or [])[:2]:
        kanji = db.scalar(
            select(KanjiItem).where(KanjiItem.character == ch, KanjiItem.item_type == "kanji")
        )
        if kanji is None:
            continue
        card = db.scalar(
            select(KanjiSrsCard).where(
                KanjiSrsCard.user_id == user_id, KanjiSrsCard.kanji_id == kanji.id
            )
        )
        if card is None:
            db.add(
                KanjiSrsCard(
                    user_id=user_id,
                    kanji_id=kanji.id,
                    state="learning",
                    repetitions=0,
                    interval_days=0,
                    ease_factor=2.5,
                    due_at=now,
                )
            )
        else:
            card.due_at = now
        reinforced.append(kanji.character)

    return reinforced


def submit_practice_answer(
    db: Session, user_id: Any, payload: PracticeAnswerRequest
) -> PracticeAnswerResponse | None:
    try:
        qid = uuid.UUID(payload.question_id)
    except ValueError:
        return None
    q = db.get(JlptQuestion, qid)
    if q is None:
        return None

    correct_text = q.options[q.correct_index]
    is_correct = payload.selected_option_text.strip() == correct_text.strip()
    now = datetime.now(timezone.utc)

    stat = db.scalar(
        select(JlptQuestionStat).where(
            JlptQuestionStat.user_id == user_id,
            JlptQuestionStat.question_id == q.id,
        )
    )
    if stat is None:
        stat = JlptQuestionStat(
            user_id=user_id,
            question_id=q.id,
            attempts=0,
            correct=0,
            avg_response_ms=0,
            last_correct=False,
            consecutive_correct=0,
            mastered=False,
            last_seen_at=now,
        )
        db.add(stat)
        db.flush()

    stat.attempts += 1
    stat.last_seen_at = now
    stat.avg_response_ms = (
        payload.response_ms
        if stat.attempts == 1
        else round((stat.avg_response_ms * (stat.attempts - 1) + payload.response_ms) / stat.attempts)
    )
    stat.last_correct = is_correct
    if is_correct:
        stat.correct += 1
        stat.consecutive_correct += 1
        stat.mastered = stat.consecutive_correct >= 2
    else:
        stat.consecutive_correct = 0
        stat.mastered = False

    reinforced: list[str] = []
    if not is_correct:
        reinforced = _reinforce_srs_for_question(db, user_id, q)
        record_mistake_outcome(
            db,
            user_id,
            item_type="grammar" if q.category == "grammar" else ("kanji" if q.category == "kanji" else "vocab"),
            item_key=f"jlpt:{q.question_code}",
            source_item_id=str(q.id),
            is_correct=False,
            prompt=f"JLPT N{q.jlpt_level} {q.category.title()}: {q.prompt[:120]}",
            japanese=q.prompt[:160],
            reading=q.audio_reading or "",
            expected_answer=correct_text,
            user_answer=payload.selected_option_text,
            explanation=q.explanation,
            jlpt_level=q.jlpt_level,
            category=f"jlpt_n{q.jlpt_level}",
        )
    else:
        record_mistake_outcome(
            db,
            user_id,
            item_type="vocab",
            item_key=f"jlpt:{q.question_code}",
            source_item_id=str(q.id),
            is_correct=True,
            prompt=q.prompt[:120],
            japanese=q.prompt[:160],
            expected_answer=correct_text,
            explanation=q.explanation,
            jlpt_level=q.jlpt_level,
            category=f"jlpt_n{q.jlpt_level}",
        )

    profile = get_or_create_profile(db, user_id)
    if payload.is_daily_challenge:
        jlpt_prof = get_or_create_jlpt_profile(db, user_id)
        today_str = str(local_today(profile.timezone))
        if jlpt_prof.daily_challenge_date != today_str:
            jlpt_prof.daily_challenge_date = today_str
            jlpt_prof.daily_challenge_streak += 1

    # Do not reward random guessing: only award XP on demonstrated correct answers
    xp_awarded = 8 if is_correct else 0
    record_meaningful_activity(
        db,
        user_id,
        source_type="jlpt_practice",
        source_id=q.question_code,
        xp_amount=xp_awarded,
        is_review=True,
    )
    db.commit()
    db.refresh(profile)

    return PracticeAnswerResponse(
        question_id=str(q.id),
        is_correct=is_correct,
        correct_option_text=correct_text,
        explanation=q.explanation,
        related_vocab=list(q.related_vocab or []),
        related_kanji=list(q.related_kanji or []),
        related_grammar=q.related_grammar,
        reinforced_srs_items=reinforced,
        xp_awarded=xp_awarded,
        total_xp=profile.total_xp,
    )


def get_jlpt_mistakes(db: Session, user_id: Any, level: int | None = None) -> list[JlptMistakeItemOut]:
    query = (
        select(JlptQuestion, JlptQuestionStat)
        .join(JlptQuestionStat, JlptQuestionStat.question_id == JlptQuestion.id)
        .where(
            JlptQuestionStat.user_id == user_id,
            JlptQuestionStat.last_correct.is_(False),
        )
        .order_by(JlptQuestionStat.last_seen_at.desc())
        .limit(40)
    )
    if level:
        query = query.where(JlptQuestion.jlpt_level == level)

    rows = db.execute(query).all()
    return [
        JlptMistakeItemOut(
            question_id=str(q.id),
            question_code=q.question_code,
            jlpt_level=q.jlpt_level,
            category=q.category,
            prompt=q.prompt,
            correct_answer=q.options[q.correct_index],
            explanation=q.explanation,
            attempts=st.attempts,
            accuracy_pct=round((st.correct / max(1, st.attempts)) * 100),
        )
        for q, st in rows
    ]


# ---------------------------------------------------------------------------
# REALISTIC JLPT EXAM SIMULATOR
# ---------------------------------------------------------------------------

def start_exam_attempt(
    db: Session, user_id: Any, payload: ExamStartRequest
) -> JlptExamDetailResponse:
    """Create a persisted JLPT exam attempt with level-specific sections & timings.

    Never exposes correct_index or explanations while status == 'in_progress'.
    """
    ensure_jlpt_question_bank_seeded(db)
    spec = JLPT_LEVEL_SPECS[payload.jlpt_level]

    if payload.exam_type == "full_mock":
        sections = spec["test_sections"]
        time_limit_sec = spec["total_minutes"] * 60
        target_count = max(15, min(35, payload.question_count))
    elif payload.exam_type == "diagnostic":
        sections = [
            {"key": "diagnostic_all", "label": f"N{payload.jlpt_level} Diagnostic", "minutes": 15, "categories": list(CATEGORIES)}
        ]
        time_limit_sec = (payload.time_limit_minutes or 15) * 60
        target_count = min(15, payload.question_count)
    elif payload.exam_type == "section":
        cats = payload.categories or ["grammar"]
        sections = [
            {"key": f"section_{cats[0]}", "label": f"N{payload.jlpt_level} {cats[0].title()} Section", "minutes": payload.time_limit_minutes or 15, "categories": cats}
        ]
        time_limit_sec = (payload.time_limit_minutes or 15) * 60
        target_count = payload.question_count
    else:
        cats = payload.categories or list(CATEGORIES)
        sections = [
            {"key": "custom_exam", "label": f"N{payload.jlpt_level} Custom Exam", "minutes": payload.time_limit_minutes or 20, "categories": cats}
        ]
        time_limit_sec = (payload.time_limit_minutes or 20) * 60
        target_count = payload.question_count

    selected_pairs: list[tuple[str, JlptQuestion]] = []
    used_ids: set[uuid.UUID] = set()

    per_section_quota = max(3, target_count // max(1, len(sections)))
    for sec in sections:
        sec_cats = sec["categories"]
        sec_pool = list(
            db.scalars(
                select(JlptQuestion).where(
                    JlptQuestion.jlpt_level == payload.jlpt_level,
                    JlptQuestion.category.in_(sec_cats),
                )
            ).all()
        )
        random.shuffle(sec_pool)
        picked = 0
        for q in sec_pool:
            if q.id in used_ids:
                continue
            used_ids.add(q.id)
            selected_pairs.append((sec["key"], q))
            picked += 1
            if picked >= per_section_quota:
                break

    attempt = JlptExamAttempt(
        user_id=user_id,
        jlpt_level=payload.jlpt_level,
        exam_type=payload.exam_type,
        mode=payload.mode,
        status="in_progress",
        time_limit_seconds=time_limit_sec,
        elapsed_seconds=0,
        sections_config=sections,
        question_ids=[str(q.id) for _, q in selected_pairs],
        total_questions=len(selected_pairs),
    )
    db.add(attempt)
    db.flush()

    for order_idx, (sec_key, q) in enumerate(selected_pairs):
        db.add(
            JlptExamResponse(
                attempt_id=attempt.id,
                question_id=q.id,
                section_key=sec_key,
                question_order=order_idx,
                selected_index=None,
                is_correct=None,
                flagged=False,
                response_ms=0,
                audio_plays=0,
            )
        )

    db.commit()
    return get_exam_attempt(db, user_id, str(attempt.id))  # type: ignore[return-value]


def get_exam_attempt(
    db: Session, user_id: Any, attempt_id: str
) -> JlptExamDetailResponse | None:
    try:
        aid = uuid.UUID(attempt_id)
    except ValueError:
        return None
    attempt = db.get(JlptExamAttempt, aid)
    if attempt is None or attempt.user_id != user_id:
        return None

    spec = JLPT_LEVEL_SPECS[attempt.jlpt_level]
    resp_rows = db.execute(
        select(JlptExamResponse, JlptQuestion)
        .join(JlptQuestion, JlptQuestion.id == JlptExamResponse.question_id)
        .where(JlptExamResponse.attempt_id == attempt.id)
        .order_by(JlptExamResponse.question_order.asc())
    ).all()

    reveal = attempt.status != "in_progress"
    max_plays = 1 if (attempt.exam_type == "full_mock" and attempt.mode == "exam") else (
        2 if attempt.mode == "exam" else None
    )

    questions_out = [
        _question_to_client_out(
            q,
            shuffle_options=False,
            reveal_solution=reveal,
            section_key=r.section_key,
            question_order=r.question_order,
            selected_index=r.selected_index,
            is_correct=r.is_correct,
            flagged=r.flagged,
            audio_plays=r.audio_plays,
            max_audio_plays=max_plays if q.category == "listening" else None,
        )
        for r, q in resp_rows
    ]

    answered_count = sum(1 for r, _ in resp_rows if r.selected_index is not None)
    flagged_count = sum(1 for r, _ in resp_rows if r.flagged)

    section_results: list[ExamSectionResultOut] = []
    if reveal and isinstance(attempt.section_scores, dict):
        for s_key, s_val in attempt.section_scores.items():
            if isinstance(s_val, dict):
                section_results.append(ExamSectionResultOut(key=s_key, **s_val))

    return JlptExamDetailResponse(
        id=str(attempt.id),
        jlpt_level=attempt.jlpt_level,
        code=spec["code"],
        exam_type=attempt.exam_type,
        mode=attempt.mode,
        status=attempt.status,
        time_limit_seconds=attempt.time_limit_seconds,
        elapsed_seconds=attempt.elapsed_seconds,
        total_questions=attempt.total_questions,
        answered_count=answered_count,
        flagged_count=flagged_count,
        sections_config=attempt.sections_config,
        questions=questions_out,
        correct_count=attempt.correct_count if reveal else None,
        raw_accuracy_pct=attempt.raw_accuracy_pct if reveal else None,
        estimated_scaled_score=attempt.estimated_scaled_score if reveal else None,
        overall_pass_score=spec["overall_pass_score"],
        passed_simulated=attempt.passed_simulated if reveal else None,
        readiness_classification=attempt.readiness_classification if reveal else None,
        section_results=section_results,
        scoring_disclaimer=SCORING_DISCLAIMER,
        xp_awarded=attempt.xp_awarded,
        started_at=attempt.started_at,
        submitted_at=attempt.submitted_at,
    )


def save_exam_response(
    db: Session, user_id: Any, attempt_id: str, payload: ExamResponseSaveRequest
) -> dict[str, Any] | None:
    try:
        aid = uuid.UUID(attempt_id)
        qid = uuid.UUID(payload.question_id)
    except ValueError:
        return None
    attempt = db.get(JlptExamAttempt, aid)
    if attempt is None or attempt.user_id != user_id:
        return None
    if attempt.status != "in_progress":
        raise ValueError("Exam attempt has already been submitted and cannot be modified.")

    resp = db.scalar(
        select(JlptExamResponse).where(
            JlptExamResponse.attempt_id == attempt.id,
            JlptExamResponse.question_id == qid,
        )
    )
    if resp is None:
        return None

    if payload.selected_index is not None:
        resp.selected_index = payload.selected_index
    if payload.flagged is not None:
        resp.flagged = payload.flagged
    if payload.response_ms is not None:
        resp.response_ms = payload.response_ms
    if payload.audio_plays is not None:
        resp.audio_plays = payload.audio_plays
    if payload.elapsed_seconds is not None:
        attempt.elapsed_seconds = payload.elapsed_seconds

    db.commit()
    return {
        "saved": True,
        "question_id": str(qid),
        "selected_index": resp.selected_index,
        "flagged": resp.flagged,
    }


def submit_exam_attempt(
    db: Session, user_id: Any, attempt_id: str, payload: ExamSubmitRequest
) -> JlptExamDetailResponse | None:
    """Transactionally grade an exam attempt using official JLPT sectional minimum rules."""
    try:
        aid = uuid.UUID(attempt_id)
    except ValueError:
        return None
    attempt = db.get(JlptExamAttempt, aid)
    if attempt is None or attempt.user_id != user_id:
        return None
    if attempt.status != "in_progress":
        return get_exam_attempt(db, user_id, attempt_id)

    spec = JLPT_LEVEL_SPECS[attempt.jlpt_level]
    rows = db.execute(
        select(JlptExamResponse, JlptQuestion)
        .join(JlptQuestion, JlptQuestion.id == JlptExamResponse.question_id)
        .where(JlptExamResponse.attempt_id == attempt.id)
    ).all()

    now = datetime.now(timezone.utc)
    correct_total = 0
    cat_tallies: dict[str, list[int]] = {}  # cat -> [correct, total]

    for resp, q in rows:
        is_ok = resp.selected_index is not None and resp.selected_index == q.correct_index
        resp.is_correct = is_ok
        if is_ok:
            correct_total += 1
        bucket = cat_tallies.setdefault(q.category, [0, 0])
        bucket[1] += 1
        if is_ok:
            bucket[0] += 1

        # Update JlptQuestionStat + reinforce SRS on misses
        stat = db.scalar(
            select(JlptQuestionStat).where(
                JlptQuestionStat.user_id == user_id, JlptQuestionStat.question_id == q.id
            )
        )
        if stat is None:
            stat = JlptQuestionStat(
                user_id=user_id,
                question_id=q.id,
                attempts=0,
                correct=0,
                avg_response_ms=resp.response_ms,
                last_correct=is_ok,
                consecutive_correct=0,
                mastered=False,
                last_seen_at=now,
            )
            db.add(stat)
            db.flush()
        stat.attempts += 1
        stat.last_correct = is_ok
        stat.last_seen_at = now
        if is_ok:
            stat.correct += 1
            stat.consecutive_correct += 1
            stat.mastered = stat.consecutive_correct >= 2
        else:
            stat.consecutive_correct = 0
            stat.mastered = False
            _reinforce_srs_for_question(db, user_id, q)

    total_q = len(rows)
    raw_acc = round((correct_total / total_q) * 100) if total_q > 0 else 0

    # Compute simulated section scores against official JLPT scoring sections & minimums
    section_scores_dict: dict[str, dict[str, Any]] = {}
    simulated_total_score = 0
    all_section_mins_met = True

    for sec in spec["scoring_sections"]:
        sec_cor = sum(cat_tallies.get(c, [0, 0])[0] for c in sec["categories"])
        sec_tot = sum(cat_tallies.get(c, [0, 0])[1] for c in sec["categories"])
        if sec_tot == 0:
            # Section not included in a single-section or custom exam
            continue
        sec_acc = round((sec_cor / sec_tot) * 100)
        sim_pts = round((sec_cor / sec_tot) * sec["max_points"])
        passed_min = sim_pts >= sec["min_pass"]
        if not passed_min:
            all_section_mins_met = False
        simulated_total_score += sim_pts
        section_scores_dict[sec["key"]] = {
            "label": sec["label"],
            "raw_correct": sec_cor,
            "raw_total": sec_tot,
            "accuracy_pct": sec_acc,
            "simulated_score": sim_pts,
            "max_points": sec["max_points"],
            "min_pass": sec["min_pass"],
            "passed_minimum": passed_min,
        }

    # For partial/single-section exams, scale simulated total proportionally for display
    included_max = sum(v["max_points"] for v in section_scores_dict.values())
    if included_max > 0 and included_max < spec["max_score"]:
        scaled_180 = round((simulated_total_score / included_max) * spec["max_score"])
    else:
        scaled_180 = simulated_total_score

    # Must satisfy BOTH overall threshold AND every included sectional minimum!
    passed_sim = (scaled_180 >= spec["overall_pass_score"]) and all_section_mins_met

    prior_submitted = db.scalars(
        select(JlptExamAttempt).where(
            JlptExamAttempt.user_id == user_id,
            JlptExamAttempt.jlpt_level == attempt.jlpt_level,
            JlptExamAttempt.status == "submitted",
        )
    ).all()
    prior_passes = sum(1 for e in prior_submitted if e.passed_simulated)
    classification = _classify_readiness(
        raw_acc, len(prior_submitted) + 1, prior_passes + (1 if passed_sim else 0)
    )

    attempt.status = "expired" if payload.timed_out else "submitted"
    attempt.elapsed_seconds = max(attempt.elapsed_seconds, payload.elapsed_seconds)
    attempt.correct_count = correct_total
    attempt.raw_accuracy_pct = raw_acc
    attempt.estimated_scaled_score = scaled_180
    attempt.section_scores = section_scores_dict
    attempt.passed_simulated = passed_sim
    attempt.readiness_classification = classification
    attempt.submitted_at = now
    attempt.xp_awarded = (
        40 if (attempt.exam_type == "full_mock" and passed_sim)
        else (25 if passed_sim else (10 if raw_acc >= 40 else 0))
    )

    record_meaningful_activity(
        db,
        user_id,
        source_type="jlpt_exam",
        source_id=f"n{attempt.jlpt_level}:{attempt.exam_type}:{attempt.id}",
        xp_amount=attempt.xp_awarded,
        is_lesson=passed_sim,
    )
    db.commit()
    return get_exam_attempt(db, user_id, str(attempt.id))


def list_exam_attempts(db: Session, user_id: Any, level: int | None = None) -> list[JlptExamSummaryOut]:
    query = (
        select(JlptExamAttempt)
        .where(JlptExamAttempt.user_id == user_id)
        .order_by(JlptExamAttempt.started_at.desc())
        .limit(30)
    )
    if level:
        query = query.where(JlptExamAttempt.jlpt_level == level)
    return [_to_exam_summary(e) for e in db.scalars(query).all()]


def get_jlpt_analytics(db: Session, user_id: Any) -> JlptAnalyticsResponse:
    prof = get_or_create_jlpt_profile(db, user_id)
    (
        _,
        q_counts_by_level,
        stats_by_level_cat,
        stats_by_cat,
        total_answered,
        total_correct,
        exams,
        exams_by_level,
    ) = _collect_user_jlpt_aggregates(db, user_id)

    skill_acc = {
        cat: round((stats_by_cat.get(cat, (0, 0))[1] / stats_by_cat.get(cat, (0, 0))[0]) * 100)
        if stats_by_cat.get(cat, (0, 0))[0] > 0
        else 0
        for cat in CATEGORIES
    }

    level_readiness: dict[str, str] = {}
    for lvl in (5, 4, 3, 2, 1):
        card = _build_level_card(db, user_id, lvl, q_counts_by_level, stats_by_level_cat, exams_by_level)
        level_readiness[card.code] = card.readiness_status

    submitted = [e for e in exams if e.status in ("submitted", "expired")]
    if len(submitted) < 2:
        trend = "Insufficient data (complete 2+ exams to measure trend)"
    else:
        latest = submitted[0].raw_accuracy_pct
        prev = submitted[1].raw_accuracy_pct
        if latest - prev >= 5:
            trend = "Improving"
        elif prev - latest >= 5:
            trend = "Declining"
        else:
            trend = "Maintaining performance"

    # Topic mastery breakdown
    topic_rows = db.execute(
        select(
            JlptQuestion.topic,
            func.sum(JlptQuestionStat.attempts),
            func.sum(JlptQuestionStat.correct),
        )
        .join(JlptQuestion, JlptQuestion.id == JlptQuestionStat.question_id)
        .where(JlptQuestionStat.user_id == user_id)
        .group_by(JlptQuestion.topic)
    ).all()

    weak_topics: list[dict] = []
    mastered_topics: list[dict] = []
    for topic, att, cor in topic_rows:
        att_i, cor_i = int(att or 0), int(cor or 0)
        if att_i < 2:
            continue
        acc = round((cor_i / att_i) * 100)
        entry = {"topic": topic, "accuracy_pct": acc, "attempts": att_i}
        if acc >= 80:
            mastered_topics.append(entry)
        elif acc < 70:
            weak_topics.append(entry)

    return JlptAnalyticsResponse(
        target_level=prof.target_level,
        total_questions_answered=total_answered,
        overall_accuracy_pct=round((total_correct / total_answered) * 100) if total_answered > 0 else 0,
        trend_status=trend,
        skill_accuracy=skill_acc,
        level_readiness=level_readiness,
        exam_history=[_to_exam_summary(e) for e in submitted[:15]],
        weak_topics=sorted(weak_topics, key=lambda x: x["accuracy_pct"])[:6],
        mastered_topics=sorted(mastered_topics, key=lambda x: -x["accuracy_pct"])[:6],
    )
