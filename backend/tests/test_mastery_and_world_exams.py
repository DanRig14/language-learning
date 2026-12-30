"""Tests for 6-state lesson mastery, 40-question world exams, warmup, SM-2 grammar enrollment, and forgotten SRS."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.models.arcade import ItemMastery
from app.models.engagement import IslandAssessmentAttempt
from app.models.srs_mistakes import GrammarSrsCard
from app.models.user import User
from app.services.world_exams import (
    WORLD_EXAM_ISLAND_FLOOR,
    WORLD_EXAM_XP_REWARD,
    build_world_exam_questions,
)
from tests.test_auth import TestingSessionLocal, client  # noqa: F401


def _register_headers(test_client: TestClient, email: str) -> dict[str, str]:
    res = test_client.post(
        "/api/v1/auth/register",
        json={"email": email, "username": "Sora", "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_single_lesson_completion_never_grants_mastered_and_mistakes_trigger_reinforcement(
    client: TestClient,  # noqa: F811
) -> None:
    email = "mastery_strict@example.com"
    headers = _register_headers(client, email)

    path = client.get("/api/v1/path", headers=headers).json()
    ch1 = path["chapters"][0]
    first_slug = ch1["lessons"][0]["slug"]
    assert ch1["lessons"][0]["mastery"]["state"] == "not_started"

    # 1. Completing once with 100% and NO multi-type evidence -> `practiced`, NOT `mastered`
    r1 = client.post(
        f"/api/v1/path/lessons/{first_slug}/complete",
        json={"score": 100},
        headers=headers,
    ).json()
    assert r1["mastery"]["state"] == "practiced"

    # 2. Multi-type evidence on the SAME day -> `provisional_mastery`, still NOT `mastered`
    r2 = client.post(
        f"/api/v1/path/lessons/{first_slug}/complete",
        json={
            "score": 95,
            "question_types_passed": ["kana_recognition", "jp_to_en"],
        },
        headers=headers,
    ).json()
    assert r2["mastery"]["state"] == "provisional_mastery"

    # 3. Missing a question later -> downgrades to `needs_reinforcement`
    r3 = client.post(
        f"/api/v1/path/lessons/{first_slug}/complete",
        json={
            "score": 85,
            "question_types_passed": ["kana_recognition", "jp_to_en"],
            "missed_questions": [
                {
                    "prompt": "Which character makes the 'u' sound?",
                    "expected_answer": "う",
                    "user_answer": "つ",
                    "question_type": "kana_recognition",
                    "explanation": "う makes the u sound.",
                }
            ],
        },
        headers=headers,
    ).json()
    assert r3["mastery"]["state"] == "needs_reinforcement"
    assert r3["mastery"]["has_active_weaknesses"] is True

    # 4. Separate lesson with cross-day recall & passed checkpoint -> achieves true `mastered`
    second_slug = ch1["lessons"][1]["slug"]
    client.post(
        f"/api/v1/path/lessons/{second_slug}/complete",
        json={
            "score": 95,
            "question_types_passed": ["kana_recognition", "jp_to_en"],
        },
        headers=headers,
    )
    with TestingSessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        assert user is not None
        rows = db.scalars(
            select(ItemMastery).where(
                ItemMastery.user_id == user.id,
                ItemMastery.item_type == "path_lesson",
                ItemMastery.item_id == second_slug,
            )
        ).all()
        assert rows
        rows[0].distinct_correct_days = 2
        db.commit()

    refreshed = client.get(f"/api/v1/path/lessons/{second_slug}", headers=headers).json()
    assert refreshed["lesson"]["mastery"]["state"] == "mastered"


def test_world_exam_40q_blueprint_anti_guessing_floor_and_idempotent_xp(
    client: TestClient,  # noqa: F811
) -> None:
    headers = _register_headers(client, "world_exam@example.com")

    # GET never leaks answers and matches 10 easy / 20 medium / 10 hard
    for w_num in (1, 2, 3, 4):
        res = client.get(f"/api/v1/path/worlds/{w_num}/exam", headers=headers)
        assert res.status_code == 200
        body = res.json()
        assert len(body["questions"]) == 40
        assert body["difficulty_breakdown"] == {"easy": 10, "medium": 20, "hard": 10}
        assert body["island_floor_score"] == WORLD_EXAM_ISLAND_FLOOR
        for q in body["questions"]:
            assert "correct_answer" not in q
            assert "explanation" not in q

    # Bomb Island 1 while acing Islands 2 & 3 -> overall score >= 70% but MUST fail island floor
    w1_qs = build_world_exam_questions(1, attempt_seed=0)
    mixed_answers = {
        q["id"]: ("__wrong__" if q["chapter_number"] == 1 else q["correct_answer"])
        for q in w1_qs
    }
    fail_res = client.post(
        "/api/v1/path/worlds/1/exam/submit",
        json={"answers": mixed_answers, "attempt_seed": 0},
        headers=headers,
    ).json()
    assert fail_res["passed"] is False
    assert 1 in fail_res["failed_islands"]
    assert fail_res["xp_gained"] == 0

    # Retake rotates fresh questions (seed=1)
    w1_retake = client.get("/api/v1/path/worlds/1/exam", headers=headers).json()
    assert w1_retake["attempt_number"] == 2
    first_ids = {q["id"] for q in w1_qs}
    retake_ids = {q["id"] for q in w1_retake["questions"]}
    assert len(first_ids & retake_ids) < 20

    # Pass Attempt #2 cleanly with 100%
    retake_truth = {
        q["id"]: q["correct_answer"]
        for q in build_world_exam_questions(1, attempt_seed=1)
    }
    pass_res = client.post(
        "/api/v1/path/worlds/1/exam/submit",
        json={"answers": retake_truth, "attempt_seed": 1},
        headers=headers,
    ).json()
    assert pass_res["passed"] is True
    assert pass_res["score"] == 100
    assert pass_res["xp_gained"] >= WORLD_EXAM_XP_REWARD

    # Duplicate pass awards 0 extra XP
    dup_res = client.post(
        "/api/v1/path/worlds/1/exam/submit",
        json={"answers": retake_truth, "attempt_seed": 1},
        headers=headers,
    ).json()
    assert dup_res["passed"] is True
    assert dup_res["xp_gained"] == 0

    path_after = client.get("/api/v1/path", headers=headers).json()
    assert path_after["worlds"][0]["exam_passed"] is True
    assert path_after["worlds"][0]["exam_best_score"] == 100


def test_warmup_cumulative_checkpoint_grammar_sm2_enrollment_and_forgotten_srs(
    client: TestClient,  # noqa: F811
) -> None:
    email = "retention_loop@example.com"
    headers = _register_headers(client, email)

    # Trigger path & grammar seeding
    client.get("/api/v1/path", headers=headers)

    # Completing Ch 4.6 (legacy mapped grammar lesson) auto-enrolls linked grammar in SM-2 GrammarSrsCard
    comp = client.post(
        "/api/v1/path/lessons/ch6-state-and-particles/complete",
        json={"score": 90, "question_types_passed": ["particle_selection", "jp_to_en"]},
        headers=headers,
    )
    assert comp.status_code == 200

    with TestingSessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        assert user is not None
        g_cards = db.scalars(
            select(GrammarSrsCard).where(GrammarSrsCard.user_id == user.id)
        ).all()
        assert len(g_cards) >= 1
        # Simulate a lapse on a previously learned card -> should appear under `forgotten` SRS mode!
        g_cards[0].lapses = 2
        g_cards[0].repetitions = 1
        g_cards[0].state = "learning"
        g_cards[0].due_at = datetime.now(timezone.utc) - timedelta(days=1)
        db.commit()

    overview = client.get("/api/v1/srs/overview", headers=headers).json()
    assert overview["overall_forgotten"] >= 1

    forg_session = client.post(
        "/api/v1/srs/session",
        json={"mode": "forgotten", "domains": ["grammar"], "limit": 10},
        headers=headers,
    ).json()
    assert forg_session["total_matching"] >= 1
    assert "forgotten" in forg_session["questions"][0]["tags"]

    # Warm-up endpoint pulls earlier-island recall questions
    wu = client.get("/api/v1/path/lessons/ch4-wa-vs-ga/warmup", headers=headers).json()
    assert len(wu["items"]) >= 2

    # Island 2 checkpoint includes cumulative review questions from Island 1
    ch2_assess = client.get("/api/v1/path/chapters/2/assessment", headers=headers).json()
    assert any(
        "Cumulative Review" in (q.get("concept_tag") or "")
        for q in ch2_assess["challenge"]["questions"]
    )
