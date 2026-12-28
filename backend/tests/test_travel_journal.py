"""Tests for the Tulumi Travel Journal, Collectible Souvenirs, and Recurring Cast."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _register_and_auth() -> dict[str, str]:
    suffix = uuid.uuid4().hex[:10]
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": f"journal_{suffix}@example.com",
            "username": f"jr_{suffix}",
            "password": "TestPassword123!",
        },
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_travel_journal_honest_initial_state_and_souvenirs_catalog():
    headers = _register_and_auth()
    res = client.get("/api/v1/immersion/journal", headers=headers)
    assert res.status_code == 200, res.text
    data = res.json()

    assert data["total_locations"] == 15
    assert data["locations_visited_count"] == 0
    assert data["souvenirs_unlocked_count"] == 0
    assert len(data["souvenirs"]) == 15
    assert len(data["characters"]) == 15
    assert data["phrases_learned"] == []
    assert all(s["unlocked"] is False for s in data["souvenirs"])
    assert all(c["relationship"] == "new" for c in data["characters"])
    assert all(s["stamp_icon"] and s["mission_type"] for s in data["souvenirs"])


def test_first_greetings_e2e_journal_unlock_and_no_duplicate_full_xp_on_replay():
    headers = _register_and_auth()

    replies = [
        "こんにちは！",
        "はじめまして！よろしくお願いします。",
        "げんきです！",
        "ラーメンがすきです！",
        "ありがとう！またね！",
    ]

    # Run 1: First completion earns full XP and unlocks the souvenir & Hana-san
    start1 = client.post(
        "/api/v1/immersion/scenarios/first-greetings/start",
        json={"mode": "guided"},
        headers=headers,
    )
    assert start1.status_code == 201, start1.text
    attempt1_id = start1.json()["id"]
    for text in replies:
        r = client.post(
            f"/api/v1/immersion/attempts/{attempt1_id}/respond",
            json={"response_text": text, "input_method": "text"},
            headers=headers,
        )
        assert r.status_code == 200, r.text
        assert r.json()["turn"]["passed_stage"] is True

    final1 = r.json()["attempt"]
    assert final1["status"] == "completed"
    first_xp = final1["xp_awarded"]
    assert first_xp >= 25

    jr = client.get("/api/v1/immersion/journal", headers=headers).json()
    assert jr["souvenirs_unlocked_count"] == 1
    assert jr["locations_visited_count"] == 1
    assert len(jr["phrases_learned"]) >= 1
    hana = next(c for c in jr["characters"] if c["scenario_slug"] == "first-greetings")
    assert hana["relationship"] in ("met", "trusted")

    # Run 2: Replay at same difficulty/score does NOT grant full duplicate XP
    start2 = client.post(
        "/api/v1/immersion/scenarios/first-greetings/start",
        json={"mode": "guided"},
        headers=headers,
    )
    assert start2.status_code == 201, start2.text
    attempt2_id = start2.json()["id"]
    for text in replies:
        r2 = client.post(
            f"/api/v1/immersion/attempts/{attempt2_id}/respond",
            json={"response_text": text, "input_method": "choice"},
            headers=headers,
        )
        assert r2.status_code == 200, r2.text
    final2 = r2.json()["attempt"]
    assert final2["status"] == "completed"
    assert final2["xp_awarded"] < first_xp
    assert final2["xp_awarded"] == 5
