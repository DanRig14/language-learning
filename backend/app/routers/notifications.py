"""Web Push notification endpoints: VAPID config, subscriptions, preferences, previews, phrases, test send, and cron dispatch."""

from __future__ import annotations

import hmac
from datetime import datetime, time, timezone
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.data.notification_content import (
    ALL_CATEGORY_KEYS,
    NOTIFICATION_CATEGORIES,
    NOTIFICATION_LIBRARY,
    get_notification_message_by_id,
)
from app.models.notifications import (
    NotificationDeliveryLog,
    NotificationPreference,
    PushSubscription,
    SavedNotificationPhrase,
)
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.notifications import (
    DispatchCycleResponse,
    LearningCompletionStatusOut,
    NotificationCategoryMeta,
    NotificationLibraryMetaResponse,
    NotificationPhraseDetailOut,
    NotificationPreferencesOut,
    NotificationPreferencesUpdate,
    NotificationPreviewOut,
    PushConfigResponse,
    PushSubscriptionCreateRequest,
    PushSubscriptionOut,
    PushUnsubscribeRequest,
    TestNotificationResponse,
)
from app.services.engagement import get_or_create_profile
from app.services.notification_scheduler import (
    get_or_create_notification_prefs,
    has_completed_meaningful_learning_today,
    run_notification_dispatch_cycle,
    to_local_datetime,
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
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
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
        japanese_surprises_enabled=bool(pref.japanese_surprises_enabled),
        japanese_only_enabled=bool(pref.japanese_only_enabled),
        mixed_enabled=bool(pref.mixed_enabled),
        language_mode=pref.language_mode or "auto",  # type: ignore[arg-type]
        english_weight=int(pref.english_weight if pref.english_weight is not None else 40),
        mixed_weight=int(pref.mixed_weight if pref.mixed_weight is not None else 35),
        japanese_only_weight=int(
            pref.japanese_only_weight if pref.japanese_only_weight is not None else 25
        ),
        enabled_categories=list(pref.enabled_categories or ALL_CATEGORY_KEYS),
        hemisphere=pref.hemisphere or "north",  # type: ignore[arg-type]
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


@router.get("/library/meta", response_model=NotificationLibraryMetaResponse)
def get_library_meta() -> NotificationLibraryMetaResponse:
    """Return metadata for the kana-only notification content library."""
    return NotificationLibraryMetaResponse(
        total_messages=len(NOTIFICATION_LIBRARY),
        kana_only_verified=True,
        categories=[NotificationCategoryMeta(**c) for c in NOTIFICATION_CATEGORIES],
    )


@router.get("/previews", response_model=list[NotificationPreviewOut])
def get_notification_previews() -> list[NotificationPreviewOut]:
    """Return real curated previews from the notification library (never sends a real push)."""
    sample_specs = [
        ("english", "morn-13"),
        ("japanese_only", "morn-01"),
        ("mixed", "play-07"),
        ("vocabulary", "voc-01"),
        ("learning_reminder", "rem-01"),
    ]
    previews: list[NotificationPreviewOut] = []
    for kind, msg_id in sample_specs:
        msg = get_notification_message_by_id(msg_id)
        if msg is None:
            continue
        previews.append(
            NotificationPreviewOut(
                kind=kind,  # type: ignore[arg-type]
                id=msg.id,
                category=msg.category,
                title=msg.title,
                body=msg.body,
                language_mode=msg.language_mode,
                deep_link=msg.deep_link,
            )
        )
    return previews


@router.get("/phrases/{phrase_id}", response_model=NotificationPhraseDetailOut)
def get_notification_phrase_detail(
    phrase_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationPhraseDetailOut:
    """Return kana-only detail view for a Japanese phrase opened from a notification."""
    msg = get_notification_message_by_id(phrase_id)
    if msg is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Phrase not found.",
        )
    saved = (
        db.scalar(
            select(SavedNotificationPhrase.id).where(
                SavedNotificationPhrase.user_id == current_user.id,
                SavedNotificationPhrase.phrase_id == phrase_id,
            )
        )
        is not None
    )
    return NotificationPhraseDetailOut(
        id=msg.id,
        category=msg.category,
        title=msg.title,
        body=msg.body,
        language_mode=msg.language_mode,
        japanese=msg.japanese,
        hiragana_reading=msg.hiragana_reading,
        romaji=msg.romaji,
        english=msg.english,
        explanation=msg.explanation,
        jlpt_level=msg.jlpt_level,
        deep_link=msg.deep_link,
        audio_text=msg.audio_text or msg.japanese,
        saved=saved,
    )


@router.post("/phrases/{phrase_id}/save")
def save_notification_phrase(
    phrase_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    if get_notification_message_by_id(phrase_id) is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Phrase not found.",
        )
    existing = db.scalar(
        select(SavedNotificationPhrase).where(
            SavedNotificationPhrase.user_id == current_user.id,
            SavedNotificationPhrase.phrase_id == phrase_id,
        )
    )
    if existing is None:
        db.add(SavedNotificationPhrase(user_id=current_user.id, phrase_id=phrase_id))
        db.commit()
    return {"saved": True}


@router.delete("/phrases/{phrase_id}/save")
def unsave_notification_phrase(
    phrase_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    existing = db.scalar(
        select(SavedNotificationPhrase).where(
            SavedNotificationPhrase.user_id == current_user.id,
            SavedNotificationPhrase.phrase_id == phrase_id,
        )
    )
    if existing is not None:
        db.delete(existing)
        db.commit()
    return {"saved": False}


@router.get("/completion-status", response_model=LearningCompletionStatusOut)
def get_learning_completion_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LearningCompletionStatusOut:
    pref = get_or_create_notification_prefs(db, current_user.id)
    now = datetime.now(timezone.utc)
    local_dt = to_local_datetime(pref.timezone or "UTC", now)
    local_today = local_dt.date()
    completed = has_completed_meaningful_learning_today(
        db, current_user.id, local_today, pref.timezone or "UTC"
    )
    sent_today = int(
        db.scalar(
            select(func.count(NotificationDeliveryLog.id)).where(
                NotificationDeliveryLog.user_id == current_user.id,
                NotificationDeliveryLog.local_date == local_today,
                NotificationDeliveryLog.notification_type != "test",
                NotificationDeliveryLog.status == "sent",
            )
        )
        or 0
    )
    db.commit()
    return LearningCompletionStatusOut(
        local_date=local_today.isoformat(),
        timezone=pref.timezone or "UTC",
        meaningful_learning_completed=completed,
        study_reminders_stopped_today=completed,
        japanese_surprises_enabled=bool(pref.japanese_surprises_enabled),
        notifications_sent_today=sent_today,
        max_notifications_per_day=int(pref.max_notifications_per_day or 4),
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
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Invalid IANA timezone identifier.",
            )
        pref.timezone = payload.timezone
        profile.timezone = payload.timezone

    if payload.push_enabled is not None:
        pref.push_enabled = payload.push_enabled
    if payload.daily_reminder_enabled is not None:
        pref.daily_reminder_enabled = payload.daily_reminder_enabled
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
    if payload.japanese_surprises_enabled is not None:
        pref.japanese_surprises_enabled = payload.japanese_surprises_enabled
    if payload.japanese_only_enabled is not None:
        pref.japanese_only_enabled = payload.japanese_only_enabled
    if payload.mixed_enabled is not None:
        pref.mixed_enabled = payload.mixed_enabled
    if payload.language_mode is not None:
        pref.language_mode = payload.language_mode
    if payload.english_weight is not None:
        pref.english_weight = payload.english_weight
    if payload.mixed_weight is not None:
        pref.mixed_weight = payload.mixed_weight
    if payload.japanese_only_weight is not None:
        pref.japanese_only_weight = payload.japanese_only_weight
    if payload.enabled_categories is not None:
        valid_set = set(ALL_CATEGORY_KEYS)
        pref.enabled_categories = [c for c in payload.enabled_categories if c in valid_set]
    if payload.hemisphere is not None:
        pref.hemisphere = payload.hemisphere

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
        "body": "おはよう！ Notifications are working — grow your Japanese, one word at a time.",
        "tag": "tulumi-test",
        "url": "/phrases/morn-01",
        "type": "test",
        "icon": "/icons/icon-192.png",
        "badge": "/icons/icon-192.png",
        "actions": [
            {"action": "phrase", "title": "View Phrase", "url": "/phrases/morn-01"},
            {"action": "home", "title": "Dashboard", "url": "/"},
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
