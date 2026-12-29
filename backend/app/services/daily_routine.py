"""Adaptive Daily Japanese Routine & Habit System service.

Reuses existing learning path, SRS, mistake tracking, listening, speaking,
reading, arcade, XP (XpEvent), streak (DailyActivityLog/UserLearningProfile),
and achievement services — zero duplicate XP/streak tables or migrations.
"""

from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.data.learning_path_seed import GUIDED_CHAPTERS
from app.models.arcade import ArcadeSession
from app.models.engagement import DailyActivityLog, LearningPathProgress, XpEvent
from app.models.immersion import ImmersionScenarioProgress
from app.models.kana import KanaCharacter, KanaSrsCard
from app.models.listening import ListeningAttemptLog, ListeningLessonProgress
from app.models.reading import ReadingBook, ReadingProgress
from app.models.speaking import SpeakingScenarioProgress
from app.models.srs_mistakes import GrammarSrsCard, MistakeEntry
from app.models.vocab_kanji import KanjiSrsCard, VocabSrsCard
from app.services.engagement import (
    get_or_create_profile,
    local_today,
    record_meaningful_activity,
)

# Flexible daily study goal tiers mapped 1-to-1 onto existing daily_xp_goal column (no DB migration).
DAILY_GOAL_TIERS: list[dict] = [
    {"minutes": 5, "xp_goal": 10, "label": "Easy Start", "activity_count": 3},
    {"minutes": 10, "xp_goal": 20, "label": "Casual Learner", "activity_count": 4},
    {"minutes": 15, "xp_goal": 30, "label": "Regular Practice", "activity_count": 4},
    {"minutes": 20, "xp_goal": 40, "label": "Focused Learning", "activity_count": 5},
    {"minutes": 30, "xp_goal": 50, "label": "Intensive Study", "activity_count": 5},
]

_MINUTES_BY_XP = {t["xp_goal"]: t["minutes"] for t in DAILY_GOAL_TIERS}
_TIER_BY_MINUTES = {t["minutes"]: t for t in DAILY_GOAL_TIERS}
DAILY_COMPLETION_BONUS_XP = 15
ROUTINE_SOURCE_TYPE = "daily_routine"
ROUTINE_BONUS_SOURCE_TYPE = "daily_routine_bonus"


def minutes_for_xp_goal(daily_xp_goal: int) -> int:
    """Map an existing daily_xp_goal (10/20/30/40/50) to study minutes."""
    if daily_xp_goal in _MINUTES_BY_XP:
        return _MINUTES_BY_XP[daily_xp_goal]
    # Closest tier fallback for any custom value
    closest = min(DAILY_GOAL_TIERS, key=lambda t: abs(t["xp_goal"] - daily_xp_goal))
    return closest["minutes"]


def get_goal_tier(minutes: int) -> dict | None:
    return _TIER_BY_MINUTES.get(minutes)


def _day_utc_bounds(tz_name: str, target_date: date) -> tuple[datetime, datetime]:
    try:
        tz = ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        tz = ZoneInfo("UTC")
    start_local = datetime.combine(target_date, time.min, tzinfo=tz)
    end_local = start_local + timedelta(days=1)
    return start_local.astimezone(timezone.utc), end_local.astimezone(timezone.utc)


def _safe_duration(base_minutes: int, goal_minutes: int, weight: float) -> int:
    if goal_minutes <= 5:
        return max(1, min(3, round(5 * weight)))
    if goal_minutes <= 10:
        return max(2, min(4, round(10 * weight)))
    if goal_minutes <= 15:
        return max(2, min(6, round(15 * weight)))
    if goal_minutes <= 20:
        return max(3, min(8, round(20 * weight)))
    return max(3, max(base_minutes, round(30 * weight)))


def _weekly_active_days(db: Session, user_id, today: date) -> int:
    start = today - timedelta(days=6)
    return int(
        db.scalar(
            select(func.count(DailyActivityLog.id)).where(
                DailyActivityLog.user_id == user_id,
                DailyActivityLog.activity_date >= start,
                DailyActivityLog.activity_date <= today,
                DailyActivityLog.meaningful_activity.is_(True),
            )
        )
        or 0
    )


def _manual_completed_keys_today(db: Session, user_id, today: date) -> set[str]:
    prefix = f"{today.isoformat()}:"
    rows = db.scalars(
        select(XpEvent.source_id).where(
            XpEvent.user_id == user_id,
            XpEvent.source_type == ROUTINE_SOURCE_TYPE,
            XpEvent.source_id.like(f"{prefix}%"),
        )
    ).all()
    return {r[len(prefix) :] for r in rows}


def _bonus_awarded_today(db: Session, user_id, today: date) -> bool:
    existing = db.scalar(
        select(XpEvent.id).where(
            XpEvent.user_id == user_id,
            XpEvent.source_type == ROUTINE_BONUS_SOURCE_TYPE,
            XpEvent.source_id == today.isoformat(),
        )
    )
    return existing is not None


def _build_welcome_message(
    *,
    is_returning_after_miss: bool,
    all_completed: bool,
    completed_count: int,
    total_count: int,
    goal_minutes: int,
    weekly_active_days: int,
) -> tuple[str, str]:
    """Return (encouragement_title, encouragement_subtitle) with zero shaming."""
    if all_completed:
        if weekly_active_days >= 5:
            return (
                "Daily routine complete!",
                f"Amazing consistency — {weekly_active_days} active days this week. See you tomorrow!",
            )
        return (
            "Today's routine is done!",
            "Nice work showing up today. Every small session builds lasting Japanese.",
        )
    if is_returning_after_miss:
        return (
            "Welcome back!",
            f"Picking up again is the hardest part. Just {goal_minutes} easy minutes gets momentum rolling.",
        )
    if completed_count > 0:
        left = total_count - completed_count
        return (
            "Great momentum!",
            f"{completed_count} down, {left} quick step{'s' if left == 1 else ''} left for today.",
        )
    return (
        "Today's Japanese plan is ready",
        f"A calm {goal_minutes}-minute routine tailored to where you are right now.",
    )


def _gather_learner_signals(db: Session, user_id, today: date, tz_name: str) -> dict:
    now = datetime.now(timezone.utc)
    start_utc, end_utc = _day_utc_bounds(tz_name, today)

    # Learning path unfinished lesson
    completed_slugs = set(
        db.scalars(
            select(LearningPathProgress.lesson_slug).where(
                LearningPathProgress.user_id == user_id
            )
        ).all()
    )
    next_lesson: tuple[int, dict] | None = None
    for ch in GUIDED_CHAPTERS:
        for les in ch.get("lessons", []):
            if les["slug"] not in completed_slugs:
                next_lesson = (ch["chapter_number"], les)
                break
        if next_lesson:
            break

    # Kana mastery counts
    kana_counts = dict(
        db.execute(
            select(KanaCharacter.script, func.count(KanaSrsCard.id))
            .join(KanaSrsCard, KanaSrsCard.kana_id == KanaCharacter.id)
            .where(KanaSrsCard.user_id == user_id, KanaSrsCard.repetitions > 0)
            .group_by(KanaCharacter.script)
        ).all()
    )
    hiragana_learned = int(kana_counts.get("hiragana", 0) or 0)
    katakana_learned = int(kana_counts.get("katakana", 0) or 0)

    # Due SRS counts
    due_kana = int(
        db.scalar(
            select(func.count(KanaSrsCard.id)).where(
                KanaSrsCard.user_id == user_id, KanaSrsCard.due_at <= now
            )
        )
        or 0
    )
    due_vocab = int(
        db.scalar(
            select(func.count(VocabSrsCard.id)).where(
                VocabSrsCard.user_id == user_id, VocabSrsCard.due_at <= now
            )
        )
        or 0
    )
    due_kanji = int(
        db.scalar(
            select(func.count(KanjiSrsCard.id)).where(
                KanjiSrsCard.user_id == user_id, KanjiSrsCard.due_at <= now
            )
        )
        or 0
    )
    due_grammar = int(
        db.scalar(
            select(func.count(GrammarSrsCard.id)).where(
                GrammarSrsCard.user_id == user_id, GrammarSrsCard.due_at <= now
            )
        )
        or 0
    )

    # Active mistakes grouped by item_type
    mistake_rows = db.execute(
        select(MistakeEntry.item_type, func.count(MistakeEntry.id))
        .where(
            MistakeEntry.user_id == user_id,
            MistakeEntry.status.in_(["needs_review", "improving"]),
        )
        .group_by(MistakeEntry.item_type)
    ).all()
    mistakes_by_type = {t: int(c) for t, c in mistake_rows}

    # Today's real completed activity signals (UTC window aligned to user local date)
    today_log = db.scalar(
        select(DailyActivityLog).where(
            DailyActivityLog.user_id == user_id,
            DailyActivityLog.activity_date == today,
        )
    )
    lessons_today = int(
        db.scalar(
            select(func.count(LearningPathProgress.id)).where(
                LearningPathProgress.user_id == user_id,
                LearningPathProgress.completed_at >= start_utc,
                LearningPathProgress.completed_at < end_utc,
            )
        )
        or 0
    )
    if today_log and today_log.lessons_completed > lessons_today:
        lessons_today = today_log.lessons_completed

    reviews_today = today_log.reviews_completed if today_log else 0

    listening_today = int(
        db.scalar(
            select(func.count(ListeningAttemptLog.id)).where(
                ListeningAttemptLog.user_id == user_id,
                ListeningAttemptLog.created_at >= start_utc,
                ListeningAttemptLog.created_at < end_utc,
            )
        )
        or 0
    ) + int(
        db.scalar(
            select(func.count(ListeningLessonProgress.id)).where(
                ListeningLessonProgress.user_id == user_id,
                ListeningLessonProgress.completed_at >= start_utc,
                ListeningLessonProgress.completed_at < end_utc,
            )
        )
        or 0
    )

    speaking_today = int(
        db.scalar(
            select(func.count(SpeakingScenarioProgress.id)).where(
                SpeakingScenarioProgress.user_id == user_id,
                SpeakingScenarioProgress.updated_at >= start_utc,
                SpeakingScenarioProgress.updated_at < end_utc,
            )
        )
        or 0
    ) + int(
        db.scalar(
            select(func.count(ImmersionScenarioProgress.id)).where(
                ImmersionScenarioProgress.user_id == user_id,
                ImmersionScenarioProgress.last_played_at >= start_utc,
                ImmersionScenarioProgress.last_played_at < end_utc,
            )
        )
        or 0
    )

    arcade_today = int(
        db.scalar(
            select(func.count(ArcadeSession.id)).where(
                ArcadeSession.user_id == user_id,
                ArcadeSession.created_at >= start_utc,
                ArcadeSession.created_at < end_utc,
            )
        )
        or 0
    )

    reading_today = int(
        db.scalar(
            select(func.count(ReadingProgress.id)).where(
                ReadingProgress.user_id == user_id,
                ReadingProgress.completed_at >= start_utc,
                ReadingProgress.completed_at < end_utc,
            )
        )
        or 0
    )

    listening_total_done = int(
        db.scalar(
            select(func.count(ListeningLessonProgress.id)).where(
                ListeningLessonProgress.user_id == user_id,
                ListeningLessonProgress.completed.is_(True),
            )
        )
        or 0
    )
    speaking_total_done = int(
        db.scalar(
            select(func.count(SpeakingScenarioProgress.id)).where(
                SpeakingScenarioProgress.user_id == user_id,
                SpeakingScenarioProgress.completed.is_(True),
            )
        )
        or 0
    )

    # Check kana reviewed today
    kana_xp_today = int(
        db.scalar(
            select(func.count(XpEvent.id)).where(
                XpEvent.user_id == user_id,
                XpEvent.source_type == "kana",
                XpEvent.created_at >= start_utc,
                XpEvent.created_at < end_utc,
            )
        )
        or 0
    )
    grammar_xp_today = int(
        db.scalar(
            select(func.count(XpEvent.id)).where(
                XpEvent.user_id == user_id,
                XpEvent.source_type == "grammar",
                XpEvent.created_at >= start_utc,
                XpEvent.created_at < end_utc,
            )
        )
        or 0
    )

    return {
        "next_lesson": next_lesson,
        "hiragana_learned": hiragana_learned,
        "katakana_learned": katakana_learned,
        "due_kana": due_kana,
        "due_vocab": due_vocab,
        "due_kanji": due_kanji,
        "due_grammar": due_grammar,
        "due_total": due_kana + due_vocab + due_kanji + due_grammar,
        "mistakes_by_type": mistakes_by_type,
        "mistakes_total": sum(mistakes_by_type.values()),
        "lessons_today": lessons_today,
        "reviews_today": reviews_today,
        "listening_today": listening_today,
        "speaking_today": speaking_today,
        "arcade_today": arcade_today,
        "reading_today": reading_today,
        "kana_xp_today": kana_xp_today,
        "grammar_xp_today": grammar_xp_today,
        "listening_total_done": listening_total_done,
        "speaking_total_done": speaking_total_done,
        "today_xp": today_log.xp_earned if today_log else 0,
        "today_meaningful": bool(today_log and today_log.meaningful_activity),
    }


def _select_activities(
    db: Session,
    user_id,
    today: date,
    goal_minutes: int,
    signals: dict,
    manual_done: set[str],
) -> list[dict]:
    """Select an adaptive, level-appropriate checklist sized to the user's daily goal."""
    tier = get_goal_tier(goal_minutes) or DAILY_GOAL_TIERS[1]
    target_count = tier["activity_count"]
    candidates: list[dict] = []

    # 1. Primary Learn slot — prioritize Hiragana for brand-new learners, otherwise next Learning Path lesson
    next_lesson = signals["next_lesson"]
    if signals["hiragana_learned"] < 15:
        candidates.append(
            {
                "key": "learn_kana",
                "category": "learn",
                "title": "Learn New Hiragana",
                "description": f"{signals['hiragana_learned']}/46 learned — build effortless reading recognition.",
                "estimated_minutes": _safe_duration(5, goal_minutes, 0.34),
                "xp_reward": 10,
                "route": "/kana/hiragana/learn",
                "action_label": "Learn",
                "accent": "pink",
                "completed": signals["kana_xp_today"] > 0 or signals["lessons_today"] > 0,
            }
        )
    elif next_lesson is not None:
        ch_num, les = next_lesson
        candidates.append(
            {
                "key": "learn_lesson",
                "category": "learn",
                "title": les["title"],
                "description": f"Chapter {ch_num} guided lesson with bite-sized practice.",
                "estimated_minutes": _safe_duration(6, goal_minutes, 0.35),
                "xp_reward": 10,
                "route": f"/path/lesson/{les['slug']}",
                "action_label": "Start",
                "accent": "green",
                "completed": signals["lessons_today"] > 0,
            }
        )
    else:
        candidates.append(
            {
                "key": "learn_reading",
                "category": "reading",
                "title": "Graded Japanese Reading",
                "description": "Practice reading natural stories with optional furigana.",
                "estimated_minutes": _safe_duration(5, goal_minutes, 0.32),
                "xp_reward": 10,
                "route": "/reading",
                "action_label": "Read",
                "accent": "pink",
                "completed": signals["reading_today"] > 0,
            }
        )

    # 2. Smart Review slot — prioritize grammar mistakes, overdue vocab/kanji, or kana review
    mistakes_by_type = signals["mistakes_by_type"]
    if mistakes_by_type.get("grammar", 0) >= 2:
        candidates.append(
            {
                "key": "review_grammar",
                "category": "review",
                "title": "Targeted Grammar Practice",
                "description": f"Clear up {mistakes_by_type['grammar']} recent grammar mistake{'s' if mistakes_by_type['grammar'] == 1 else ''}.",
                "estimated_minutes": _safe_duration(4, goal_minutes, 0.24),
                "xp_reward": 8,
                "route": "/review?tab=smart",
                "action_label": "Practice",
                "accent": "purple",
                "completed": signals["grammar_xp_today"] > 0 or signals["reviews_today"] > 0,
            }
        )
    elif signals["due_vocab"] > 0:
        count = min(signals["due_vocab"], 15)
        candidates.append(
            {
                "key": "review_vocab",
                "category": "review",
                "title": f"Review {count} Due Vocab Word{'s' if count == 1 else ''}",
                "description": "Overdue vocabulary cards ready to lock into long-term memory.",
                "estimated_minutes": _safe_duration(4, goal_minutes, 0.24),
                "xp_reward": 8,
                "route": "/review",
                "action_label": "Review",
                "accent": "blue",
                "completed": signals["reviews_today"] > 0,
            }
        )
    elif signals["due_total"] > 0:
        count = min(signals["due_total"], 15)
        candidates.append(
            {
                "key": "review_srs",
                "category": "review",
                "title": f"Review {count} Due Card{'s' if count == 1 else ''}",
                "description": "Short spaced-repetition refresh to keep recall sharp.",
                "estimated_minutes": _safe_duration(3, goal_minutes, 0.24),
                "xp_reward": 8,
                "route": "/review",
                "action_label": "Review",
                "accent": "blue",
                "completed": signals["reviews_today"] > 0,
            }
        )
    else:
        review_route = "/kana/hiragana" if signals["hiragana_learned"] < 46 else "/review?tab=smart"
        review_title = (
            "Review Learned Kana"
            if signals["hiragana_learned"] < 46
            else "Quick Smart Review"
        )
        review_desc = (
            "Reinforce characters you've started learning."
            if signals["hiragana_learned"] < 46
            else "All caught up — enjoy a fast active-recall warm-up."
        )
        candidates.append(
            {
                "key": "review_warmup",
                "category": "review",
                "title": review_title,
                "description": review_desc,
                "estimated_minutes": _safe_duration(3, goal_minutes, 0.22),
                "xp_reward": 8,
                "route": review_route,
                "action_label": "Review",
                "accent": "blue",
                "completed": signals["reviews_today"] > 0 or signals["kana_xp_today"] > 0,
            }
        )

    # 3. Practice Game slot
    candidates.append(
        {
            "key": "practice_game",
            "category": "practice",
            "title": "Quick Practice Game",
            "description": "Short, playful recall sprint in the Practice Arcade.",
            "estimated_minutes": _safe_duration(3, goal_minutes, 0.22),
            "xp_reward": 8,
            "route": "/arcade",
            "action_label": "Play",
            "accent": "yellow",
            "completed": signals["arcade_today"] > 0,
        }
    )

    # 4. Reading comprehension slot — smartly resumes unfinished book or recommends appropriate level
    recommended_book_slug: str | None = None
    recommended_book_title = "Short Japanese Reading"
    recommended_book_desc = "Read a level-appropriate passage with optional furigana and lookup."
    recommended_book_min = _safe_duration(4, goal_minutes, 0.20)
    try:
        prog_rows = list(
            db.scalars(select(ReadingProgress).where(ReadingProgress.user_id == user_id)).all()
        )
        completed_ids = {p.book_id for p in prog_rows if p.completed}
        in_prog = [p for p in prog_rows if not p.completed and p.percent_completed > 0]
        readable = list(
            db.scalars(
                select(ReadingBook).where(ReadingBook.is_external_only.is_(False))
            ).all()
        )
        by_id = {b.id: b for b in readable}
        chosen_book = None
        if in_prog:
            in_prog.sort(key=lambda p: p.last_read_at, reverse=True)
            chosen_book = by_id.get(in_prog[0].book_id)
            if chosen_book:
                recommended_book_desc = f"Resume where you left off ({in_prog[0].percent_completed}% read)."
        if chosen_book is None and readable:
            pref_levels = ("beginner", "n5") if signals["hiragana_learned"] < 46 else ("n5", "n4", "beginner")
            for diff in pref_levels:
                matches = [b for b in readable if b.difficulty == diff and b.id not in completed_ids]
                if matches:
                    chosen_book = matches[0]
                    break
            if chosen_book is None:
                unread = [b for b in readable if b.id not in completed_ids]
                chosen_book = unread[0] if unread else readable[0]
        if chosen_book is not None:
            recommended_book_slug = chosen_book.slug
            recommended_book_title = f"Read: {chosen_book.english_title or chosen_book.title}"
            recommended_book_min = max(2, int(chosen_book.estimated_minutes or 3))
            if not in_prog:
                recommended_book_desc = f"{chosen_book.title} ({chosen_book.difficulty.upper()}) — furigana & lookup included."
    except Exception:
        pass

    reading_item = {
        "key": "read_passage",
        "category": "reading",
        "title": recommended_book_title,
        "description": recommended_book_desc,
        "estimated_minutes": recommended_book_min,
        "xp_reward": 8,
        "route": f"/reading/{recommended_book_slug}" if recommended_book_slug else "/reading",
        "action_label": "Read",
        "accent": "pink",
        "completed": signals["reading_today"] > 0,
    }

    # 5. Listening slot (independent comprehension ahead of optional speaking)
    listen_item = {
        "key": "listen_audio",
        "category": "listen",
        "title": "Japanese Listening Practice",
        "description": "Train your ear on short natural Japanese audio clips.",
        "estimated_minutes": _safe_duration(3, goal_minutes, 0.18),
        "xp_reward": 8,
        "route": "/listening",
        "action_label": "Listen",
        "accent": "teal",
        "completed": signals["listening_today"] > 0,
    }

    # Prioritize Reading & Listening comprehension over optional speaking
    candidates.extend([reading_item, listen_item])

    selected = candidates[:target_count]

    # Mark manually checked-off routine steps as completed as well (cross-device via XpEvent)
    for item in selected:
        if item["key"] in manual_done:
            item["completed"] = True
        item["completed_via"] = (
            "checklist" if item["key"] in manual_done else ("activity" if item["completed"] else None)
        )

    return selected


def build_daily_routine(db: Session, user_id, *, now_utc: datetime | None = None) -> dict:
    """Build today's complete adaptive Daily Japanese Routine response."""
    profile = get_or_create_profile(db, user_id)
    now = now_utc or datetime.now(timezone.utc)
    today = local_today(profile.timezone, now)

    goal_minutes = minutes_for_xp_goal(profile.daily_xp_goal)
    signals = _gather_learner_signals(db, user_id, today, profile.timezone)
    manual_done = _manual_completed_keys_today(db, user_id, today)
    activities = _select_activities(db, user_id, today, goal_minutes, signals, manual_done)

    completed_count = sum(1 for a in activities if a["completed"])
    total_count = len(activities)
    minutes_studied = sum(a["estimated_minutes"] for a in activities if a["completed"])
    goal_progress_pct = (
        min(100, round((completed_count / total_count) * 100)) if total_count > 0 else 0
    )
    all_completed = total_count > 0 and completed_count == total_count
    weekly_active_days = _weekly_active_days(db, user_id, today)

    is_returning_after_miss = bool(
        profile.last_active_date is not None
        and (today - profile.last_active_date).days >= 2
        and not signals["today_meaningful"]
    )

    title, subtitle = _build_welcome_message(
        is_returning_after_miss=is_returning_after_miss,
        all_completed=all_completed,
        completed_count=completed_count,
        total_count=total_count,
        goal_minutes=goal_minutes,
        weekly_active_days=weekly_active_days,
    )

    bonus_claimed = _bonus_awarded_today(db, user_id, today)
    weekly_consistency_earned = weekly_active_days >= 5

    return {
        "activity_date": today,
        "timezone": profile.timezone,
        "goal_minutes": goal_minutes,
        "daily_xp_goal": profile.daily_xp_goal,
        "goal_options": [
            {
                "minutes": t["minutes"],
                "xp_goal": t["xp_goal"],
                "label": t["label"],
            }
            for t in DAILY_GOAL_TIERS
        ],
        "activities": activities,
        "completed_count": completed_count,
        "total_count": total_count,
        "remaining_count": max(0, total_count - completed_count),
        "minutes_studied": minutes_studied,
        "goal_progress_pct": goal_progress_pct,
        "all_completed": all_completed,
        "daily_bonus_xp": DAILY_COMPLETION_BONUS_XP,
        "daily_bonus_claimed": bonus_claimed,
        "current_streak": profile.current_streak,
        "longest_streak": profile.longest_streak,
        "weekly_active_days": weekly_active_days,
        "weekly_consistency_target": 5,
        "weekly_consistency_earned": weekly_consistency_earned,
        "is_returning_after_miss": is_returning_after_miss,
        "encouragement_title": title,
        "encouragement_subtitle": subtitle,
    }


def complete_routine_activity(
    db: Session,
    user_id,
    activity_key: str,
    *,
    now_utc: datetime | None = None,
) -> dict:
    """Idempotently mark a daily routine activity complete and award XP once."""
    now = now_utc or datetime.now(timezone.utc)
    profile = get_or_create_profile(db, user_id)
    today = local_today(profile.timezone, now)

    routine_before = build_daily_routine(db, user_id, now_utc=now)
    target_activity = next(
        (a for a in routine_before["activities"] if a["key"] == activity_key),
        None,
    )
    if target_activity is None:
        return {
            "found": False,
            "already_completed": False,
            "xp_awarded": 0,
            "bonus_xp_awarded": 0,
            "routine": routine_before,
        }

    source_id = f"{today.isoformat()}:{activity_key}"
    existing_event = db.scalar(
        select(XpEvent.id).where(
            XpEvent.user_id == user_id,
            XpEvent.source_type == ROUTINE_SOURCE_TYPE,
            XpEvent.source_id == source_id,
        )
    )
    if existing_event is not None or target_activity["completed"]:
        return {
            "found": True,
            "already_completed": True,
            "xp_awarded": 0,
            "bonus_xp_awarded": 0,
            "routine": routine_before,
        }

    res = record_meaningful_activity(
        db,
        user_id,
        source_type=ROUTINE_SOURCE_TYPE,
        source_id=source_id,
        xp_amount=int(target_activity["xp_reward"]),
        is_review=target_activity["category"] == "review",
        is_lesson=target_activity["category"] == "learn",
        now_utc=now,
    )
    db.flush()
    xp_awarded = int(res["xp_gained"])

    # Award daily completion bonus once when all activities in today's plan are done
    bonus_xp_awarded = 0
    updated_routine = build_daily_routine(db, user_id, now_utc=now)
    if updated_routine["all_completed"] and not _bonus_awarded_today(db, user_id, today):
        bonus_res = record_meaningful_activity(
            db,
            user_id,
            source_type=ROUTINE_BONUS_SOURCE_TYPE,
            source_id=today.isoformat(),
            xp_amount=DAILY_COMPLETION_BONUS_XP,
            now_utc=now,
        )
        db.flush()
        bonus_xp_awarded = int(bonus_res["xp_gained"])
        updated_routine = build_daily_routine(db, user_id, now_utc=now)

    db.commit()
    return {
        "found": True,
        "already_completed": False,
        "xp_awarded": xp_awarded,
        "bonus_xp_awarded": bonus_xp_awarded,
        "routine": updated_routine,
    }
