"""Tests for Phase 1 (Streaks/Goals/Freezes/Challenges), Phase 2 (XP/Badges/Stats), and Phase 2b (Guided Island Path Ch. 1-8)."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.models.engagement import DailyActivityLog, UserLearningProfile
from app.models.user import User
from tests.test_auth import TestingSessionLocal, client  # noqa: F401


def _register_headers(
    test_client: TestClient, email: str, username: str = "Sora"
) -> dict[str, str]:
    res = test_client.post(
        "/api/v1/auth/register",
        json={"email": email, "username": username, "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_opening_summary_does_not_count_streak(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "streak_read@example.com")

    res = client.get("/api/v1/engagement/summary", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert data["current_streak"] == 0
    assert data["longest_streak"] == 0
    assert data["today_xp"] == 0
    assert data["today_meaningful_activity"] is False
    assert data["daily_xp_goal"] == 20
    assert data["streak_freezes"] == 1
    assert len(data["weekly_calendar"]) == 7
    assert len(data["daily_challenges"]) == 3


def test_meaningful_activity_awards_xp_streak_challenges_and_badges(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "active_learner@example.com")

    deck_res = client.get("/api/v1/kana/hiragana", headers=headers)
    assert deck_res.status_code == 200
    first_kana_id = deck_res.json()["characters"][0]["id"]

    rev_res = client.post(
        "/api/v1/kana/review",
        json={"kana_id": first_kana_id, "is_correct": True},
        headers=headers,
    )
    assert rev_res.status_code == 200

    summary = client.get("/api/v1/engagement/summary", headers=headers).json()
    assert summary["current_streak"] == 1
    assert summary["longest_streak"] == 1
    assert summary["today_meaningful_activity"] is True
    assert summary["today_xp"] == 6
    assert summary["total_xp"] == 6
    challenges_by_code = {c["code"]: c for c in summary["daily_challenges"]}
    assert challenges_by_code["daily_reviews_10"]["progress"] == 1

    sent_res = client.post("/api/v1/sentences/1/practice", headers=headers)
    assert sent_res.status_code == 200
    assert sent_res.json()["xp_gained"] >= 10

    stats_res = client.get("/api/v1/engagement/stats", headers=headers)
    assert stats_res.status_code == 200
    stats = stats_res.json()
    assert stats["kana_learned"] == 1
    assert stats["current_streak"] == 1
    assert stats["total_xp"] >= 16
    sources = {item["source_type"]: item["xp"] for item in stats["xp_by_source"]}
    assert sources.get("kana", 0) == 6
    assert sources.get("sentence", 0) >= 10
    badges = {a["code"]: a for a in stats["achievements"]}
    assert len(badges) == 19
    assert badges["streak_3"]["unlocked"] is False

    # Review 10 distinct vocab words to unlock the vocab_10 milestone badge
    vocab_items = client.get("/api/v1/vocab/items/fruits_food", headers=headers).json()
    for item in vocab_items[:10]:
        r = client.post(
            "/api/v1/vocab/review",
            json={"vocab_id": item["id"], "is_correct": True},
            headers=headers,
        )
        assert r.status_code == 200

    stats_after = client.get("/api/v1/engagement/stats", headers=headers).json()
    assert stats_after["vocab_learned"] == 10
    badges_after = {a["code"]: a for a in stats_after["achievements"]}
    assert badges_after["vocab_10"]["unlocked"] is True


def test_settings_daily_goal_and_reminders(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "settings@example.com")

    bad = client.patch(
        "/api/v1/engagement/settings",
        json={"daily_xp_goal": 99},
        headers=headers,
    )
    assert bad.status_code == 422

    ok = client.patch(
        "/api/v1/engagement/settings",
        json={
            "daily_xp_goal": 50,
            "reminder_enabled": True,
            "reminder_time": "19:30",
            "timezone": "America/New_York",
        },
        headers=headers,
    )
    assert ok.status_code == 200
    data = ok.json()
    assert data["daily_xp_goal"] == 50
    assert data["reminder_enabled"] is True
    assert data["reminder_time"] == "19:30"
    assert data["timezone"] == "America/New_York"
    xp_goal_ch = next(c for c in data["daily_challenges"] if c["code"] == "daily_xp_goal")
    assert xp_goal_ch["target"] == 50


def test_streak_freeze_and_recovery(client: TestClient) -> None:  # noqa: F811
    email = "freeze@example.com"
    headers = _register_headers(client, email)

    # Trigger initial profile creation
    assert client.post("/api/v1/sentences/1/practice", headers=headers).status_code == 200

    today = datetime.now(timezone.utc).date()
    yesterday = today - timedelta(days=1)

    with TestingSessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        assert user is not None
        profile = db.get(UserLearningProfile, user.id)
        assert profile is not None
        profile.current_streak = 4
        profile.longest_streak = 4
        profile.streak_freezes = 1
        profile.last_active_date = today - timedelta(days=2)
        db.commit()

    # Freeze should be auto-consumed when 1 day was missed
    frozen_summary = client.get("/api/v1/engagement/summary", headers=headers).json()
    assert frozen_summary["current_streak"] == 4
    assert frozen_summary["streak_freezes"] == 0
    yday_cal = next(d for d in frozen_summary["weekly_calendar"] if d["date"] == str(yesterday))
    assert yday_cal["freeze_used"] is True

    # Simulate missing yesterday with 0 freezes left -> triggers recovery eligibility
    with TestingSessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        assert user is not None
        profile = db.get(UserLearningProfile, user.id)
        assert profile is not None
        profile.current_streak = 6
        profile.longest_streak = 6
        profile.streak_freezes = 0
        profile.last_active_date = today - timedelta(days=2)
        profile.streak_recovery_used_at = None
        y_log = db.scalar(
            select(DailyActivityLog).where(
                DailyActivityLog.user_id == user.id,
                DailyActivityLog.activity_date == yesterday,
            )
        )
        if y_log:
            y_log.freeze_used = False
        db.commit()

    broken = client.get("/api/v1/engagement/summary", headers=headers).json()
    assert broken["current_streak"] == 0
    assert broken["can_recover_streak"] is True
    assert broken["missed_streak_backup"] == 6

    recovered = client.post("/api/v1/engagement/streak/recover", headers=headers)
    assert recovered.status_code == 200
    rec_data = recovered.json()
    # 6 days restored + today's meaningful activity = 7
    assert rec_data["current_streak"] == 7
    assert rec_data["can_recover_streak"] is False


def test_guided_island_path_has_12_chapters_and_completes_legacy_and_new_lessons(
    client: TestClient,  # noqa: F811
) -> None:
    headers = _register_headers(client, "path@example.com")

    path_res = client.get("/api/v1/path", headers=headers)
    assert path_res.status_code == 200
    path_data = path_res.json()
    assert path_data["total_chapters"] == 12
    assert path_data["stopped_before_phase_3"] is True
    assert "Chapters 13+" in path_data["phase_3_stop_note"]
    chapters = path_data["chapters"]
    assert len(chapters) == 12
    assert all(10 <= len(c["lessons"]) <= 15 for c in chapters)
    assert sum(len(c["lessons"]) for c in chapters) >= 130
    assert len(chapters[5]["lessons"][0]["examples"]) >= 10
    assert chapters[0]["chapter_number"] == 1
    assert "Kana" in chapters[0]["title"]
    assert chapters[-1]["chapter_number"] == 12
    assert "N4" in chapters[-1]["title"]

    # Completing via legacy slug resolves cleanly onto mapped Chapter 4 grammar lesson
    done_res = client.post(
        "/api/v1/path/lessons/ch6-state-and-particles/complete",
        json={"score": 100},
        headers=headers,
    )
    assert done_res.status_code == 200
    done_data = done_res.json()
    assert done_data["chapter_number"] == 4
    assert done_data["xp_gained"] >= 35
    assert done_data["current_streak"] == 1

    # Verify legacy row preserved only its mapped lesson (4.6) without auto-completing Ch. 4
    updated_path = client.get("/api/v1/path", headers=headers).json()
    ch4 = next(c for c in updated_path["chapters"] if c["chapter_number"] == 4)
    assert ch4["completed_lessons"] == 1
    assert ch4["lessons"][5]["slug"] == "ch4-wa-vs-ga"
    assert ch4["lessons"][5]["completed"] is True
    assert ch4["lessons"][0]["completed"] is False

    stats = client.get("/api/v1/engagement/stats", headers=headers).json()
    assert stats["path_lessons_completed"] == 1
    sources = {item["source_type"]: item["xp"] for item in stats["xp_by_source"]}
    assert sources.get("grammar", 0) == 30
