"""Web Push notification endpoints: VAPID config, subscriptions, preferences, test send, and cron dispatch."""

from __future__ import annotations

import hmac
from datetime import datetime, time, timezone
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.notifications import (
    NotificationDeliveryLog,
    NotificationPreference,
    PushSubscription,
)
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.notifications import (
    DispatchCycleResponse,
    NotificationPreferencesOut,
    NotificationPreferencesUpdate,
    PushConfigResponse,
    PushSubscriptionCreateRequest,
    PushSubscriptionOut,
    PushUnsubscribeRequest,
    TestNotificationResponse,
)
from app.services.engagement import get_or_create_profile
from app.services.notification_scheduler import (
    get_or_create_notification_prefs,
    run_notification_dispatch_cycle,
)
from app.services.web_push import (
    deliver_to_user_subscriptions,
    get_public_vapid_key,
    is_vapid_configured,
    mask_endpoint,
    notification_rate_limiter,
    validate_push_endpoint,
)

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _parse_hhmm(raw: str) -> time:
    hh, mm = raw.split(":")
    h_val, m_val = int(hh), int(mm)
    if not (0 <= h_val <= 23 and 0 <= m_val <= 59):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Time must be a valid HH:MM value (00:00–23:59).",
        )
    return time(h_val, m_val)


def _format_pref_out(
    pref: NotificationPreference,
    active_count: int,
) -> NotificationPreferencesOut:
    return NotificationPreferencesOut(
        push_enabled=pref.push_enabled,
        daily_reminder_enabled=pref.daily_reminder_enabled,
        daily_reminder_time=pref.daily_reminder_time.strftime("%H:%M"),
        streak_reminder_enabled=pref.streak_reminder_enabled,
        review_reminder_enabled=pref.review_reminder_enabled,
        goal_reminder_enabled=pref.goal_reminder_enabled,
        weekly_summary_enabled=pref.weekly_summary_enabled,
        weekly_summary_day=pref.weekly_summary_day,
        new_lesson_reminder_enabled=pref.new_lesson_reminder_enabled,
        quiet_hours_enabled=pref.quiet_hours_enabled,
        quiet_hours_start=pref.quiet_hours_start.strftime("%H:%M"),
        quiet_hours_end=pref.quiet_hours_end.strftime("%H:%M"),
        timezone=pref.timezone,
        max_notifications_per_day=pref.max_notifications_per_day,
        active_subscription_count=active_count,
    )


def _format_sub_out(sub: PushSubscription) -> PushSubscriptionOut:
    return PushSubscriptionOut(
        id=sub.id,
        endpoint_preview=mask_endpoint(sub.endpoint),
        device_label=sub.device_label or "Subscribed device",
        is_active=sub.is_active,
        failure_count=sub.failure_count,
        last_success_at=sub.last_success_at,
        last_failure_at=sub.last_failure_at,
        created_at=sub.created_at,
    )


@router.get("/config", response_model=PushConfigResponse)
def get_push_config() -> PushConfigResponse:
    """Safe public configuration endpoint returning only the public VAPID key (never the private key)."""
    configured = is_vapid_configured()
    return PushConfigResponse(
        configured=configured,
        public_key=get_public_vapid_key() if configured else None,
        scheduler_enabled=settings.push_scheduler_enabled,
    )


@router.get("/preferences", response_model=NotificationPreferencesOut)
def get_notification_preferences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationPreferencesOut:
    pref = get_or_create_notification_prefs(db, current_user.id)
    active_count = len(
        list(
            db.scalars(
                select(PushSubscription.id).where(
                    PushSubscription.user_id == current_user.id,
                    PushSubscription.is_active.is_(True),
                )
            ).all()
        )
    )
    db.commit()
    return _format_pref_out(pref, active_count)


@router.put("/preferences", response_model=NotificationPreferencesOut)
def update_notification_preferences(
    payload: NotificationPreferencesUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationPreferencesOut:
    pref = get_or_create_notification_prefs(db, current_user.id)
    profile = get_or_create_profile(db, current_user.id)

    if payload.timezone is not None:
        try:
            ZoneInfo(payload.timezone)
        except ZoneInfoNotFoundError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid IANA timezone identifier.",
            )
        pref.timezone = payload.timezone
        profile.timezone = payload.timezone

    if payload.push_enabled is not None:
        pref.push_enabled = payload.push_enabled
    if payload.daily_reminder_enabled is not None:
        pref.daily_reminder_enabled = payload.daily_reminder_enabled
        profile.reminder_enabled = bool(
            pref.push_enabled and payload.daily_reminder_enabled
        )
    if payload.daily_reminder_time is not None:
        parsed_time = _parse_hhmm(payload.daily_reminder_time)
        pref.daily_reminder_time = parsed_time
        profile.reminder_time = parsed_time
    if payload.streak_reminder_enabled is not None:
        pref.streak_reminder_enabled = payload.streak_reminder_enabled
    if payload.review_reminder_enabled is not None:
        pref.review_reminder_enabled = payload.review_reminder_enabled
    if payload.goal_reminder_enabled is not None:
        pref.goal_reminder_enabled = payload.goal_reminder_enabled
    if payload.weekly_summary_enabled is not None:
        pref.weekly_summary_enabled = payload.weekly_summary_enabled
    if payload.weekly_summary_day is not None:
        pref.weekly_summary_day = payload.weekly_summary_day
    if payload.new_lesson_reminder_enabled is not None:
        pref.new_lesson_reminder_enabled = payload.new_lesson_reminder_enabled
    if payload.quiet_hours_enabled is not None:
        pref.quiet_hours_enabled = payload.quiet_hours_enabled
    if payload.quiet_hours_start is not None:
        pref.quiet_hours_start = _parse_hhmm(payload.quiet_hours_start)
    if payload.quiet_hours_end is not None:
        pref.quiet_hours_end = _parse_hhmm(payload.quiet_hours_end)
    if payload.max_notifications_per_day is not None:
        pref.max_notifications_per_day = payload.max_notifications_per_day

    # Keep profile reminder_enabled aligned with master push toggle
    profile.reminder_enabled = bool(pref.push_enabled and pref.daily_reminder_enabled)

    active_count = len(
        list(
            db.scalars(
                select(PushSubscription.id).where(
                    PushSubscription.user_id == current_user.id,
                    PushSubscription.is_active.is_(True),
                )
            ).all()
        )
    )
    db.commit()
    db.refresh(pref)
    return _format_pref_out(pref, active_count)


@router.get("/subscriptions", response_model=list[PushSubscriptionOut])
def list_subscriptions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[PushSubscriptionOut]:
    subs = list(
        db.scalars(
            select(PushSubscription)
            .where(PushSubscription.user_id == current_user.id)
            .order_by(PushSubscription.created_at.desc())
        ).all()
    )
    return [_format_sub_out(s) for s in subs]


@router.post("/subscriptions", response_model=PushSubscriptionOut, status_code=status.HTTP_201_CREATED)
def register_subscription(
    payload: PushSubscriptionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PushSubscriptionOut:
    if not notification_rate_limiter.allow("subscribe", str(current_user.id), limit=10, window_seconds=300):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many subscription requests. Please wait a few minutes.",
        )

    valid, reason = validate_push_endpoint(payload.endpoint)
    if not valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=reason,
        )

    now = datetime.now(timezone.utc)
    endpoint = payload.endpoint.strip()
    existing = db.scalar(
        select(PushSubscription).where(PushSubscription.endpoint == endpoint)
    )

    if existing is not None:
        # Upsert cleanly (if the same physical device switched accounts, re-bind to authenticated owner)
        existing.user_id = current_user.id
        existing.p256dh_key = payload.keys.p256dh.strip()
        existing.auth_secret = payload.keys.auth.strip()
        existing.device_label = (payload.device_label or existing.device_label or "Subscribed device").strip()[:120]
        existing.user_agent = (payload.user_agent or existing.user_agent or "").strip()[:256]
        existing.is_active = True
        existing.failure_count = 0
        existing.last_failure_reason = None
        existing.updated_at = now
        sub = existing
    else:
        sub = PushSubscription(
            user_id=current_user.id,
            endpoint=endpoint,
            p256dh_key=payload.keys.p256dh.strip(),
            auth_secret=payload.keys.auth.strip(),
            device_label=(payload.device_label or "Subscribed device").strip()[:120],
            user_agent=(payload.user_agent or "").strip()[:256],
            is_active=True,
            failure_count=0,
        )
        db.add(sub)

    pref = get_or_create_notification_prefs(db, current_user.id)
    pref.push_enabled = True

    db.commit()
    db.refresh(sub)
    return _format_sub_out(sub)


@router.post("/subscriptions/unsubscribe", status_code=status.HTTP_200_OK)
def unsubscribe_current_device(
    payload: PushUnsubscribeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    """Remove only the matching device subscription owned by the authenticated user."""
    sub = db.scalar(
        select(PushSubscription).where(
            PushSubscription.endpoint == payload.endpoint.strip(),
            PushSubscription.user_id == current_user.id,
        )
    )
    if sub is None:
        return {"removed": False}
    db.delete(sub)
    db.commit()
    return {"removed": True}


@router.delete("/subscriptions/{subscription_id}", status_code=status.HTTP_200_OK)
def delete_subscription(
    subscription_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    """Delete a specific subscription strictly owned by the authenticated user."""
    sub = db.scalar(
        select(PushSubscription).where(
            PushSubscription.id == subscription_id,
            PushSubscription.user_id == current_user.id,
        )
    )
    if sub is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subscription not found.",
        )
    db.delete(sub)
    db.commit()
    return {"deleted": True}


@router.post("/test", response_model=TestNotificationResponse)
def send_test_notification(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TestNotificationResponse:
    """Explicitly send a real test notification to the caller's active devices (rate limited)."""
    if not notification_rate_limiter.allow("test", str(current_user.id), limit=5, window_seconds=600):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many test notifications sent. Please wait a few minutes.",
        )

    if not is_vapid_configured():
        return TestNotificationResponse(
            status="not_configured",
            sent_count=0,
            failed_count=0,
            removed_count=0,
            message="Server VAPID push keys are not configured yet.",
        )

    subs = list(
        db.scalars(
            select(PushSubscription).where(
                PushSubscription.user_id == current_user.id,
                PushSubscription.is_active.is_(True),
            )
        ).all()
    )
    if not subs:
        return TestNotificationResponse(
            status="no_subscriptions",
            sent_count=0,
            failed_count=0,
            removed_count=0,
            message="No active devices are subscribed yet. Enable notifications first.",
        )

    payload = {
        "title": "Tulumi Test Notification",
        "body": "Notifications are working! Grow your Japanese, one word at a time.",
        "tag": "tulumi-test",
        "url": "/achievements",
        "type": "test",
        "icon": "/icons/icon-192.png",
        "badge": "/icons/icon-192.png",
        "actions": [
            {"action": "home", "title": "Open Tulumi", "url": "/"},
            {"action": "path", "title": "Learning Path", "url": "/path"},
        ],
    }

    now = datetime.now(timezone.utc)
    sent_cnt, failed_cnt, removed_cnt = deliver_to_user_subscriptions(
        db, subs, payload, now_utc=now
    )
    db.add(
        NotificationDeliveryLog(
            user_id=current_user.id,
            notification_type="test",
            dedupe_key=f"{current_user.id}:test:{now.timestamp()}",
            local_date=now.date(),
            status="sent" if sent_cnt > 0 else "failed",
            subscriptions_sent=sent_cnt,
            subscriptions_failed=failed_cnt,
            sent_at=now,
        )
    )
    db.commit()

    if sent_cnt > 0 and failed_cnt == 0:
        return TestNotificationResponse(
            status="sent",
            sent_count=sent_cnt,
            failed_count=0,
            removed_count=removed_cnt,
            message=f"Sent to {sent_cnt} device{'s' if sent_cnt != 1 else ''}!",
        )
    if sent_cnt > 0:
        return TestNotificationResponse(
            status="partial",
            sent_count=sent_cnt,
            failed_count=failed_cnt,
            removed_count=removed_cnt,
            message=f"Delivered to {sent_cnt} device(s); {failed_cnt} failed.",
        )
    return TestNotificationResponse(
        status="failed",
        sent_count=0,
        failed_count=failed_cnt,
        removed_count=removed_cnt,
        message="Could not deliver test notification. Check server logs or re-enable notifications.",
    )


@router.post("/cron/dispatch", response_model=DispatchCycleResponse)
def trigger_notification_dispatch_cron(
    x_cron_secret: str | None = Header(default=None, alias="X-Cron-Secret"),
    db: Session = Depends(get_db),
) -> DispatchCycleResponse:
    """Protected endpoint for scheduled cron execution (Render Cron Job or external pinger)."""
    configured_secret = settings.push_cron_secret.strip()
    if not configured_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="PUSH_CRON_SECRET is not configured.",
        )
    if not x_cron_secret or not hmac.compare_digest(x_cron_secret.strip(), configured_secret):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid cron secret.",
        )

    summary = run_notification_dispatch_cycle(db)
    return DispatchCycleResponse(**summary)
