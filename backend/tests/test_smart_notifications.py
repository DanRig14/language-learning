"""Automated tests for Tulumi Smart Daily Notification Experience (kana-only library, slots, spacing, DST, anti-repetition, completion stop, previews & phrase detail)."""

from __future__ import annotations

import random
from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID

import pytest

from app.data.notification_content import (
    ALL_CATEGORY_KEYS,
    NOTIFICATION_LIBRARY,
    contains_kanji,
    current_season_for_date,
    validate_kana_only_text,
    validate_notification_library,
)
from app.models.engagement import DailyActivityLog, UserLearningProfile
from app.models.notifications import (
    NotificationDeliveryLog,
    NotificationPreference,
    PushSubscription,
)
from app.services.notification_scheduler import (
    active_slot_for_local_time,
    has_completed_meaningful_learning_today,
    run_notification_dispatch_cycle,
)
from app.services.web_push import PushSendResult, notification_rate_limiter
from tests.test_auth import TestingSessionLocal, client  # noqa: F401


def _auth(client, username: str, email: str) -> tuple[dict[str, str], str]:
    client.post(
        "/api/v1/auth/register",
        json={"username": username, "email": email, "password": "password123"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "password123"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    me = client.get("/api/v1/auth/me", headers=headers)
    return headers, me.json()["id"]


def _setup_sub(client, headers: dict[str, str], suffix: str) -> None:
    notification_rate_limiter.reset()
    res = client.post(
        "/api/v1/notifications/subscriptions",
        headers=headers,
        json={
            "endpoint": f"https://fcm.googleapis.com/fcm/send/smart_{suffix}",
            "keys": {"p256dh": "B" + "A" * 64, "auth": "C" * 22},
            "device_label": "iPhone Safari",
            "user_agent": "iPhone Safari",
        },
    )
    assert res.status_code == 201


def test_kana_only_validator_and_150_plus_library():
    validate_notification_library()
    assert len(NOTIFICATION_LIBRARY) >= 150
    cats = {m.category for m in NOTIFICATION_LIBRARY}
    assert set(ALL_CATEGORY_KEYS).issubset(cats)

    # Zero kanji anywhere in the library
    for msg in NOTIFICATION_LIBRARY:
        for val in (msg.title, msg.body, msg.japanese, msg.hiragana_reading, msg.audio_text, msg.explanation):
            assert not contains_kanji(val), f"Kanji found in {msg.id}: {val!r}"

    # Validator rejects kanji explicitly
    for bad in ("今日もいい日になりますように！", "花", "猫が好き？", "頑張って！", "人々"):
        assert contains_kanji(bad) is True
        with pytest.raises(ValueError):
            validate_kana_only_text(bad)


def test_daily_slots_strict_9am_to_8pm_and_frequency():
    # Never before 9 AM or at/after 8 PM
    assert active_slot_for_local_time(time(8, 59), 4) is None
    assert active_slot_for_local_time(time(20, 0), 4) is None
    assert active_slot_for_local_time(time(23, 0), 4) is None

    # All 4 opportunities allowed for frequency=4
    assert active_slot_for_local_time(time(9, 10), 4).key == "morning"
    assert active_slot_for_local_time(time(13, 10), 4).key == "afternoon"
    assert active_slot_for_local_time(time(17, 45), 4).key == "evening"
    assert active_slot_for_local_time(time(19, 30), 4).key == "final"

    # Frequency=2 uses only morning & final
    assert active_slot_for_local_time(time(13, 10), 2) is None
    assert active_slot_for_local_time(time(17, 45), 2) is None
    assert active_slot_for_local_time(time(9, 10), 2).key == "morning"
    assert active_slot_for_local_time(time(19, 30), 2).key == "final"

    # Frequency=3 uses morning, afternoon & final
    assert active_slot_for_local_time(time(17, 45), 3) is None
    assert active_slot_for_local_time(time(13, 10), 3).key == "afternoon"

    # Stale/between-slot times skip cleanly
    assert active_slot_for_local_time(time(11, 30), 4) is None


def test_season_hemisphere_mapping():
    assert current_season_for_date(12, "north") == "winter"
    assert current_season_for_date(12, "south") == "summer"
    assert current_season_for_date(4, "north") == "spring"
    assert current_season_for_date(4, "south") == "autumn"


def test_smart_rotation_spacing_completion_stop_and_no_consecutive_jp_only(client):
    headers, uid_str = _auth(client, "smart_rot", "smart_rot@example.com")
    uid = UUID(uid_str)
    _setup_sub(client, headers, "rot_001")

    client.put(
        "/api/v1/notifications/preferences",
        headers=headers,
        json={
            "push_enabled": True,
            "daily_reminder_enabled": True,
            "japanese_surprises_enabled": True,
            "japanese_only_enabled": True,
            "mixed_enabled": True,
            "language_mode": "auto",
            "max_notifications_per_day": 4,
            "timezone": "America/New_York",
            "quiet_hours_enabled": True,
            "quiet_hours_start": "20:00",
            "quiet_hours_end": "09:00",
        },
    )

    db = TestingSessionLocal()
    try:
        captured: list[dict] = []

        def fake_sender(_sub: PushSubscription, payload: dict) -> PushSendResult:
            captured.append(payload)
            return PushSendResult(ok=True, status_code=201)

        rng = random.Random(42)

        # 1. Morning slot (2026-12-29 09:05 EST == 14:05 UTC)
        t_morning = datetime(2026, 12, 29, 14, 5, tzinfo=timezone.utc)
        r1 = run_notification_dispatch_cycle(db, now_utc=t_morning, sender=fake_sender, rng=rng)
        assert r1["notifications_sent"] == 1
        assert not contains_kanji(captured[0]["title"])
        assert not contains_kanji(captured[0]["body"])

        # 2. Enforce minimum 3-hour spacing: even if somehow inside another slot <3h later, won't send
        t_too_close = datetime(2026, 12, 29, 14, 25, tzinfo=timezone.utc)
        r_dup = run_notification_dispatch_cycle(db, now_utc=t_too_close, sender=fake_sender, rng=rng)
        assert r_dup["notifications_sent"] == 0

        # 3. Afternoon slot (13:10 EST == 18:10 UTC, >3h after morning)
        t_afternoon = datetime(2026, 12, 29, 18, 10, tzinfo=timezone.utc)
        r2 = run_notification_dispatch_cycle(db, now_utc=t_afternoon, sender=fake_sender, rng=rng)
        assert r2["notifications_sent"] == 1

        # 4. Complete meaningful learning today!
        db.add(
            DailyActivityLog(
                user_id=uid,
                activity_date=date(2026, 12, 29),
                xp_earned=15,
                meaningful_activity=True,
            )
        )
        db.commit()
        assert has_completed_meaningful_learning_today(db, uid, date(2026, 12, 29), "America/New_York") is True

        # 5. Final slot (19:20 EST == Dec 30 00:20 UTC): study reminder MUST NOT fire,
        #    companion greeting MAY fire because japanese_surprises_enabled=True
        t_final = datetime(2026, 12, 30, 0, 20, tzinfo=timezone.utc)
        r3 = run_notification_dispatch_cycle(db, now_utc=t_final, sender=fake_sender, rng=rng)
        assert r3["notifications_sent"] == 1
        assert captured[-1]["type"] == "companion"

        # 6. DST transition test: 2027-03-14 09:10 EDT (UTC-4) == 13:10 UTC
        t_dst = datetime(2027, 3, 14, 13, 10, tzinfo=timezone.utc)
        r_dst = run_notification_dispatch_cycle(db, now_utc=t_dst, sender=fake_sender, rng=rng)
        assert r_dst["notifications_sent"] == 1
    finally:
        db.close()


def test_anti_repetition_and_no_consecutive_jp_only(client):
    headers, uid_str = _auth(client, "antirep", "antirep@example.com")
    uid = UUID(uid_str)
    _setup_sub(client, headers, "antirep_001")

    client.put(
        "/api/v1/notifications/preferences",
        headers=headers,
        json={
            "push_enabled": True,
            "japanese_surprises_enabled": True,
            "japanese_only_enabled": True,
            "mixed_enabled": True,
            "language_mode": "auto",
            "english_weight": 0,
            "mixed_weight": 10,
            "japanese_only_weight": 90,
            "timezone": "UTC",
            "max_notifications_per_day": 4,
        },
    )

    db = TestingSessionLocal()
    try:
        # Record a japanese_only notification from 1 day ago
        db.add(
            NotificationDeliveryLog(
                user_id=uid,
                notification_type="companion",
                dedupe_key=f"{uid}:slot:2026-12-28:morning",
                local_date=date(2026, 12, 28),
                status="sent",
                message_id="morn-01",
                category="morning_greetings",
                language_mode="japanese_only",
                japanese_expression="きょうもいいひになりますように！",
                sent_at=datetime(2026, 12, 28, 9, 5, tzinfo=timezone.utc),
            )
        )
        db.commit()

        captured: list[dict] = []

        def fake_sender(_sub: PushSubscription, payload: dict) -> PushSendResult:
            captured.append(payload)
            return PushSendResult(ok=True, status_code=201)

        t_now = datetime(2026, 12, 29, 9, 10, tzinfo=timezone.utc)
        res = run_notification_dispatch_cycle(db, now_utc=t_now, sender=fake_sender, rng=random.Random(7))
        assert res["notifications_sent"] == 1
        assert captured[0]["message_id"] != "morn-01"

        last = db.query(NotificationDeliveryLog).filter_by(user_id=uid).order_by(NotificationDeliveryLog.sent_at.desc()).first()
        # Even with 90% JP-only weight, consecutive JP-only must be avoided!
        assert last.language_mode != "japanese_only"
    finally:
        db.close()


def test_previews_phrase_detail_save_and_completion_status_endpoints(client):
    headers, _ = _auth(client, "phrase_user", "phrase_user@example.com")

    meta = client.get("/api/v1/notifications/library/meta")
    assert meta.status_code == 200
    assert meta.json()["total_messages"] >= 150
    assert meta.json()["kana_only_verified"] is True

    previews = client.get("/api/v1/notifications/previews")
    assert previews.status_code == 200
    kinds = {p["kind"] for p in previews.json()}
    assert kinds == {"english", "japanese_only", "mixed", "vocabulary", "learning_reminder"}

    # Phrase detail
    detail = client.get("/api/v1/notifications/phrases/voc-01", headers=headers)
    assert detail.status_code == 200
    assert detail.json()["japanese"] == "はな"
    assert detail.json()["saved"] is False
    assert not contains_kanji(detail.json()["japanese"])

    # Save & unsave
    assert client.post("/api/v1/notifications/phrases/voc-01/save", headers=headers).json()["saved"] is True
    assert client.get("/api/v1/notifications/phrases/voc-01", headers=headers).json()["saved"] is True
    assert client.delete("/api/v1/notifications/phrases/voc-01/save", headers=headers).json()["saved"] is False

    # Unknown phrase -> 404
    assert client.get("/api/v1/notifications/phrases/does-not-exist", headers=headers).status_code == 404

    # Completion status reflects non-qualifying login (False)
    comp = client.get("/api/v1/notifications/completion-status", headers=headers)
    assert comp.status_code == 200
    assert comp.json()["meaningful_learning_completed"] is False
    assert comp.json()["study_reminders_stopped_today"] is False
