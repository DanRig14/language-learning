"""Tests for the Tulumi learning experience overhaul:
- Level titles & estimated study minutes remaining
- Daily Conversation & rotating Daily Japanese Adventure
- Real-World Communication Skills endpoint (separate from JLPT, zero fake progress)
- New practical communication & journey achievements
"""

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
            "email": f"overhaul_{suffix}@example.com",
            "username": f"ov_{suffix}",
            "password": "TestPassword123!",
        },
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_engagement_summary_includes_level_title_daily_conversation_and_adventure():
    headers = _register_and_auth()
    res = client.get("/api/v1/engagement/summary", headers=headers)
    assert res.status_code == 200, res.text
    data = res.json()

    assert data["level_title"] == "Seedling"
    assert data["estimated_minutes_remaining"] >= 1
    assert data["current_streak"] == 0
    assert data["today_meaningful_activity"] is False

    conv = data["daily_conversation"]
    assert conv is not None
    assert conv["slug"]
    assert conv["title"]
    assert conv["jp_title"]
    assert conv["estimated_minutes"] >= 1

    adventure = data["daily_adventure"]
    assert isinstance(adventure, list)
    assert len(adventure) >= 3
    kinds = {a["kind"] for a in adventure}
    assert "lesson" in kinds
    assert "conversation" in kinds

    assert data["communication_total_skills"] == 9
    assert data["communication_overall_pct"] == 0
    assert data["communication_badges_earned"] == 0
    assert data["conversations_completed"] == 0


def test_communication_skills_endpoint_honest_zero_state_and_new_achievements():
    headers = _register_and_auth()

    comm_res = client.get("/api/v1/engagement/communication-skills", headers=headers)
    assert comm_res.status_code == 200, comm_res.text
    comm = comm_res.json()

    assert comm["total_skills"] == 9
    assert len(comm["skills"]) == 9
    assert comm["completed_skills"] == 0
    assert comm["overall_pct"] == 0
    assert all(s["badge_earned"] is False for s in comm["skills"])
    assert all(s["competence_level"] == "not_started" for s in comm["skills"])

    stats_res = client.get("/api/v1/engagement/stats", headers=headers)
    assert stats_res.status_code == 200, stats_res.text
    codes = {a["code"]: a for a in stats_res.json()["achievements"]}
    for required_code in (
        "first_lesson",
        "first_island",
        "first_conversation",
        "restaurant_ready",
        "travel_ready",
        "social_builder",
        "listening_beginner",
        "first_story",
    ):
        assert required_code in codes, f"Missing achievement: {required_code}"
        assert codes[required_code]["unlocked"] is False
