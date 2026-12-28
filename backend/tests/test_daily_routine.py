"""Tests for Tulumi Daily Japanese Routine & Habit System."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.models.engagement import UserLearningProfile, XpEvent
from app.models.srs_mistakes import MistakeEntry
from app.models.user import User
from app.services.daily_routine import DAILY_COMPLETION_BONUS_XP, minutes_for_xp_goal
from app.services.engagement import local_today
from tests.test_auth import TestingSessionLocal, client  # noqa: F401


def _register_headers(test_client: TestClient, email: str, username: str = "Hana") -> dict[str, str]:
    res = test_client.post(
        "/api/v1/auth/register",
        json={"email": email, "username": username, "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_routine_beginner_plan_does_not_count_streak(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "routine_new@example.com")

    res = client.get("/api/v1/engagement/routine", headers=headers)
    assert res.status_code == 200
    data = res.json()

    assert data["goal_minutes"] == 10
    assert data["daily_xp_goal"] == 20
    assert [o["minutes"] for o in data["goal_options"]] == [5, 10, 15, 20, 30]
    assert data["total_count"] == 4
    assert data["completed_count"] == 0
    assert data["current_streak"] == 0
    assert data["activities"][0]["key"] == "learn_kana"
    assert data["activities"][0]["completed"] is False


def test_flexible_goal_switching_preserves_progress(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "routine_goal@example.com")

    # Complete first activity under 10-min goal
    first = client.get("/api/v1/engagement/routine", headers=headers).json()["activities"][0]["key"]
    done = client.post(
        f"/api/v1/engagement/routine/activities/{first}/complete",
        headers=headers,
    )
    assert done.status_code == 200
    assert done.json()["xp_awarded"] >= 10

    # Switch down to 5 min (Easy Start) — completed item stays done!
    short_res = client.patch(
        "/api/v1/engagement/routine/goal",
        json={"minutes": 5},
        headers=headers,
    )
    assert short_res.status_code == 200
    short = short_res.json()
    assert short["goal_minutes"] == 5
    assert short["daily_xp_goal"] == 10
    assert short["total_count"] == 3
    assert short["completed_count"] == 1
    assert short["activities"][0]["completed"] is True

    # Switch up to 30 min (Intensive Study)
    long_res = client.patch(
        "/api/v1/engagement/routine/goal",
        json={"minutes": 30},
        headers=headers,
    )
    assert long_res.status_code == 200
    assert long_res.json()["goal_minutes"] == 30
    assert long_res.json()["daily_xp_goal"] == 50
    assert long_res.json()["total_count"] == 5
    assert long_res.json()["completed_count"] == 1

    # Focused Learning (20 min -> 40 XP) also works via settings
    settings_res = client.patch(
        "/api/v1/engagement/settings",
        json={"daily_xp_goal": 40},
        headers=headers,
    )
    assert settings_res.status_code == 200
    assert settings_res.json()["daily_xp_goal"] == 40
    assert minutes_for_xp_goal(40) == 20


def test_complete_activity_idempotent_and_awards_daily_bonus_once(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "routine_idemp@example.com")

    # Use 5-min Easy Start plan (3 activities)
    plan = client.patch(
        "/api/v1/engagement/routine/goal",
        json={"minutes": 5},
        headers=headers,
    ).json()
    keys = [a["key"] for a in plan["activities"]]
    assert len(keys) == 3

    # Complete first activity twice — second call must NOT award duplicate XP
    r1 = client.post(f"/api/v1/engagement/routine/activities/{keys[0]}/complete", headers=headers).json()
    assert r1["already_completed"] is False
    assert r1["xp_awarded"] >= 10
    assert r1["routine"]["current_streak"] == 1

    r1_dup = client.post(f"/api/v1/engagement/routine/activities/{keys[0]}/complete", headers=headers).json()
    assert r1_dup["already_completed"] is True
    assert r1_dup["xp_awarded"] == 0
    assert r1_dup["bonus_xp_awarded"] == 0

    # Complete remaining two activities to trigger daily completion bonus exactly once
    r2 = client.post(f"/api/v1/engagement/routine/activities/{keys[1]}/complete", headers=headers).json()
    assert r2["already_completed"] is False
    assert r2["bonus_xp_awarded"] == 0

    r3 = client.post(f"/api/v1/engagement/routine/activities/{keys[2]}/complete", headers=headers).json()
    assert r3["already_completed"] is False
    assert r3["bonus_xp_awarded"] >= DAILY_COMPLETION_BONUS_XP
    assert r3["routine"]["all_completed"] is True
    assert r3["routine"]["daily_bonus_claimed"] is True

    # Repeat last activity — no duplicate XP or bonus
    r3_dup = client.post(f"/api/v1/engagement/routine/activities/{keys[2]}/complete", headers=headers).json()
    assert r3_dup["already_completed"] is True
    assert r3_dup["xp_awarded"] == 0
    assert r3_dup["bonus_xp_awarded"] == 0

    # Invalid key returns 404
    bad = client.post("/api/v1/engagement/routine/activities/nonexistent_key/complete", headers=headers)
    assert bad.status_code == 404

    # Verify XP events persisted cleanly in DB without duplicates
    with TestingSessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "routine_idemp@example.com"))
        assert user is not None
        routine_events = db.scalars(
            select(XpEvent).where(
                XpEvent.user_id == user.id,
                XpEvent.source_type == "daily_routine",
            )
        ).all()
        bonus_events = db.scalars(
            select(XpEvent).where(
                XpEvent.user_id == user.id,
                XpEvent.source_type == "daily_routine_bonus",
            )
        ).all()
        assert len(routine_events) == 3
        assert len(bonus_events) == 1


def test_grammar_mistakes_prioritize_targeted_review_and_welcome_back(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "routine_adapt@example.com")

    with TestingSessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "routine_adapt@example.com"))
        assert user is not None
        # Simulate returning after 3 missed days
        profile = db.get(UserLearningProfile, user.id)
        if profile is None:
            profile = UserLearningProfile(user_id=user.id)
            db.add(profile)
        profile.last_active_date = local_today("UTC") - timedelta(days=4)
        profile.current_streak = 0
        profile.longest_streak = 5

        # Add 2 active grammar mistakes
        for idx in (1, 2):
            db.add(
                MistakeEntry(
                    user_id=user.id,
                    item_type="grammar",
                    item_key=f"grammar:test-particle-{idx}",
                    source_item_id=f"test-particle-{idx}",
                    prompt="Choose particle",
                    japanese="わたし＿＿がくせい",
                    reading="わたし がくせい",
                    expected_answer="は",
                    status="needs_review",
                )
            )
        db.commit()

    data = client.get("/api/v1/engagement/routine", headers=headers).json()
    assert data["is_returning_after_miss"] is True
    assert "Welcome back" in data["encouragement_title"]
    assert any(a["key"] == "review_grammar" for a in data["activities"])


def test_timezone_boundary_respects_user_local_date() -> None:
    # 2026-12-28 01:30 UTC is already Dec 28 in Tokyo (+9) and still Dec 27 in New York (-5)
    moment = datetime(2026, 12, 28, 1, 30, tzinfo=timezone.utc)
    assert local_today("Asia/Tokyo", moment).isoformat() == "2026-12-28"
    assert local_today("America/New_York", moment).isoformat() == "2026-12-27"
