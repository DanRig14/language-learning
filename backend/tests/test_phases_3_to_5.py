"""Tests for Phase 3 (Advanced SRS), Phase 4 (Mistake Notebook), and Phase 5 (Personalized Learning)."""

from tests.test_auth import client  # noqa: F401


def _auth_headers(client, email: str = "phases@example.com") -> dict[str, str]:
    client.post(
        "/api/v1/auth/register",
        json={"username": "phaseuser", "email": email, "password": "password123"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "password123"},
    )
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_phase3_advanced_srs_overview_filters_and_separate_domains(client):
    headers = _auth_headers(client, "srs_phase3@example.com")

    # Initial overview seeds and reports 4 distinct domains: vocab, kanji, grammar, kana
    ov = client.get("/api/v1/srs/overview", headers=headers)
    assert ov.status_code == 200
    data = ov.json()
    domains = {d["domain"]: d for d in data["domains"]}
    assert set(domains.keys()) == {"vocab", "kanji", "grammar", "kana"}
    assert domains["vocab"]["total_available"] > 0
    assert domains["kanji"]["total_available"] > 0
    assert domains["grammar"]["total_available"] >= 27
    assert len(data["jlpt_breakdown"]) == 5
    assert len(data["daily_history"]) == 7

    # Create a mixed N5 session capped at 10 across vocab, kanji & grammar
    sess = client.post(
        "/api/v1/srs/session",
        headers=headers,
        json={
            "mode": "mixed",
            "domains": ["vocab", "kanji", "grammar"],
            "jlpt_levels": [5],
            "limit": 10,
        },
    )
    assert sess.status_code == 200
    questions = sess.json()["questions"]
    assert 1 <= len(questions) <= 10
    assert all(q["jlpt_level"] == 5 for q in questions)

    # Submit a wrong review on first question (makes it difficult + creates MistakeEntry)
    q0 = questions[0]
    rev_wrong = client.post(
        "/api/v1/srs/review",
        headers=headers,
        json={
            "domain": q0["domain"],
            "item_id": q0["item_id"],
            "is_correct": False,
            "user_answer": "wrong guess",
        },
    )
    assert rev_wrong.status_code == 200
    assert rev_wrong.json()["lapses"] >= 1

    # Difficult session must now return at least that missed/lapsed card
    diff_sess = client.post(
        "/api/v1/srs/session",
        headers=headers,
        json={
            "mode": "difficult",
            "domains": [q0["domain"]],
            "jlpt_levels": [],
            "limit": 25,
        },
    )
    assert diff_sess.status_code == 200
    diff_qs = diff_sess.json()["questions"]
    assert any(q["item_id"] == q0["item_id"] for q in diff_qs)


def test_phase4_mistake_notebook_auto_capture_filter_and_improvement(client):
    headers = _auth_headers(client, "mistakes_phase4@example.com")

    # Ensure SRS & curriculum seeded
    client.get("/api/v1/srs/overview", headers=headers)

    # 1. Wrong vocab review auto-captures vocab mistake
    vocab_session = client.post(
        "/api/v1/vocab/learn/session",
        headers=headers,
        json={"jlpt_level": 5, "limit": 2},
    ).json()
    vid = vocab_session["questions"][0]["vocab_id"]
    client.post(
        "/api/v1/vocab/review",
        headers=headers,
        json={"vocab_id": vid, "is_correct": False},
    )

    # 2. Wrong kanji review auto-captures kanji mistake
    kanji_session = client.post(
        "/api/v1/kanji/learn/session",
        headers=headers,
        json={"jlpt_level": 5, "limit": 2},
    ).json()
    kid = kanji_session["questions"][0]["kanji_id"]
    client.post(
        "/api/v1/kanji/review",
        headers=headers,
        json={"kanji_id": kid, "is_correct": False},
    )

    # 3. Wrong grammar practice auto-captures grammar mistake
    g_pts = client.get("/api/v1/grammar", headers=headers).json()
    g_slug = g_pts[0]["slug"]
    client.post(
        f"/api/v1/grammar/{g_slug}/practice",
        headers=headers,
        json={"user_answer": "wrong", "is_correct": False},
    )

    # 4. Wrong sentence check auto-captures sentence mistake
    client.post(
        "/api/v1/sentences/1/check",
        headers=headers,
        json={"user_answer": "wrong translation", "is_correct": False},
    )

    # Notebook lists all 4 domains cleanly and supports domain filters
    all_mk = client.get("/api/v1/mistakes", headers=headers).json()
    assert all_mk["summary"]["total"] == 4
    assert all_mk["summary"]["needs_review"] == 4
    assert all_mk["summary"]["by_type"]["vocab"] == 1
    assert all_mk["summary"]["by_type"]["kanji"] == 1
    assert all_mk["summary"]["by_type"]["grammar"] == 1
    assert all_mk["summary"]["by_type"]["sentence"] == 1

    sent_only = client.get(
        "/api/v1/mistakes?item_type=sentence", headers=headers
    ).json()
    assert len(sent_only["items"]) == 1
    sentence_mistake_id = sent_only["items"][0]["id"]

    # Create custom mistake drill session
    drill = client.post(
        "/api/v1/mistakes/session",
        headers=headers,
        json={"item_types": ["sentence"], "statuses": ["needs_review"], "limit": 10},
    ).json()
    assert len(drill["questions"]) == 1

    # 1st correct review -> Improving; 2nd consecutive correct review -> Mastered
    r1 = client.post(
        f"/api/v1/mistakes/{sentence_mistake_id}/review",
        headers=headers,
        json={"is_correct": True, "user_answer": "The teacher is nice."},
    ).json()
    assert r1["status"] == "improving"
    assert r1["correct_streak"] == 1

    r2 = client.post(
        f"/api/v1/mistakes/{sentence_mistake_id}/review",
        headers=headers,
        json={"is_correct": True, "user_answer": "The teacher is nice."},
    ).json()
    assert r2["status"] == "mastered"
    assert r2["correct_streak"] == 2


def test_phase5_personalized_learning_considers_all_domains(client):
    headers = _auth_headers(client, "personalized_phase5@example.com")

    # Learn a vocab word, kanji, kana, and study a grammar point
    kana_deck = client.get("/api/v1/kana/hiragana", headers=headers).json()
    first_kana_id = kana_deck["characters"][0]["id"]
    client.post(
        "/api/v1/kana/review",
        headers=headers,
        json={"kana_id": first_kana_id, "is_correct": True},
    )

    g_pts = client.get("/api/v1/grammar", headers=headers).json()
    client.post(f"/api/v1/grammar/{g_pts[0]['slug']}/study", headers=headers)

    # Missed vocab creates a mistake to trigger personalized mistake recommendation
    v_sess = client.post(
        "/api/v1/vocab/learn/session",
        headers=headers,
        json={"jlpt_level": 5, "limit": 1},
    ).json()
    client.post(
        "/api/v1/vocab/review",
        headers=headers,
        json={"vocab_id": v_sess["questions"][0]["vocab_id"], "is_correct": False},
    )

    resp = client.get("/api/v1/personalized/recommendations", headers=headers)
    assert resp.status_code == 200
    payload = resp.json()
    snap = payload["snapshot"]
    assert snap["kana_learned"] >= 1
    assert snap["grammar_studied"] >= 1
    assert snap["active_mistakes_count"] >= 1
    assert len(payload["recommendations"]) >= 3
    assert len(payload["adaptive_sentences"]) >= 3
    assert any(r["category"] == "mistakes" for r in payload["recommendations"])
