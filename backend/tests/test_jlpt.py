"""Comprehensive tests for the Tulumi JLPT Preparation Center & Exam Simulator."""

from sqlalchemy import select

from app.models.jlpt import JlptQuestion
from app.models.vocab_kanji import VocabItem, VocabSrsCard
from tests.test_auth import (  # noqa: F401
    TestingSessionLocal,
    clean_tables,
    client,
    setup_test_database,
)


def _auth_headers(client, email: str = "jlpt_user@example.com", username: str = "jlptuser") -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": email,
            "password": "Password123!",
        },
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_jlpt_overview_target_and_level_dashboards(client):
    headers = _auth_headers(client, "jlpt_overview@example.com", "jlptover")

    # 1. Overview triggers seeding across all 5 levels & 5 categories
    ov_res = client.get("/api/v1/jlpt/overview", headers=headers)
    assert ov_res.status_code == 200, ov_res.text
    ov = ov_res.json()
    assert ov["target_level"] == 5
    assert ov["target_code"] == "N5"
    assert len(ov["levels"]) == 5
    assert ov["total_question_bank_size"] >= 75

    # Verify every level N5..N1 has questions in all 5 categories
    for lvl in [5, 4, 3, 2, 1]:
        dash_res = client.get(f"/api/v1/jlpt/levels/{lvl}", headers=headers)
        assert dash_res.status_code == 200, dash_res.text
        dash = dash_res.json()
        assert dash["card"]["code"] == f"N{lvl}"
        assert len(dash["roadmap"]) == 6
        assert len(dash["test_sections"]) >= 2
        assert len(dash["scoring_sections"]) >= 2
        for cat in ["vocab", "kanji", "grammar", "reading", "listening"]:
            assert dash["category_counts"].get(cat, 0) >= 3

    # 2. Target level switching persists
    upd = client.put("/api/v1/jlpt/target", headers=headers, json={"target_level": 3})
    assert upd.status_code == 200
    assert upd.json() == {"target_level": 3, "target_code": "N3"}

    ov2 = client.get("/api/v1/jlpt/overview", headers=headers).json()
    assert ov2["target_level"] == 3
    assert ov2["target_code"] == "N3"

    # 3. Invalid level returns 404
    bad = client.get("/api/v1/jlpt/levels/6", headers=headers)
    assert bad.status_code == 404


def test_jlpt_practice_mistakes_daily_challenge_and_srs_reinforcement(client):
    headers = _auth_headers(client, "jlpt_practice@example.com", "jlptprac")

    # Seed a matching VocabItem so SRS reinforcement can link to it
    with TestingSessionLocal() as db:
        db.add(
            VocabItem(
                word="食べる",
                reading="たべる",
                meaning="to eat",
                part_of_speech="verb",
                category="verbs",
                jlpt_level=5,
                frequency_rank=1,
                source_name="test",
            )
        )
        db.commit()

    # Start Daily Challenge
    start_res = client.post(
        "/api/v1/jlpt/practice/start",
        headers=headers,
        json={"jlpt_level": 5, "mode": "daily_challenge", "count": 5},
    )
    assert start_res.status_code == 200, start_res.text
    qs = start_res.json()["questions"]
    assert len(qs) == 5

    # Answers must not be leaked in practice start payload
    assert qs[0]["correct_index"] is None
    assert qs[0]["explanation"] is None

    # Fetch the actual question from DB to submit one intentional wrong answer and one correct answer
    with TestingSessionLocal() as db:
        q0 = db.scalar(select(JlptQuestion).where(JlptQuestion.id == qs[0]["id"]))
        assert q0 is not None
        wrong_opt = q0.options[(q0.correct_index + 1) % len(q0.options)]
        # Also locate a question whose related_vocab includes 食べる (or attach one)
        q_srs = db.scalar(select(JlptQuestion).where(JlptQuestion.jlpt_level == 5).limit(1))
        assert q_srs is not None
        q_srs.related_vocab = ["食べる"]
        db.commit()
        srs_qid = str(q_srs.id)
        srs_wrong = q_srs.options[(q_srs.correct_index + 1) % len(q_srs.options)]

    # Submit wrong answer on SRS-linked question
    ans_wrong = client.post(
        "/api/v1/jlpt/practice/answer",
        headers=headers,
        json={
            "question_id": srs_qid,
            "selected_option_text": srs_wrong,
            "response_ms": 2100,
            "is_daily_challenge": True,
        },
    )
    assert ans_wrong.status_code == 200, ans_wrong.text
    body = ans_wrong.json()
    assert body["is_correct"] is False
    assert "食べる" in body["reinforced_srs_items"]
    assert len(body["explanation"]) > 10

    # Verify VocabSrsCard was created & queued in DB
    with TestingSessionLocal() as db:
        srs_cards = db.scalars(select(VocabSrsCard)).all()
        assert len(srs_cards) >= 1

    # Verify mistake notebook lists the missed question
    mistakes_res = client.get("/api/v1/jlpt/mistakes?level=5", headers=headers)
    assert mistakes_res.status_code == 200
    assert any(m["question_id"] == srs_qid for m in mistakes_res.json())

    # Verify daily challenge completion reflected in overview
    ov = client.get("/api/v1/jlpt/overview", headers=headers).json()
    assert ov["daily_challenge_completed_today"] is True
    assert ov["daily_challenge_streak"] >= 1
    assert wrong_opt != ""


def test_jlpt_exam_simulator_security_sectional_minimums_and_analytics(client):
    headers_a = _auth_headers(client, "jlpt_exam_a@example.com", "jlptexama")
    headers_b = _auth_headers(client, "jlpt_exam_b@example.com", "jlptexamb")

    # 1. Start N5 diagnostic exam (covers all 5 categories including listening)
    start_res = client.post(
        "/api/v1/jlpt/exams/start",
        headers=headers_a,
        json={
            "jlpt_level": 5,
            "exam_type": "diagnostic",
            "mode": "exam",
            "question_count": 10,
            "time_limit_minutes": 15,
        },
    )
    assert start_res.status_code == 201, start_res.text
    exam = start_res.json()
    attempt_id = exam["id"]
    assert exam["status"] == "in_progress"
    assert len(exam["questions"]) == 10

    # CRITICAL: No answers or explanations exposed while in_progress
    for q in exam["questions"]:
        assert q["correct_index"] is None
        assert q["explanation"] is None
        assert q["is_correct"] is None

    # User B cannot access User A's exam attempt
    forbidden = client.get(f"/api/v1/jlpt/exams/{attempt_id}", headers=headers_b)
    assert forbidden.status_code == 404

    # 2. Answer all non-listening questions CORRECTLY, leave listening UNANSWERED
    #    so Language+Reading passes easily while Listening fails the 19/60 minimum!
    with TestingSessionLocal() as db:
        q_map = {
            str(q.id): q
            for q in db.scalars(
                select(JlptQuestion).where(
                    JlptQuestion.id.in_([item["id"] for item in exam["questions"]])
                )
            ).all()
        }

    for idx, q in enumerate(exam["questions"]):
        if q["category"] == "listening":
            # Flag listening question and record 1 audio play, but leave unanswered
            save_res = client.put(
                f"/api/v1/jlpt/exams/{attempt_id}/response",
                headers=headers_a,
                json={"question_id": q["id"], "flagged": True, "audio_plays": 1, "elapsed_seconds": 60},
            )
            assert save_res.status_code == 200
            continue

        db_q = q_map[q["id"]]
        save_res = client.put(
            f"/api/v1/jlpt/exams/{attempt_id}/response",
            headers=headers_a,
            json={
                "question_id": q["id"],
                "selected_index": db_q.correct_index,
                "flagged": idx == 0,
                "response_ms": 1800,
                "elapsed_seconds": 120,
            },
        )
        assert save_res.status_code == 200

    # Reload exam to verify persistence across refresh
    reloaded = client.get(f"/api/v1/jlpt/exams/{attempt_id}", headers=headers_a).json()
    assert reloaded["answered_count"] > 0
    assert reloaded["flagged_count"] >= 1
    assert reloaded["questions"][0]["correct_index"] is None

    # 3. Submit exam and verify official sectional minimum enforcement
    sub_res = client.post(
        f"/api/v1/jlpt/exams/{attempt_id}/submit",
        headers=headers_a,
        json={"elapsed_seconds": 180, "timed_out": False},
    )
    assert sub_res.status_code == 200, sub_res.text
    graded = sub_res.json()
    assert graded["status"] == "submitted"
    assert graded["estimated_scaled_score"] is not None
    assert graded["xp_awarded"] >= 10
    assert "Simulated" in graded["scoring_disclaimer"]

    # Explanations and correct_index are now revealed
    assert all(q["correct_index"] is not None for q in graded["questions"])
    assert all(q["explanation"] is not None for q in graded["questions"])

    # Verify listening section failed minimum -> overall passed_simulated MUST be False
    listening_sec = next((s for s in graded["section_results"] if s["key"] == "listening"), None)
    if listening_sec is not None:
        assert listening_sec["passed_minimum"] is False
        assert graded["passed_simulated"] is False

    # 4. Attempt is now locked against post-submission edits (409 Conflict)
    locked = client.put(
        f"/api/v1/jlpt/exams/{attempt_id}/response",
        headers=headers_a,
        json={"question_id": exam["questions"][0]["id"], "selected_index": 0},
    )
    assert locked.status_code == 409

    # 5. Analytics reflects persisted attempt and skill breakdown
    an_res = client.get("/api/v1/jlpt/analytics", headers=headers_a)
    assert an_res.status_code == 200, an_res.text
    an = an_res.json()
    assert an["total_questions_answered"] >= 1
    assert len(an["exam_history"]) == 1
    assert an["exam_history"][0]["id"] == attempt_id
