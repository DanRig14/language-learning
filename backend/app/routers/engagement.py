"""Engagement endpoints: streaks, daily XP goals, freezes, recovery, challenges, reminders, XP, and achievements."""

from datetime import time, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.engagement import (
    DailyActivityLog,
    LearningPathProgress,
    UserAchievement,
    XpEvent,
)
from app.models.kana import KanaReviewLog, KanaSrsCard
from app.models.user import User
from app.models.vocab_kanji import KanjiReviewLog, KanjiSrsCard, VocabReviewLog, VocabSrsCard
from app.routers.auth import get_current_user
from app.schemas.engagement import (
    AchievementOut,
    CommunicationSkillOut,
    CommunicationSkillsResponse,
    DailyAdventureItemOut,
    DailyChallengeOut,
    DailyConversationOut,
    DailyRoutineResponse,
    EngagementSettingsUpdate,
    EngagementSummaryResponse,
    PersonalStatsResponse,
    RoutineCompleteResponse,
    RoutineGoalUpdate,
    WeeklyActivityDay,
    XpBreakdownItem,
)
from app.services.daily_routine import (
    build_daily_routine,
    complete_routine_activity,
    get_goal_tier,
)
from app.services.engagement import (
    DAILY_CHALLENGE_TEMPLATES,
    calculate_level,
    can_recover_streak,
    compute_communication_skills,
    compute_daily_adventure,
    ensure_achievements_seeded,
    ensure_daily_challenges,
    estimate_minutes_remaining,
    evaluate_and_unlock_achievements,
    get_level_title,
    get_or_create_profile,
    local_today,
    pick_daily_conversation,
    recover_user_streak,
    sync_streak_for_today,
)

router = APIRouter(prefix="/engagement", tags=["engagement"])

CHALLENGE_META = {
    code: (title, desc) for code, title, desc, _target, _xp in DAILY_CHALLENGE_TEMPLATES
}


def _build_summary(db: Session, user: User) -> EngagementSummaryResponse:
    profile = get_or_create_profile(db, user.id)
    today = local_today(profile.timezone)
    sync_streak_for_today(db, profile, today)
    challenges = ensure_daily_challenges(db, user.id, today, profile.daily_xp_goal)
    db.commit()

    start_day = today - timedelta(days=6)
    logs = {
        log.activity_date: log
        for log in db.scalars(
            select(DailyActivityLog).where(
                DailyActivityLog.user_id == user.id,
                DailyActivityLog.activity_date >= start_day,
                DailyActivityLog.activity_date <= today,
            )
        ).all()
    }

    weekly_calendar: list[WeeklyActivityDay] = []
    for offset in range(6, -1, -1):
        d = today - timedelta(days=offset)
        log = logs.get(d)
        weekly_calendar.append(
            WeeklyActivityDay(
                date=d,
                day_label=d.strftime("%a"),
                xp_earned=log.xp_earned if log else 0,
                reviews_completed=log.reviews_completed if log else 0,
                lessons_completed=log.lessons_completed if log else 0,
                meaningful_activity=log.meaningful_activity if log else False,
                freeze_used=log.freeze_used if log else False,
                recovered=log.recovered if log else False,
            )
        )

    today_log = logs.get(today)
    level, xp_into, xp_needed = calculate_level(profile.total_xp)

    challenge_outs = [
        DailyChallengeOut(
            code=ch.challenge_code,
            title=CHALLENGE_META.get(ch.challenge_code, (ch.challenge_code, ""))[0],
            description=CHALLENGE_META.get(ch.challenge_code, ("", ""))[1],
            progress=ch.progress,
            target=ch.target,
            completed=ch.completed,
            xp_reward=ch.xp_reward,
        )
        for ch in challenges
    ]

    today_xp_val = today_log.xp_earned if today_log else 0
    daily_conv = pick_daily_conversation(db, user.id, today)
    daily_adv = compute_daily_adventure(db, user.id, today, daily_conv)
    comm = compute_communication_skills(db, user.id)

    return EngagementSummaryResponse(
        total_xp=profile.total_xp,
        level=level,
        level_title=get_level_title(level),
        xp_into_level=xp_into,
        xp_for_next_level=xp_needed,
        daily_xp_goal=profile.daily_xp_goal,
        today_xp=today_xp_val,
        estimated_minutes_remaining=estimate_minutes_remaining(
            today_xp_val, profile.daily_xp_goal
        ),
        today_meaningful_activity=bool(today_log and today_log.meaningful_activity),
        current_streak=profile.current_streak,
        longest_streak=profile.longest_streak,
        streak_freezes=profile.streak_freezes,
        can_recover_streak=can_recover_streak(profile, today),
        missed_streak_backup=profile.missed_streak_backup,
        reminder_enabled=profile.reminder_enabled,
        reminder_time=profile.reminder_time.strftime("%H:%M"),
        timezone=profile.timezone,
        vocab_display_mode=profile.vocab_display_mode,  # type: ignore[arg-type]
        font_size=profile.font_size,  # type: ignore[arg-type]
        jp_font_size=profile.jp_font_size,  # type: ignore[arg-type]
        dashboard_layout=profile.dashboard_layout,  # type: ignore[arg-type]
        weekly_calendar=weekly_calendar,
        daily_challenges=challenge_outs,
        daily_conversation=DailyConversationOut(**daily_conv) if daily_conv else None,
        daily_adventure=[DailyAdventureItemOut(**item) for item in daily_adv],
        communication_overall_pct=comm["overall_pct"],
        communication_badges_earned=comm["completed_skills"],
        communication_total_skills=comm["total_skills"],
        conversations_completed=comm["conversations_completed"],
    )


@router.get("/routine", response_model=DailyRoutineResponse)
def get_daily_routine(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyRoutineResponse:
    """Return today's adaptive Japanese study routine and checklist progress."""
    profile = get_or_create_profile(db, current_user.id)
    sync_streak_for_today(db, profile, local_today(profile.timezone))
    data = build_daily_routine(db, current_user.id)
    db.commit()
    return DailyRoutineResponse(**data)


@router.patch("/routine/goal", response_model=DailyRoutineResponse)
def update_daily_routine_goal(
    payload: RoutineGoalUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyRoutineResponse:
    """Switch daily study goal (5/10/15/20/30 min) without corrupting progress."""
    tier = get_goal_tier(payload.minutes)
    if tier is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unsupported daily goal minutes",
        )
    profile = get_or_create_profile(db, current_user.id)
    profile.daily_xp_goal = tier["xp_goal"]
    ensure_daily_challenges(db, current_user.id, local_today(profile.timezone), profile.daily_xp_goal)
    db.commit()
    return DailyRoutineResponse(**build_daily_routine(db, current_user.id))


@router.post(
    "/routine/activities/{activity_key}/complete",
    response_model=RoutineCompleteResponse,
)
def complete_daily_routine_activity_endpoint(
    activity_key: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RoutineCompleteResponse:
    """Idempotently mark a daily routine step done and award XP once."""
    result = complete_routine_activity(db, current_user.id, activity_key)
    if not result["found"]:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Routine activity not found in today's plan",
        )
    return RoutineCompleteResponse(
        already_completed=result["already_completed"],
        xp_awarded=result["xp_awarded"],
        bonus_xp_awarded=result["bonus_xp_awarded"],
        routine=DailyRoutineResponse(**result["routine"]),
    )


@router.get("/communication-skills", response_model=CommunicationSkillsResponse)
def get_communication_skills(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CommunicationSkillsResponse:
    """Return practical real-world Japanese communication skills tracked separately from JLPT."""
    data = compute_communication_skills(db, current_user.id)
    return CommunicationSkillsResponse(
        skills=[CommunicationSkillOut(**s) for s in data["skills"]],
        completed_skills=data["completed_skills"],
        total_skills=data["total_skills"],
        overall_pct=data["overall_pct"],
        conversations_completed=data["conversations_completed"],
        speaking_sessions_completed=data["speaking_sessions_completed"],
        listening_lessons_completed=data["listening_lessons_completed"],
        stories_completed=data["stories_completed"],
    )


@router.get("/summary", response_model=EngagementSummaryResponse)
def get_engagement_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EngagementSummaryResponse:
    """Return streak, daily XP goal, calendar, challenges, and reminder settings."""
    return _build_summary(db, current_user)


@router.patch("/settings", response_model=EngagementSummaryResponse)
def update_engagement_settings(
    payload: EngagementSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EngagementSummaryResponse:
    """Update customizable daily XP goal (10/20/30/40/50) and learning reminder preferences."""
    profile = get_or_create_profile(db, current_user.id)

    if payload.daily_xp_goal is not None:
        profile.daily_xp_goal = payload.daily_xp_goal
    if payload.reminder_enabled is not None:
        profile.reminder_enabled = payload.reminder_enabled
    if payload.reminder_time is not None:
        hh, mm = payload.reminder_time.split(":")
        h_val, m_val = int(hh), int(mm)
        if not (0 <= h_val <= 23 and 0 <= m_val <= 59):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid reminder_time",
            )
        profile.reminder_time = time(h_val, m_val)
    if payload.timezone is not None:
        try:
            ZoneInfo(payload.timezone)
        except ZoneInfoNotFoundError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Unknown timezone identifier",
            ) from exc
        profile.timezone = payload.timezone
    if payload.vocab_display_mode is not None:
        profile.vocab_display_mode = payload.vocab_display_mode
    if payload.font_size is not None:
        profile.font_size = payload.font_size
    if payload.jp_font_size is not None:
        profile.jp_font_size = payload.jp_font_size
    if payload.reset_dashboard_layout:
        profile.dashboard_layout = None
    elif payload.dashboard_layout is not None:
        profile.dashboard_layout = [w.model_dump() for w in payload.dashboard_layout]

    db.commit()
    return _build_summary(db, current_user)


@router.post("/streak/recover", response_model=EngagementSummaryResponse)
def recover_streak_endpoint(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EngagementSummaryResponse:
    """Recover a recently missed streak after earning today's daily XP goal."""
    profile = get_or_create_profile(db, current_user.id)
    today = local_today(profile.timezone)
    sync_streak_for_today(db, profile, today)

    if not recover_user_streak(db, profile, today):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Streak recovery requires a recently missed 1-day streak and "
                f"at least {profile.daily_xp_goal} XP earned today."
            ),
        )
    evaluate_and_unlock_achievements(db, current_user.id, profile)
    db.commit()
    return _build_summary(db, current_user)


@router.get("/stats", response_model=PersonalStatsResponse)
def get_personal_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PersonalStatsResponse:
    """Return personal XP breakdown, accuracy/SRS statistics, and achievement badges."""
    profile = get_or_create_profile(db, current_user.id)
    all_achievements = ensure_achievements_seeded(db)
    evaluate_and_unlock_achievements(db, current_user.id, profile)
    db.commit()

    unlocked_map = {
        ua.achievement_id: ua.unlocked_at
        for ua in db.scalars(
            select(UserAchievement).where(UserAchievement.user_id == current_user.id)
        ).all()
    }

    achievements = [
        AchievementOut(
            code=ach.code,
            category=ach.category,
            title=ach.title,
            description=ach.description,
            badge_icon=ach.badge_icon,
            threshold=ach.threshold,
            xp_reward=ach.xp_reward,
            unlocked=ach.id in unlocked_map,
            unlocked_at=unlocked_map.get(ach.id),
        )
        for ach in all_achievements
    ]

    kana_total = int(
        db.scalar(
            select(func.count(KanaReviewLog.id)).where(KanaReviewLog.user_id == current_user.id)
        )
        or 0
    )
    kana_ok = int(
        db.scalar(
            select(func.count(KanaReviewLog.id)).where(
                KanaReviewLog.user_id == current_user.id, KanaReviewLog.is_correct.is_(True)
            )
        )
        or 0
    )
    vocab_total = int(
        db.scalar(
            select(func.count(VocabReviewLog.id)).where(VocabReviewLog.user_id == current_user.id)
        )
        or 0
    )
    vocab_ok = int(
        db.scalar(
            select(func.count(VocabReviewLog.id)).where(
                VocabReviewLog.user_id == current_user.id, VocabReviewLog.is_correct.is_(True)
            )
        )
        or 0
    )
    kanji_total = int(
        db.scalar(
            select(func.count(KanjiReviewLog.id)).where(KanjiReviewLog.user_id == current_user.id)
        )
        or 0
    )
    kanji_ok = int(
        db.scalar(
            select(func.count(KanjiReviewLog.id)).where(
                KanjiReviewLog.user_id == current_user.id, KanjiReviewLog.is_correct.is_(True)
            )
        )
        or 0
    )

    total_reviews = kana_total + vocab_total + kanji_total
    correct_reviews = kana_ok + vocab_ok + kanji_ok
    accuracy_pct = round((correct_reviews / total_reviews) * 100, 1) if total_reviews else 0.0

    active_days = int(
        db.scalar(
            select(func.count(DailyActivityLog.id)).where(
                DailyActivityLog.user_id == current_user.id,
                DailyActivityLog.meaningful_activity.is_(True),
            )
        )
        or 0
    )

    kana_learned = int(
        db.scalar(
            select(func.count(KanaSrsCard.id)).where(
                KanaSrsCard.user_id == current_user.id, KanaSrsCard.repetitions > 0
            )
        )
        or 0
    )
    vocab_learned = int(
        db.scalar(
            select(func.count(VocabSrsCard.id)).where(
                VocabSrsCard.user_id == current_user.id, VocabSrsCard.repetitions > 0
            )
        )
        or 0
    )
    kanji_learned = int(
        db.scalar(
            select(func.count(KanjiSrsCard.id)).where(
                KanjiSrsCard.user_id == current_user.id, KanjiSrsCard.repetitions > 0
            )
        )
        or 0
    )
    path_lessons_completed = int(
        db.scalar(
            select(func.count(LearningPathProgress.id)).where(
                LearningPathProgress.user_id == current_user.id
            )
        )
        or 0
    )

    xp_rows = db.execute(
        select(XpEvent.source_type, func.sum(XpEvent.xp_amount))
        .where(XpEvent.user_id == current_user.id)
        .group_by(XpEvent.source_type)
    ).all()
    xp_by_source = [
        XpBreakdownItem(source_type=src, xp=int(total or 0))
        for src, total in sorted(xp_rows, key=lambda r: r[0])
    ]

    return PersonalStatsResponse(
        total_xp=profile.total_xp,
        level=profile.level,
        current_streak=profile.current_streak,
        longest_streak=profile.longest_streak,
        total_reviews=total_reviews,
        correct_reviews=correct_reviews,
        accuracy_pct=accuracy_pct,
        active_days=active_days,
        kana_learned=kana_learned,
        vocab_learned=vocab_learned,
        kanji_learned=kanji_learned,
        path_lessons_completed=path_lessons_completed,
        xp_by_source=xp_by_source,
        achievements=achievements,
    )
