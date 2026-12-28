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

    assert data["total_locations"] == 14
    assert data["locations_visited_count"] == 0
    assert data["souvenirs_unlocked_count"] == 0
    assert len(data["souvenirs"]) == 14
    assert len(data["characters"]) == 14
    assert data["phrases_learned"] == []
    assert all(s["unlocked"] is False for s in data["souvenirs"])
    assert all(c["relationship"] == "new" for c in data["characters"])
    assert all(s["stamp_icon"] and s["mission_type"] for s in data["souvenirs"])
