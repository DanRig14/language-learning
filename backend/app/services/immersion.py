"""Service layer & scenario engine for Tulumi Japanese Immersion World."""

from __future__ import annotations

from datetime import datetime, timezone
from difflib import SequenceMatcher
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.data.immersion_scenarios import IMMERSION_CATEGORIES, IMMERSION_SCENARIOS
from app.models.immersion import (
    ImmersionAttempt,
    ImmersionEncounteredVocab,
    ImmersionScenario,
    ImmersionScenarioProgress,
    ImmersionTurnLog,
)
from app.models.vocab_kanji import VocabItem, VocabSrsCard
from app.schemas.immersion import (
    ImmersionAttemptDetailResponse,
    ImmersionCategoryOut,
    ImmersionMode,
    ImmersionObjectiveOut,
    ImmersionOverviewResponse,
    ImmersionOverviewStatsOut,
    ImmersionRespondRequest,
    ImmersionRespondResponse,
    ImmersionScenarioCardOut,
    ImmersionStageOptionOut,
    ImmersionStageOut,
    ImmersionSummaryReportOut,
    ImmersionTurnLogOut,
    ImmersionVocabItemOut,
    ImmersionVocabSaveRequest,
    ImmersionVocabSaveResponse,
)
from app.services.audio import normalize_japanese_key, to_hiragana
from app.services.engagement import record_meaningful_activity
from app.services.srs_mistakes import record_mistake_outcome


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def ensure_immersion_scenarios_seeded(db: Session) -> int:
    """Idempotently seed or refresh Immersion World scenarios in PostgreSQL."""
    existing_by_slug = {
        row.slug: row for row in db.scalars(select(ImmersionScenario)).all()
    }
    changed = False
    for idx, spec in enumerate(IMMERSION_SCENARIOS):
        slug = spec["slug"]
        if slug not in existing_by_slug:
            db.add(
                ImmersionScenario(
                    slug=slug,
                    title=spec["title"],
                    jp_title=spec["jp_title"],
                    category=spec["category"],
                    location_tag=spec["location_tag"],
                    setting_description=spec["setting_description"],
                    background_context=spec["background_context"],
                    jlpt_level=spec["jlpt_level"],
                    difficulty_label=spec["difficulty_label"],
                    estimated_minutes=spec["estimated_minutes"],
                    politeness_register=spec["politeness_register"],
                    character_name=spec["character_name"],
                    character_jp_name=spec["character_jp_name"],
                    character_role=spec["character_role"],
                    character_personality=spec["character_personality"],
                    character_gender=spec["character_gender"],
                    required_vocab=spec["required_vocab"],
                    grammar_targets=spec["grammar_targets"],
                    objectives=spec["objectives"],
                    stages=spec["stages"],
                    sort_order=idx,
                )
            )
            changed = True
    if changed:
        db.commit()
    return db.scalar(select(func.count(ImmersionScenario.id))) or 0


def _render_memory_text(template: str, memory: dict[str, Any]) -> str:
    defaults = {"party_size": "お客様", "dish": "お料理"}
    merged = {**defaults, **{k: str(v) for k, v in (memory or {}).items()}}
    result = template
    for key, val in merged.items():
        result = result.replace(f"{{{key}}}", val)
    return result


def _contains_japanese(text: str) -> bool:
    for ch in text:
        code = ord(ch)
        if (
            0x3040 <= code <= 0x309F  # Hiragana
            or 0x30A0 <= code <= 0x30FF  # Katakana
            or 0x4E00 <= code <= 0x9FFF  # Kanji
        ):
            return True
    return False


def _evaluate_learner_response(
    *,
    learner_text: str,
    stage: dict[str, Any],
    politeness_register: str,
    mode: str,
) -> dict[str, Any]:
    """Evaluate free-form or structured Japanese response into 5 pedagogical tiers.

    Distinguishes:
      - correct_natural
      - correct_slightly_unnatural
      - understandable_grammar_error
      - contextually_inappropriate
      - incorrect_unclear
    """
    raw = learner_text.strip()
    if not raw or len(raw) < 2:
        return {
            "verdict": "incorrect_unclear",
            "score": 10,
            "naturalness": 15,
            "politeness": 20,
            "passed": False,
            "corrected_japanese": stage["model_answer"],
            "more_natural_alternative": stage.get("polite_alternative") or stage["model_answer"],
            "feedback": "Please enter a Japanese response to continue the conversation.",
            "grammar_note": stage.get("grammar_tip"),
            "politeness_note": None,
        }

    norm = normalize_japanese_key(raw)
    hira = to_hiragana(norm)
    has_jp = _contains_japanese(raw)

    # Check similarity against structured options and accepted examples
    candidates = [opt["jp"] for opt in stage.get("options", [])] + list(
        stage.get("accepted_examples", [])
    ) + [stage["model_answer"]]

    best_sim = 0.0
    for cand in candidates:
        c_norm = normalize_japanese_key(cand)
        c_hira = to_hiragana(c_norm)
        sim = max(
            SequenceMatcher(None, norm, c_norm).ratio(),
            SequenceMatcher(None, hira, c_hira).ratio(),
        )
        if sim > best_sim:
            best_sim = sim

    # Keyword / semantic intent matching
    keywords = stage.get("expected_keywords", [])
    matched_kw = 0
    for kw in keywords:
        kw_hira = to_hiragana(normalize_japanese_key(kw))
        if kw in raw or (kw_hira and kw_hira in hira):
            matched_kw += 1

    # Detect politeness register alignment
    polite_markers = ("ます", "です", "ください", "お願い", "おねがい", "ありがとう", "すみません", "恐れ入り", "いただき", "ござい", "よろしく", "承知", "失礼")
    casual_markers = ("じゃん", "だよ", "かな", "しよう", "ない？", "またね", "じゃあね", "うん", "いいよ", "だったよ")
    has_polite = any(m in raw or m in hira for m in polite_markers)
    has_casual = any(m in raw or m in hira for m in casual_markers)

    # Common beginner particle omission check (e.g., 「これ、ください」 vs 「これをください」)
    missing_object_particle = (
        ("これ" in raw and ("ください" in raw or "お願い" in raw) and "を" not in raw)
        or ("ラーメン" in raw and ("ください" in raw or "お願い" in raw) and "を" not in raw)
    )

    politeness_note = None
    if politeness_register in ("polite_desu_masu", "keigo_polite", "business_keigo"):
        if has_casual and not has_polite:
            politeness_note = (
                "This situation calls for polite Japanese (です/ます or keigo) rather than casual speech."
            )
    elif politeness_register == "casual":
        if "ございます" in raw or "申し上げます" in raw:
            politeness_note = (
                "You are talking with a close friend—casual plain form feels much warmer here."
            )

    # 1. Exact or near-exact match to a natural accepted response
    if (
        not missing_object_particle
        and not politeness_note
        and (best_sim >= 0.82 or (matched_kw >= 2 and has_jp))
    ):
        return {
            "verdict": "correct_natural",
            "score": 96 if best_sim >= 0.9 else 92,
            "naturalness": 95,
            "politeness": 95,
            "passed": True,
            "corrected_japanese": None,
            "more_natural_alternative": None,
            "feedback": "Natural, clear Japanese that fits this situation smoothly!",
            "grammar_note": stage.get("grammar_tip"),
            "politeness_note": "Appropriate register for this conversation.",
        }

    # 2. Communicates meaning well, minor omission/naturalness polish (e.g., これ、ください)
    if (matched_kw >= 1 and has_jp and missing_object_particle) or (
        best_sim >= 0.62 and has_jp and not politeness_note
    ):
        return {
            "verdict": "correct_slightly_unnatural",
            "score": 84,
            "naturalness": 78,
            "politeness": 86,
            "passed": True,
            "corrected_japanese": None,
            "more_natural_alternative": stage.get("polite_alternative") or stage["model_answer"],
            "feedback": (
                "Your meaning came across clearly! Adding the particle を makes it sound even smoother "
                "and more natural."
                if missing_object_particle
                else "Understood and accepted! Here is an even more natural way native speakers phrase this."
            ),
            "grammar_note": stage.get("grammar_tip"),
            "politeness_note": politeness_note or "Polite and understandable.",
        }

    # 3. Understandable intent, but grammar or politeness register needs adjustment
    if matched_kw >= 1 and has_jp:
        score = 72 if politeness_note else 78
        return {
            "verdict": "understandable_grammar_error" if politeness_note else "correct_slightly_unnatural",
            "score": score,
            "naturalness": 70,
            "politeness": 62 if politeness_note else 80,
            "passed": mode != "challenge" or score >= 75,
            "corrected_japanese": stage["model_answer"],
            "more_natural_alternative": stage.get("polite_alternative") or stage["model_answer"],
            "feedback": (
                "Your intent was understandable, though adjusting the politeness/grammar will make it much better."
                if politeness_note
                else "Good communication! You conveyed the key idea—review the suggested phrasing to refine it."
            ),
            "grammar_note": stage.get("grammar_tip"),
            "politeness_note": politeness_note,
        }

    # 4. Valid Japanese, but contextually off-topic for this stage
    if has_jp:
        return {
            "verdict": "contextually_inappropriate",
            "score": 40,
            "naturalness": 50,
            "politeness": 65 if has_polite else 45,
            "passed": False,
            "corrected_japanese": stage["model_answer"],
            "more_natural_alternative": stage.get("polite_alternative") or stage["model_answer"],
            "feedback": (
                "That's Japanese, but it doesn't quite answer what the character just asked. "
                f"Hint: {stage['hint']}"
            ),
            "grammar_note": stage.get("grammar_tip"),
            "politeness_note": politeness_note,
        }

    # 5. Non-Japanese or unclear input
    return {
        "verdict": "incorrect_unclear",
        "score": 20,
        "naturalness": 20,
        "politeness": 20,
        "passed": False,
        "corrected_japanese": stage["model_answer"],
        "more_natural_alternative": stage.get("polite_alternative") or stage["model_answer"],
        "feedback": (
            "Try responding in Japanese (hiragana, katakana, or kanji). You can type romaji in the input box "
            f"to convert automatically! Hint: {stage['hint']}"
        ),
        "grammar_note": stage.get("grammar_tip"),
        "politeness_note": None,
    }


def _track_stage_vocab_encountered(
    db: Session,
    user_id: Any,
    scenario_id: Any,
    stage: dict[str, Any],
) -> None:
    now = _utcnow()
    for v in stage.get("vocab", []):
        word = v.get("word", "").strip()
        if not word:
            continue
        existing = db.scalar(
            select(ImmersionEncounteredVocab).where(
                ImmersionEncounteredVocab.user_id == user_id,
                ImmersionEncounteredVocab.word == word,
            )
        )
        if existing is None:
            db.add(
                ImmersionEncounteredVocab(
                    user_id=user_id,
                    scenario_id=scenario_id,
                    word=word,
                    reading=v.get("reading", word),
                    meaning=v.get("meaning", ""),
                    saved_to_srs=False,
                    encounter_count=1,
                    last_seen_at=now,
                )
            )
        else:
            existing.encounter_count += 1
            existing.last_seen_at = now


def _build_attempt_detail(
    db: Session,
    attempt: ImmersionAttempt,
    scenario: ImmersionScenario,
) -> ImmersionAttemptDetailResponse:
    turns = db.scalars(
        select(ImmersionTurnLog)
        .where(ImmersionTurnLog.attempt_id == attempt.id)
        .order_by(ImmersionTurnLog.created_at.asc())
    ).all()

    saved_words = set(
        db.scalars(
            select(ImmersionEncounteredVocab.word).where(
                ImmersionEncounteredVocab.user_id == attempt.user_id,
                ImmersionEncounteredVocab.saved_to_srs.is_(True),
            )
        ).all()
    )

    completed_ids = set(attempt.completed_objective_ids or [])
    objectives_out = [
        ImmersionObjectiveOut(
            id=obj["id"],
            title=obj["title"],
            description=obj["description"],
            completed=obj["id"] in completed_ids,
        )
        for obj in (scenario.objectives or [])
    ]

    stages = scenario.stages or []
    current_stage_out: ImmersionStageOut | None = None
    if attempt.status == "in_progress" and 0 <= attempt.current_stage_index < len(stages):
        st = stages[attempt.current_stage_index]
        npc_jp = (
            st["challenge_twist_jp"]
            if attempt.mode == "challenge" and st.get("challenge_twist_jp")
            else st["npc_jp"]
        )
        npc_en = (
            st["challenge_twist_en"]
            if attempt.mode == "challenge" and st.get("challenge_twist_en")
            else st["npc_en"]
        )
        current_stage_out = ImmersionStageOut(
            index=attempt.current_stage_index,
            key=st["key"],
            objective_id=st["objective_id"],
            title=st["title"],
            npc_jp=_render_memory_text(npc_jp, attempt.context_memory or {}),
            npc_reading=st["npc_reading"],
            npc_romaji=st["npc_romaji"],
            npc_en=_render_memory_text(npc_en, attempt.context_memory or {}),
            hint=st["hint"],
            grammar_tip=st["grammar_tip"],
            options=[
                ImmersionStageOptionOut(jp=o["jp"], reading=o["reading"], en=o["en"])
                for o in st.get("options", [])
            ],
            vocab=[
                ImmersionVocabItemOut(
                    word=v["word"],
                    reading=v["reading"],
                    meaning=v["meaning"],
                    saved_to_srs=v["word"] in saved_words,
                )
                for v in st.get("vocab", [])
            ],
        )

    prev_attempts_rows = db.scalars(
        select(ImmersionAttempt)
        .where(
            ImmersionAttempt.user_id == attempt.user_id,
            ImmersionAttempt.scenario_id == scenario.id,
            ImmersionAttempt.id != attempt.id,
            ImmersionAttempt.status == "completed",
        )
        .order_by(ImmersionAttempt.completed_at.desc())
        .limit(5)
    ).all()

    prev_attempts = [
        {
            "id": str(pa.id),
            "mode": pa.mode,
            "accuracy_pct": pa.accuracy_pct,
            "naturalness_score": pa.naturalness_score,
            "politeness_score": pa.politeness_score,
            "completed_at": pa.completed_at.isoformat() if pa.completed_at else None,
        }
        for pa in prev_attempts_rows
    ]

    summary_out = (
        ImmersionSummaryReportOut(**attempt.summary_report)
        if attempt.summary_report
        else None
    )

    return ImmersionAttemptDetailResponse(
        id=str(attempt.id),
        scenario_slug=scenario.slug,
        scenario_title=scenario.title,
        scenario_jp_title=scenario.jp_title,
        category=scenario.category,
        location_tag=scenario.location_tag,
        setting_description=scenario.setting_description,
        background_context=scenario.background_context,
        jlpt_level=scenario.jlpt_level,
        jlpt_code=f"N{scenario.jlpt_level}",
        politeness_register=scenario.politeness_register,
        character_name=scenario.character_name,
        character_jp_name=scenario.character_jp_name,
        character_role=scenario.character_role,
        character_personality=scenario.character_personality,
        character_gender=scenario.character_gender,
        mode=attempt.mode,  # type: ignore[arg-type]
        status=attempt.status,
        current_stage_index=attempt.current_stage_index,
        total_stages=len(stages),
        objectives=objectives_out,
        current_stage=current_stage_out,
        turns=[
            ImmersionTurnLogOut(
                id=str(t.id),
                stage_index=t.stage_index,
                stage_key=t.stage_key,
                npc_japanese=t.npc_japanese,
                learner_response=t.learner_response,
                input_method=t.input_method,
                evaluation_verdict=t.evaluation_verdict,
                score=t.score,
                passed_stage=t.passed_stage,
                corrected_japanese=t.corrected_japanese,
                more_natural_alternative=t.more_natural_alternative,
                feedback=t.feedback,
                grammar_note=t.grammar_note,
                politeness_note=t.politeness_note,
                npc_reaction_japanese=t.npc_reaction_japanese,
                npc_reaction_english=t.npc_reaction_english,
                created_at=t.created_at,
            )
            for t in turns
        ],
        context_memory=attempt.context_memory or {},
        accuracy_pct=attempt.accuracy_pct,
        naturalness_score=attempt.naturalness_score,
        politeness_score=attempt.politeness_score,
        listening_replays=attempt.listening_replays,
        xp_awarded=attempt.xp_awarded,
        summary_report=summary_out,
        previous_attempts=prev_attempts,
    )


def get_immersion_overview(db: Session, user_id: Any) -> ImmersionOverviewResponse:
    ensure_immersion_scenarios_seeded(db)

    scenarios = db.scalars(
        select(ImmersionScenario).order_by(ImmersionScenario.sort_order.asc())
    ).all()
    progress_by_sid = {
        p.scenario_id: p
        for p in db.scalars(
            select(ImmersionScenarioProgress).where(ImmersionScenarioProgress.user_id == user_id)
        ).all()
    }

    cards: list[ImmersionScenarioCardOut] = []
    cat_counts: dict[str, int] = {}
    cat_completed: dict[str, int] = {}
    completed_total = 0
    mastered_total = 0
    objectives_total = 0

    for sc in scenarios:
        prog = progress_by_sid.get(sc.id)
        is_comp = bool(prog and prog.is_completed)
        is_mast = bool(prog and prog.is_mastered)
        cat_counts[sc.category] = cat_counts.get(sc.category, 0) + 1
        if is_comp:
            completed_total += 1
            cat_completed[sc.category] = cat_completed.get(sc.category, 0) + 1
        if is_mast:
            mastered_total += 1
        if prog:
            objectives_total += prog.objectives_completed_count

        cards.append(
            ImmersionScenarioCardOut(
                id=str(sc.id),
                slug=sc.slug,
                title=sc.title,
                jp_title=sc.jp_title,
                category=sc.category,
                location_tag=sc.location_tag,
                setting_description=sc.setting_description,
                jlpt_level=sc.jlpt_level,
                jlpt_code=f"N{sc.jlpt_level}",
                difficulty_label=sc.difficulty_label,
                estimated_minutes=sc.estimated_minutes,
                politeness_register=sc.politeness_register,
                character_name=sc.character_name,
                character_jp_name=sc.character_jp_name,
                character_role=sc.character_role,
                required_vocab=sc.required_vocab or [],
                grammar_targets=sc.grammar_targets or [],
                objectives_count=len(sc.objectives or []),
                stages_count=len(sc.stages or []),
                attempts_count=prog.attempts_count if prog else 0,
                best_score=prog.best_score if prog else 0,
                is_completed=is_comp,
                is_mastered=is_mast,
            )
        )

    categories_out = [
        ImmersionCategoryOut(
            key=c["key"],
            title=c["title"],
            jp_title=c["jp_title"],
            description=c["description"],
            scenario_count=cat_counts.get(c["key"], 0),
            completed_count=cat_completed.get(c["key"], 0),
        )
        for c in IMMERSION_CATEGORIES
    ]

    vocab_enc = (
        db.scalar(
            select(func.count(ImmersionEncounteredVocab.id)).where(
                ImmersionEncounteredVocab.user_id == user_id
            )
        )
        or 0
    )
    vocab_saved = (
        db.scalar(
            select(func.count(ImmersionEncounteredVocab.id)).where(
                ImmersionEncounteredVocab.user_id == user_id,
                ImmersionEncounteredVocab.saved_to_srs.is_(True),
            )
        )
        or 0
    )
    total_attempts = (
        db.scalar(
            select(func.count(ImmersionAttempt.id)).where(ImmersionAttempt.user_id == user_id)
        )
        or 0
    )
    avg_acc = (
        db.scalar(
            select(func.avg(ImmersionAttempt.accuracy_pct)).where(
                ImmersionAttempt.user_id == user_id,
                ImmersionAttempt.status == "completed",
            )
        )
        or 0
    )

    return ImmersionOverviewResponse(
        stats=ImmersionOverviewStatsOut(
            total_scenarios=len(scenarios),
            scenarios_completed=completed_total,
            scenarios_mastered=mastered_total,
            total_objectives_completed=objectives_total,
            vocab_encountered_count=vocab_enc,
            vocab_saved_to_srs_count=vocab_saved,
            average_accuracy_pct=int(round(avg_acc)),
            total_attempts=total_attempts,
        ),
        categories=categories_out,
        scenarios=cards,
    )


def start_immersion_attempt(
    db: Session,
    user_id: Any,
    slug: str,
    mode: ImmersionMode = "guided",
    practice_stage_index: int | None = None,
) -> ImmersionAttemptDetailResponse | None:
    ensure_immersion_scenarios_seeded(db)
    scenario = db.scalar(select(ImmersionScenario).where(ImmersionScenario.slug == slug))
    if scenario is None:
        return None

    stages = scenario.stages or []
    start_idx = 0
    if practice_stage_index is not None and 0 <= practice_stage_index < len(stages):
        start_idx = practice_stage_index

    attempt = ImmersionAttempt(
        user_id=user_id,
        scenario_id=scenario.id,
        mode=mode,
        status="in_progress",
        current_stage_index=start_idx,
        completed_objective_ids=[],
        context_memory={},
    )
    db.add(attempt)

    prog = db.scalar(
        select(ImmersionScenarioProgress).where(
            ImmersionScenarioProgress.user_id == user_id,
            ImmersionScenarioProgress.scenario_id == scenario.id,
        )
    )
    now = _utcnow()
    if prog is None:
        prog = ImmersionScenarioProgress(
            user_id=user_id,
            scenario_id=scenario.id,
            attempts_count=1,
            best_mode=mode,
            last_played_at=now,
        )
        db.add(prog)
    else:
        prog.attempts_count += 1
        prog.last_played_at = now

    if 0 <= start_idx < len(stages):
        _track_stage_vocab_encountered(db, user_id, scenario.id, stages[start_idx])

    db.commit()
    db.refresh(attempt)
    return _build_attempt_detail(db, attempt, scenario)


def get_immersion_attempt(
    db: Session, user_id: Any, attempt_id: str
) -> ImmersionAttemptDetailResponse | None:
    attempt = db.scalar(
        select(ImmersionAttempt).where(
            ImmersionAttempt.id == attempt_id,
            ImmersionAttempt.user_id == user_id,
        )
    )
    if attempt is None:
        return None
    scenario = db.scalar(
        select(ImmersionScenario).where(ImmersionScenario.id == attempt.scenario_id)
    )
    if scenario is None:
        return None
    return _build_attempt_detail(db, attempt, scenario)


def update_immersion_mode(
    db: Session, user_id: Any, attempt_id: str, mode: ImmersionMode
) -> ImmersionAttemptDetailResponse | None:
    attempt = db.scalar(
        select(ImmersionAttempt).where(
            ImmersionAttempt.id == attempt_id,
            ImmersionAttempt.user_id == user_id,
        )
    )
    if attempt is None:
        return None
    attempt.mode = mode
    db.commit()
    db.refresh(attempt)
    scenario = db.scalar(
        select(ImmersionScenario).where(ImmersionScenario.id == attempt.scenario_id)
    )
    if scenario is None:
        return None
    return _build_attempt_detail(db, attempt, scenario)


def respond_to_immersion_stage(
    db: Session,
    user_id: Any,
    attempt_id: str,
    payload: ImmersionRespondRequest,
) -> ImmersionRespondResponse | None:
    attempt = db.scalar(
        select(ImmersionAttempt).where(
            ImmersionAttempt.id == attempt_id,
            ImmersionAttempt.user_id == user_id,
        )
    )
    if attempt is None:
        return None
    if attempt.status != "in_progress":
        raise ValueError("This immersion scenario attempt is already completed.")

    scenario = db.scalar(
        select(ImmersionScenario).where(ImmersionScenario.id == attempt.scenario_id)
    )
    if scenario is None:
        return None

    stages = scenario.stages or []
    if attempt.current_stage_index >= len(stages):
        raise ValueError("No remaining stages in this scenario.")

    stage = stages[attempt.current_stage_index]
    memory = dict(attempt.context_memory or {})

    eval_res = _evaluate_learner_response(
        learner_text=payload.response_text,
        stage=stage,
        politeness_register=scenario.politeness_register,
        mode=attempt.mode,
    )

    # Extract remembered details (e.g., party_size, dish)
    if eval_res["passed"] and stage.get("memory_key"):
        extracted = None
        for token, mapped_val in (stage.get("memory_extract") or {}).items():
            if token in payload.response_text:
                extracted = mapped_val
                break
        if extracted:
            memory[stage["memory_key"]] = extracted
            attempt.context_memory = memory

    npc_prompt_jp = _render_memory_text(stage["npc_jp"], memory)
    reaction_jp = _render_memory_text(
        stage["reaction_ok_jp"] if eval_res["passed"] else stage["reaction_retry_jp"],
        memory,
    )
    reaction_en = _render_memory_text(
        stage["reaction_ok_en"] if eval_res["passed"] else stage["reaction_retry_en"],
        memory,
    )

    turn = ImmersionTurnLog(
        attempt_id=attempt.id,
        user_id=user_id,
        stage_index=attempt.current_stage_index,
        stage_key=stage["key"],
        npc_japanese=npc_prompt_jp,
        learner_response=payload.response_text.strip(),
        input_method=payload.input_method,
        evaluation_verdict=eval_res["verdict"],
        score=eval_res["score"],
        passed_stage=eval_res["passed"],
        corrected_japanese=eval_res["corrected_japanese"],
        more_natural_alternative=eval_res["more_natural_alternative"],
        feedback=eval_res["feedback"],
        grammar_note=eval_res["grammar_note"],
        politeness_note=eval_res["politeness_note"],
        npc_reaction_japanese=reaction_jp,
        npc_reaction_english=reaction_en,
    )
    db.add(turn)

    attempt.listening_replays += payload.listening_replays_delta

    # Log misses into Mistake Notebook for review
    if not eval_res["passed"] or eval_res["verdict"] == "understandable_grammar_error":
        record_mistake_outcome(
            db,
            user_id,
            item_type="sentence",
            item_key=f"immersion:{scenario.slug}:{stage['key']}",
            source_item_id=str(scenario.id),
            is_correct=False,
            prompt=npc_prompt_jp,
            japanese=stage["model_answer"],
            reading=stage.get("npc_reading", ""),
            expected_answer=stage["model_answer"],
            user_answer=payload.response_text.strip(),
            explanation=eval_res["feedback"],
            jlpt_level=scenario.jlpt_level,
            category=scenario.category,
        )

    if eval_res["passed"]:
        completed_objs = list(attempt.completed_objective_ids or [])
        if stage["objective_id"] not in completed_objs:
            completed_objs.append(stage["objective_id"])
            attempt.completed_objective_ids = completed_objs
        attempt.current_stage_index += 1
        if attempt.current_stage_index < len(stages):
            _track_stage_vocab_encountered(
                db, user_id, scenario.id, stages[attempt.current_stage_index]
            )

    db.flush()

    # Recompute running scores
    all_turns = db.scalars(
        select(ImmersionTurnLog).where(ImmersionTurnLog.attempt_id == attempt.id)
    ).all()
    if all_turns:
        attempt.accuracy_pct = int(round(sum(t.score for t in all_turns) / len(all_turns)))
        passed_turns = [t for t in all_turns if t.passed_stage]
        attempt.naturalness_score = int(
            round(
                sum(
                    95
                    if t.evaluation_verdict == "correct_natural"
                    else 80
                    if t.evaluation_verdict == "correct_slightly_unnatural"
                    else 65
                    for t in (passed_turns or all_turns)
                )
                / max(1, len(passed_turns or all_turns))
            )
        )
        attempt.politeness_score = int(
            round(
                sum(
                    95 if not t.politeness_note or "Appropriate" in t.politeness_note else 68
                    for t in all_turns
                )
                / len(all_turns)
            )
        )

    # Finalize scenario when all stages are completed
    if attempt.current_stage_index >= len(stages):
        attempt.status = "completed"
        attempt.completed_at = _utcnow()

        # Update Scenario Progress & guard against duplicate full XP farming on replays
        prog = db.scalar(
            select(ImmersionScenarioProgress).where(
                ImmersionScenarioProgress.user_id == user_id,
                ImmersionScenarioProgress.scenario_id == scenario.id,
            )
        )
        prev_best = prog.best_score if prog and prog.completed_count > 0 else None
        improved = prev_best is not None and attempt.accuracy_pct > prev_best
        mode_rank = {"guided": 1, "immersion": 2, "challenge": 3}
        is_first_clear = prog is None or prog.completed_count == 0
        harder_mode = (
            prog is not None
            and mode_rank.get(attempt.mode, 1) > mode_rank.get(prog.best_mode, 1)
        )

        mode_bonus = {"guided": 25, "immersion": 35, "challenge": 50}.get(attempt.mode, 25)
        if is_first_clear:
            xp_earned = mode_bonus + (10 if attempt.accuracy_pct >= 85 else 0)
        elif improved or harder_mode:
            xp_earned = 15
        else:
            xp_earned = 5
        attempt.xp_awarded = xp_earned

        record_meaningful_activity(
            db,
            user_id,
            source_type="immersion_scenario",
            source_id=f"{scenario.slug}:{attempt.id}",
            xp_amount=xp_earned,
            is_lesson=is_first_clear,
        )

        if prog is None:
            prog = ImmersionScenarioProgress(
                user_id=user_id,
                scenario_id=scenario.id,
                attempts_count=1,
                completed_count=1,
                best_score=attempt.accuracy_pct,
                best_mode=attempt.mode,
                is_completed=True,
                is_mastered=attempt.accuracy_pct >= 85,
                objectives_completed_count=len(attempt.completed_objective_ids or []),
                last_played_at=_utcnow(),
            )
            db.add(prog)
        else:
            prog.completed_count += 1
            prog.is_completed = True
            if attempt.accuracy_pct > prog.best_score:
                prog.best_score = attempt.accuracy_pct
                prog.best_mode = attempt.mode
            if attempt.accuracy_pct >= 85:
                prog.is_mastered = True
            prog.objectives_completed_count = max(
                prog.objectives_completed_count, len(attempt.completed_objective_ids or [])
            )
            prog.last_played_at = _utcnow()

        # Ensure updated scenario progress is visible when checking real-world communication badges
        db.flush()
        from app.services.engagement import evaluate_and_unlock_achievements, get_or_create_profile
        evaluate_and_unlock_achievements(db, user_id, get_or_create_profile(db, user_id))

        corrections = [
            {
                "stage": t.stage_key,
                "your_response": t.learner_response,
                "better_alternative": t.more_natural_alternative or t.corrected_japanese,
                "note": t.feedback,
            }
            for t in all_turns
            if t.more_natural_alternative or t.corrected_japanese
        ][:4]

        recs: list[str] = []
        if attempt.mode == "guided" and attempt.accuracy_pct >= 80:
            recs.append("Try replaying this environment in Immersion Mode with translations hidden!")
        elif attempt.mode == "immersion" and attempt.accuracy_pct >= 85:
            recs.append("Ready for Challenge Mode? Replay to face unexpected follow-up questions.")
        if attempt.politeness_score < 80:
            recs.append("Focus on matching politeness register (です/ます vs. casual) to the character.")
        if not recs:
            recs.append("Save any new vocabulary from this scenario to your SRS deck to lock it in.")

        vocab_words = []
        for st in stages:
            for v in st.get("vocab", []):
                if v["word"] not in vocab_words:
                    vocab_words.append(v["word"])

        attempt.summary_report = {
            "objectives_completed": len(attempt.completed_objective_ids or []),
            "objectives_total": len(scenario.objectives or []),
            "accuracy_pct": attempt.accuracy_pct,
            "naturalness_score": attempt.naturalness_score,
            "politeness_score": attempt.politeness_score,
            "listening_replays": attempt.listening_replays,
            "xp_awarded": xp_earned,
            "vocab_encountered": vocab_words,
            "grammar_practiced": scenario.grammar_targets or [],
            "example_corrections": corrections,
            "recommendations": recs,
            "previous_best_score": prev_best,
            "improved_over_previous": improved,
        }

    db.commit()
    db.refresh(turn)
    db.refresh(attempt)

    turn_out = ImmersionTurnLogOut(
        id=str(turn.id),
        stage_index=turn.stage_index,
        stage_key=turn.stage_key,
        npc_japanese=turn.npc_japanese,
        learner_response=turn.learner_response,
        input_method=turn.input_method,
        evaluation_verdict=turn.evaluation_verdict,
        score=turn.score,
        passed_stage=turn.passed_stage,
        corrected_japanese=turn.corrected_japanese,
        more_natural_alternative=turn.more_natural_alternative,
        feedback=turn.feedback,
        grammar_note=turn.grammar_note,
        politeness_note=turn.politeness_note,
        npc_reaction_japanese=turn.npc_reaction_japanese,
        npc_reaction_english=turn.npc_reaction_english,
        created_at=turn.created_at,
    )
    return ImmersionRespondResponse(
        turn=turn_out,
        attempt=_build_attempt_detail(db, attempt, scenario),
    )


def save_immersion_vocab_to_srs(
    db: Session,
    user_id: Any,
    payload: ImmersionVocabSaveRequest,
) -> ImmersionVocabSaveResponse:
    """Save a discovered Immersion World word to Tulumi's existing VocabItem + VocabSrsCard without duplicates."""
    word = payload.word.strip()
    vocab_item = db.scalar(select(VocabItem).where(VocabItem.word == word))
    if vocab_item is None and payload.reading:
        vocab_item = db.scalar(select(VocabItem).where(VocabItem.reading == payload.reading.strip()))

    already_existed_in_srs = False
    vocab_item_id: int | None = None
    reading = payload.reading.strip() or word
    meaning = payload.meaning.strip()
    example_sentence: str | None = None

    if vocab_item is not None:
        vocab_item_id = vocab_item.id
        reading = vocab_item.reading
        meaning = vocab_item.meaning
        existing_card = db.scalar(
            select(VocabSrsCard).where(
                VocabSrsCard.user_id == user_id,
                VocabSrsCard.vocab_id == vocab_item.id,
            )
        )
        if existing_card is not None:
            already_existed_in_srs = True
        else:
            db.add(
                VocabSrsCard(
                    user_id=user_id,
                    vocab_id=vocab_item.id,
                    ease_factor=2.5,
                    interval_days=0,
                    repetitions=0,
                    lapses=0,
                    due_at=_utcnow(),
                )
            )
    else:
        # Create a clean VocabItem only if not already in Tulumi's dictionary, then link SRS card
        new_vocab = VocabItem(
            word=word,
            reading=reading,
            meaning=meaning or "Immersion vocabulary",
            part_of_speech="expression",
            category="immersion",
            jlpt_level=5,
            frequency_rank=9999,
            source_name="immersion_world",
        )
        db.add(new_vocab)
        db.flush()
        vocab_item_id = new_vocab.id
        db.add(
            VocabSrsCard(
                user_id=user_id,
                vocab_id=new_vocab.id,
                ease_factor=2.5,
                interval_days=0,
                repetitions=0,
                lapses=0,
                due_at=_utcnow(),
            )
        )

    # Mark encountered vocab record as saved
    enc = db.scalar(
        select(ImmersionEncounteredVocab).where(
            ImmersionEncounteredVocab.user_id == user_id,
            ImmersionEncounteredVocab.word == word,
        )
    )
    if enc is None:
        scenario_id = None
        if payload.scenario_slug:
            sc = db.scalar(
                select(ImmersionScenario).where(ImmersionScenario.slug == payload.scenario_slug)
            )
            if sc:
                scenario_id = sc.id
        db.add(
            ImmersionEncounteredVocab(
                user_id=user_id,
                scenario_id=scenario_id,
                word=word,
                reading=reading,
                meaning=meaning,
                saved_to_srs=True,
                encounter_count=1,
                last_seen_at=_utcnow(),
            )
        )
    else:
        enc.saved_to_srs = True
        enc.last_seen_at = _utcnow()

    db.commit()
    return ImmersionVocabSaveResponse(
        word=word,
        reading=reading,
        meaning=meaning,
        example_sentence=example_sentence,
        saved_to_srs=True,
        already_existed_in_srs=already_existed_in_srs,
        vocab_item_id=vocab_item_id,
    )


SOUVENIR_META: dict[str, tuple[str, str, str, str]] = {
    # slug -> (stamp_icon, souvenir_title, jp_title, mission_type)
    "first-greetings": ("🌸", "First Greeting Card", "はじめまして印", "Greet & Intro"),
    "japanese-restaurant": ("🍜", "Shinjuku Ramen Stamp", "新宿ラーメン印", "Order Food"),
    "convenience-store": ("🍙", "Konbini Onigiri Seal", "コンビニ印", "Buy Item"),
    "coffee-shop": ("☕", "Cafe Latte Postcard", "カフェ葉書", "Order Drink"),
    "clothing-store": ("🛍️", "Shibuya Style Tag", "渋谷タグ", "Shop"),
    "train-station": ("🎫", "Tokyo Station Ticket", "東京駅切符", "Navigate"),
    "hotel-checkin": ("🔑", "Ryokan Key Charm", "旅館の鍵", "Check In"),
    "asking-directions": ("🧭", "Kyoto Street Compass", "京都羅針盤", "Find Location"),
    "making-friends": ("🤝", "Friendship Ribbon", "友情リボン", "Introduce Yourself"),
    "casual-hangout": ("🏮", "Izakaya Lantern Pin", "提灯ピン", "Conversation"),
    "workplace-help": ("💼", "Office Meishi Card", "名刺カード", "Ask for Help"),
    "job-interview": ("📝", "Career Stamp", "就職記念印", "Formal Talk"),
    "visiting-doctor": ("🍵", "Wellness Charm", "健康お守り", "Ask for Help"),
    "lost-item-report": ("📋", "Lost & Found Receipt", "届出控え", "Report Issue"),
    "resolving-misunderstanding": ("🕊️", "Harmony Seal", "和解の印", "Resolve"),
}


def get_travel_journal(db: Session, user_id: Any) -> dict[str, Any]:
    """Build the learner's Travel Journal, Collectible Souvenirs, and Recurring Cast from real DB records."""
    ensure_immersion_scenarios_seeded(db)
    scenarios = db.scalars(
        select(ImmersionScenario).order_by(ImmersionScenario.sort_order.asc())
    ).all()
    prog_by_sid = {
        p.scenario_id: p
        for p in db.scalars(
            select(ImmersionScenarioProgress).where(ImmersionScenarioProgress.user_id == user_id)
        ).all()
    }
    enc_rows = db.scalars(
        select(ImmersionEncounteredVocab)
        .where(ImmersionEncounteredVocab.user_id == user_id)
        .order_by(ImmersionEncounteredVocab.last_seen_at.desc())
        .limit(80)
    ).all()

    souvenirs: list[dict[str, Any]] = []
    phrases_learned: list[dict[str, Any]] = []
    characters: list[dict[str, Any]] = []

    for sc in scenarios:
        prog = prog_by_sid.get(sc.id)
        done = bool(prog and prog.is_completed)
        mastered = bool(prog and prog.is_mastered)
        icon, s_title, s_jp, m_type = SOUVENIR_META.get(
            sc.slug, ("🌸", f"{sc.location_tag} Stamp", sc.jp_title, "Conversation")
        )
        souvenirs.append(
            {
                "scenario_slug": sc.slug,
                "title": s_title,
                "jp_title": s_jp,
                "location_tag": sc.location_tag,
                "stamp_icon": icon,
                "mission_type": m_type,
                "unlocked": done,
                "mastered": mastered,
                "best_score": prog.best_score if prog else 0,
                "last_played_at": (
                    prog.last_played_at.isoformat() if prog and prog.last_played_at else None
                ),
            }
        )

        # Pull real useful phrases strictly from completed missions
        if done:
            for st in (sc.stages or [])[:3]:
                model_ans = str(st.get("model_answer") or "").strip()
                if model_ans:
                    en_meaning = ""
                    for opt in st.get("options") or []:
                        if str(opt.get("jp") or "").strip() == model_ans:
                            en_meaning = str(opt.get("en") or "")
                            break
                    if not en_meaning:
                        en_meaning = str(st.get("hint") or st.get("title") or "")
                    phrases_learned.append(
                        {
                            "scenario_slug": sc.slug,
                            "location_tag": sc.location_tag,
                            "japanese": model_ans,
                            "meaning": en_meaning,
                            "stage_title": str(st.get("title") or ""),
                        }
                    )

        rel = "trusted" if mastered else ("met" if done else "new")
        characters.append(
            {
                "character_name": sc.character_name,
                "character_jp_name": sc.character_jp_name,
                "character_role": sc.character_role,
                "character_personality": sc.character_personality,
                "location_tag": sc.location_tag,
                "scenario_slug": sc.slug,
                "relationship": rel,
                "missions_completed": 1 if done else 0,
                "missions_total": 1,
            }
        )

    visited_count = sum(1 for s in souvenirs if s["unlocked"])
    return {
        "locations_visited_count": visited_count,
        "total_locations": len(souvenirs),
        "souvenirs_unlocked_count": visited_count,
        "souvenirs": souvenirs,
        "phrases_learned": phrases_learned[:30],
        "vocab_discovered": [
            {
                "word": r.word,
                "reading": r.reading,
                "meaning": r.meaning,
                "saved_to_srs": r.saved_to_srs,
                "encounter_count": r.encounter_count,
            }
            for r in enc_rows
        ],
        "characters": characters,
    }
