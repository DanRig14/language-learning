"""Tests verifying authoritative consecutive-day streaks in Tulumi push notifications."""

from __future__ import annotations

import random
from datetime import date, datetime, timedelta, timezone
from uuid import UUID

from app.data.notification_content import contains_kanji
from app.models.engagement import DailyActivityLog, UserLearningProfile
from app.models.notifications import PushSubscription
from app.services.engagement import record_meaningful_activity
from app.services.notification_scheduler import (
    format_morning_body_with_streak,
    get_authoritative_current_streak,
    run_notification_dispatch_cycle,
)
from app.services.web_push import PushSendResult, notification_rate_limiter
from tests.test_auth import TestingSessionLocal, client  # noqa: F401


def _register_with_sub(
    client,
    username: str,
    email: str,
    tz: str,
    language_mode: str = "english",
) -> tuple[dict[str, str], UUID]:
    notification_rate_limiter.reset()
    client.post(
        "/api/v1/auth/register",
        json={"username": username, "email": email, "password": "password123"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "password123"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    uid = UUID(client.get("/api/v1/auth/me", headers=headers).json()["id"])

    client.post(
        "/api/v1/notifications/subscriptions",
        headers=headers,
        json={
            "endpoint": f"https://fcm.googleapis.com/fcm/send/streak_{username}",
            "keys": {"p256dh": "B" + "A" * 64, "auth": "C" * 22},
            "device_label": "iPhone Safari",
            "user_agent": "iPhone Safari",
        },
    )
    client.put(
        "/api/v1/notifications/preferences",
        headers=headers,
        json={
            "push_enabled": True,
            "daily_reminder_enabled": True,
            "japanese_surprises_enabled": True,
            "japanese_only_enabled": True,
            "mixed_enabled": True,
            "language_mode": language_mode,
            "max_notifications_per_day": 4,
            "timezone": tz,
            "quiet_hours_enabled": True,
            "quiet_hours_start": "20:00",
            "quiet_hours_end": "09:00",
        },
    )
    return headers, uid


def test_format_morning_body_with_streak_all_modes_kana_only_zero_and_missing():
    today = date(2026, 12, 29)

    # Active streak in all 3 modes — zero kanji, no claim of already studying today
    en = format_morning_body_with_streak("Fresh day!", "english", 5, today)
    assert "5" in en
    assert "already studied" not in en.lower()

    mix = format_morning_body_with_streak("おはよう — Good morning!", "mixed", 5, today)
    assert "5" in mix
    assert not contains_kanji(mix)

    jp = format_morning_body_with_streak("きょうもいいひになりますように！", "japanese_only", 5, today)
    assert "5" in jp
    assert "れんぞく" in jp or "つづいてる" in jp
    assert not contains_kanji(jp)

    # Singular day 1
    jp1 = format_morning_body_with_streak("きょうもいいひ！", "japanese_only", 1, today)
    assert "1にちめ" in jp1
    assert not contains_kanji(jp1)

    # Zero streak: never claims an active streak
    en0 = format_morning_body_with_streak("Fresh day!", "english", 0, today)
    assert en0 == "Fresh day!"
    assert "streak" not in en0.lower()

    jp0 = format_morning_body_with_streak("きょうもいいひ！", "japanese_only", 0, today)
    assert jp0 == "きょうもいいひ！"
    assert "れんぞく" not in jp0

    # Missing/unavailable streak data: omits streak completely
    assert format_morning_body_with_streak("Fresh day!", "english", None, today) == "Fresh day!"
    assert get_authoritative_current_streak(None, None, today) is None  # type: ignore[arg-type]


def test_consecutive_days_multiple_sessions_same_day_and_no_lifetime_inflation(client):
    _headers, uid = _register_with_sub(
        client, "st_consec", "st_consec@example.com", "America/New_York", "english"
    )
    db = TestingSessionLocal()
    try:
        profile = db.get(UserLearningProfile, uid)
        profile.timezone = "America/New_York"
        profile.streak_freezes = 0
        db.commit()

        # Add 10 older non-consecutive lifetime study days (must NEVER be shown as streak!)
        for offset in (30, 28, 25, 22, 20, 18, 15, 12, 10, 8):
            db.add(
                DailyActivityLog(
                    user_id=uid,
                    activity_date=date(2026, 12, 29) - timedelta(days=offset),
                    xp_earned=20,
                    meaningful_activity=True,
                )
            )
        db.commit()

        # Day 1 (Dec 26 EST): multiple sessions in ONE day count as 1 streak day
        record_meaningful_activity(
            db, uid, source_type="kana", source_id="s1", xp_amount=10,
            now_utc=datetime(2026, 12, 26, 15, 0, tzinfo=timezone.utc),
        )
        record_meaningful_activity(
            db, uid, source_type="vocab", source_id="s2", xp_amount=10,
            now_utc=datetime(2026, 12, 26, 20, 0, tzinfo=timezone.utc),
        )
        # Day 2 (Dec 27 EST)
        record_meaningful_activity(
            db, uid, source_type="kana", source_id="s3", xp_amount=10,
            now_utc=datetime(2026, 12, 27, 16, 0, tzinfo=timezone.utc),
        )
        # Day 3 (Dec 28 EST)
        record_meaningful_activity(
            db, uid, source_type="reading", source_id="s4", xp_amount=10,
            now_utc=datetime(2026, 12, 28, 17, 0, tzinfo=timezone.utc),
        )
        db.commit()

        # Morning of Dec 29 EST (NOT studied today yet!) -> streak must be 3 (NOT 4, NOT 13)
        captured: list[dict] = []

        def fake_sender(_sub: PushSubscription, payload: dict) -> PushSendResult:
            captured.append(payload)
            return PushSendResult(ok=True, status_code=201)

        morning_dec29 = datetime(2026, 12, 29, 14, 10, tzinfo=timezone.utc)  # 09:10 EST
        res = run_notification_dispatch_cycle(
            db, now_utc=morning_dec29, sender=fake_sender, rng=random.Random(1)
        )
        assert res["notifications_sent"] == 1
        assert "3" in captured[0]["body"]
        assert "13" not in captured[0]["body"]
        assert "4" not in captured[0]["body"]
    finally:
        db.close()


def test_missed_day_breaks_stale_streak_before_morning_notification(client):
    _headers, uid = _register_with_sub(
        client, "st_missed", "st_missed@example.com", "America/New_York", "english"
    )
    db = TestingSessionLocal()
    try:
        profile = db.get(UserLearningProfile, uid)
        profile.timezone = "America/New_York"
        profile.current_streak = 9  # stale stored value before reconciliation
        profile.last_active_date = date(2026, 12, 26)  # missed Dec 27 & Dec 28!
        profile.streak_freezes = 0
        db.commit()

        captured: list[dict] = []

        def fake_sender(_sub: PushSubscription, payload: dict) -> PushSendResult:
            captured.append(payload)
            return PushSendResult(ok=True, status_code=201)

        morning_dec29 = datetime(2026, 12, 29, 14, 10, tzinfo=timezone.utc)  # 09:10 EST
        res = run_notification_dispatch_cycle(
            db, now_utc=morning_dec29, sender=fake_sender, rng=random.Random(2)
        )
        assert res["notifications_sent"] == 1
        # Must NOT display stale "9" streak!
        assert "9" not in captured[0]["body"]
        assert "streak" not in captured[0]["body"].lower()
        db.refresh(profile)
        assert profile.current_streak == 0
    finally:
        db.close()


def test_timezone_boundary_morning_japanese_only_streak(client):
    _headers, uid = _register_with_sub(
        client, "st_tokyo", "st_tokyo@example.com", "Asia/Tokyo", "japanese_only"
    )
    db = TestingSessionLocal()
    try:
        profile = db.get(UserLearningProfile, uid)
        profile.timezone = "Asia/Tokyo"
        profile.streak_freezes = 0
        db.commit()

        # Studied Dec 28 22:00 JST == Dec 28 13:00 UTC -> Day 1 in Asia/Tokyo
        record_meaningful_activity(
            db, uid, source_type="kana", source_id="tok1", xp_amount=10,
            now_utc=datetime(2026, 12, 28, 13, 0, tzinfo=timezone.utc),
        )
        # Studied Dec 29 00:30 JST == Dec 28 15:30 UTC -> same UTC date, DIFFERENT JST date -> 2-day streak!
        record_meaningful_activity(
            db, uid, source_type="vocab", source_id="tok2", xp_amount=10,
            now_utc=datetime(2026, 12, 28, 15, 30, tzinfo=timezone.utc),
        )
        db.commit()

        captured: list[dict] = []

        def fake_sender(_sub: PushSubscription, payload: dict) -> PushSendResult:
            captured.append(payload)
            return PushSendResult(ok=True, status_code=201)

        # Dec 29 09:05 JST == Dec 29 00:05 UTC
        morning_jst = datetime(2026, 12, 29, 0, 5, tzinfo=timezone.utc)
        res = run_notification_dispatch_cycle(
            db, now_utc=morning_jst, sender=fake_sender, rng=random.Random(3)
        )
        assert res["notifications_sent"] == 1
        body = captured[0]["body"]
        assert "2" in body
        assert not contains_kanji(captured[0]["title"])
        assert not contains_kanji(body)
    finally:
        db.close()
