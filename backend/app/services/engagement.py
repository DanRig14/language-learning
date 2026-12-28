"""Engagement service: streaks, freezes, recovery, XP/levels, daily challenges, and achievements."""

from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.data.learning_path_seed import ACHIEVEMENTS_SEED, GUIDED_CHAPTERS
from app.models.engagement import (
    Achievement,
    DailyActivityLog,
    LearningPathProgress,
    UserAchievement,
    UserDailyChallenge,
    UserLearningProfile,
    XpEvent,
)
from app.models.immersion import ImmersionScenario, ImmersionScenarioProgress
from app.models.kana import KanaCharacter, KanaSrsCard
from app.models.listening import ListeningLessonProgress
from app.models.reading import ReadingProgress
from app.models.speaking import SpeakingScenarioProgress
from app.models.vocab_kanji import KanjiItem, KanjiSrsCard, VocabItem, VocabSrsCard

ALLOWED_DAILY_GOALS = (10, 20, 30, 50)

LEVEL_TITLES: list[tuple[int, str]] = [
    (1, "Seedling"),
    (3, "Sprout"),
    (5, "Young Tulip"),
    (8, "Blooming Tulip"),
    (12, "Garden Explorer"),
    (16, "Japanese Adventurer"),
    (22, "Conversation Builder"),
    (28, "Fluent Path Explorer"),
    (35, "Cultural Navigator"),
]

DAILY_CHALLENGE_TEMPLATES: list[tuple[str, str, str, int, int]] = [
    ("daily_reviews_10", "Warm-Up Reviews", "Complete 10 SRS reviews today across any deck.", 10, 25),
    ("daily_xp_goal", "Hit Daily XP Goal", "Earn your daily XP target through active study.", 20, 30),
    ("daily_lesson_or_sentence", "Lesson or Conversation Step", "Complete 1 Guided Path lesson, Sentence drill, or real-world Conversation.", 1, 25),
]


def get_level_title(level: int) -> str:
    """Return the themed Tulumi growth/journey title for a learner level."""
    title = LEVEL_TITLES[0][1]
    for min_level, label in LEVEL_TITLES:
        if level >= min_level:
            title = label
    return title


def estimate_minutes_remaining(today_xp: int, daily_xp_goal: int) -> int:
    """Estimate calm study minutes left to hit today's XP goal (~5 XP/min average)."""
    remaining = max(0, daily_xp_goal - today_xp)
    if remaining == 0:
        return 0
    return max(1, (remaining + 4) // 5)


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

    # Journey, communication, listening, and reading milestones from real DB records
    completed_path_slugs = set(
        db.scalars(
            select(LearningPathProgress.lesson_slug).where(
                LearningPathProgress.user_id == user_id
            )
        ).all()
    )
    ch1_lessons = [l["slug"] for l in GUIDED_CHAPTERS[0].get("lessons", [])] if GUIDED_CHAPTERS else []
    ch1_complete = bool(ch1_lessons) and all(s in completed_path_slugs for s in ch1_lessons)

    completed_scenario_slugs = set(
        db.scalars(
            select(ImmersionScenario.slug)
            .join(ImmersionScenarioProgress, ImmersionScenarioProgress.scenario_id == ImmersionScenario.id)
            .where(
                ImmersionScenarioProgress.user_id == user_id,
                ImmersionScenarioProgress.is_completed.is_(True),
            )
        ).all()
    )
    speaking_completed_count = int(
        db.scalar(
            select(func.count(SpeakingScenarioProgress.id)).where(
                SpeakingScenarioProgress.user_id == user_id,
                SpeakingScenarioProgress.completed.is_(True),
            )
        )
        or 0
    )
    listening_completed_count = int(
        db.scalar(
            select(func.count(ListeningLessonProgress.id)).where(
                ListeningLessonProgress.user_id == user_id,
                ListeningLessonProgress.completed.is_(True),
            )
        )
        or 0
    )
    stories_completed_count = int(
        db.scalar(
            select(func.count(ReadingProgress.id)).where(
                ReadingProgress.user_id == user_id,
                ReadingProgress.completed.is_(True),
            )
        )
        or 0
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
        elif ach.code == "first_lesson":
            qualifies = len(completed_path_slugs) >= 1
        elif ach.code == "first_island":
            qualifies = ch1_complete
        elif ach.code == "first_conversation":
            qualifies = len(completed_scenario_slugs) >= 1 or speaking_completed_count >= 1
        elif ach.code == "restaurant_ready":
            qualifies = bool(completed_scenario_slugs & {"japanese-restaurant", "coffee-shop"})
        elif ach.code == "travel_ready":
            qualifies = bool(
                completed_scenario_slugs & {"train-station", "hotel-checkin", "asking-directions"}
            )
        elif ach.code == "social_builder":
            qualifies = bool(completed_scenario_slugs & {"making-friends", "casual-hangout"})
        elif ach.code == "listening_beginner":
            qualifies = listening_completed_count >= 1
        elif ach.code == "first_story":
            qualifies = stories_completed_count >= 1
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


def compute_communication_skills(db: Session, user_id) -> dict:
    """Compute 9 real-world practical Japanese communication abilities strictly from real DB records.

    Tracked separately from JLPT exam readiness. Badges only unlock after genuine completed activities.
    """
    from app.models.immersion import ImmersionScenario as _ImmScenario
    from app.models.immersion import ImmersionScenarioProgress as _ImmProg

    imm_rows = db.execute(
        select(_ImmScenario.slug, _ImmProg.is_completed, _ImmProg.is_mastered)
        .join(_ImmProg, _ImmProg.scenario_id == _ImmScenario.id)
        .where(_ImmProg.user_id == user_id)
    ).all()
    imm_done = {slug for slug, done, _m in imm_rows if done}
    imm_mastered = {slug for slug, _d, mastered in imm_rows if mastered}

    path_done = set(
        db.scalars(
            select(LearningPathProgress.lesson_slug).where(
                LearningPathProgress.user_id == user_id
            )
        ).all()
    )
    speaking_rows = db.execute(
        select(SpeakingScenarioProgress.scenario_slug, SpeakingScenarioProgress.mode, SpeakingScenarioProgress.completed)
        .where(SpeakingScenarioProgress.user_id == user_id)
    ).all()
    speaking_done = {slug for slug, _mode, done in speaking_rows if done}
    speaking_modes_done = {mode for _slug, mode, done in speaking_rows if done}

    listening_done = set(
        db.scalars(
            select(ListeningLessonProgress.lesson_slug).where(
                ListeningLessonProgress.user_id == user_id,
                ListeningLessonProgress.completed.is_(True),
            )
        ).all()
    )
    stories_done = int(
        db.scalar(
            select(func.count(ReadingProgress.id)).where(
                ReadingProgress.user_id == user_id,
                ReadingProgress.completed.is_(True),
            )
        )
        or 0
    )

    vocab_learned = int(
        db.scalar(
            select(func.count(VocabSrsCard.id)).where(
                VocabSrsCard.user_id == user_id, VocabSrsCard.repetitions > 0
            )
        )
        or 0
    )
    kana_learned = int(
        db.scalar(
            select(func.count(KanaSrsCard.id)).where(
                KanaSrsCard.user_id == user_id, KanaSrsCard.repetitions > 0
            )
        )
        or 0
    )

    def _skill(
        code: str,
        title: str,
        jp_title: str,
        description: str,
        checks: list[tuple[bool, str]],
        practice_route: str,
        practice_label: str,
        scenario_slug: str | None = None,
        mastered_flag: bool = False,
    ) -> dict:
        completed = sum(1 for ok, _ in checks if ok)
        total = max(1, len(checks))
        pct = round((completed / total) * 100)
        if mastered_flag or (completed == total and total >= 2):
            comp = "mastered" if mastered_flag else "confident"
        elif completed > 0:
            comp = "practicing"
        else:
            comp = "not_started"
        return {
            "code": code,
            "title": title,
            "jp_title": jp_title,
            "description": description,
            "completed_activities": completed,
            "total_activities": total,
            "progress_pct": pct,
            "competence_level": comp,
            "badge_earned": completed >= total,
            "practice_route": practice_route,
            "practice_label": practice_label,
            "scenario_slug": scenario_slug,
            "evidence_items": [label for ok, label in checks if ok],
        }

    skills = [
        _skill(
            "greetings",
            "Greetings & Politeness",
            "あいさつ・礼儀",
            "Greet people naturally, say thank you, and match polite Japanese tone.",
            [
                (kana_learned >= 5 or bool(path_done), "Started Kana / Guided Path"),
                ("pronunciation" in speaking_modes_done or len(speaking_done) >= 1, "Completed pronunciation speaking drill"),
                (len(listening_done) >= 1, "Completed a Listening Studio lesson"),
            ],
            "/speaking",
            "Practice Greetings",
        ),
        _skill(
            "self_intro",
            "Introducing Yourself",
            "自己紹介",
            "Share your name, background, and respond smoothly when meeting someone new.",
            [
                (vocab_learned >= 10 or len(path_done) >= 3, "Learned 10+ words or 3+ lessons"),
                ("making-friends" in imm_done, "Completed Making Friends scenario"),
                ("conversation" in speaking_modes_done or "roleplay" in speaking_modes_done, "Completed a Speaking conversation"),
            ],
            "/immersion",
            "Meet Someone",
            scenario_slug="making-friends",
            mastered_flag="making-friends" in imm_mastered,
        ),
        _skill(
            "ordering_food",
            "Ordering Food & Drinks",
            "注文する",
            "Get seated, ask about recommendations, order with counters, and pay the bill.",
            [
                ("japanese-restaurant" in imm_done, "Completed Ramen Restaurant"),
                ("coffee-shop" in imm_done, "Completed Coffee Shop"),
                (vocab_learned >= 20, "Built 20+ core vocabulary words"),
            ],
            "/immersion",
            "Enter Ramen Shop",
            scenario_slug="japanese-restaurant",
            mastered_flag="japanese-restaurant" in imm_mastered and "coffee-shop" in imm_mastered,
        ),
        _skill(
            "shopping",
            "Shopping & Konbini",
            "買い物・コンビニ",
            "Handle convenience stores, sizes, prices, and polite checkout requests.",
            [
                ("convenience-store" in imm_done, "Completed Convenience Store"),
                ("clothing-store" in imm_done, "Completed Clothing Store"),
            ],
            "/immersion",
            "Visit Konbini",
            scenario_slug="convenience-store",
            mastered_flag="convenience-store" in imm_mastered and "clothing-store" in imm_mastered,
        ),
        _skill(
            "transport_directions",
            "Transportation & Directions",
            "電車・道案内",
            "Ask for directions, buy tickets, and navigate stations across Japan.",
            [
                ("train-station" in imm_done, "Completed Train Station"),
                ("asking-directions" in imm_done, "Completed Asking Directions"),
            ],
            "/immersion",
            "Navigate Station",
            scenario_slug="train-station",
            mastered_flag="train-station" in imm_mastered and "asking-directions" in imm_mastered,
        ),
        _skill(
            "hotel_travel",
            "Hotel & Travel Logistics",
            "ホテル・旅行",
            "Check into hotels, confirm reservations, and ask about schedules.",
            [
                ("hotel-checkin" in imm_done, "Completed Hotel Check-In"),
                ("lost-item-report" in imm_done, "Completed Lost Item Report"),
            ],
            "/immersion",
            "Hotel Check-In",
            scenario_slug="hotel-checkin",
            mastered_flag="hotel-checkin" in imm_mastered,
        ),
        _skill(
            "asking_help",
            "Asking for Help & Daily Needs",
            "相談・お願い",
            "Explain problems politely at a clinic, workplace, or public counter.",
            [
                ("workplace-help" in imm_done, "Completed Workplace Help"),
                ("visiting-doctor" in imm_done, "Completed Clinic Visit"),
                ("resolving-misunderstanding" in imm_done, "Resolved a misunderstanding"),
            ],
            "/immersion",
            "Practice Asking Help",
            scenario_slug="visiting-doctor",
            mastered_flag="visiting-doctor" in imm_mastered,
        ),
        _skill(
            "friends_hobbies",
            "Hobbies & Making Friends",
            "趣味・友達づくり",
            "Switch into casual speech, discuss interests, and make plans with friends.",
            [
                ("making-friends" in imm_done, "Completed Making Friends"),
                ("casual-hangout" in imm_done, "Completed Casual Hangout"),
            ],
            "/immersion",
            "Casual Hangout",
            scenario_slug="casual-hangout",
            mastered_flag="casual-hangout" in imm_mastered,
        ),
        _skill(
            "everyday_convo",
            "Natural Everyday Conversations",
            "自然な日常会話",
            "Follow spoken Japanese, read short real texts, and hold multi-turn exchanges.",
            [
                (len(imm_done) >= 3, "Completed 3+ real-world scenarios"),
                (len(listening_done) >= 2, "Completed 2+ Listening Studio lessons"),
                (stories_done >= 1, "Finished a Graded Reading story"),
            ],
            "/listening",
            "Practice Listening",
            mastered_flag=len(imm_mastered) >= 4 and len(listening_done) >= 2,
        ),
    ]

    completed_skills = sum(1 for s in skills if s["badge_earned"])
    overall_pct = round(sum(s["progress_pct"] for s in skills) / max(1, len(skills)))

    return {
        "skills": skills,
        "completed_skills": completed_skills,
        "total_skills": len(skills),
        "overall_pct": overall_pct,
        "conversations_completed": len(imm_done),
        "speaking_sessions_completed": len(speaking_done),
        "listening_lessons_completed": len(listening_done),
        "stories_completed": stories_done,
    }


def pick_daily_conversation(db: Session, user_id, today: date) -> dict | None:
    """Select one rotating 3-7 minute real-world Japanese conversation scenario for today."""
    from app.services.immersion import ensure_immersion_scenarios_seeded

    ensure_immersion_scenarios_seeded(db)
    scenarios = db.scalars(
        select(ImmersionScenario).order_by(ImmersionScenario.jlpt_level.desc(), ImmersionScenario.sort_order.asc())
    ).all()
    if not scenarios:
        return None

    prog_map = {
        p.scenario_id: p
        for p in db.scalars(
            select(ImmersionScenarioProgress).where(ImmersionScenarioProgress.user_id == user_id)
        ).all()
    }

    # Prefer beginner-friendly N5/N4 scenarios first until learner finishes several
    completed_total = sum(1 for p in prog_map.values() if p.is_completed)
    pool = (
        [s for s in scenarios if s.jlpt_level >= 4]
        if completed_total < 4
        else list(scenarios)
    ) or list(scenarios)

    uncompleted = [s for s in pool if not (prog_map.get(s.id) and prog_map[s.id].is_completed)]
    pick_pool = uncompleted if uncompleted else pool

    day_seed = today.toordinal()
    chosen = pick_pool[day_seed % len(pick_pool)]
    prog = prog_map.get(chosen.id)

    return {
        "slug": chosen.slug,
        "title": chosen.title,
        "jp_title": chosen.jp_title,
        "category": chosen.category,
        "location_tag": chosen.location_tag,
        "difficulty_label": chosen.difficulty_label,
        "jlpt_level": chosen.jlpt_level,
        "estimated_minutes": chosen.estimated_minutes,
        "xp_reward": 25 if chosen.jlpt_level >= 4 else 35,
        "character_name": chosen.character_name,
        "character_role": chosen.character_role,
        "completed_before": bool(prog and prog.is_completed),
        "is_mastered": bool(prog and prog.is_mastered),
    }


def compute_daily_adventure(
    db: Session,
    user_id,
    today: date,
    daily_conv: dict | None,
) -> list[dict]:
    """Build a crisp, rotating 4-item Daily Japanese Adventure mixing lessons, reviews, games, audio, and reading."""
    completed_slugs = set(
        db.scalars(
            select(LearningPathProgress.lesson_slug).where(
                LearningPathProgress.user_id == user_id
            )
        ).all()
    )
    next_lesson = None
    for ch in GUIDED_CHAPTERS:
        for les in ch.get("lessons", []):
            if les["slug"] not in completed_slugs:
                next_lesson = (ch["chapter_number"], les)
                break
        if next_lesson:
            break

    now = datetime.now(timezone.utc)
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
    due_total = due_vocab + due_kanji

    day_seed = today.toordinal()
    items: list[dict] = []

    if next_lesson:
        ch_num, les = next_lesson
        items.append(
            {
                "id": "adv-lesson",
                "kind": "lesson",
                "title": les["title"],
                "subtitle": f"Island {ch_num} guided step with interactive practice",
                "estimated_minutes": int(les.get("estimated_minutes", 8)),
                "xp_reward": int(les.get("xp_reward", 25)),
                "target_route": f"/path/lesson/{les['slug']}",
                "action_label": "Start",
                "badge": "Next Lesson",
            }
        )

    if daily_conv:
        items.append(
            {
                "id": "adv-conversation",
                "kind": "conversation",
                "title": f"Talk: {daily_conv['title']}",
                "subtitle": f"{daily_conv['location_tag']} · {daily_conv['difficulty_label']}",
                "estimated_minutes": daily_conv["estimated_minutes"],
                "xp_reward": daily_conv["xp_reward"],
                "target_route": "/immersion",
                "action_label": "Enter",
                "badge": "Daily Talk",
                "scenario_slug": daily_conv["slug"],
            }
        )

    # Rotate third slot intelligently between SRS review & quick Practice Arcade
    if due_total > 0 and day_seed % 2 == 0:
        items.append(
            {
                "id": "adv-review",
                "kind": "review",
                "title": f"Review {min(due_total, 20)} Due Cards",
                "subtitle": f"{due_vocab} vocab · {due_kanji} kanji waiting in SRS",
                "estimated_minutes": max(3, min(10, (due_total + 2) // 3)),
                "xp_reward": 20,
                "target_route": "/review",
                "action_label": "Review",
                "badge": "Memory",
            }
        )
    else:
        game_rotations = [
            ("Kana Rush Sprint", "Sharpen instant kana recognition in 3 minutes", "Game"),
            ("Sentence Scramble", "Build natural Japanese word order & particles", "Grammar Game"),
            ("Listening Challenge", "Train your ear on spoken Japanese words", "Audio Game"),
            ("Memory Match", "Flip and pair Japanese readings & meanings", "Match Game"),
        ]
        gt, gs, gb = game_rotations[day_seed % len(game_rotations)]
        items.append(
            {
                "id": "adv-game",
                "kind": "game",
                "title": gt,
                "subtitle": gs,
                "estimated_minutes": 4,
                "xp_reward": 20,
                "target_route": "/arcade",
                "action_label": "Play",
                "badge": gb,
            }
        )

    # Rotate fourth slot across Listening, Speaking, and Reading
    skill_rotations = [
        (
            "listening",
            "Listening Studio Warm-Up",
            "Hear natural Japanese before revealing transcripts",
            5,
            25,
            "/listening",
            "Listen",
            "Ear Training",
        ),
        (
            "speaking",
            "Speaking Shadowing Drill",
            "Repeat everyday phrases aloud with confidence",
            4,
            25,
            "/speaking",
            "Speak",
            "Output",
        ),
        (
            "reading",
            "Short Graded Story",
            "Read beginner Japanese with toggleable furigana & audio",
            6,
            30,
            "/reading",
            "Read",
            "Story",
        ),
    ]
    kind, stitle, ssub, smin, sxp, sroute, sact, sbadge = skill_rotations[day_seed % len(skill_rotations)]
    items.append(
        {
            "id": f"adv-{kind}",
            "kind": kind,
            "title": stitle,
            "subtitle": ssub,
            "estimated_minutes": smin,
            "xp_reward": sxp,
            "target_route": sroute,
            "action_label": sact,
            "badge": sbadge,
        }
    )

    return items[:4]
