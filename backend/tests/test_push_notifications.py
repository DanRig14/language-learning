"""Comprehensive tests for Web Push subscriptions, VAPID config, security, preferences, scheduling, and delivery."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID

from sqlalchemy import select

from app.core.config import settings
from app.models.engagement import DailyActivityLog, UserLearningProfile
from app.models.kana import KanaCharacter, KanaSrsCard
from app.models.notifications import (
    NotificationDeliveryLog,
    NotificationPreference,
    PushSubscription,
)
from app.services.notification_scheduler import (
    is_in_quiet_hours,
    is_within_reminder_window,
    run_notification_dispatch_cycle,
)
from app.services.web_push import (
    PushSendResult,
    deliver_to_user_subscriptions,
    notification_rate_limiter,
    validate_push_endpoint,
)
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
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    return headers, me.json()["id"]


def _sub_payload(endpoint: str = "https://web.push.apple.com/QH1234567890abcdef") -> dict:
    return {
        "endpoint": endpoint,
        "keys": {
            "p256dh": "B" + "A" * 64,
            "auth": "C" * 22,
        },
        "device_label": "iPhone Safari (Home Screen App)",
        "user_agent": "Mozilla/5.0 iPhone Safari",
    }


def test_vapid_config_never_exposes_private_key(client, monkeypatch):
    monkeypatch.setattr(settings, "vapid_public_key", "PUBLIC_KEY_SAMPLE_123")
    monkeypatch.setattr(settings, "vapid_private_key", "SUPER_SECRET_PRIVATE_KEY")
    monkeypatch.setattr(settings, "vapid_contact_email", "mailto:test@example.com")

    res = client.get("/api/v1/notifications/config")
    assert res.status_code == 200
    body = res.json()
    assert body["configured"] is True
    assert body["public_key"] == "PUBLIC_KEY_SAMPLE_123"
    assert "SUPER_SECRET_PRIVATE_KEY" not in res.text
    assert "private" not in body


def test_endpoint_ssrf_validation():
    assert validate_push_endpoint("https://web.push.apple.com/QHabc123")[0] is True
    assert validate_push_endpoint("https://fcm.googleapis.com/fcm/send/xyz")[0] is True
    assert validate_push_endpoint("https://updates.push.services.mozilla.com/wpush/v2/abc")[0] is True
    assert validate_push_endpoint("https://wns2-bl2p.notify.windows.com/w/?token=1")[0] is True

    # Reject insecure / SSRF / credentialed / non-443 / arbitrary endpoints
    assert validate_push_endpoint("http://web.push.apple.com/abc")[0] is False
    assert validate_push_endpoint("https://127.0.0.1/push")[0] is False
    assert validate_push_endpoint("https://169.254.169.254/latest/meta-data")[0] is False
    assert validate_push_endpoint("https://localhost/push")[0] is False
    assert validate_push_endpoint("https://evil.example.com/hook")[0] is False
    assert validate_push_endpoint("https://user:pass@fcm.googleapis.com/send")[0] is False
    assert validate_push_endpoint("https://fcm.googleapis.com:8443/send")[0] is False


def test_subscription_lifecycle_auth_ownership_and_dedupe(client):
    notification_rate_limiter.reset()
    # Unauthenticated rejected
    assert client.get("/api/v1/notifications/preferences").status_code == 401
    assert client.post("/api/v1/notifications/subscriptions", json=_sub_payload()).status_code == 401

    headers_a, _ = _auth(client, "push_a", "push_a@example.com")
    headers_b, _ = _auth(client, "push_b", "push_b@example.com")

    # Reject untrusted endpoint
    bad = client.post(
        "/api/v1/notifications/subscriptions",
        headers=headers_a,
        json=_sub_payload("https://evil.example.com/collect"),
    )
    assert bad.status_code == 400

    # Register & verify secrets are masked in responses
    ep = "https://web.push.apple.com/QH_unique_device_123456"
    r1 = client.post("/api/v1/notifications/subscriptions", headers=headers_a, json=_sub_payload(ep))
    assert r1.status_code == 201
    sub_id = r1.json()["id"]
    assert "QH_unique_device_123456" not in r1.json()["endpoint_preview"]
    assert "p256dh" not in r1.json()
    assert "auth_secret" not in r1.json()

    # Duplicate registration updates cleanly without creating a second row
    r2 = client.post("/api/v1/notifications/subscriptions", headers=headers_a, json=_sub_payload(ep))
    assert r2.status_code == 201
    assert r2.json()["id"] == sub_id
    assert len(client.get("/api/v1/notifications/subscriptions", headers=headers_a).json()) == 1

    # User B cannot see or delete User A's subscription
    assert client.get("/api/v1/notifications/subscriptions", headers=headers_b).json() == []
    assert client.delete(f"/api/v1/notifications/subscriptions/{sub_id}", headers=headers_b).status_code == 404

    # Logout simulation: calling nothing on backend keeps preferences intact
    prefs = client.put(
        "/api/v1/notifications/preferences",
        headers=headers_a,
        json={
            "daily_reminder_time": "18:30",
            "timezone": "America/New_York",
            "quiet_hours_enabled": True,
            "quiet_hours_start": "22:00",
            "quiet_hours_end": "07:30",
            "max_notifications_per_day": 3,
            "new_lesson_reminder_enabled": True,
        },
    )
    assert prefs.status_code == 200
    assert prefs.json()["daily_reminder_time"] == "18:30"
    assert prefs.json()["timezone"] == "America/New_York"
    assert prefs.json()["max_notifications_per_day"] == 3

    # Invalid timezone rejected
    bad_tz = client.put(
        "/api/v1/notifications/preferences",
        headers=headers_a,
        json={"timezone": "Mars/Olympus_Mons"},
    )
    assert bad_tz.status_code == 422

    # Unsubscribe current device removes only that endpoint, keeps preferences
    unsub = client.post(
        "/api/v1/notifications/subscriptions/unsubscribe",
        headers=headers_a,
        json={"endpoint": ep},
    )
    assert unsub.status_code == 200
    assert unsub.json()["removed"] is True
    assert client.get("/api/v1/notifications/subscriptions", headers=headers_a).json() == []
    kept_prefs = client.get("/api/v1/notifications/preferences", headers=headers_a).json()
    assert kept_prefs["daily_reminder_time"] == "18:30"


def test_permanent_failure_removes_subscription_and_transient_increments():
    db = TestingSessionLocal()
    try:
        from app.models.user import User

        user = User(email="cleanup@example.com", username="cleanupuser", password_hash="x")
        db.add(user)
        db.flush()

        sub_gone = PushSubscription(
            user_id=user.id,
            endpoint="https://web.push.apple.com/gone_123456",
            p256dh_key="B" + "A" * 64,
            auth_secret="C" * 22,
            is_active=True,
        )
        sub_temp = PushSubscription(
            user_id=user.id,
            endpoint="https://fcm.googleapis.com/temp_123456",
            p256dh_key="B" + "A" * 64,
            auth_secret="C" * 22,
            is_active=True,
        )
        db.add_all([sub_gone, sub_temp])
        db.commit()

        def fake_sender(sub: PushSubscription, _payload: dict) -> PushSendResult:
            if "gone_" in sub.endpoint:
                return PushSendResult(ok=False, status_code=410, permanent=True, reason="Gone")
            return PushSendResult(ok=False, status_code=503, permanent=False, reason="Temp error")

        sent, failed, removed = deliver_to_user_subscriptions(
            db, [sub_gone, sub_temp], {"title": "Hi"}, sender=fake_sender
        )
        db.commit()

        assert sent == 0
        assert failed == 2
        assert removed == 1
        remaining = list(db.scalars(select(PushSubscription).where(PushSubscription.user_id == user.id)).all())
        assert len(remaining) == 1
        assert remaining[0].endpoint == sub_temp.endpoint
        assert remaining[0].failure_count == 1
        assert remaining[0].is_active is True
    finally:
        db.close()


def test_quiet_hours_and_reminder_window_helpers():
    # Overnight wrap 22:00 - 08:00
    assert is_in_quiet_hours(time(23, 0), time(22, 0), time(8, 0)) is True
    assert is_in_quiet_hours(time(3, 30), time(22, 0), time(8, 0)) is True
    assert is_in_quiet_hours(time(12, 0), time(22, 0), time(8, 0)) is False
    # Same-day window 01:00 - 07:00
    assert is_in_quiet_hours(time(2, 0), time(1, 0), time(7, 0)) is True
    assert is_in_quiet_hours(time(9, 0), time(1, 0), time(7, 0)) is False
    # Midnight wrap for reminder window
    assert is_within_reminder_window(time(0, 5), time(23, 55), 20) is True
    assert is_within_reminder_window(time(19, 10), time(19, 0), 20) is True
    assert is_within_reminder_window(time(20, 0), time(19, 0), 20) is False


def test_scheduler_timezone_dedupe_goal_streak_and_review_eligibility(client):
    notification_rate_limiter.reset()
    headers, uid_str = _auth(client, "sched_user", "sched_user@example.com")
    uid = UUID(uid_str)

    # Subscribe user & configure America/New_York at 19:00 local (00:00 UTC next day in winter EST)
    client.post(
        "/api/v1/notifications/subscriptions",
        headers=headers,
        json=_sub_payload("https://fcm.googleapis.com/fcm/send/sched_device_1"),
    )
    client.put(
        "/api/v1/notifications/preferences",
        headers=headers,
        json={
            "push_enabled": True,
            "daily_reminder_enabled": True,
            "daily_reminder_time": "19:00",
            "streak_reminder_enabled": True,
            "review_reminder_enabled": True,
            "goal_reminder_enabled": True,
            "weekly_summary_enabled": False,
            "quiet_hours_enabled": True,
            "quiet_hours_start": "22:00",
            "quiet_hours_end": "08:00",
            "timezone": "America/New_York",
            "max_notifications_per_day": 5,
        },
    )

    db = TestingSessionLocal()
    try:
        # 2026-12-29 19:05 EST == 2026-12-30 00:05 UTC
        now_utc = datetime(2026, 12, 30, 0, 5, tzinfo=timezone.utc)
        profile = db.get(UserLearningProfile, uid)
        profile.current_streak = 7
        profile.last_active_date = date(2026, 12, 28)  # yesterday EST -> streak active & at risk
        profile.daily_xp_goal = 20

        # Add 1 due kana card so review reminder is eligible
        kana = db.scalar(select(KanaCharacter).limit(1))
        if kana is None:
            kana = KanaCharacter(
                script="hiragana",
                character="あ",
                romaji="a",
                row_group="a",
                sort_order=1,
            )
            db.add(kana)
            db.flush()
        db.add(
            KanaSrsCard(
                user_id=uid,
                kana_id=kana.id,
                due_at=now_utc - timedelta(hours=1),
            )
        )
        db.commit()

        captured: list[dict] = []

        def fake_sender(_sub: PushSubscription, payload: dict) -> PushSendResult:
            captured.append(payload)
            return PushSendResult(ok=True, status_code=201)

        res1 = run_notification_dispatch_cycle(db, now_utc=now_utc, sender=fake_sender)
        assert res1["notifications_sent"] == 3  # streak + daily + review (no goal since 0 XP today)
        types_sent = {p["type"] for p in captured}
        assert types_sent == {"streak", "daily", "review"}
        assert any("7 day streak" in p["body"] for p in captured)
        assert any("1 Japanese item" in p["body"] for p in captured)

        # Running the exact same cycle again sends 0 duplicates (DB idempotency)
        captured.clear()
        res2 = run_notification_dispatch_cycle(db, now_utc=now_utc, sender=fake_sender)
        assert res2["notifications_sent"] == 0
        assert captured == []

        # Mark daily goal completed on the NEXT day -> daily & streak must NOT fire
        next_day_utc = datetime(2026, 12, 31, 0, 5, tzinfo=timezone.utc)  # Dec 30 19:05 EST
        db.add(
            DailyActivityLog(
                user_id=uid,
                activity_date=date(2026, 12, 30),
                xp_earned=25,
                meaningful_activity=True,
            )
        )
        pref = db.get(NotificationPreference, uid)
        pref.review_reminder_enabled = False
        db.commit()

        res3 = run_notification_dispatch_cycle(db, now_utc=next_day_utc, sender=fake_sender)
        assert res3["notifications_sent"] == 0
        assert captured == []
    finally:
        db.close()


def test_cron_dispatch_endpoint_requires_secret(client, monkeypatch):
    monkeypatch.setattr(settings, "push_cron_secret", "super-secret-cron-token")
    assert client.post("/api/v1/notifications/cron/dispatch").status_code == 401
    assert (
        client.post(
            "/api/v1/notifications/cron/dispatch",
            headers={"X-Cron-Secret": "wrong"},
        ).status_code
        == 401
    )
    ok = client.post(
        "/api/v1/notifications/cron/dispatch",
        headers={"X-Cron-Secret": "super-secret-cron-token"},
    )
    assert ok.status_code == 200
    assert "notifications_sent" in ok.json()


def test_test_notification_endpoint_without_vapid_returns_not_configured(client, monkeypatch):
    notification_rate_limiter.reset()
    monkeypatch.setattr(settings, "vapid_public_key", "")
    monkeypatch.setattr(settings, "vapid_private_key", "")
    headers, _ = _auth(client, "novapid", "novapid@example.com")
    res = client.post("/api/v1/notifications/test", headers=headers)
    assert res.status_code == 200
    assert res.json()["status"] == "not_configured"
