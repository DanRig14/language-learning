"""Engagement service: streaks, freezes, recovery, XP/levels, daily challenges, and achievements."""

from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.data.learning_path_seed import ACHIEVEMENTS_SEED
from app.models.engagement import (
    Achievement,
    DailyActivityLog,
    LearningPathProgress,
    UserAchievement,
    UserDailyChallenge,
    UserLearningProfile,
    XpEvent,
)
from app.models.kana import KanaCharacter, KanaSrsCard
from app.models.vocab_kanji import KanjiItem, KanjiSrsCard, VocabItem, VocabSrsCard

ALLOWED_DAILY_GOALS = (10, 20, 30, 50)

DAILY_CHALLENGE_TEMPLATES: list[tuple[str, str, str, int, int]] = [
    ("daily_reviews_10", "Warm-Up Reviews", "Complete 10 SRS reviews today across any deck.", 10, 25),
    ("daily_xp_goal", "Hit Daily XP Goal", "Earn your daily XP target through active study.", 20, 30),
    ("daily_lesson_or_sentence", "Grammar & Reading Step", "Complete 1 Guided Path lesson or Sentence practice.", 1, 25),
]


def _resolve_tz(tz_name: str) -> ZoneInfo:
    try:
        return ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        return ZoneInfo("UTC")


def local_today(tz_name: str, now_utc: datetime | None = None) -> date:
    """Return the user's current calendar date."""
    now = now_utc or datetime.now(timezone.utc)
    return now.astimezone(_resolve_tz(tz_name)).date()


def calculate_level(total_xp: int) -> tuple[int, int, int]:
    """Compute (level, xp_into_level, xp_needed_for_next_level) from total_xp."""
    level = 1
    remaining = max(0, total_xp)
    while True:
        needed = 50 + (level - 1) * 35
        if remaining < needed:
            return level, remaining, needed
        remaining -= needed
        level += 1


def ensure_achievements_seeded(db: Session) -> list[Achievement]:
    """Idempotently seed achievement definitions."""
    existing = {a.code: a for a in db.scalars(select(Achievement)).all()}
    to_add: list[Achievement] = []
    for item in ACHIEVEMENTS_SEED:
        if item["code"] not in existing:
            ach = Achievement(**item)
            to_add.append(ach)
            existing[item["code"]] = ach
    if to_add:
        db.add_all(to_add)
        db.flush()
    return list(existing.values())


def get_or_create_profile(db: Session, user_id) -> UserLearningProfile:
    """Fetch or initialize a user's learning profile."""
    profile = db.get(UserLearningProfile, user_id)
    if profile is None:
        profile = UserLearningProfile(
            user_id=user_id,
            total_xp=0,
            level=1,
            daily_xp_goal=20,
            current_streak=0,
            longest_streak=0,
            streak_freezes=1,
            reminder_enabled=False,
            reminder_time=time(9, 0),
            timezone="UTC",
        )
        db.add(profile)
        db.flush()
    return profile


def _get_or_create_daily_log(db: Session, user_id, activity_date: date) -> DailyActivityLog:
    log = db.scalar(
        select(DailyActivityLog).where(
            DailyActivityLog.user_id == user_id,
            DailyActivityLog.activity_date == activity_date,
        )
    )
    if log is None:
        log = DailyActivityLog(
            user_id=user_id,
            activity_date=activity_date,
            xp_earned=0,
            reviews_completed=0,
            lessons_completed=0,
            meaningful_activity=False,
            freeze_used=False,
            recovered=False,
        )
        db.add(log)
        db.flush()
    return log


def ensure_daily_challenges(
    db: Session, user_id, activity_date: date, daily_xp_goal: int
) -> list[UserDailyChallenge]:
    """Ensure today's 3 daily challenges exist and match the user's current daily XP goal."""
    rows = {
        c.challenge_code: c
        for c in db.scalars(
            select(UserDailyChallenge).where(
                UserDailyChallenge.user_id == user_id,
                UserDailyChallenge.activity_date == activity_date,
            )
        ).all()
    }
    ordered: list[UserDailyChallenge] = []
    for code, _title, _desc, default_target, xp_reward in DAILY_CHALLENGE_TEMPLATES:
        target = daily_xp_goal if code == "daily_xp_goal" else default_target
        row = rows.get(code)
        if row is None:
            row = UserDailyChallenge(
                user_id=user_id,
                activity_date=activity_date,
                challenge_code=code,
                progress=0,
                target=target,
                completed=False,
                xp_reward=xp_reward,
            )
            db.add(row)
            db.flush()
        elif code == "daily_xp_goal" and row.target != daily_xp_goal:
            row.target = daily_xp_goal
            if row.progress >= row.target and not row.completed:
                row.completed = True
                row.completed_at = datetime.now(timezone.utc)
        ordered.append(row)
    return ordered


def sync_streak_for_today(
    db: Session, profile: UserLearningProfile, today: date
) -> None:
    """Reconcile missed days against streak freezes or streak-recovery eligibility without inflating streaks on read."""
    if profile.last_active_date is None:
        return
    gap_days = (today - profile.last_active_date).days
    if gap_days <= 1:
        return

    # Missed 1 full day (yesterday)
    yesterday = today - timedelta(days=1)
    if gap_days == 2 and profile.current_streak > 0:
        if profile.streak_freezes > 0:
            # Consume 1 freeze automatically to bridge yesterday
            profile.streak_freezes -= 1
            profile.last_active_date = yesterday
            y_log = _get_or_create_daily_log(db, profile.user_id, yesterday)
            y_log.freeze_used = True
            return
        # No freeze: break streak but allow 48h recovery of missed_streak_backup
        profile.missed_streak_backup = profile.current_streak
        profile.missed_streak_date = yesterday
        profile.current_streak = 0
        return

    # Missed 2+ full days
    if profile.current_streak > 0:
        profile.current_streak = 0
    if profile.missed_streak_date and (today - profile.missed_streak_date).days > 2:
        profile.missed_streak_backup = 0
        profile.missed_streak_date = None


def can_recover_streak(profile: UserLearningProfile, today: date) -> bool:
    """Check if the user has a recently broken streak eligible for recovery."""
    if profile.missed_streak_backup <= 0 or profile.missed_streak_date is None:
        return False
    if (today - profile.missed_streak_date).days > 2:
        return False
    if profile.streak_recovery_used_at is not None:
        days_since = (today - profile.streak_recovery_used_at.date()).days
        if days_since < 7:
            return False
    return True


def recover_user_streak(db: Session, profile: UserLearningProfile, today: date) -> bool:
    """Restore a recently broken streak if user earned at least daily_xp_goal today."""
    if not can_recover_streak(profile, today):
        return False
    today_log = _get_or_create_daily_log(db, profile.user_id, today)
    if today_log.xp_earned < profile.daily_xp_goal:
        return False

    restored = profile.missed_streak_backup + (1 if today_log.meaningful_activity else 0)
    profile.current_streak = max(profile.current_streak, restored)
    profile.longest_streak = max(profile.longest_streak, profile.current_streak)
    profile.last_active_date = today
    profile.missed_streak_backup = 0
    profile.missed_streak_date = None
    profile.streak_recovery_used_at = datetime.now(timezone.utc)
    today_log.recovered = True
    return True


def evaluate_and_unlock_achievements(
    db: Session, user_id, profile: UserLearningProfile
) -> list[str]:
    """Evaluate milestones (vocab, kanji, streaks, kana, JLPT) and unlock earned badges."""
    all_achievements = ensure_achievements_seeded(db)
    unlocked_ids = set(
        db.scalars(
            select(UserAchievement.achievement_id).where(UserAchievement.user_id == user_id)
        ).all()
    )

    vocab_learned = int(
        db.scalar(
            select(func.count(VocabSrsCard.id)).where(
                VocabSrsCard.user_id == user_id, VocabSrsCard.repetitions > 0
            )
        )
        or 0
    )
    kanji_learned = int(
        db.scalar(
            select(func.count(KanjiSrsCard.id)).where(
                KanjiSrsCard.user_id == user_id, KanjiSrsCard.repetitions > 0
            )
        )
        or 0
    )
    kana_counts = dict(
        db.execute(
            select(KanaCharacter.script, func.count(KanaSrsCard.id))
            .join(KanaSrsCard, KanaSrsCard.kana_id == KanaCharacter.id)
            .where(KanaSrsCard.user_id == user_id, KanaSrsCard.repetitions > 0)
            .group_by(KanaCharacter.script)
        ).all()
    )

    newly_unlocked: list[str] = []
    now = datetime.now(timezone.utc)

    for ach in all_achievements:
        if ach.id in unlocked_ids:
            continue
        qualifies = False
        if ach.category == "vocab":
            qualifies = vocab_learned >= ach.threshold
        elif ach.category == "kanji":
            qualifies = kanji_learned >= ach.threshold
        elif ach.category == "streak":
            qualifies = max(profile.current_streak, profile.longest_streak) >= ach.threshold
        elif ach.code == "kana_hiragana":
            qualifies = (kana_counts.get("hiragana", 0) or 0) >= 46
        elif ach.code == "kana_katakana":
            qualifies = (kana_counts.get("katakana", 0) or 0) >= 46
        elif ach.code.startswith("jlpt_n"):
            lvl = ach.threshold
            total_v = int(
                db.scalar(select(func.count(VocabItem.id)).where(VocabItem.jlpt_level == lvl)) or 0
            )
            learned_v = int(
                db.scalar(
                    select(func.count(VocabSrsCard.id))
                    .join(VocabItem, VocabItem.id == VocabSrsCard.vocab_id)
                    .where(
                        VocabSrsCard.user_id == user_id,
                        VocabSrsCard.repetitions > 0,
                        VocabItem.jlpt_level == lvl,
                    )
                )
                or 0
            )
            total_k = int(
                db.scalar(
                    select(func.count(KanjiItem.id)).where(
                        KanjiItem.item_type == "kanji", KanjiItem.jlpt_level == lvl
                    )
                )
                or 0
            )
            learned_k = int(
                db.scalar(
                    select(func.count(KanjiSrsCard.id))
                    .join(KanjiItem, KanjiItem.id == KanjiSrsCard.kanji_id)
                    .where(
                        KanjiSrsCard.user_id == user_id,
                        KanjiSrsCard.repetitions > 0,
                        KanjiItem.item_type == "kanji",
                        KanjiItem.jlpt_level == lvl,
                    )
                )
                or 0
            )
            qualifies = total_v > 0 and total_k > 0 and learned_v >= total_v and learned_k >= total_k

        if qualifies:
            db.add(
                UserAchievement(
                    user_id=user_id,
                    achievement_id=ach.id,
                    unlocked_at=now,
                )
            )
            profile.total_xp += ach.xp_reward
            db.add(
                XpEvent(
                    user_id=user_id,
                    source_type="achievement",
                    source_id=ach.code,
                    xp_amount=ach.xp_reward,
                    created_at=now,
                )
            )
            newly_unlocked.append(ach.code)

    if newly_unlocked:
        lvl, _, _ = calculate_level(profile.total_xp)
        profile.level = lvl
    return newly_unlocked


def record_meaningful_activity(
    db: Session,
    user_id,
    source_type: str,
    source_id: str,
    xp_amount: int,
    *,
    is_review: bool = False,
    is_lesson: bool = False,
    now_utc: datetime | None = None,
) -> dict:
    """Record meaningful learning activity, XP, streak progression, daily challenges, and achievements."""
    now = now_utc or datetime.now(timezone.utc)
    profile = get_or_create_profile(db, user_id)
    today = local_today(profile.timezone, now)
    sync_streak_for_today(db, profile, today)

    # Record primary XP event
    db.add(
        XpEvent(
            user_id=user_id,
            source_type=source_type,
            source_id=source_id,
            xp_amount=xp_amount,
            created_at=now,
        )
    )
    profile.total_xp += xp_amount

    # Update today's activity log & streak (meaningful activity counts once per day)
    log = _get_or_create_daily_log(db, user_id, today)
    was_active_today = log.meaningful_activity
    log.xp_earned += xp_amount
    if is_review:
        log.reviews_completed += 1
    if is_lesson:
        log.lessons_completed += 1
    log.meaningful_activity = True

    if not was_active_today:
        if profile.last_active_date == today - timedelta(days=1):
            profile.current_streak += 1
        elif profile.last_active_date == today:
            pass
        else:
            profile.current_streak = 1
        profile.last_active_date = today
        profile.longest_streak = max(profile.longest_streak, profile.current_streak)

    # Update today's challenges
    challenges = ensure_daily_challenges(db, user_id, today, profile.daily_xp_goal)
    bonus_xp = 0
    for ch in challenges:
        if ch.challenge_code == "daily_reviews_10" and is_review:
            ch.progress = min(ch.target, ch.progress + 1)
        elif ch.challenge_code == "daily_xp_goal":
            ch.progress = min(ch.target, log.xp_earned)
        elif ch.challenge_code == "daily_lesson_or_sentence" and is_lesson:
            ch.progress = min(ch.target, ch.progress + 1)

        if not ch.completed and ch.progress >= ch.target:
            ch.completed = True
            ch.completed_at = now
            bonus_xp += ch.xp_reward
            db.add(
                XpEvent(
                    user_id=user_id,
                    source_type="challenge",
                    source_id=ch.challenge_code,
                    xp_amount=ch.xp_reward,
                    created_at=now,
                )
            )

    if bonus_xp > 0:
        profile.total_xp += bonus_xp
        log.xp_earned += bonus_xp

    level, _, _ = calculate_level(profile.total_xp)
    profile.level = level
    unlocked = evaluate_and_unlock_achievements(db, user_id, profile)

    return {
        "xp_gained": xp_amount + bonus_xp,
        "total_xp": profile.total_xp,
        "level": profile.level,
        "current_streak": profile.current_streak,
        "unlocked_achievements": unlocked,
    }
