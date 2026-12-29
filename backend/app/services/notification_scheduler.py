"""Intelligent timezone-aware, DST-safe, idempotent Web Push notification scheduler."""

from __future__ import annotations

import logging
from datetime import date, datetime, time, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.data.learning_path_seed import GUIDED_CHAPTERS
from app.models.engagement import (
    DailyActivityLog,
    LearningPathProgress,
    UserLearningProfile,
)
from app.models.kana import KanaSrsCard
from app.models.notifications import (
    NotificationDeliveryLog,
    NotificationPreference,
    PushSubscription,
)
from app.models.srs_mistakes import GrammarSrsCard
from app.models.vocab_kanji import KanjiSrsCard, VocabSrsCard
from app.services.engagement import estimate_minutes_remaining, get_or_create_profile
from app.services.web_push import (
    PushSenderFn,
    deliver_to_user_subscriptions,
    is_vapid_configured,
)

logger = logging.getLogger(__name__)

REMINDER_WINDOW_MINUTES = 20


def resolve_zoneinfo(tz_name: str | None) -> ZoneInfo:
    if not tz_name:
        return ZoneInfo("UTC")
    try:
        return ZoneInfo(tz_name.strip())
    except ZoneInfoNotFoundError:
        return ZoneInfo("UTC")


def to_local_datetime(tz_name: str, now_utc: datetime) -> datetime:
    if now_utc.tzinfo is None:
        now_utc = now_utc.replace(tzinfo=timezone.utc)
    return now_utc.astimezone(resolve_zoneinfo(tz_name))


def is_in_quiet_hours(local_time: time, start: time, end: time) -> bool:
    """Return True if local_time falls inside quiet hours, supporting overnight wrap (e.g. 22:00–08:00)."""
    if start == end:
        return False
    if start < end:
        return start <= local_time < end
    # Overnight wrap (e.g. 22:00 -> 08:00)
    return local_time >= start or local_time < end


def _minutes_since_midnight(t: time) -> int:
    return t.hour * 60 + t.minute


def is_within_reminder_window(
    local_time: time,
    target_time: time,
    window_minutes: int = REMINDER_WINDOW_MINUTES,
) -> bool:
    """True when local_time is within [target_time, target_time + window_minutes), handling midnight wrap."""
    cur = _minutes_since_midnight(local_time)
    tgt = _minutes_since_midnight(target_time)
    delta = (cur - tgt) % (24 * 60)
    return 0 <= delta < window_minutes


def get_or_create_notification_prefs(
    db: Session,
    user_id: Any,
) -> NotificationPreference:
    """Return user's NotificationPreference, initializing defaults from UserLearningProfile once."""
    pref = db.get(NotificationPreference, user_id)
    if pref is not None:
        return pref
    profile = get_or_create_profile(db, user_id)
    pref = NotificationPreference(
        user_id=user_id,
        push_enabled=False,
        daily_reminder_enabled=True,
        daily_reminder_time=profile.reminder_time or time(19, 0),
        streak_reminder_enabled=True,
        review_reminder_enabled=True,
        goal_reminder_enabled=True,
        weekly_summary_enabled=True,
        weekly_summary_day=6,
        new_lesson_reminder_enabled=False,
        quiet_hours_enabled=True,
        quiet_hours_start=time(22, 0),
        quiet_hours_end=time(8, 0),
        timezone=profile.timezone or "UTC",
        max_notifications_per_day=2,
    )
    db.add(pref)
    db.flush()
    return pref


def _due_review_count(db: Session, user_id: Any, now_utc: datetime) -> int:
    total = 0
    for model in (KanaSrsCard, VocabSrsCard, KanjiSrsCard, GrammarSrsCard):
        total += int(
            db.scalar(
                select(func.count(model.id)).where(
                    model.user_id == user_id,
                    model.due_at <= now_utc,
                )
            )
            or 0
        )
    return total


def _weekly_summary_stats(
    db: Session,
    user_id: Any,
    local_today_date: date,
) -> tuple[int, int]:
    start = local_today_date - timedelta(days=6)
    rows = list(
        db.scalars(
            select(DailyActivityLog).where(
                DailyActivityLog.user_id == user_id,
                DailyActivityLog.activity_date >= start,
                DailyActivityLog.activity_date <= local_today_date,
            )
        ).all()
    )
    study_days = sum(1 for r in rows if r.meaningful_activity)
    xp = sum(int(r.xp_earned or 0) for r in rows)
    return study_days, xp


def _has_next_unfinished_lesson(db: Session, user_id: Any) -> tuple[bool, str | None]:
    completed = set(
        db.scalars(
            select(LearningPathProgress.lesson_slug).where(
                LearningPathProgress.user_id == user_id
            )
        ).all()
    )
    for ch in GUIDED_CHAPTERS:
        for les in ch.get("lessons", []):
            if les["slug"] not in completed:
                return True, les["slug"]
    return False, None


def _build_payload(
    *,
    title: str,
    body: str,
    tag: str,
    url: str,
    notification_type: str,
    actions: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    return {
        "title": title,
        "body": body,
        "tag": tag,
        "url": url,
        "type": notification_type,
        "icon": "/icons/icon-192.png",
        "badge": "/icons/icon-192.png",
        "actions": actions
        or [
            {"action": "open", "title": "Study Now", "url": url},
            {"action": "home", "title": "Dashboard", "url": "/"},
        ],
    }


def _evaluate_candidate_notifications(
    db: Session,
    pref: NotificationPreference,
    profile: UserLearningProfile,
    local_dt: datetime,
    now_utc: datetime,
) -> list[tuple[str, str, dict[str, Any]]]:
    """Return ordered (notification_type, dedupe_key, payload) candidates eligible right now."""
    today = local_dt.date()
    today_iso = today.isoformat()
    iso_year, iso_week, _ = today.isocalendar()
    local_t = local_dt.time()

    if pref.quiet_hours_enabled and is_in_quiet_hours(
        local_t, pref.quiet_hours_start, pref.quiet_hours_end
    ):
        return []

    if not is_within_reminder_window(local_t, pref.daily_reminder_time):
        return []

    today_log = db.scalar(
        select(DailyActivityLog).where(
            DailyActivityLog.user_id == pref.user_id,
            DailyActivityLog.activity_date == today,
        )
    )
    studied_today = bool(today_log and today_log.meaningful_activity)
    today_xp = int(today_log.xp_earned or 0) if today_log else 0
    goal_met = today_xp >= int(profile.daily_xp_goal or 20)
    lessons_today = int(today_log.lessons_completed or 0) if today_log else 0

    candidates: list[tuple[str, str, dict[str, Any]]] = []

    # 1. Weekly Summary (only on chosen weekday, real 7-day data, skips if 0 activity)
    if pref.weekly_summary_enabled and local_dt.weekday() == int(pref.weekly_summary_day):
        study_days, weekly_xp = _weekly_summary_stats(db, pref.user_id, today)
        if study_days > 0 or weekly_xp > 0:
            candidates.append(
                (
                    "weekly",
                    f"{pref.user_id}:weekly:{iso_year}-W{iso_week:02d}",
                    _build_payload(
                        title="Your Tulumi Week in Review",
                        body=(
                            f"You studied {study_days} day{'s' if study_days != 1 else ''} "
                            f"this week and earned {weekly_xp} XP. Great progress!"
                        ),
                        tag="tulumi-weekly",
                        url="/achievements",
                        notification_type="weekly",
                        actions=[
                            {"action": "stats", "title": "View Progress", "url": "/achievements"},
                            {"action": "home", "title": "Dashboard", "url": "/"},
                        ],
                    ),
                )
            )

    # 2. Streak Reminder (only when active streak > 0 and learner has not studied today)
    if (
        pref.streak_reminder_enabled
        and int(profile.current_streak or 0) > 0
        and not studied_today
    ):
        streak = int(profile.current_streak)
        # Ensure streak wasn't already broken (last_active_date must be yesterday)
        if profile.last_active_date == today - timedelta(days=1):
            candidates.append(
                (
                    "streak",
                    f"{pref.user_id}:streak:{today_iso}",
                    _build_payload(
                        title="Keep Your Momentum Growing",
                        body=(
                            f"Your {streak} day streak is waiting. "
                            "Complete a quick lesson to keep growing!"
                        ),
                        tag="tulumi-streak",
                        url="/path",
                        notification_type="streak",
                        actions=[
                            {"action": "path", "title": "Learning Path", "url": "/path"},
                            {"action": "review", "title": "Review Studio", "url": "/review"},
                        ],
                    ),
                )
            )

    # 3. Learning Goal Reminder (only when started today but daily XP goal is still incomplete)
    if pref.goal_reminder_enabled and studied_today and not goal_met:
        remaining_mins = estimate_minutes_remaining(today_xp, int(profile.daily_xp_goal or 20))
        candidates.append(
            (
                "goal",
                f"{pref.user_id}:goal:{today_iso}",
                _build_payload(
                    title="Almost at Today's Goal",
                    body=(
                        f"You're close to today's learning goal! "
                        f"Just {remaining_mins} more minute{'s' if remaining_mins != 1 else ''}."
                    ),
                    tag="tulumi-goal",
                    url="/",
                    notification_type="goal",
                    actions=[
                        {"action": "home", "title": "Dashboard", "url": "/"},
                        {"action": "review", "title": "Quick Review", "url": "/review"},
                    ],
                ),
            )
        )

    # 4. Daily Japanese Reminder (skip if daily goal is already complete)
    if pref.daily_reminder_enabled and not goal_met:
        candidates.append(
            (
                "daily",
                f"{pref.user_id}:daily:{today_iso}",
                _build_payload(
                    title="Time for Japanese with Tulumi",
                    body="Your Japanese journey is waiting! Spend 10 minutes growing your skills today.",
                    tag="tulumi-daily",
                    url="/",
                    notification_type="daily",
                    actions=[
                        {"action": "path", "title": "Learning Path", "url": "/path"},
                        {"action": "reading", "title": "Reading", "url": "/reading"},
                    ],
                ),
            )
        )

    # 5. Review Reminder (only when actual SRS items are due)
    if pref.review_reminder_enabled:
        due_count = _due_review_count(db, pref.user_id, now_utc)
        if due_count > 0:
            candidates.append(
                (
                    "review",
                    f"{pref.user_id}:review:{today_iso}",
                    _build_payload(
                        title="Reviews Ready in Tulumi",
                        body=(
                            f"You have {due_count} Japanese item{'s' if due_count != 1 else ''} "
                            "ready for review. Let's strengthen your memory."
                        ),
                        tag="tulumi-review",
                        url="/review",
                        notification_type="review",
                        actions=[
                            {"action": "review", "title": "Review Studio", "url": "/review"},
                            {"action": "home", "title": "Dashboard", "url": "/"},
                        ],
                    ),
                )
            )

    # 6. Optional New Lesson Reminder
    if pref.new_lesson_reminder_enabled and lessons_today == 0:
        has_next, next_slug = _has_next_unfinished_lesson(db, pref.user_id)
        if has_next:
            candidates.append(
                (
                    "new_lesson",
                    f"{pref.user_id}:new_lesson:{today_iso}",
                    _build_payload(
                        title="Next Lesson Ready",
                        body="Your next Japanese lesson is ready. Continue your learning journey!",
                        tag="tulumi-lesson",
                        url=f"/path/lesson/{next_slug}" if next_slug else "/path",
                        notification_type="new_lesson",
                        actions=[
                            {"action": "lesson", "title": "Open Lesson", "url": f"/path/lesson/{next_slug}" if next_slug else "/path"},
                            {"action": "path", "title": "Learning Path", "url": "/path"},
                        ],
                    ),
                )
            )

    return candidates


def run_notification_dispatch_cycle(
    db: Session,
    *,
    now_utc: datetime | None = None,
    sender: PushSenderFn | None = None,
) -> dict[str, Any]:
    """Run one safe, DB-idempotent scheduling pass across all opted-in users."""
    now = now_utc or datetime.now(timezone.utc)
    configured = is_vapid_configured() if sender is None else True

    if not configured:
        return {
            "users_evaluated": 0,
            "notifications_sent": 0,
            "notifications_skipped": 0,
            "subscriptions_removed": 0,
            "vapid_configured": False,
        }

    prefs = list(
        db.scalars(
            select(NotificationPreference).where(
                NotificationPreference.push_enabled.is_(True)
            )
        ).all()
    )

    users_evaluated = 0
    notifications_sent = 0
    notifications_skipped = 0
    subscriptions_removed = 0

    for pref in prefs:
        users_evaluated += 1
        subs = list(
            db.scalars(
                select(PushSubscription).where(
                    PushSubscription.user_id == pref.user_id,
                    PushSubscription.is_active.is_(True),
                )
            ).all()
        )
        if not subs:
            notifications_skipped += 1
            continue

        profile = get_or_create_profile(db, pref.user_id)
        local_dt = to_local_datetime(pref.timezone or profile.timezone, now)
        local_today_date = local_dt.date()

        sent_today = int(
            db.scalar(
                select(func.count(NotificationDeliveryLog.id)).where(
                    NotificationDeliveryLog.user_id == pref.user_id,
                    NotificationDeliveryLog.local_date == local_today_date,
                    NotificationDeliveryLog.notification_type != "test",
                    NotificationDeliveryLog.status == "sent",
                )
            )
            or 0
        )
        remaining_quota = max(0, int(pref.max_notifications_per_day or 2) - sent_today)
        if remaining_quota <= 0:
            notifications_skipped += 1
            continue

        candidates = _evaluate_candidate_notifications(db, pref, profile, local_dt, now)
        if not candidates:
            notifications_skipped += 1
            continue

        for n_type, dedupe_key, payload in candidates:
            if remaining_quota <= 0:
                break

            existing = db.scalar(
                select(NotificationDeliveryLog.id).where(
                    NotificationDeliveryLog.dedupe_key == dedupe_key
                )
            )
            if existing is not None:
                continue

            # Reserve dedupe slot atomically first to prevent duplicate sends across workers.
            log_row = NotificationDeliveryLog(
                user_id=pref.user_id,
                notification_type=n_type,
                dedupe_key=dedupe_key,
                local_date=local_today_date,
                status="pending",
                subscriptions_sent=0,
                subscriptions_failed=0,
                sent_at=now,
            )
            try:
                with db.begin_nested():
                    db.add(log_row)
                    db.flush()
            except IntegrityError:
                continue

            active_subs = [s for s in subs if s.is_active]
            if not active_subs:
                log_row.status = "skipped"
                continue

            sent_cnt, failed_cnt, removed_cnt = deliver_to_user_subscriptions(
                db, active_subs, payload, sender=sender, now_utc=now
            )
            subscriptions_removed += removed_cnt
            log_row.subscriptions_sent = sent_cnt
            log_row.subscriptions_failed = failed_cnt
            log_row.status = "sent" if sent_cnt > 0 else "failed"
            if sent_cnt > 0:
                notifications_sent += 1
                remaining_quota -= 1

    db.commit()
    return {
        "users_evaluated": users_evaluated,
        "notifications_sent": notifications_sent,
        "notifications_skipped": notifications_skipped,
        "subscriptions_removed": subscriptions_removed,
        "vapid_configured": configured,
    }
