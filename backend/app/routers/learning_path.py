"""Duolingo-style Guided Island Learning Path (Chapters 1–8, stopping before Phase 3)."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from pydantic import BaseModel, Field

from app.core.database import get_db
from app.data.curriculum_stages import compute_stage_progress
from app.data.grammar_seeder import seed_grammar_knowledge_base
from app.data.learning_path_seed import CHALLENGE_BY_SLUG, GUIDED_CHAPTERS, LESSON_BY_SLUG
from app.services.stage_assessments import (
    get_all_assessments_history,
    get_stage_assessment_payload,
    grade_stage_assessment,
)
from app.services.checkpoint_engine import (
    FOUNDATIONAL_CHECKPOINT_PASS,
    STANDARD_CHECKPOINT_PASS,
    build_island_checkpoint_questions,
    grade_island_checkpoint,
)
from app.services.mastery_engine import (
    compute_lesson_mastery_snapshot,
    load_user_mastery_context,
    record_completion_evidence,
    summarize_mastery_counts,
)
from app.services.srs_mistakes import submit_grammar_srs_review
from app.services.world_exams import (
    build_lesson_warmup,
    get_world_exam_payload,
    get_world_exam_status_map,
    grade_world_exam,
)
from app.services.world_placement import (
    CURRICULUM_WORLDS,
    PLACEMENT_PASS_SCORE,
    PLACEMENT_QUESTION_COUNT,
    WORLD_BY_NUMBER,
    get_passed_placement_worlds,
    get_placement_status_by_world,
    get_world_for_chapter,
    get_world_placement_payload,
    grade_world_placement,
)
from app.models.engagement import (
    IslandAssessmentAttempt,
    LearningPathProgress,
    LessonSessionState,
)
from app.models.grammar import GrammarPoint, LessonGrammarLink, UserGrammarProgress
from app.models.kana import KanaCharacter, KanaSrsCard
from app.models.user import User
from app.models.vocab_kanji import KanjiItem, KanjiSrsCard, VocabItem, VocabSrsCard
from app.routers.auth import get_current_user
from app.schemas.engagement import (
    CompleteLessonRequest,
    CompleteLessonResponse,
    CurriculumStageOut,
    GuidedPathResponse,
    IslandAssessmentAttemptOut,
    IslandAssessmentDetailResponse,
    IslandAssessmentLessonRef,
    IslandCheckpointSubmitRequest,
    IslandCheckpointSubmitResponse,
    LessonMasteryOut,
    LessonSessionStateOut,
    LessonWarmupItemOut,
    LessonWarmupResponse,
    MasteryStateCountsOut,
    PathChapterChallengeOut,
    PathChapterOut,
    PathLessonDetailResponse,
    PathLessonExample,
    PathLessonOut,
    PathQuizQuestion,
    SaveLessonSessionStateRequest,
    SaveLessonSessionStateResponse,
    WorldExamResponse,
    WorldExamResultResponse,
    WorldExamSubmitRequest,
    WorldPlacementResponse,
    WorldPlacementResultResponse,
    WorldPlacementSubmitRequest,
    WorldSummaryOut,
)
from app.services.engagement import (
    calculate_level,
    get_or_create_profile,
    record_meaningful_activity,
)

router = APIRouter(prefix="/path", tags=["learning-path"])

PASSING_SCORE = 75
_GRAMMAR_SEEDED = False


def _ensure_grammar_seeded_once(db: Session) -> None:
    """Seed grammar knowledge base whenever LessonGrammarLink is empty (safe across test resets)."""
    global _GRAMMAR_SEEDED
    if not _GRAMMAR_SEEDED or (db.scalar(select(func.count(LessonGrammarLink.id))) or 0) == 0:
        seed_grammar_knowledge_base(db)
        _GRAMMAR_SEEDED = True


def _mastery_hint_for_chapter(
    chapter_num: int,
    hiragana_learned: int,
    katakana_learned: int,
    kanji_learned: int,
    vocab_learned: int,
    adv_kanji_learned: int,
    adv_vocab_learned: int,
) -> str:
    """Return a live mastery hint from existing SRS progress across Chapters 1–12."""
    if chapter_num == 1:
        return f"{hiragana_learned}/46 Hiragana · {katakana_learned}/46 Katakana learned"
    if chapter_num == 2:
        return f"{vocab_learned} N5 & intro N4 words learned"
    if chapter_num == 3:
        return f"{kanji_learned} kanji & radicals learned"
    if chapter_num == 4:
        return "Core N5 Sentence Order, State & Particles"
    if chapter_num == 5:
        return "Core N5 Verb Groups, Tenses & Adjectives"
    if chapter_num == 6:
        return "Te-Form, Permissions, Requests & Reasons"
    if chapter_num == 7:
        return "Everyday Situations & Practical N5 Dialogues"
    if chapter_num == 8:
        return f"{adv_vocab_learned} N5–N3 words · N5 Reading Graduation"
    if chapter_num == 9:
        return f"{adv_kanji_learned} kanji · N4 Potential, Volitional & Clauses"
    if chapter_num == 10:
        return "N4 Te-Auxiliaries, Obligation & Purpose"
    if chapter_num == 11:
        return "N4 Conditionals, Conjecture, Favors & Verb Pairs"
    return "Integrated Intro N4 Reading & Communication Milestone"


@router.get("", response_model=GuidedPathResponse)
def get_guided_learning_path(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GuidedPathResponse:
    """Return the 12-chapter Island Guided Path with node-level locking and chapter challenges."""
    _ensure_grammar_seeded_once(db)

    completed_rows = {
        row.lesson_slug: row
        for row in db.scalars(
            select(LearningPathProgress).where(
                LearningPathProgress.user_id == current_user.id
            )
        ).all()
    }

    link_rows = db.execute(
        select(LessonGrammarLink.lesson_slug, GrammarPoint.slug)
        .join(GrammarPoint, GrammarPoint.id == LessonGrammarLink.grammar_point_id)
        .order_by(LessonGrammarLink.display_order)
    ).all()
    grammar_slugs_by_lesson: dict[str, list[str]] = {}
    for l_slug, g_slug in link_rows:
        grammar_slugs_by_lesson.setdefault(l_slug, []).append(g_slug)

    kana_counts = dict(
        db.execute(
            select(KanaCharacter.script, func.count(KanaSrsCard.id))
            .join(KanaSrsCard, KanaSrsCard.kana_id == KanaCharacter.id)
            .where(KanaSrsCard.user_id == current_user.id, KanaSrsCard.repetitions > 0)
            .group_by(KanaCharacter.script)
        ).all()
    )
    hiragana_learned = int(kana_counts.get("hiragana", 0) or 0)
    katakana_learned = int(kana_counts.get("katakana", 0) or 0)

    kanji_learned = int(
        db.scalar(
            select(func.count(KanjiSrsCard.id)).where(
                KanjiSrsCard.user_id == current_user.id, KanjiSrsCard.repetitions > 0
            )
        )
        or 0
    )
    vocab_learned = int(
        db.scalar(
            select(func.count(VocabSrsCard.id)).where(
                VocabSrsCard.user_id == current_user.id, VocabSrsCard.repetitions > 0
            )
        )
        or 0
    )
    adv_vocab_learned = int(
        db.scalar(
            select(func.count(VocabSrsCard.id))
            .join(VocabItem, VocabItem.id == VocabSrsCard.vocab_id)
            .where(
                VocabSrsCard.user_id == current_user.id,
                VocabSrsCard.repetitions > 0,
                VocabItem.jlpt_level.in_([3, 4, 5]),
            )
        )
        or 0
    )
    adv_kanji_learned = int(
        db.scalar(
            select(func.count(KanjiSrsCard.id))
            .join(KanjiItem, KanjiItem.id == KanjiSrsCard.kanji_id)
            .where(
                KanjiSrsCard.user_id == current_user.id,
                KanjiSrsCard.repetitions > 0,
                KanjiItem.item_type == "kanji",
            )
        )
        or 0
    )

    placement_status_by_world = get_placement_status_by_world(db, current_user.id)
    passed_placement_worlds = {
        w_num for w_num, info in placement_status_by_world.items() if info["passed"]
    }
    exam_status_by_world = get_world_exam_status_map(db, current_user.id)
    mastery_ctx = load_user_mastery_context(db, current_user.id)

    chapters_out: list[PathChapterOut] = []
    prev_chapter_completed = True
    current_chapter_num = 1
    highest_current_chapter: int | None = None
    completed_chapters = 0

    for ch in GUIDED_CHAPTERS:
        ch_num = ch["chapter_number"]
        world_num = get_world_for_chapter(ch_num)
        is_world_entry = WORLD_BY_NUMBER[world_num]["entry_chapter"] == ch_num
        unlocked_via_placement = bool(
            is_world_entry and world_num in passed_placement_worlds and not prev_chapter_completed
        )
        chapter_unlocked = prev_chapter_completed or unlocked_via_placement
        lessons_out: list[PathLessonOut] = []
        done_lessons = 0
        prev_lesson_done = chapter_unlocked

        for les in ch["lessons"]:
            candidate_slugs = [les["slug"], *les.get("legacy_slugs", [])]
            matching_progs = [
                completed_rows[s] for s in candidate_slugs if s in completed_rows
            ]
            prog = (
                max(matching_progs, key=lambda r: r.score) if matching_progs else None
            )
            is_done = prog is not None
            if is_done:
                done_lessons += 1
            if not chapter_unlocked:
                les_status = "locked"
            elif is_done:
                les_status = "completed"
            elif prev_lesson_done:
                les_status = "current"
            else:
                les_status = "locked"

            prev_lesson_done = is_done

            linked_grammar: list[str] = []
            for s in candidate_slugs:
                for g_slug in grammar_slugs_by_lesson.get(s, []):
                    if g_slug not in linked_grammar:
                        linked_grammar.append(g_slug)

            mastery_snap = compute_lesson_mastery_snapshot(
                chapter_number=ch_num,
                world_number=world_num,
                lesson_slug=les["slug"],
                progress_row=prog,
                context=mastery_ctx,
            )

            lessons_out.append(
                PathLessonOut(
                    slug=les["slug"],
                    legacy_slugs=les.get("legacy_slugs", []),
                    title=les["title"],
                    summary=les["summary"],
                    tae_kim_ref=les["tae_kim_ref"],
                    xp_reward=les["xp_reward"],
                    estimated_minutes=les.get("estimated_minutes", 12),
                    passing_score=les.get("passing_score", PASSING_SCORE),
                    objectives=les.get("objectives", []),
                    introduction=les.get("introduction", ""),
                    explanation_sections=les.get("explanation_sections", []),
                    vocab_notes=les.get("vocab_notes", []),
                    key_points=les["key_points"],
                    examples=[PathLessonExample(**ex) for ex in les.get("examples", [])],
                    lesson_summary=les.get("lesson_summary", ""),
                    concept_review=les.get("concept_review", []),
                    practice=[PathQuizQuestion(**pq) for pq in les.get("practice", [])],
                    action_route=les["action_route"],
                    action_label=les["action_label"],
                    quiz=[PathQuizQuestion(**q) for q in les["quiz"]],
                    linked_grammar_slugs=linked_grammar,
                    status=les_status,  # type: ignore[arg-type]
                    completed=is_done,
                    score=prog.score if prog else None,
                    mastery=LessonMasteryOut(**mastery_snap),
                )
            )

        all_lessons_done = done_lessons >= len(lessons_out)
        ch_challenge = ch.get("challenge")
        challenge_out: PathChapterChallengeOut | None = None
        challenge_done = True

        if ch_challenge:
            c_prog = completed_rows.get(ch_challenge["slug"])
            c_done = c_prog is not None
            challenge_done = c_done
            if not chapter_unlocked or not all_lessons_done:
                c_status = "locked"
            elif c_done:
                c_status = "completed"
            else:
                c_status = "current"

            challenge_out = PathChapterChallengeOut(
                slug=ch_challenge["slug"],
                title=ch_challenge["title"],
                description=ch_challenge["description"],
                xp_reward=ch_challenge["xp_reward"],
                passing_score=ch_challenge.get("passing_score", PASSING_SCORE),
                estimated_minutes=ch_challenge.get("estimated_minutes", 20),
                questions=[PathQuizQuestion(**q) for q in ch_challenge["questions"]],
                status=c_status,  # type: ignore[arg-type]
                completed=c_done,
                score=c_prog.score if c_prog else None,
            )

        is_completed = all_lessons_done and challenge_done

        if is_completed:
            chapter_status = "completed"
            completed_chapters += 1
        elif chapter_unlocked:
            chapter_status = "current"
            highest_current_chapter = ch_num
        else:
            chapter_status = "locked"

        prev_chapter_completed = is_completed

        hint = _mastery_hint_for_chapter(
            ch_num,
            hiragana_learned,
            katakana_learned,
            kanji_learned,
            vocab_learned,
            adv_kanji_learned,
            adv_vocab_learned,
        )

        chapters_out.append(
            PathChapterOut(
                chapter_number=ch_num,
                world_number=world_num,
                unlocked_by_placement=unlocked_via_placement,
                slug=ch["slug"],
                title=ch["title"],
                jp_subtitle=ch["jp_subtitle"],
                island_badge=ch["island_badge"],
                color=ch["color"],
                jlpt_band=ch.get("jlpt_band", "N5"),
                estimated_time=ch.get("estimated_time", "~4 hours"),
                description=ch["description"],
                objectives=ch.get("objectives", []),
                cumulative_review_note=ch.get("cumulative_review_note", ""),
                tae_kim_ref=ch["tae_kim_ref"],
                recommended_route=ch["recommended_route"],
                recommended_label=ch["recommended_label"],
                status=chapter_status,  # type: ignore[arg-type]
                completed_lessons=done_lessons,
                total_lessons=len(lessons_out),
                mastery_hint=hint,
                mastery_counts=MasteryStateCountsOut(**summarize_mastery_counts(lessons_out)),
                lessons=lessons_out,
                challenge=challenge_out,
            )
        )

    current_chapter_num = (
        highest_current_chapter
        if highest_current_chapter is not None
        else (12 if completed_chapters >= len(chapters_out) else 1)
    )

    chapters_by_num = {c.chapter_number: c for c in chapters_out}
    worlds_out: list[WorldSummaryOut] = []
    for w in CURRICULUM_WORLDS:
        w_num = int(w["world_number"])
        w_chapters = [
            chapters_by_num[cn]
            for cn in w["chapter_numbers"]
            if cn in chapters_by_num
        ]
        w_done = sum(c.completed_lessons for c in w_chapters)
        w_total = sum(c.total_lessons for c in w_chapters)
        w_pct = round((w_done / w_total) * 100) if w_total > 0 else 0
        all_ch_done = bool(w_chapters) and all(c.status == "completed" for c in w_chapters)
        any_ch_open = any(c.status != "locked" for c in w_chapters)
        entry_ch = chapters_by_num.get(w["entry_chapter"])
        w_status = "completed" if all_ch_done else ("current" if any_ch_open else "locked")
        p_info = placement_status_by_world.get(w_num, {})
        e_info = exam_status_by_world.get(w_num, {})
        worlds_out.append(
            WorldSummaryOut(
                world_number=w_num,
                slug=w["slug"],
                title=w["title"],
                jp_subtitle=w["jp_subtitle"],
                description=w["description"],
                environment=w["environment"],
                jlpt_label=w["jlpt_label"],
                accent=w["accent"],
                chapter_numbers=list(w["chapter_numbers"]),
                entry_chapter_number=int(w["entry_chapter"]),
                prerequisite_chapters=list(w["prerequisite_chapters"]),
                completed_lessons=w_done,
                total_lessons=w_total,
                progress_pct=w_pct,
                status=w_status,  # type: ignore[arg-type]
                unlocked_by_placement=bool(entry_ch.unlocked_by_placement) if entry_ch else False,
                placement_passed=bool(p_info.get("passed", False)),
                placement_best_score=p_info.get("best_score"),
                placement_attempts=int(p_info.get("attempts", 0)),
                placement_passing_score=PLACEMENT_PASS_SCORE,
                placement_question_count=PLACEMENT_QUESTION_COUNT,
                exam_passed=bool(e_info.get("passed", False)),
                exam_best_score=e_info.get("best_score"),
                exam_attempts=int(e_info.get("attempts", 0)),
                skip_prompt=w["skip_prompt"],
            )
        )

    completed_slugs_all: set[str] = set()
    for ch in chapters_out:
        for les in ch.lessons:
            if les.completed:
                completed_slugs_all.add(les.slug)
    stages_out = [
        CurriculumStageOut(**st)
        for st in compute_stage_progress(chapters_out, completed_slugs_all)
    ]

    all_lessons_flat = [les for ch in chapters_out for les in ch.lessons]
    return GuidedPathResponse(
        current_chapter_number=current_chapter_num,
        completed_chapters=completed_chapters,
        total_chapters=len(chapters_out),
        stopped_before_phase_3=True,
        phase_3_stop_note=(
            "Chapters 1–12 guide you from zero Japanese through complete Hiragana & Katakana mastery, JLPT N5 grammar & reading, and Introductory N4 fluency. "
            "Chapters 13+ (Formal Keigo, Passive/Causative & Intermediate N3–N1 Reading) remain planned future steps."
        ),
        mastery_counts=MasteryStateCountsOut(**summarize_mastery_counts(all_lessons_flat)),
        worlds=worlds_out,
        stages=stages_out,
        chapters=chapters_out,
    )


@router.get("/worlds/{world_number}/exam", response_model=WorldExamResponse)
def get_world_exam_endpoint(
    world_number: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WorldExamResponse:
    """Return a fresh 40-question World Examination (10 easy / 20 medium / 10 hard)."""
    payload = get_world_exam_payload(db, current_user.id, world_number)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"World {world_number} examination is not available.",
        )
    return WorldExamResponse(**payload)


@router.post("/worlds/{world_number}/exam/submit", response_model=WorldExamResultResponse)
def submit_world_exam_endpoint(
    world_number: int,
    payload: WorldExamSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WorldExamResultResponse:
    """Grade a 40-question World Examination with anti-guessing per-island floor."""
    result = grade_world_exam(
        db,
        current_user.id,
        world_number,
        payload.answers,
        attempt_seed=payload.attempt_seed,
    )
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"World {world_number} examination is not available.",
        )
    return WorldExamResultResponse(**result)


@router.get("/lessons/{lesson_slug}/warmup", response_model=LessonWarmupResponse)
def get_lesson_warmup_endpoint(
    lesson_slug: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LessonWarmupResponse:
    """Return 4 cumulative review warm-up questions drawn from earlier islands & weak areas."""
    entry = LESSON_BY_SLUG.get(lesson_slug)
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lesson '{lesson_slug}' not found.",
        )
    chapter_number, les = entry
    items = build_lesson_warmup(db, current_user.id, les["slug"], chapter_number)
    return LessonWarmupResponse(
        lesson_slug=les["slug"],
        items=[LessonWarmupItemOut(**it) for it in items],
    )


@router.get("/worlds/{world_number}/placement", response_model=WorldPlacementResponse)
def get_world_placement_endpoint(
    world_number: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WorldPlacementResponse:
    """Return the placement (skip) challenge for World 2, 3, or 4 (answers never leaked)."""
    payload = get_world_placement_payload(db, current_user.id, world_number)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Placement challenge for World {world_number} is not available.",
        )
    return WorldPlacementResponse(**payload)


@router.post(
    "/worlds/{world_number}/placement/submit",
    response_model=WorldPlacementResultResponse,
)
def submit_world_placement_endpoint(
    world_number: int,
    payload: WorldPlacementSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WorldPlacementResultResponse:
    """Grade a 40-question World Placement Challenge and unlock the target world on pass without faking lesson completions."""
    result = grade_world_placement(
        db,
        current_user.id,
        world_number,
        payload.answers,
        attempt_seed=payload.attempt_seed,
    )
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Placement challenge for World {world_number} is not available.",
        )
    return WorldPlacementResultResponse(**result)


class StageAssessmentSubmitRequest(BaseModel):
    answers: dict[str, str] = Field(default_factory=dict)


@router.get("/assessments/history")
def get_assessments_history_endpoint(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Return persistent assessment history across all Destination and Stage examinations."""
    return get_all_assessments_history(db, current_user.id)


@router.get("/stages/{stage_number}/assessment")
def get_stage_assessment_endpoint(
    stage_number: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Return a cumulative assessment covering the given stage (answers never leaked)."""
    payload = get_stage_assessment_payload(db, current_user.id, stage_number)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Curriculum stage not found",
        )
    return payload


@router.post("/stages/{stage_number}/assessment/submit")
def submit_stage_assessment_endpoint(
    stage_number: int,
    payload: StageAssessmentSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Grade a cumulative stage assessment, record mistakes, persist score, award XP once."""
    result = grade_stage_assessment(db, current_user.id, stage_number, payload.answers)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Curriculum stage assessment unavailable",
        )
    return result


@router.get("/chapters/{chapter_number}/assessment", response_model=IslandAssessmentDetailResponse)
def get_island_assessment_detail(
    chapter_number: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> IslandAssessmentDetailResponse:
    """Return the comprehensive ~20-minute final assessment for a single island chapter."""
    target_ch = next(
        (c for c in GUIDED_CHAPTERS if c["chapter_number"] == chapter_number),
        None,
    )
    if target_ch is None or not target_ch.get("challenge"):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Island {chapter_number} final assessment not found.",
        )

    completed_rows = {
        row.lesson_slug: row
        for row in db.scalars(
            select(LearningPathProgress).where(
                LearningPathProgress.user_id == current_user.id
            )
        ).all()
    }

    passed_placement_worlds = get_passed_placement_worlds(db, current_user.id)
    prev_chapter_completed = True
    chapter_unlocked = False
    all_lessons_done = False

    for ch in GUIDED_CHAPTERS:
        ch_num = ch["chapter_number"]
        world_num = get_world_for_chapter(ch_num)
        is_world_entry = WORLD_BY_NUMBER[world_num]["entry_chapter"] == ch_num
        ch_unlocked = prev_chapter_completed or (
            is_world_entry and world_num in passed_placement_worlds
        )
        done_lessons = sum(
            1
            for les in ch["lessons"]
            if any(
                s in completed_rows
                for s in [les["slug"], *les.get("legacy_slugs", [])]
            )
        )
        ch_all_done = done_lessons >= len(ch["lessons"])
        ch_chal = ch.get("challenge")
        ch_chal_done = ch_chal["slug"] in completed_rows if ch_chal else True

        if ch_num == chapter_number:
            chapter_unlocked = ch_unlocked
            all_lessons_done = ch_all_done
            break

        prev_chapter_completed = ch_all_done and ch_chal_done

    ch_challenge = target_ch["challenge"]
    c_prog = completed_rows.get(ch_challenge["slug"])
    c_done = c_prog is not None
    if not chapter_unlocked or not all_lessons_done:
        c_status = "locked"
    elif c_done:
        c_status = "completed"
    else:
        c_status = "current"

    next_ch = next(
        (c for c in GUIDED_CHAPTERS if c["chapter_number"] == chapter_number + 1),
        None,
    )

    attempt_rows = db.scalars(
        select(IslandAssessmentAttempt)
        .where(
            IslandAssessmentAttempt.user_id == current_user.id,
            IslandAssessmentAttempt.chapter_number == chapter_number,
        )
        .order_by(IslandAssessmentAttempt.created_at.desc())
        .limit(20)
    ).all()

    chal_attempt_count = len(
        [a for a in attempt_rows if a.challenge_slug == ch_challenge["slug"]]
    )
    raw_checkpoint_qs = build_island_checkpoint_questions(
        chapter_number, attempt_seed=chal_attempt_count
    )
    # Strip correct_answer & explanation on GET so checkpoints cannot be bypassed client-side
    sanitized_checkpoint_qs = [
        PathQuizQuestion(
            id=q["id"],
            question_type=q.get("question_type", "multiple_choice"),
            question=q.get("question", ""),
            reading_hint=None if q.get("kana_kind") in ("typed_recall", "listen_to_kana", "kana_to_sound") else q.get("reading_hint"),
            passage=q.get("passage"),
            options=list(q.get("options") or []),
            tiles=list(q.get("tiles") or []),
            pairs=list(q.get("pairs") or []),
            correct_answer="",
            explanation="",
            hint="",
            concept_tag=q.get("concept_tag", ""),
            lesson_slug=q.get("lesson_slug"),
            lesson_title=q.get("lesson_title"),
            audio_text=q.get("audio_text"),
            target_kana=q.get("target_kana"),
            kana_kind=q.get("kana_kind"),
            is_cumulative=bool(q.get("is_cumulative", False)),
        )
        for q in raw_checkpoint_qs
    ]
    effective_pass = (
        FOUNDATIONAL_CHECKPOINT_PASS
        if chapter_number in (1, 2, 3)
        else STANDARD_CHECKPOINT_PASS
    )

    return IslandAssessmentDetailResponse(
        chapter_number=target_ch["chapter_number"],
        chapter_title=target_ch["title"],
        chapter_jp_subtitle=target_ch["jp_subtitle"],
        chapter_jlpt_band=target_ch.get("jlpt_band", "N5"),
        attempt_seed=chal_attempt_count,
        attempt_number=chal_attempt_count + 1,
        challenge=PathChapterChallengeOut(
            slug=ch_challenge["slug"],
            title=ch_challenge["title"],
            description=ch_challenge["description"],
            xp_reward=ch_challenge["xp_reward"],
            passing_score=effective_pass,
            estimated_minutes=ch_challenge.get("estimated_minutes", 20),
            questions=sanitized_checkpoint_qs,
            status=c_status,  # type: ignore[arg-type]
            completed=c_done,
            score=c_prog.score if c_prog else None,
        ),
        lessons=[
            IslandAssessmentLessonRef(slug=l["slug"], title=l["title"])
            for l in target_ch["lessons"]
        ],
        attempts_history=[
            IslandAssessmentAttemptOut(
                score=a.score,
                passed=a.passed,
                created_at=a.created_at,
            )
            for a in attempt_rows
        ],
        next_chapter_number=next_ch["chapter_number"] if next_ch else None,
        next_chapter_first_lesson_slug=(
            next_ch["lessons"][0]["slug"]
            if next_ch and next_ch.get("lessons")
            else None
        ),
    )


@router.post(
    "/chapters/{chapter_number}/assessment/submit",
    response_model=IslandCheckpointSubmitResponse,
)
def submit_island_assessment_endpoint(
    chapter_number: int,
    payload: IslandCheckpointSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> IslandCheckpointSubmitResponse:
    """Authoritatively grade an Island Checkpoint on the server with concept-level & 46-kana gates."""
    result = grade_island_checkpoint(
        db,
        current_user.id,
        chapter_number,
        payload.answers,
        attempt_seed=payload.attempt_seed,
    )
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Island {chapter_number} final assessment not found.",
        )
    return IslandCheckpointSubmitResponse(**result)


@router.get("/lessons/{lesson_slug}", response_model=PathLessonDetailResponse)
def get_path_lesson_detail(
    lesson_slug: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PathLessonDetailResponse:
    """Return full teaching payload for a single Guided Path lesson route (/path/lesson/:slug).

    Loads ONLY the requested lesson + lightweight user progress instead of rebuilding all 134 lessons.
    """
    entry = LESSON_BY_SLUG.get(lesson_slug)
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lesson '{lesson_slug}' was not found in the Guided Learning Path.",
        )

    target_chapter_num, target_les = entry
    canonical_slug = target_les["slug"]

    completed_rows = {
        row.lesson_slug: row
        for row in db.scalars(
            select(LearningPathProgress).where(
                LearningPathProgress.user_id == current_user.id
            )
        ).all()
    }

    # Lightweight status calculation across chapter & lesson chain without building all 134 Pydantic payloads
    prev_chapter_completed = True
    les_status = "locked"
    target_prog: LearningPathProgress | None = None
    target_ch: dict | None = None
    prev_slug: str | None = None
    next_slug: str | None = None
    prereq_title: str | None = None

    flattened_raw: list[tuple[dict, dict]] = []
    for ch in GUIDED_CHAPTERS:
        for l_item in ch["lessons"]:
            flattened_raw.append((ch, l_item))

    flat_idx = next(
        (i for i, (_, l_item) in enumerate(flattened_raw) if l_item["slug"] == canonical_slug),
        0,
    )
    if flat_idx > 0:
        prev_slug = flattened_raw[flat_idx - 1][1]["slug"]
    if (
        flat_idx + 1 < len(flattened_raw)
        and flattened_raw[flat_idx + 1][0]["chapter_number"] == target_chapter_num
    ):
        next_slug = flattened_raw[flat_idx + 1][1]["slug"]

    passed_placement_worlds = get_passed_placement_worlds(db, current_user.id)
    for ch in GUIDED_CHAPTERS:
        ch_num = ch["chapter_number"]
        world_num = get_world_for_chapter(ch_num)
        is_world_entry = WORLD_BY_NUMBER[world_num]["entry_chapter"] == ch_num
        chapter_unlocked = prev_chapter_completed or (
            is_world_entry and world_num in passed_placement_worlds
        )
        done_lessons = 0
        prev_lesson_done = chapter_unlocked

        for l_item in ch["lessons"]:
            candidate_slugs = [l_item["slug"], *l_item.get("legacy_slugs", [])]
            matching_progs = [
                completed_rows[s] for s in candidate_slugs if s in completed_rows
            ]
            prog = (
                max(matching_progs, key=lambda r: r.score) if matching_progs else None
            )
            is_done = prog is not None
            if is_done:
                done_lessons += 1

            if l_item["slug"] == canonical_slug:
                target_ch = ch
                target_prog = prog
                if not chapter_unlocked:
                    les_status = "locked"
                elif is_done:
                    les_status = "completed"
                elif prev_lesson_done:
                    les_status = "current"
                else:
                    les_status = "locked"
                break

            prev_lesson_done = is_done

        if target_ch is not None:
            break

        all_lessons_done = done_lessons >= len(ch["lessons"])
        ch_challenge = ch.get("challenge")
        challenge_done = (
            ch_challenge["slug"] in completed_rows if ch_challenge else True
        )
        prev_chapter_completed = all_lessons_done and challenge_done

    assert target_ch is not None
    if flat_idx > 0 and les_status == "locked":
        prereq_title = flattened_raw[flat_idx - 1][1]["title"]

    candidate_slugs = [canonical_slug, *target_les.get("legacy_slugs", [])]
    linked_grammar = list(
        dict.fromkeys(
            db.scalars(
                select(GrammarPoint.slug)
                .join(LessonGrammarLink, GrammarPoint.id == LessonGrammarLink.grammar_point_id)
                .where(LessonGrammarLink.lesson_slug.in_(candidate_slugs))
                .order_by(LessonGrammarLink.display_order)
            ).all()
        )
    )

    detail_mastery_ctx = load_user_mastery_context(db, current_user.id)
    detail_mastery = compute_lesson_mastery_snapshot(
        chapter_number=target_ch["chapter_number"],
        world_number=get_world_for_chapter(target_ch["chapter_number"]),
        lesson_slug=canonical_slug,
        progress_row=target_prog,
        context=detail_mastery_ctx,
    )

    les_out = PathLessonOut(
        slug=target_les["slug"],
        legacy_slugs=target_les.get("legacy_slugs", []),
        title=target_les["title"],
        summary=target_les["summary"],
        tae_kim_ref=target_les["tae_kim_ref"],
        xp_reward=target_les["xp_reward"],
        estimated_minutes=target_les.get("estimated_minutes", 12),
        passing_score=0,
        objectives=target_les.get("objectives", []),
        introduction=target_les.get("introduction", ""),
        explanation_sections=target_les.get("explanation_sections", []),
        vocab_notes=target_les.get("vocab_notes", []),
        key_points=target_les["key_points"],
        examples=[PathLessonExample(**ex) for ex in target_les.get("examples", [])],
        lesson_summary=target_les.get("lesson_summary", ""),
        concept_review=target_les.get("concept_review", []),
        practice=[PathQuizQuestion(**pq) for pq in target_les.get("practice", [])],
        action_route=target_les["action_route"],
        action_label=target_les["action_label"],
        quiz=[PathQuizQuestion(**q) for q in target_les["quiz"]],
        linked_grammar_slugs=linked_grammar,
        status=les_status,  # type: ignore[arg-type]
        completed=target_prog is not None,
        score=target_prog.score if target_prog else None,
        mastery=LessonMasteryOut(**detail_mastery),
    )

    sess = db.scalar(
        select(LessonSessionState).where(
            LessonSessionState.user_id == current_user.id,
            LessonSessionState.lesson_slug == canonical_slug,
        )
    )
    sess_out = (
        LessonSessionStateOut(
            current_step=sess.current_step,
            total_steps=sess.total_steps,
            practice_answers={int(k): str(v) for k, v in (sess.practice_answers or {}).items()},
            assessment_answers={int(k): str(v) for k, v in (sess.assessment_answers or {}).items()},
            awarded_practice_steps=[int(x) for x in (sess.awarded_practice_steps or [])],
        )
        if sess is not None
        else None
    )

    return PathLessonDetailResponse(
        chapter_number=target_ch["chapter_number"],
        chapter_title=target_ch["title"],
        chapter_jp_subtitle=target_ch["jp_subtitle"],
        chapter_jlpt_band=target_ch.get("jlpt_band", "N5"),
        lesson=les_out,
        prev_lesson_slug=prev_slug,
        next_lesson_slug=next_slug,
        prerequisite_title=prereq_title,
        session_state=sess_out,
    )


@router.put("/lessons/{lesson_slug}/state", response_model=SaveLessonSessionStateResponse)
def save_path_lesson_state(
    lesson_slug: str,
    payload: SaveLessonSessionStateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SaveLessonSessionStateResponse:
    """Persist mid-lesson resume step & completed answers; award non-duplicate practice step XP."""
    entry = LESSON_BY_SLUG.get(lesson_slug)
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Guided lesson not found"
        )
    _, les = entry
    canonical_slug = les["slug"]
    now = datetime.now(timezone.utc)

    sess = db.scalar(
        select(LessonSessionState).where(
            LessonSessionState.user_id == current_user.id,
            LessonSessionState.lesson_slug == canonical_slug,
        )
    )
    if sess is None:
        sess = LessonSessionState(
            user_id=current_user.id,
            lesson_slug=canonical_slug,
            current_step=payload.current_step,
            total_steps=payload.total_steps,
            practice_answers={str(k): v for k, v in payload.practice_answers.items()},
            assessment_answers={str(k): v for k, v in payload.assessment_answers.items()},
            awarded_practice_steps=[],
            updated_at=now,
        )
        db.add(sess)
        db.flush()
    else:
        sess.current_step = payload.current_step
        sess.total_steps = payload.total_steps
        sess.practice_answers = {str(k): v for k, v in payload.practice_answers.items()}
        sess.assessment_answers = {str(k): v for k, v in payload.assessment_answers.items()}
        sess.updated_at = now

    awarded = list(sess.awarded_practice_steps or [])
    xp_gained = 0
    if (
        payload.newly_awarded_practice_index is not None
        and payload.newly_awarded_practice_index not in awarded
    ):
        awarded.append(payload.newly_awarded_practice_index)
        sess.awarded_practice_steps = awarded
        res = record_meaningful_activity(
            db,
            current_user.id,
            source_type="path_practice",
            source_id=f"{canonical_slug}:p{payload.newly_awarded_practice_index}",
            xp_amount=2,
            is_lesson=False,
            now_utc=now,
        )
        xp_gained = res["xp_gained"]
        total_xp = res["total_xp"]
        level = res["level"]
    else:
        profile = get_or_create_profile(db, current_user.id)
        level, _, _ = calculate_level(profile.total_xp)
        total_xp = profile.total_xp

    db.commit()

    return SaveLessonSessionStateResponse(
        session_state=LessonSessionStateOut(
            current_step=sess.current_step,
            total_steps=sess.total_steps,
            practice_answers={int(k): str(v) for k, v in (sess.practice_answers or {}).items()},
            assessment_answers={int(k): str(v) for k, v in (sess.assessment_answers or {}).items()},
            awarded_practice_steps=[int(x) for x in (sess.awarded_practice_steps or [])],
        ),
        xp_gained=xp_gained,
        total_xp=total_xp,
        level=level,
    )


@router.post("/lessons/{lesson_slug}/complete", response_model=CompleteLessonResponse)
def complete_path_lesson(
    lesson_slug: str,
    payload: CompleteLessonRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CompleteLessonResponse:
    """Complete a guided island lesson (no per-lesson mastery test gate) or island final assessment (>= 75%)."""
    is_challenge = lesson_slug in CHALLENGE_BY_SLUG and lesson_slug not in LESSON_BY_SLUG
    entry = LESSON_BY_SLUG.get(lesson_slug) or CHALLENGE_BY_SLUG.get(lesson_slug)
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Guided lesson not found"
        )
    chapter_number, item = entry
    passing_score = int(item.get("passing_score", PASSING_SCORE)) if is_challenge else 0
    now = datetime.now(timezone.utc)

    if is_challenge:
        db.add(
            IslandAssessmentAttempt(
                user_id=current_user.id,
                chapter_number=chapter_number,
                challenge_slug=lesson_slug,
                score=payload.score,
                passed=payload.score >= passing_score,
                created_at=now,
            )
        )

    if is_challenge and payload.score < passing_score:
        db.commit()
        profile = get_or_create_profile(db, current_user.id)
        level, _, _ = calculate_level(profile.total_xp)
        return CompleteLessonResponse(
            lesson_slug=lesson_slug,
            chapter_number=chapter_number,
            passed=False,
            score=payload.score,
            passing_score=passing_score,
            xp_gained=0,
            total_xp=profile.total_xp,
            level=level,
            current_streak=profile.current_streak,
            unlocked_achievements=[],
        )

    existing = db.scalar(
        select(LearningPathProgress).where(
            LearningPathProgress.user_id == current_user.id,
            LearningPathProgress.lesson_slug == lesson_slug,
        )
    )
    if existing is None:
        db.add(
            LearningPathProgress(
                user_id=current_user.id,
                chapter_number=chapter_number,
                lesson_slug=lesson_slug,
                score=payload.score,
                completed_at=now,
            )
        )
        xp_award = int(item["xp_reward"])
    else:
        existing.score = max(existing.score, payload.score)
        existing.completed_at = now
        xp_award = 10  # Replay/review XP

    # Reset current_step to 0 once lesson assessment passes so a future replay starts cleanly
    canonical_slug = item.get("slug", lesson_slug)
    sess = db.scalar(
        select(LessonSessionState).where(
            LessonSessionState.user_id == current_user.id,
            LessonSessionState.lesson_slug == canonical_slug,
        )
    )
    if sess is not None:
        sess.current_step = 0
        sess.assessment_answers = {}
        sess.updated_at = now

    # Track linked grammar points in UserGrammarProgress (honor legacy lesson links too)
    link_lookup_slugs = [lesson_slug, *item.get("legacy_slugs", [])]
    if "slug" in item and item["slug"] not in link_lookup_slugs:
        link_lookup_slugs.append(item["slug"])
    linked_ids = list(
        dict.fromkeys(
            db.scalars(
                select(LessonGrammarLink.grammar_point_id).where(
                    LessonGrammarLink.lesson_slug.in_(link_lookup_slugs)
                )
            ).all()
        )
    )
    for gp_id in linked_ids:
        ugp = db.scalar(
            select(UserGrammarProgress).where(
                UserGrammarProgress.user_id == current_user.id,
                UserGrammarProgress.grammar_point_id == gp_id,
            )
        )
        if ugp is None:
            db.add(
                UserGrammarProgress(
                    user_id=current_user.id,
                    grammar_point_id=gp_id,
                    source_lesson_slug=lesson_slug,
                    mastery_level=2 if payload.score >= 90 else 1,
                    times_studied=1,
                    last_studied_at=now,
                )
            )
        else:
            ugp.times_studied += 1
            ugp.mastery_level = min(3, max(ugp.mastery_level, 2 if payload.score >= 90 else 1))
            ugp.last_studied_at = now

        # Enroll linked grammar points directly into permanent SM-2 spaced repetition
        if not is_challenge:
            gp_row = db.get(GrammarPoint, gp_id)
            if gp_row is not None:
                submit_grammar_srs_review(
                    db,
                    current_user.id,
                    gp_row,
                    is_correct=payload.score >= 75,
                    rating="good" if payload.score >= 85 else ("hard" if payload.score >= 75 else "again"),
                    prompt=f"Grammar pattern: {gp_row.pattern}",
                    expected_answer=gp_row.meaning,
                    now_utc=now,
                )

    # Record multi-skill mastery evidence separately from completion (single completion != mastered!)
    if not is_challenge:
        record_completion_evidence(
            db,
            current_user.id,
            lesson_slug=canonical_slug,
            chapter_number=chapter_number,
            question_types_passed=payload.question_types_passed,
            missed_questions=payload.missed_questions,
            score=payload.score,
            now_utc=now,
        )

    source_type = (
        "grammar"
        if chapter_number in (4, 5, 6, 9, 10, 11)
        else ("sentence" if chapter_number in (7, 8, 12) else "path")
    )
    result = record_meaningful_activity(
        db,
        current_user.id,
        source_type=source_type,
        source_id=lesson_slug,
        xp_amount=xp_award,
        is_lesson=True,
        now_utc=now,
    )
    db.flush()

    final_prog = db.scalar(
        select(LearningPathProgress).where(
            LearningPathProgress.user_id == current_user.id,
            LearningPathProgress.lesson_slug == lesson_slug,
        )
    )
    final_mastery_out: LessonMasteryOut | None = None
    if not is_challenge:
        m_ctx = load_user_mastery_context(db, current_user.id)
        final_mastery_out = LessonMasteryOut(
            **compute_lesson_mastery_snapshot(
                chapter_number=chapter_number,
                world_number=get_world_for_chapter(chapter_number),
                lesson_slug=canonical_slug,
                progress_row=final_prog,
                context=m_ctx,
            )
        )
    db.commit()

    return CompleteLessonResponse(
        lesson_slug=lesson_slug,
        chapter_number=chapter_number,
        passed=True,
        score=payload.score,
        passing_score=passing_score,
        xp_gained=result["xp_gained"],
        total_xp=result["total_xp"],
        level=result["level"],
        current_streak=result["current_streak"],
        unlocked_achievements=result["unlocked_achievements"],
        mastery=final_mastery_out,
    )
