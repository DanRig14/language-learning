"""Tests for Practice Arcade (all 9 games), per-skill Mastery, adaptive unlocks, XP rules, SRS integration, and Weekly Challenges."""

from fastapi.testclient import TestClient

from tests.test_auth import clean_tables, client, setup_test_database  # noqa: F401


def _auth_headers(test_client: TestClient, email: str) -> dict[str, str]:
    res = test_client.post(
        "/api/v1/auth/register",
        json={"email": email, "username": "Sora", "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_arcade_overview_and_all_nine_games_generate_real_content(
    client: TestClient,  # noqa: F811
) -> None:
    headers = _auth_headers(client, "arcade_all9@example.com")

    ov = client.get("/api/v1/arcade/overview", headers=headers)
    assert ov.status_code == 200
    data = ov.json()
    assert len(data["games"]) == 9
    assert len(data["weekly_challenges"]) == 4
    assert len(data["skill_mastery"]) == 5
    assert data["arcade_xp_daily_cap"] == 120

    all_games = [
        "kana_rush",
        "kana_typing",
        "vocab_match",
        "vocab_recall",
        "kanji_builder",
        "sentence_scramble",
        "listening_challenge",
        "memory_match",
        "mixed_practice",
    ]
    for gid in all_games:
        sess = client.post(
            "/api/v1/arcade/session",
            json={"game_id": gid, "difficulty": "beginner", "script": "hiragana", "question_count": 8},
            headers=headers,
        )
        assert sess.status_code == 200, f"Failed for {gid}: {sess.text}"
        body = sess.json()
        assert body["game_id"] == gid
        assert len(body["questions"]) >= 1, f"No questions returned for {gid}"


def test_arcade_xp_guess_resistance_unlocks_mastery_and_weekly_quests(
    client: TestClient,  # noqa: F811
) -> None:
    headers = _auth_headers(client, "arcade_rules@example.com")

    sess = client.post(
        "/api/v1/arcade/session",
        json={"game_id": "kana_typing", "difficulty": "beginner", "script": "hiragana", "question_count": 8},
        headers=headers,
    ).json()
    qs = sess["questions"]
    assert len(qs) == 8

    # 1) Low accuracy (< 60%) earns 0 XP and does NOT unlock Easy tier
    low_answers = [
        {
            "item_type": q["item_type"],
            "item_id": q["item_id"],
            "skill": q["skill"],
            "is_correct": idx < 3,  # 3/8 = 38%
            "expected_answer": q["correct_answer"],
            "user_answer": q["correct_answer"] if idx < 3 else "ん",
            "prompt": q["prompt"],
            "japanese": q["correct_answer"],
        }
        for idx, q in enumerate(qs)
    ]
    low_res = client.post(
        "/api/v1/arcade/submit",
        json={
            "game_id": "kana_typing",
            "difficulty": "beginner",
            "timed": False,
            "score": 300,
            "best_streak": 3,
            "answers": low_answers,
        },
        headers=headers,
    )
    assert low_res.status_code == 200
    low_body = low_res.json()
    assert low_body["xp_awarded"] == 0
    assert low_body["unlocked_new_difficulty"] is None
    assert low_body["unlocked_tier"] == 1
    # First miss on non-SRS items should NOT flood Mistake Notebook
    assert low_body["mistakes_logged"] == 0

    # 2) High accuracy (100% on 8 questions) earns XP, unlocks "easy", updates weekly quests & mastery
    high_answers = [
        {
            "item_type": q["item_type"],
            "item_id": q["item_id"],
            "skill": q["skill"],
            "is_correct": True,
            "expected_answer": q["correct_answer"],
            "user_answer": q["correct_answer"],
            "prompt": q["prompt"],
            "japanese": q["correct_answer"],
            "response_ms": 1400,
        }
        for q in qs
    ]
    high_res = client.post(
        "/api/v1/arcade/submit",
        json={
            "game_id": "kana_typing",
            "difficulty": "beginner",
            "timed": False,
            "score": 1000,
            "best_streak": 8,
            "answers": high_answers,
        },
        headers=headers,
    )
    assert high_res.status_code == 200
    high_body = high_res.json()
    assert high_body["xp_awarded"] > 0
    assert high_body["unlocked_new_difficulty"] == "easy"
    assert high_body["unlocked_tier"] == 2
    assert high_body["new_personal_best"] is True

    # Exposure != mastery on day 1 (requires 2+ distinct days)
    ov = client.get("/api/v1/arcade/overview", headers=headers).json()
    assert ov["total_practiced_items"] >= 8
    assert ov["total_mastered_items"] == 0
    weekly_by_code = {w["code"]: w for w in ov["weekly_challenges"]}
    assert weekly_by_code["weekly_kana_50"]["progress"] >= 8
    assert weekly_by_code["weekly_arcade_5"]["progress"] == 1


def test_arcade_save_to_srs_prevents_duplicates_and_updates_due_cards(
    client: TestClient,  # noqa: F811
) -> None:
    headers = _auth_headers(client, "arcade_srs@example.com")

    vocab_sess = client.post(
        "/api/v1/arcade/session",
        json={"game_id": "vocab_recall", "difficulty": "beginner", "question_count": 4},
        headers=headers,
    ).json()
    first_q = vocab_sess["questions"][0]
    vid = int(first_q["item_id"])

    # First save adds to SRS
    save1 = client.post(
        "/api/v1/arcade/save-to-srs",
        json={"item_type": "vocab", "item_id": vid},
        headers=headers,
    )
    assert save1.status_code == 200
    assert save1.json()["already_in_srs"] is False

    # Second save prevents duplicates cleanly
    save2 = client.post(
        "/api/v1/arcade/save-to-srs",
        json={"item_type": "vocab", "item_id": vid},
        headers=headers,
    )
    assert save2.status_code == 200
    assert save2.json()["already_in_srs"] is True

    # Answering that now-due SRS card in Arcade updates SM-2 cleanly
    sub = client.post(
        "/api/v1/arcade/submit",
        json={
            "game_id": "vocab_recall",
            "difficulty": "beginner",
            "timed": False,
            "score": 100,
            "best_streak": 1,
            "answers": [
                {
                    "item_type": "vocab",
                    "item_id": str(vid),
                    "skill": "typing",
                    "is_correct": True,
                    "expected_answer": first_q["correct_answer"],
                    "user_answer": first_q["correct_answer"],
                }
            ],
        },
        headers=headers,
    )
    assert sub.status_code == 200
    assert sub.json()["srs_due_updated"] == 1
