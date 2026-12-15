"""Tests for SM-2 scheduler and Kana deck / Learn / Test / SRS endpoints."""

from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.core.srs import Sm2State, apply_sm2
from tests.test_auth import client  # noqa: F401


def _register_and_auth_headers(test_client: TestClient, email: str = "kana@example.com") -> dict[str, str]:
    res = test_client.post(
        "/api/v1/auth/register",
        json={"email": email, "username": "Aoi", "password": "password123"},
    )
    assert res.status_code == 201
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_sm2_progression_and_lapse() -> None:
    now = datetime(2026, 12, 14, 12, 0, tzinfo=timezone.utc)
    card = Sm2State(
        state="new",
        ease_factor=2.5,
        interval_days=0,
        repetitions=0,
        lapses=0,
        due_at=now,
    )

    first = apply_sm2(card, "good", now=now)
    assert first.repetitions == 1
    assert first.interval_days == 1
    assert first.state == "review"

    second = apply_sm2(first, "good", now=now)
    assert second.repetitions == 2
    assert second.interval_days == 6

    third = apply_sm2(second, "good", now=now)
    assert third.repetitions == 3
    assert third.interval_days > 6

    lapsed = apply_sm2(third, "again", now=now)
    assert lapsed.repetitions == 0
    assert lapsed.interval_days == 1
    assert lapsed.lapses == 1
    assert lapsed.state == "learning"


def test_kana_decks_have_46_characters(client: TestClient) -> None:  # noqa: F811
    headers = _register_and_auth_headers(client)

    hiragana = client.get("/api/v1/kana/hiragana", headers=headers)
    assert hiragana.status_code == 200
    assert hiragana.json()["summary"]["total"] == 46
    assert len(hiragana.json()["characters"]) == 46

    katakana = client.get("/api/v1/kana/katakana", headers=headers)
    assert katakana.status_code == 200
    assert katakana.json()["summary"]["total"] == 46
    assert len(katakana.json()["characters"]) == 46


def test_learn_session_predetermined_5_and_review_updates_srs(client: TestClient) -> None:  # noqa: F811
    headers = _register_and_auth_headers(client, "srs@example.com")

    session_res = client.post(
        "/api/v1/kana/learn/session",
        json={"script": "hiragana", "option_count": 4},
        headers=headers,
    )
    assert session_res.status_code == 200
    questions = session_res.json()["questions"]
    assert len(questions) == 5
    for q in questions:
        assert len(q["options"]) == 4
        assert q["correct_answer"] in q["options"]

    first_kana_id = questions[0]["kana_id"]
    review_res = client.post(
        "/api/v1/kana/review",
        json={"kana_id": first_kana_id, "is_correct": True},
        headers=headers,
    )
    assert review_res.status_code == 200
    assert review_res.json()["repetitions"] == 1
    assert review_res.json()["interval_days"] == 1

    deck_res = client.get("/api/v1/kana/hiragana", headers=headers)
    assert deck_res.json()["summary"]["learned"] == 1


def test_test_session_has_all_46_characters(client: TestClient) -> None:  # noqa: F811
    headers = _register_and_auth_headers(client, "test46@example.com")

    res = client.post(
        "/api/v1/kana/test/session",
        json={"script": "katakana", "option_count": 4},
        headers=headers,
    )
    assert res.status_code == 200
    assert res.json()["mode"] == "test"
    assert len(res.json()["questions"]) == 46
