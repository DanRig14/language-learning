"""Smart Daily Notification scheduler: timezone/DST-safe, 4 daily slots, kana-only
companionship + separate study reminders, learning-completion stopping, and 30-day anti-repetition.
"""

from __future__ import annotations

import logging
import random
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import desc, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.data.learning_path_seed import GUIDED_CHAPTERS
from app.data.notification_content import (
    ALL_CATEGORY_KEYS,
    COMPANION_CATEGORY_KEYS,
    NOTIFICATION_LIBRARY,
    NotificationMessage,
    current_season_for_date,
    validate_kana_only_text,
)
from app.models.arcade import ArcadeSession
from app.models.engagement import (
    DailyActivityLog,
    LearningPathProgress,
    UserLearningProfile,
    XpEvent,
)
from app.models.kana import KanaCharacter, KanaReviewLog, KanaSrsCard
from app.models.listening import ListeningAttemptLog, ListeningLessonProgress
from app.models.notifications import (
    NotificationDeliveryLog,
    NotificationPreference,
    PushSubscription,
)
from app.models.reading import ReadingProgress, ReadingQuizAttempt
from app.models.srs_mistakes import GrammarReviewLog, GrammarSrsCard
from app.models.vocab_kanji import (
    KanjiReviewLog,
    KanjiSrsCard,
    VocabReviewLog,
    VocabSrsCard,
)
from app.services.engagement import get_or_create_profile, sync_streak_for_today
from app.services.web_push import (
    PushSenderFn,
    deliver_to_user_subscriptions,
    is_vapid_configured,
)

logger = logging.getLogger(__name__)

MIN_SPACING_HOURS = 3
ANTI_REPEAT_DAYS = 30
REMINDER_WINDOW_MINUTES = 20

# Strict daily opportunity window: never before 09:00, never after 20:00.
EARLIEST_LOCAL_TIME = time(9, 0)
LATEST_LOCAL_TIME = time(20, 0)


@dataclass(frozen=True)
class DailySlot:
    key: str
    start: time
    end: time
    preferred_categories: tuple[str, ...]
    time_of_day: str
    prefers_study_reminder: bool = False


DAILY_SLOTS: tuple[DailySlot, ...] = (
    DailySlot(
        key="morning",
        start=time(9, 0),
        end=time(10, 15),
        preferred_categories=("morning_greetings", "encouragement"),
        time_of_day="morning",
    ),
    DailySlot(
        key="afternoon",
        start=time(13, 0),
        end=time(14, 15),
        preferred_categories=(
            "casual_greetings",
            "playful",
            "everyday_expressions",
            "daily_vocabulary",
            "fun_questions",
        ),
        time_of_day="afternoon",
    ),
    DailySlot(
        key="evening",
        start=time(17, 30),
        end=time(18, 45),
        preferred_categories=(
            "evening_night",
            "encouragement",
            "culture_seasonal",
            "everyday_expressions",
        ),
        time_of_day="evening",
    ),
    DailySlot(
        key="final",
        start=time(19, 15),
        end=time(20, 0),
        preferred_categories=("learning_reminders", "evening_night"),
        time_of_day="evening",
        prefers_study_reminder=True,
    ),
)

_SLOTS_BY_FREQUENCY: dict[int, tuple[str, ...]] = {
    1: ("final",),
    2: ("morning", "final"),
    3: ("morning", "afternoon", "final"),
    4: ("morning", "afternoon", "evening", "final"),
    5: ("morning", "afternoon", "evening", "final"),
}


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


def _local_day_utc_bounds(tz_name: str, target_date: date) -> tuple[datetime, datetime]:
    tz = resolve_zoneinfo(tz_name)
    start_local = datetime.combine(target_date, time.min, tzinfo=tz)
    end_local = start_local + timedelta(days=1)
    return start_local.astimezone(timezone.utc), end_local.astimezone(timezone.utc)


def is_in_quiet_hours(local_time: time, start: time, end: time) -> bool:
    """Return True if local_time falls inside quiet hours, supporting overnight wrap (e.g. 20:00–09:00)."""
    if start == end:
        return False
    if start < end:
        return start <= local_time < end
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


def active_slot_for_local_time(local_time: time, frequency: int) -> DailySlot | None:
    """Return the active daily slot if local_time falls inside one allowed for the user's frequency."""
    # Strict guard: never before 9:00 AM or at/after 8:00 PM.
    if local_time < EARLIEST_LOCAL_TIME or local_time >= LATEST_LOCAL_TIME:
        return None
    allowed_keys = set(_SLOTS_BY_FREQUENCY.get(max(1, min(5, int(frequency or 4))), _SLOTS_BY_FREQUENCY[4]))
    for slot in DAILY_SLOTS:
        if slot.key in allowed_keys and slot.start <= local_time < slot.end:
            return slot
    return None


def get_or_create_notification_prefs(
    db: Session,
    user_id: Any,
) -> NotificationPreference:
    """Return user's NotificationPreference, initializing defaults safely from UserLearningProfile once."""
    pref = db.get(NotificationPreference, user_id)
    if pref is not None:
        return pref
    profile = get_or_create_profile(db, user_id)
    pref = NotificationPreference(
        user_id=user_id,
        push_enabled=False,
        daily_reminder_enabled=True,
        daily_reminder_time=profile.reminder_time or time(19, 15),
        streak_reminder_enabled=True,
        review_reminder_enabled=True,
        goal_reminder_enabled=True,
        weekly_summary_enabled=True,
        weekly_summary_day=6,
        new_lesson_reminder_enabled=False,
        quiet_hours_enabled=True,
        quiet_hours_start=time(20, 0),
        quiet_hours_end=time(9, 0),
        timezone=profile.timezone or "UTC",
        max_notifications_per_day=4,
        japanese_surprises_enabled=True,
        japanese_only_enabled=True,
        mixed_enabled=True,
        language_mode="auto",
        english_weight=40,
        mixed_weight=35,
        japanese_only_weight=25,
        enabled_categories=list(ALL_CATEGORY_KEYS),
        hemisphere="north",
    )
    db.add(pref)
    db.flush()
    return pref


def has_completed_meaningful_learning_today(
    db: Session,
    user_id: Any,
    local_date: date,
    tz_name: str,
) -> bool:
    """Authoritative backend check for qualifying learning activity on the user's local date.

    Ignores logins, dashboard views, settings visits, and unopened lessons.
    """
    log = db.scalar(
        select(DailyActivityLog).where(
            DailyActivityLog.user_id == user_id,
            DailyActivityLog.activity_date == local_date,
        )
    )
    if log is not None and bool(log.meaningful_activity):
        return True

    start_utc, end_utc = _local_day_utc_bounds(tz_name, local_date)

    checks = [
        (LearningPathProgress, LearningPathProgress.completed_at),
        (KanaReviewLog, KanaReviewLog.reviewed_at),
        (VocabReviewLog, VocabReviewLog.reviewed_at),
        (KanjiReviewLog, KanjiReviewLog.reviewed_at),
        (GrammarReviewLog, GrammarReviewLog.reviewed_at),
        (ArcadeSession, ArcadeSession.created_at),
        (ListeningAttemptLog, ListeningAttemptLog.created_at),
        (ListeningLessonProgress, ListeningLessonProgress.completed_at),
        (ReadingQuizAttempt, ReadingQuizAttempt.attempted_at),
        (ReadingProgress, ReadingProgress.completed_at),
    ]
    for model, ts_col in checks:
        found = db.scalar(
            select(model.id)
            .where(
                model.user_id == user_id,
                ts_col >= start_utc,
                ts_col < end_utc,
            )
            .limit(1)
        )
        if found is not None:
            return True

    # Any real XP event (excluding passive/system entries) also qualifies.
    xp_found = db.scalar(
        select(XpEvent.id)
        .where(
            XpEvent.user_id == user_id,
            XpEvent.created_at >= start_utc,
            XpEvent.created_at < end_utc,
            XpEvent.xp_amount > 0,
        )
        .limit(1)
    )
    return xp_found is not None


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


def _hiragana_learned_count(db: Session, user_id: Any) -> int:
    return int(
        db.scalar(
            select(func.count(KanaSrsCard.id))
            .join(KanaCharacter, KanaCharacter.id == KanaSrsCard.kana_id)
            .where(
                KanaSrsCard.user_id == user_id,
                KanaCharacter.script == "hiragana",
                KanaSrsCard.repetitions > 0,
            )
        )
        or 0
    )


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


def _next_unfinished_lesson_slug(db: Session, user_id: Any) -> str | None:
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
                return les["slug"]
    return None


def _build_push_payload(
    *,
    title: str,
    body: str,
    tag: str,
    url: str,
    notification_type: str,
    message_id: str | None = None,
    actions: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    validate_kana_only_text(title, "payload.title")
    validate_kana_only_text(body, "payload.body")
    return {
        "title": title,
        "body": body,
        "tag": tag,
        "url": url,
        "type": notification_type,
        "message_id": message_id,
        "icon": "/icons/icon-192.png",
        "badge": "/icons/icon-192.png",
        "actions": actions
        or [
            {"action": "open", "title": "Open Tulumi", "url": url},
            {"action": "home", "title": "Dashboard", "url": "/"},
        ],
    }


def _choose_language_mode(
    pref: NotificationPreference,
    available_modes: set[str],
    last_language_mode: str | None,
    rng: random.Random,
) -> str | None:
    """Select an eligible language mode honoring weights (default 40/35/25) and no consecutive JP-only."""
    allowed = set(available_modes)
    if not pref.japanese_only_enabled:
        allowed.discard("japanese_only")
    if not pref.mixed_enabled:
        allowed.discard("mixed")

    if pref.language_mode in ("english", "japanese_only", "mixed"):
        if pref.language_mode in allowed:
            if pref.language_mode == "japanese_only" and last_language_mode == "japanese_only":
                fallback = [m for m in ("mixed", "english") if m in allowed]
                return fallback[0] if fallback else None
            return pref.language_mode
        # Soft fallback if forced mode has no eligible unseen content
        return next(iter(sorted(allowed)), None)

    # Avoid consecutive Japanese-only surprises when alternatives exist
    if last_language_mode == "japanese_only" and len(allowed) > 1:
        allowed.discard("japanese_only")

    if not allowed:
        return None

    weights_map = {
        "english": max(0, int(pref.english_weight)),
        "mixed": max(0, int(pref.mixed_weight)),
        "japanese_only": max(0, int(pref.japanese_only_weight)),
    }
    pool = [(m, weights_map.get(m, 1)) for m in sorted(allowed)]
    total = sum(w for _, w in pool)
    if total <= 0:
        return rng.choice([m for m, _ in pool])
    roll = rng.uniform(0, total)
    upto = 0.0
    for mode, w in pool:
        upto += w
        if roll <= upto:
            return mode
    return pool[-1][0]


def _select_companion_message(
    *,
    pref: NotificationPreference,
    slot: DailySlot,
    local_dt: datetime,
    recent_logs: list[NotificationDeliveryLog],
    today_category_counts: dict[str, int],
    rng: random.Random,
) -> NotificationMessage | None:
    """Pick an unrepeated kana-only Japanese companionship notification for this slot."""
    if not pref.japanese_surprises_enabled:
        return None

    enabled_cats = set(pref.enabled_categories or ALL_CATEGORY_KEYS) & COMPANION_CATEGORY_KEYS
    if not enabled_cats:
        return None

    today = local_dt.date()
    yesterday = today - timedelta(days=1)
    season = current_season_for_date(today.month, pref.hemisphere or "north")

    used_ids_30d = {r.message_id for r in recent_logs if r.message_id}
    used_jp_30d = {r.japanese_expression for r in recent_logs if r.japanese_expression}
    yesterday_pairs = {
        (r.title, r.body)
        for r in recent_logs
        if r.local_date == yesterday and r.title and r.body
    }
    last_mode = recent_logs[0].language_mode if recent_logs else None

    eligible: list[NotificationMessage] = []
    for msg in NOTIFICATION_LIBRARY:
        if not msg.active or msg.is_study_reminder:
            continue
        if msg.category not in enabled_cats:
            continue
        if today_category_counts.get(msg.category, 0) >= 2:
            continue
        if msg.season is not None and msg.season != season:
            continue
        if msg.time_of_day not in ("any", slot.time_of_day):
            continue
        if msg.id in used_ids_30d:
            continue
        if msg.japanese and msg.japanese in used_jp_30d:
            continue
        if (msg.title, msg.body) in yesterday_pairs:
            continue
        if msg.language_mode == "japanese_only" and not pref.japanese_only_enabled:
            continue
        if msg.language_mode == "mixed" and not pref.mixed_enabled:
            continue
        eligible.append(msg)

    if not eligible:
        return None

    # Prefer categories natural for this time slot
    preferred = [m for m in eligible if m.category in slot.preferred_categories]
    pool = preferred if preferred else eligible

    chosen_mode = _choose_language_mode(
        pref,
        {m.language_mode for m in pool},
        last_mode,
        rng,
    )
    if chosen_mode is not None:
        mode_pool = [m for m in pool if m.language_mode == chosen_mode]
        if mode_pool:
            pool = mode_pool

    return rng.choice(pool)


def get_authoritative_current_streak(
    db: Session,
    profile: UserLearningProfile | None,
    local_today_date: date,
) -> int | None:
    """Reconcile and return the user's authoritative consecutive-day streak from Tulumi's engagement engine.

    Never introduces a separate streak formula and never returns total/cumulative days.
    Returns None if streak data cannot be retrieved cleanly (so callers omit it instead of inventing a number).
    """
    if profile is None:
        return None
    try:
        sync_streak_for_today(db, profile, local_today_date)
        raw = profile.current_streak
        if raw is None:
            return None
        return max(0, int(raw))
    except Exception:
        logger.warning("Could not reconcile authoritative streak for user_id=%s", getattr(profile, "user_id", None))
        return None


def format_morning_body_with_streak(
    base_body: str,
    language_mode: str,
    streak: int | None,
    local_today_date: date,
) -> str:
    """Naturally attach the user's real consecutive-day streak to a morning notification.

    - streak > 0: appends natural, kana-only (no kanji) or English streak phrasing without claiming today is done.
    - streak == 0: preserves encouraging base_body without claiming an active streak.
    - streak is None: omits streak cleanly.
    """
    if streak is None or streak <= 0:
        return base_body

    variant = local_today_date.toordinal() % 4

    if language_mode == "japanese_only":
        if streak == 1:
            line = "れんぞく1にちめ！きょうもたのしくいこう！"
        else:
            jp_variants = (
                f"れんぞく{streak}にちめ！きょうもいいひになりますように。",
                f"{streak}にちれんぞく！そのちょうしだよ。",
                f"いま{streak}にちれんぞく！きょうもすこしずつ。",
                f"{streak}にちつづいてるよ！きょうもよろしくね。",
            )
            line = jp_variants[variant]
        validate_kana_only_text(line, "morning_streak.japanese_only")
        return line

    if language_mode == "mixed":
        if streak == 1:
            suffix = "れんぞく1にちめ！ (1-day streak)"
        else:
            mix_variants = (
                f"れんぞく{streak}にちめ！ ({streak}-day streak)",
                f"{streak}にちれんぞく！ ({streak} days in a row)",
                f"{streak}にちつづいてるよ！ ({streak}-day streak)",
                f"いま{streak}にちれんぞく！ ({streak}-day streak)",
            )
            suffix = mix_variants[variant]
        validate_kana_only_text(suffix, "morning_streak.mixed")
        return f"{base_body} · {suffix}"

    # English
    if streak == 1:
        return f"{base_body} You're on a 1-day streak!"
    en_variants = (
        f"{base_body} You're on a {streak}-day streak!",
        f"{base_body} {streak} consecutive days and growing!",
        f"{base_body} Your {streak}-day streak is going strong.",
        f"{base_body} Keep your {streak}-day streak blooming!",
    )
    return en_variants[variant]


def _append_streak_to_reminder(
    body: str,
    streak: int | None,
    language_mode: str,
    local_today_date: date,
) -> str:
    """Optionally weave real consecutive-day streak into learning reminders with varied phrasing."""
    if streak is None or streak <= 0:
        return body
    variant = local_today_date.toordinal() % 3
    if variant == 0:
        return body  # Vary reminders so not every single reminder repeats the streak
    if language_mode == "mixed":
        suffix = (
            f"れんぞく{streak}にちめ！"
            if streak == 1
            else f"{streak}にちれんぞく！"
        )
        validate_kana_only_text(suffix, "reminder_streak.mixed")
        return f"{body} {suffix} ({streak}-day streak)"
    if streak == 1:
        return f"{body} Keep your 1-day streak going!"
    return (
        f"{body} Your {streak}-day streak is ready to keep growing."
        if variant == 1
        else f"{body} That's {streak} consecutive days so far!"
    )


def _build_personalized_study_reminder(
    db: Session,
    pref: NotificationPreference,
    profile: UserLearningProfile,
    local_dt: datetime,
    now_utc: datetime,
    recent_logs: list[NotificationDeliveryLog],
    rng: random.Random,
    streak: int | None = None,
) -> tuple[str, str, dict[str, Any]] | None:
    """Build one encouraging, accurate study reminder using real Tulumi data (no guilt)."""
    enabled_cats = set(pref.enabled_categories or ALL_CATEGORY_KEYS)
    if not pref.daily_reminder_enabled or "learning_reminders" not in enabled_cats:
        return None

    due_count = _due_review_count(db, pref.user_id, now_utc)
    if pref.review_reminder_enabled and due_count > 0:
        body = (
            f"You have {due_count} Japanese item{'s' if due_count != 1 else ''} ready for review!"
            if due_count <= 5
            else "You have a few Japanese words ready for review! Let's strengthen your memory."
        )
        body = _append_streak_to_reminder(body, streak, "english", local_dt.date())
        return (
            "review",
            f"pers-review-{local_dt.date().isoformat()}",
            _build_push_payload(
                title="Reviews ready in Tulumi",
                body=body,
                tag="tulumi-review",
                url="/review",
                notification_type="review",
                actions=[
                    {"action": "review", "title": "Review Studio", "url": "/review"},
                    {"action": "home", "title": "Dashboard", "url": "/"},
                ],
            ),
        )

    if (
        pref.streak_reminder_enabled
        and streak is not None
        and streak > 0
        and profile.last_active_date == local_dt.date() - timedelta(days=1)
    ):
        return (
            "streak",
            f"pers-streak-{local_dt.date().isoformat()}",
            _build_push_payload(
                title="Your learning garden",
                body=(
                    f"Your learning garden has been growing for {streak} consecutive "
                    f"day{'s' if streak != 1 else ''}! A quick lesson keeps it going."
                ),
                tag="tulumi-streak",
                url="/path",
                notification_type="streak",
                actions=[
                    {"action": "path", "title": "Learning Path", "url": "/path"},
                    {"action": "home", "title": "Dashboard", "url": "/"},
                ],
            ),
        )

    hira_learned = _hiragana_learned_count(db, pref.user_id)
    if 0 < hira_learned < 46:
        body = _append_streak_to_reminder(
            "Ready to practice a few more hiragana today?",
            streak,
            "english",
            local_dt.date(),
        )
        return (
            "learning_reminder",
            f"pers-kana-{local_dt.date().isoformat()}",
            _build_push_payload(
                title="Ready to practice?",
                body=body,
                tag="tulumi-daily",
                url="/kana/hiragana/learn",
                notification_type="learning_reminder",
                actions=[
                    {"action": "kana", "title": "Hiragana", "url": "/kana/hiragana/learn"},
                    {"action": "home", "title": "Dashboard", "url": "/"},
                ],
            ),
        )

    next_slug = _next_unfinished_lesson_slug(db, pref.user_id)
    used_ids_30d = {r.message_id for r in recent_logs if r.message_id}
    rem_pool = [
        m
        for m in NOTIFICATION_LIBRARY
        if m.active
        and m.category == "learning_reminders"
        and m.id not in used_ids_30d
        and (m.language_mode != "mixed" or pref.mixed_enabled)
    ]
    if not rem_pool:
        return None
    chosen = rng.choice(rem_pool)
    dest = f"/path/lesson/{next_slug}" if (next_slug and chosen.deep_link == "/path") else chosen.deep_link
    body = _append_streak_to_reminder(
        chosen.body,
        streak,
        chosen.language_mode,
        local_dt.date(),
    )
    return (
        "learning_reminder",
        chosen.id,
        _build_push_payload(
            title=chosen.title,
            body=body,
            tag="tulumi-daily",
            url=dest,
            notification_type="learning_reminder",
            message_id=chosen.id,
            actions=[
                {"action": "open", "title": "Open Tulumi", "url": dest},
                {"action": "home", "title": "Dashboard", "url": "/"},
            ],
        ),
    )


def run_notification_dispatch_cycle(
    db: Session,
    *,
    now_utc: datetime | None = None,
    sender: PushSenderFn | None = None,
    rng: random.Random | None = None,
) -> dict[str, Any]:
    """Run one safe, DB-idempotent smart scheduling pass across all opted-in users."""
    now = now_utc or datetime.now(timezone.utc)
    prng = rng or random.SystemRandom()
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
    cutoff_30d = now - timedelta(days=ANTI_REPEAT_DAYS)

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
        tz_name = pref.timezone or profile.timezone or "UTC"
        local_dt = to_local_datetime(tz_name, now)
        local_today_date = local_dt.date()
        local_t = local_dt.time()

        # Quiet hours check (supports overnight wrap)
        if pref.quiet_hours_enabled and is_in_quiet_hours(
            local_t, pref.quiet_hours_start, pref.quiet_hours_end
        ):
            notifications_skipped += 1
            continue

        # Must fall inside an active daily slot allowed for user's frequency (never before 9 AM / after 8 PM)
        slot = active_slot_for_local_time(local_t, pref.max_notifications_per_day)
        if slot is None:
            notifications_skipped += 1
            continue

        # Idempotency per (user, local_date, slot)
        dedupe_key = f"{pref.user_id}:slot:{local_today_date.isoformat()}:{slot.key}"
        if (
            db.scalar(
                select(NotificationDeliveryLog.id).where(
                    NotificationDeliveryLog.dedupe_key == dedupe_key
                )
            )
            is not None
        ):
            notifications_skipped += 1
            continue

        # Load recent 30-day delivery history (persistent across restarts/workers)
        recent_logs = list(
            db.scalars(
                select(NotificationDeliveryLog)
                .where(
                    NotificationDeliveryLog.user_id == pref.user_id,
                    NotificationDeliveryLog.sent_at >= cutoff_30d,
                    NotificationDeliveryLog.notification_type != "test",
                    NotificationDeliveryLog.status == "sent",
                )
                .order_by(desc(NotificationDeliveryLog.sent_at))
            ).all()
        )

        # Daily frequency cap
        today_logs = [r for r in recent_logs if r.local_date == local_today_date]
        if len(today_logs) >= int(pref.max_notifications_per_day or 4):
            notifications_skipped += 1
            continue

        # Minimum 3-hour spacing between ANY two notifications
        if recent_logs:
            last_sent_at = recent_logs[0].sent_at
            if last_sent_at.tzinfo is None:
                last_sent_at = last_sent_at.replace(tzinfo=timezone.utc)
            if (now - last_sent_at) < timedelta(hours=MIN_SPACING_HOURS):
                notifications_skipped += 1
                continue

        today_category_counts: dict[str, int] = {}
        for r in today_logs:
            if r.category:
                today_category_counts[r.category] = today_category_counts.get(r.category, 0) + 1

        # Refresh the authoritative consecutive-day streak in the user's configured timezone
        current_streak = get_authoritative_current_streak(db, profile, local_today_date)

        # Authoritative check: stop ALL study reminders once meaningful learning happened today
        studied_today = has_completed_meaningful_learning_today(
            db, pref.user_id, local_today_date, tz_name
        )

        chosen_type: str | None = None
        chosen_msg_id: str | None = None
        chosen_cat: str | None = None
        chosen_mode: str | None = None
        chosen_jp: str = ""
        payload: dict[str, Any] | None = None

        # On the final evening slot, prefer a gentle personalized study reminder if user hasn't studied today
        if slot.prefers_study_reminder and not studied_today:
            # Weekly summary takes precedence on chosen weekday when real activity occurred
            already_sent_weekly = any(
                r.notification_type == "weekly"
                and (local_today_date - r.local_date).days < 6
                for r in recent_logs
            )
            if (
                pref.weekly_summary_enabled
                and local_dt.weekday() == int(pref.weekly_summary_day)
                and not already_sent_weekly
            ):
                study_days, weekly_xp = _weekly_summary_stats(db, pref.user_id, local_today_date)
                if study_days > 0 or weekly_xp > 0:
                    chosen_type = "weekly"
                    chosen_cat = "encouragement"
                    chosen_mode = "english"
                    payload = _build_push_payload(
                        title="Your Tulumi week in review",
                        body=(
                            f"You studied {study_days} day{'s' if study_days != 1 else ''} "
                            f"this week and earned {weekly_xp} XP. Great progress!"
                        ),
                        tag="tulumi-weekly",
                        url="/achievements",
                        notification_type="weekly",
                    )

            if payload is None:
                rem = _build_personalized_study_reminder(
                    db, pref, profile, local_dt, now, recent_logs, prng, streak=current_streak
                )
                if rem is not None:
                    chosen_type, chosen_msg_id, payload = rem
                    chosen_cat = "learning_reminders"
                    chosen_mode = "english"

        # Otherwise send a friendly kana-only Japanese companionship surprise (even if studied today!)
        if payload is None:
            msg = _select_companion_message(
                pref=pref,
                slot=slot,
                local_dt=local_dt,
                recent_logs=recent_logs,
                today_category_counts=today_category_counts,
                rng=prng,
            )
            if msg is not None:
                chosen_type = "companion"
                chosen_msg_id = msg.id
                chosen_cat = msg.category
                chosen_mode = msg.language_mode
                chosen_jp = msg.japanese
                body_text = (
                    format_morning_body_with_streak(
                        msg.body,
                        msg.language_mode,
                        current_streak,
                        local_today_date,
                    )
                    if slot.key == "morning"
                    else msg.body
                )
                payload = _build_push_payload(
                    title=msg.title,
                    body=body_text,
                    tag=f"tulumi-{msg.category}",
                    url=msg.deep_link,
                    notification_type="companion",
                    message_id=msg.id,
                    actions=[
                        {"action": "open", "title": "View Phrase", "url": msg.deep_link},
                        {"action": "home", "title": "Dashboard", "url": "/"},
                    ],
                )

        if payload is None or chosen_type is None:
            notifications_skipped += 1
            continue

        # Reserve slot atomically before sending to guarantee zero duplicate delivery on concurrent cron calls
        log_row = NotificationDeliveryLog(
            user_id=pref.user_id,
            notification_type=chosen_type,
            dedupe_key=dedupe_key,
            local_date=local_today_date,
            status="pending",
            subscriptions_sent=0,
            subscriptions_failed=0,
            message_id=chosen_msg_id,
            category=chosen_cat,
            language_mode=chosen_mode,
            japanese_expression=chosen_jp or None,
            title=payload["title"][:160],
            body=payload["body"][:320],
            slot_key=slot.key,
            sent_at=now,
        )
        try:
            with db.begin_nested():
                db.add(log_row)
                db.flush()
        except IntegrityError:
            notifications_skipped += 1
            continue

        sent_cnt, failed_cnt, removed_cnt = deliver_to_user_subscriptions(
            db, subs, payload, sender=sender, now_utc=now
        )
        subscriptions_removed += removed_cnt
        log_row.subscriptions_sent = sent_cnt
        log_row.subscriptions_failed = failed_cnt
        log_row.status = "sent" if sent_cnt > 0 else "failed"
        if sent_cnt > 0:
            notifications_sent += 1
        else:
            notifications_skipped += 1

    db.commit()
    return {
        "users_evaluated": users_evaluated,
        "notifications_sent": notifications_sent,
        "notifications_skipped": notifications_skipped,
        "subscriptions_removed": subscriptions_removed,
        "vapid_configured": configured,
    }
