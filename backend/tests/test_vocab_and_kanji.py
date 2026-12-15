"""Tests for Vocabulary and WaniKani-style Kanji/Radicals endpoints."""

from fastapi.testclient import TestClient

from tests.test_auth import client  # noqa: F401


def _auth_headers(test_client: TestClient, email: str) -> dict[str, str]:
    res = test_client.post(
        "/api/v1/auth/register",
        json={"email": email, "username": "Haru", "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_vocab_overview_and_categories(client: TestClient) -> None:  # noqa: F811
    headers = _auth_headers(client, "vocab@example.com")

    overview = client.get("/api/v1/vocab/overview", headers=headers)
    assert overview.status_code == 200
    data = overview.json()
    assert data["total"] >= 5000
    assert len(data["categories"]) == 5
    assert len(data["jlpt_levels"]) == 5

    fruits = client.get("/api/v1/vocab/items/fruits_food", headers=headers)
    assert fruits.status_code == 200
    assert len(fruits.json()) == 20


def test_vocab_predetermined_tiers_and_srs_review(client: TestClient) -> None:  # noqa: F811
    headers = _auth_headers(client, "vocab_srs@example.com")

    test_10 = client.post(
        "/api/v1/vocab/test/session",
        json={"limit": 10, "option_count": 4},
        headers=headers,
    )
    assert test_10.status_code == 200
    assert len(test_10.json()["questions"]) == 10

    test_50 = client.post(
        "/api/v1/vocab/test/session",
        json={"limit": 50, "option_count": 4},
        headers=headers,
    )
    assert test_50.status_code == 200
    assert len(test_50.json()["questions"]) == 50

    vocab_id = test_10.json()["questions"][0]["vocab_id"]
    review = client.post(
        "/api/v1/vocab/review",
        json={"vocab_id": vocab_id, "is_correct": True},
        headers=headers,
    )
    assert review.status_code == 200
    assert review.json()["repetitions"] == 1


def test_kanji_radicals_and_beginner_kanji(client: TestClient) -> None:  # noqa: F811
    headers = _auth_headers(client, "kanji@example.com")

    overview = client.get("/api/v1/kanji/overview", headers=headers)
    assert overview.status_code == 200
    data = overview.json()
    assert data["total_radicals"] == 20
    assert data["total_kanji"] >= 1000
    assert len(data["jlpt_levels"]) == 5

    radicals = client.get("/api/v1/kanji/items/radicals", headers=headers)
    assert radicals.status_code == 200
    assert len(radicals.json()) == 20

    test_all = client.post(
        "/api/v1/kanji/test/session",
        json={"item_type": "kanji", "limit": 50, "option_count": 4},
        headers=headers,
    )
    assert test_all.status_code == 200
    assert len(test_all.json()["questions"]) == 50


def test_sentences_overview_and_kana_unlock(client: TestClient) -> None:  # noqa: F811
    headers = _auth_headers(client, "sentences@example.com")

    res = client.get("/api/v1/sentences/overview", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert data["kana_milestone_target"] == 20
    assert len(data["sentences"]) >= 5
    first_sentence = data["sentences"][0]
    assert any(tok["is_particle"] for tok in first_sentence["tokens"])
