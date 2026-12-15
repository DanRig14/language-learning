"""Practice Arcade engine, per-skill Mastery tracker, adaptive selection, and Weekly Quests."""

from __future__ import annotations

import random
import re
from datetime import date, datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.srs import Sm2State, apply_sm2
from app.data.grammar_seeder import seed_grammar_knowledge_base
from app.data.kana_seed import seed_kana_characters
from app.data.kanji_seed import seed_kanji_items
from app.data.vocab_seed import seed_vocab_items
from app.models.arcade import (
    ArcadeProgress,
    ArcadeSession,
    ItemMastery,
    UserWeeklyChallenge,
)
from app.models.engagement import XpEvent
from app.models.grammar import GrammarExample, GrammarPoint
from app.models.kana import KanaCharacter, KanaReviewLog, KanaSrsCard
from app.models.srs_mistakes import MistakeEntry
from app.models.vocab_kanji import (
    KanjiItem,
    KanjiReviewLog,
    KanjiSrsCard,
    VocabItem,
    VocabReviewLog,
    VocabSrsCard,
)
from app.routers.sentences import BEGINNER_SENTENCES
from app.schemas.arcade import (
    ArcadeAnswerRecord,
    ArcadeGameId,
    ArcadeGameSummary,
    ArcadeOverviewResponse,
    ArcadePairItem,
    ArcadeQuestion,
    ArcadeSessionRequest,
    ArcadeSessionResponse,
    ArcadeSubmitRequest,
    ArcadeSubmitResponse,
    DifficultyTier,
    SkillMasterySummary,
    SkillType,
    WeeklyChallengeOut,
)
from app.services.engagement import (
    calculate_level,
    get_or_create_profile,
    local_today,
    record_meaningful_activity,
)
from app.services.srs_mistakes import record_mistake_outcome

ARCADE_DAILY_XP_CAP = 120
MIN_XP_ACCURACY_PCT = 60
UNLOCK_ACCURACY_PCT = 80
UNLOCK_MIN_QUESTIONS = 8

TIER_TO_DIFFICULTY: dict[int, DifficultyTier] = {
    1: "beginner",
    2: "easy",
    3: "medium",
    4: "hard",
    5: "challenge",
}
DIFFICULTY_TO_TIER: dict[DifficultyTier, int] = {v: k for k, v in TIER_TO_DIFFICULTY.items()}

SKILL_LABELS: dict[SkillType, str] = {
    "recognition": "Recognition",
    "recall": "Active Recall",
    "typing": "Romaji Typing",
    "listening": "Listening",
    "grammar": "Grammar & Word Order",
}

ARCADE_GAME_CATALOG: list[dict[str, Any]] = [
    {
        "game_id": "kana_rush",
        "title": "Kana Rush",
        "subtitle": "Fast sound & character recognition with timed or relaxed modes",
        "learning_goal": "Build instant visual recognition of Hiragana, Katakana, dakuten, and combinations.",
        "category": "Kana",
        "supports_timed": True,
    },
    {
        "game_id": "kana_typing",
        "title": "Kana Typing Challenge",
        "subtitle": "Type Japanese characters using romaji with live kana conversion",
        "learning_goal": "Produce accurate Japanese script from sound cues and romaji spelling.",
        "category": "Kana",
        "supports_timed": True,
    },
    {
        "game_id": "vocab_match",
        "title": "Vocabulary Match",
        "subtitle": "Pair Japanese words with meanings, readings, and example sentences",
        "learning_goal": "Connect written Japanese vocabulary to readings and real usage.",
        "category": "Vocabulary",
        "supports_timed": True,
    },
    {
        "game_id": "vocab_recall",
        "title": "Vocabulary Recall",
        "subtitle": "Active recall with romaji typing and contextual fill-in-the-blank",
        "learning_goal": "Recall and type Japanese words without relying on multiple-choice guessing.",
        "category": "Vocabulary",
        "supports_timed": False,
    },
    {
        "game_id": "kanji_builder",
        "title": "Kanji Builder",
        "subtitle": "Meanings, readings in context, radicals, and missing-kanji words",
        "learning_goal": "Understand how radicals build kanji and how kanji are read in real words.",
        "category": "Kanji",
        "supports_timed": False,
    },
    {
        "game_id": "sentence_scramble",
        "title": "Sentence Scramble",
        "subtitle": "Arrange Japanese words and particles into natural sentence order",
        "learning_goal": "Internalize Japanese SOV word order and particle placement.",
        "category": "Grammar",
        "supports_timed": False,
    },
    {
        "game_id": "listening_challenge",
        "title": "Listening Challenge",
        "subtitle": "Hear Japanese words and sentences, then identify or transcribe them",
        "learning_goal": "Train your ear to recognize spoken Japanese words and natural phrasing.",
        "category": "Listening",
        "supports_timed": False,
    },
    {
        "game_id": "memory_match",
        "title": "Memory Match",
        "subtitle": "Flip and pair kana, vocabulary, kanji, and sentences",
        "learning_goal": "Strengthen visual memory links across scripts, readings, and meanings.",
        "category": "Memory",
        "supports_timed": True,
    },
    {
        "game_id": "mixed_practice",
        "title": "Mixed Practice",
        "subtitle": "Personalized blend of weak areas, due reviews, and recent mistakes",
        "learning_goal": "Switch smoothly between recognition, typing, kanji, and sentence building.",
        "category": "Personalized",
        "supports_timed": False,
    },
]

WEEKLY_CHALLENGE_TEMPLATES: list[tuple[str, str, str, int, int]] = [
    ("weekly_kana_50", "Kana Fluency Sprint", "Answer 50 kana questions accurately this week.", 50, 60),
    ("weekly_vocab_30", "Vocabulary Builder", "Answer 30 vocabulary questions accurately this week.", 30, 70),
    ("weekly_kanji_25", "Kanji & Radical Focus", "Answer 25 kanji questions accurately this week.", 25, 70),
    ("weekly_arcade_5", "Practice Arcade Regular", "Finish 5 Practice Arcade sessions with 60%+ accuracy.", 5, 80),
]

# Extra dakuten, handakuten, and contracted kana introduced at Medium+ tiers
EXTENDED_HIRAGANA: list[tuple[str, str, str]] = [
    ("が", "ga", "Dakuten adds two marks (゛) to か (ka) → が (ga)."),
    ("ぎ", "gi", "Dakuten turns き (ki) into ぎ (gi)."),
    ("ざ", "za", "Dakuten turns さ (sa) into ざ (za)."),
    ("じ", "ji", "Dakuten turns し (shi) into じ (ji)."),
    ("だ", "da", "Dakuten turns た (ta) into だ (da)."),
    ("ば", "ba", "Dakuten turns は (ha) into ば (ba)."),
    ("ぱ", "pa", "Handakuten adds a small circle (゜) to は (ha) → ぱ (pa)."),
    ("ぴ", "pi", "Handakuten turns ひ (hi) into ぴ (pi)."),
    ("きゃ", "kya", "Contracted sound: き + small ゃ = kya."),
    ("しゃ", "sha", "Contracted sound: し + small ゃ = sha."),
    ("しゅ", "shu", "Contracted sound: し + small ゅ = shu."),
    ("しょ", "sho", "Contracted sound: し + small ょ = sho."),
    ("ちゃ", "cha", "Contracted sound: ち + small ゃ = cha."),
    ("ちょ", "cho", "Contracted sound: ち + small ょ = cho."),
    ("じゃ", "ja", "Contracted sound: じ + small ゃ = ja."),
    ("りゅ", "ryu", "Contracted sound: り + small ゅ = ryu."),
    ("がっこう", "gakkou", "Small っ doubles the k sound; おう stretches the o vowel."),
    ("きって", "kitte", "Small っ doubles the t consonant (ki-t-te = postage stamp)."),
    ("ざっし", "zasshi", "Small っ doubles the sh sound (za-s-shi = magazine)."),
    ("いっしょ", "issho", "Small っ + contracted しょ (i-s-sho = together)."),
]

EXTENDED_KATAKANA: list[tuple[str, str, str]] = [
    ("ガ", "ga", "Dakuten turns カ (ka) into ガ (ga)."),
    ("ジ", "ji", "Dakuten turns シ (shi) into ジ (ji)."),
    ("デ", "de", "Dakuten turns テ (te) into デ (de)."),
    ("バ", "ba", "Dakuten turns ハ (ha) into バ (ba)."),
    ("パ", "pa", "Handakuten turns ハ (ha) into パ (pa)."),
    ("キャ", "kya", "Contracted katakana: キ + small ャ = kya."),
    ("シャ", "sha", "Contracted katakana: シ + small ャ = sha."),
    ("ショ", "sho", "Contracted katakana: シ + small ョ = sho."),
    ("チャ", "cha", "Contracted katakana: チ + small ャ = cha."),
    ("コーヒー", "ko-hi-", "The dash ー stretches the preceding vowel in katakana."),
    ("タクシー", "takushi-", "Loanword for taxi, ending with long vowel ー."),
    ("ホテル", "hoteru", "Everyday katakana loanword for hotel."),
    ("カメラ", "kamera", "Everyday katakana loanword for camera."),
    ("パーティー", "pa-thi-", "Handakuten パ + long vowel ー + extended ティ."),
]

_FURIGANA_RE = re.compile(r"\{([^|{}]+)\|([^{}]+)\}")


def _strip_furigana(text: string_like) -> str:
    return _FURIGANA_RE.sub(r"\1", str(text or ""))


string_like = Any


def _week_start(today: date) -> date:
    """Return the Monday of the user's current local week."""
    return today - timedelta(days=today.weekday())


def _ensure_all_seeded(db: Session) -> None:
    seed_kana_characters(db)
    seed_vocab_items(db)
    seed_kanji_items(db)
    seed_grammar_knowledge_base(db)


def ensure_weekly_challenges(
    db: Session, user_id: Any, today: date
) -> list[UserWeeklyChallenge]:
    """Ensure the current week's 4 challenges exist for this user."""
    monday = _week_start(today)
    existing = {
        row.challenge_code: row
        for row in db.scalars(
            select(UserWeeklyChallenge).where(
                UserWeeklyChallenge.user_id == user_id,
                UserWeeklyChallenge.week_start_date == monday,
            )
        ).all()
    }
    ordered: list[UserWeeklyChallenge] = []
    for code, _title, _desc, target, xp_reward in WEEKLY_CHALLENGE_TEMPLATES:
        row = existing.get(code)
        if row is None:
            row = UserWeeklyChallenge(
                user_id=user_id,
                week_start_date=monday,
                challenge_code=code,
                progress=0,
                target=target,
                completed=False,
                xp_reward=xp_reward,
            )
            db.add(row)
            db.flush()
        ordered.append(row)
    return ordered


def _weekly_out(rows: list[UserWeeklyChallenge]) -> list[WeeklyChallengeOut]:
    meta = {c[0]: (c[1], c[2]) for c in WEEKLY_CHALLENGE_TEMPLATES}
    return [
        WeeklyChallengeOut(
            code=r.challenge_code,
            title=meta.get(r.challenge_code, (r.challenge_code, ""))[0],
            description=meta.get(r.challenge_code, ("", ""))[1],
            progress=r.progress,
            target=r.target,
            completed=r.completed,
            xp_reward=r.xp_reward,
        )
        for r in rows
    ]


def get_or_create_arcade_progress(
    db: Session, user_id: Any, game_id: str
) -> ArcadeProgress:
    row = db.scalar(
        select(ArcadeProgress).where(
            ArcadeProgress.user_id == user_id,
            ArcadeProgress.game_id == game_id,
        )
    )
    if row is None:
        row = ArcadeProgress(
            user_id=user_id,
            game_id=game_id,
            unlocked_tier=1,
            games_played=0,
            best_score=0,
            best_accuracy=0,
            best_streak=0,
            personal_bests={},
        )
        db.add(row)
        db.flush()
    return row


def record_skill_attempt(
    db: Session,
    user_id: Any,
    *,
    item_type: str,
    item_id: str,
    skill: str,
    is_correct: bool,
    today: date,
    now_utc: datetime,
) -> ItemMastery:
    """Update EWMA mastery per (item, skill). Exposure != mastery; requires 2+ days & 80%+."""
    row = db.scalar(
        select(ItemMastery).where(
            ItemMastery.user_id == user_id,
            ItemMastery.item_type == item_type,
            ItemMastery.item_id == item_id,
            ItemMastery.skill == skill,
        )
    )
    if row is None:
        row = ItemMastery(
            user_id=user_id,
            item_type=item_type,
            item_id=item_id,
            skill=skill,
            attempts=0,
            correct=0,
            mastery_score=0.0,
            streak=0,
            distinct_correct_days=0,
            last_correct_date=None,
            is_mastered=False,
            last_practiced_at=now_utc,
        )
        db.add(row)
        db.flush()

    row.attempts += 1
    outcome = 1.0 if is_correct else 0.0
    if row.attempts == 1:
        row.mastery_score = outcome
    else:
        row.mastery_score = round(0.65 * row.mastery_score + 0.35 * outcome, 4)

    if is_correct:
        row.correct += 1
        row.streak += 1
        if row.last_correct_date != today:
            row.distinct_correct_days += 1
            row.last_correct_date = today
    else:
        row.streak = 0

    row.is_mastered = bool(
        row.mastery_score >= 0.80
        and row.attempts >= 4
        and row.distinct_correct_days >= 2
    )
    row.last_practiced_at = now_utc
    return row


def _arcade_xp_earned_today(db: Session, user_id: Any, today: date, tz_name: str) -> int:
    """Sum XP earned from Practice Arcade today so daily cap prevents farming."""
    events = db.scalars(
        select(XpEvent).where(
            XpEvent.user_id == user_id,
            XpEvent.source_type == "arcade",
            XpEvent.created_at >= datetime.now(timezone.utc) - timedelta(days=2),
        )
    ).all()
    total = 0
    for ev in events:
        if local_today(tz_name, ev.created_at) == today:
            total += ev.xp_amount
    return total


def _mastery_weight(score: float | None, is_weak_mistake: bool, is_due: bool) -> float:
    w = 1.0
    if is_weak_mistake:
        w += 3.0
    if is_due:
        w += 2.0
    if score is not None:
        if score < 0.65:
            w += 2.5
        elif score >= 0.85:
            w *= 0.65
    return max(0.25, w)


def _weighted_sample(items: list[Any], weights: list[float], k: int) -> list[Any]:
    if not items or k <= 0:
        return []
    pool = list(zip(items, weights))
    chosen: list[Any] = []
    for _ in range(min(k, len(pool))):
        total_w = sum(w for _, w in pool)
        r = random.uniform(0, total_w)
        acc = 0.0
        pick_idx = 0
        for idx, (_item, w) in enumerate(pool):
            acc += w
            if acc >= r:
                pick_idx = idx
                break
        chosen.append(pool.pop(pick_idx)[0])
    return chosen


def get_arcade_overview(db: Session, user_id: Any) -> ArcadeOverviewResponse:
    profile = get_or_create_profile(db, user_id)
    today = local_today(profile.timezone)
    weekly_rows = ensure_weekly_challenges(db, user_id, today)

    progress_by_game = {
        p.game_id: p
        for p in db.scalars(
            select(ArcadeProgress).where(ArcadeProgress.user_id == user_id)
        ).all()
    }

    games: list[ArcadeGameSummary] = []
    for meta in ARCADE_GAME_CATALOG:
        gid: ArcadeGameId = meta["game_id"]
        prog = progress_by_game.get(gid)
        tier = prog.unlocked_tier if prog else 1
        games.append(
            ArcadeGameSummary(
                game_id=gid,
                title=meta["title"],
                subtitle=meta["subtitle"],
                learning_goal=meta["learning_goal"],
                category=meta["category"],
                supports_timed=meta["supports_timed"],
                unlocked_tier=tier,
                unlocked_difficulty=TIER_TO_DIFFICULTY.get(tier, "beginner"),
                games_played=prog.games_played if prog else 0,
                best_score=prog.best_score if prog else 0,
                best_accuracy=prog.best_accuracy if prog else 0,
                best_streak=prog.best_streak if prog else 0,
                best_speed_ms=prog.best_speed_ms if prog else None,
            )
        )

    mastery_rows = list(
        db.scalars(select(ItemMastery).where(ItemMastery.user_id == user_id)).all()
    )
    by_skill: dict[str, list[ItemMastery]] = {k: [] for k in SKILL_LABELS}
    for m in mastery_rows:
        if m.skill in by_skill:
            by_skill[m.skill].append(m)

    skill_summaries: list[SkillMasterySummary] = []
    for sk, label in SKILL_LABELS.items():
        rows = by_skill[sk]
        avg_pct = (
            round(sum(r.mastery_score for r in rows) / len(rows) * 100)
            if rows
            else 0
        )
        skill_summaries.append(
            SkillMasterySummary(
                skill=sk,
                label=label,
                practiced_items=len(rows),
                mastered_items=sum(1 for r in rows if r.is_mastered),
                avg_mastery_pct=avg_pct,
            )
        )

    arcade_xp_today = _arcade_xp_earned_today(db, user_id, today, profile.timezone)

    return ArcadeOverviewResponse(
        games=games,
        weekly_challenges=_weekly_out(weekly_rows),
        skill_mastery=skill_summaries,
        total_mastered_items=sum(1 for m in mastery_rows if m.is_mastered),
        total_practiced_items=len(mastery_rows),
        arcade_xp_today=arcade_xp_today,
        arcade_xp_daily_cap=ARCADE_DAILY_XP_CAP,
    )


def _jlpt_levels_for_difficulty(diff: DifficultyTier, override: int | None) -> list[int]:
    if override is not None:
        return [override]
    return {
        "beginner": [5],
        "easy": [5],
        "medium": [5, 4],
        "hard": [4, 3],
        "challenge": [5, 4, 3, 2, 1],
    }[diff]


def _pick_kana_pool(
    db: Session,
    user_id: Any,
    script: str,
    difficulty: DifficultyTier,
    count: int,
) -> tuple[list[dict[str, Any]], set[int]]:
    scripts = ["hiragana", "katakana"] if script == "both" else [script]
    chars = list(
        db.scalars(
            select(KanaCharacter)
            .where(KanaCharacter.script.in_(scripts))
            .order_by(KanaCharacter.sort_order)
        ).all()
    )
    # Limit beginner to first 20 chars + learned chars so beginners aren't overwhelmed
    cards = {
        c.kana_id: c
        for c in db.scalars(select(KanaSrsCard).where(KanaSrsCard.user_id == user_id)).all()
    }
    mastery = {
        m.item_id: m.mastery_score
        for m in db.scalars(
            select(ItemMastery).where(
                ItemMastery.user_id == user_id, ItemMastery.item_type == "kana"
            )
        ).all()
    }
    mistakes = {
        m.source_item_id
        for m in db.scalars(
            select(MistakeEntry).where(
                MistakeEntry.user_id == user_id,
                MistakeEntry.item_type == "kana",
                MistakeEntry.status != "mastered",
            )
        ).all()
    }
    now = datetime.now(timezone.utc)

    max_batch = {"beginner": 4, "easy": 7, "medium": 10, "hard": 10, "challenge": 10}[difficulty]
    eligible = [
        c for c in chars if c.batch_number <= max_batch or c.id in cards
    ] or chars

    entries: list[dict[str, Any]] = []
    weights: list[float] = []
    for c in eligible:
        card = cards.get(c.id)
        is_due = bool(card and card.due_at <= now)
        entries.append(
            {
                "item_id": str(c.id),
                "character": c.character,
                "romaji": c.romaji,
                "script": c.script,
                "note": f"「{c.character}」 is pronounced \"{c.romaji}\" ({c.script}).",
                "in_srs": c.id in cards,
            }
        )
        weights.append(
            _mastery_weight(mastery.get(str(c.id)), str(c.id) in mistakes, is_due)
        )

    # At medium+, mix in dakuten, handakuten, combinations, and small っ words
    if difficulty in ("medium", "hard", "challenge"):
        ext_src = []
        if "hiragana" in scripts:
            ext_src.extend([(k, r, n, "hiragana") for k, r, n in EXTENDED_HIRAGANA])
        if "katakana" in scripts:
            ext_src.extend([(k, r, n, "katakana") for k, r, n in EXTENDED_KATAKANA])
        ext_count = min(len(ext_src), max(3, count // 2))
        for k, r, n, sc in random.sample(ext_src, k=ext_count):
            entries.append(
                {
                    "item_id": f"ext:{k}",
                    "character": k,
                    "romaji": r,
                    "script": sc,
                    "note": n,
                    "in_srs": False,
                }
            )
            weights.append(1.8)

    chosen = _weighted_sample(entries, weights, count)
    return chosen, set(cards.keys())


def _pick_vocab_items(
    db: Session,
    user_id: Any,
    difficulty: DifficultyTier,
    count: int,
    jlpt_override: int | None,
    require_examples: bool = False,
) -> tuple[list[VocabItem], set[int]]:
    levels = _jlpt_levels_for_difficulty(difficulty, jlpt_override)
    pool = list(
        db.scalars(
            select(VocabItem)
            .where(VocabItem.jlpt_level.in_(levels))
            .order_by(VocabItem.frequency_rank)
            .limit(400)
        ).all()
    )
    if require_examples:
        with_ex = [v for v in pool if v.examples]
        if len(with_ex) >= count:
            pool = with_ex

    cards = {
        c.vocab_id: c
        for c in db.scalars(select(VocabSrsCard).where(VocabSrsCard.user_id == user_id)).all()
    }
    mastery = {
        m.item_id: m.mastery_score
        for m in db.scalars(
            select(ItemMastery).where(
                ItemMastery.user_id == user_id, ItemMastery.item_type == "vocab"
            )
        ).all()
    }
    mistakes = {
        m.source_item_id
        for m in db.scalars(
            select(MistakeEntry).where(
                MistakeEntry.user_id == user_id,
                MistakeEntry.item_type == "vocab",
                MistakeEntry.status != "mastered",
            )
        ).all()
    }
    now = datetime.now(timezone.utc)

    weights = []
    for v in pool:
        card = cards.get(v.id)
        is_due = bool(card and card.due_at <= now)
        # Slightly boost already-learned words so practice reinforces real study
        base = _mastery_weight(mastery.get(str(v.id)), str(v.id) in mistakes, is_due)
        if card is not None:
            base += 1.0
        weights.append(base)

    return _weighted_sample(pool, weights, count), set(cards.keys())


def _pick_kanji_items(
    db: Session,
    user_id: Any,
    difficulty: DifficultyTier,
    count: int,
    jlpt_override: int | None,
) -> tuple[list[KanjiItem], set[int]]:
    levels = _jlpt_levels_for_difficulty(difficulty, jlpt_override)
    pool = list(
        db.scalars(
            select(KanjiItem)
            .where(KanjiItem.item_type == "kanji", KanjiItem.jlpt_level.in_(levels))
            .order_by(KanjiItem.sort_order)
            .limit(250)
        ).all()
    )
    cards = {
        c.kanji_id: c
        for c in db.scalars(select(KanjiSrsCard).where(KanjiSrsCard.user_id == user_id)).all()
    }
    mastery = {
        m.item_id: m.mastery_score
        for m in db.scalars(
            select(ItemMastery).where(
                ItemMastery.user_id == user_id, ItemMastery.item_type == "kanji"
            )
        ).all()
    }
    mistakes = {
        m.source_item_id
        for m in db.scalars(
            select(MistakeEntry).where(
                MistakeEntry.user_id == user_id,
                MistakeEntry.item_type == "kanji",
                MistakeEntry.status != "mastered",
            )
        ).all()
    }
    now = datetime.now(timezone.utc)

    weights = []
    for k in pool:
        card = cards.get(k.id)
        is_due = bool(card and card.due_at <= now)
        base = _mastery_weight(mastery.get(str(k.id)), str(k.id) in mistakes, is_due)
        if card is not None:
            base += 1.0
        weights.append(base)

    return _weighted_sample(pool, weights, count), set(cards.keys())


def build_arcade_session(
    db: Session, user_id: Any, req: ArcadeSessionRequest
) -> ArcadeSessionResponse:
    """Generate a tailored, database-backed session for any of the 9 Practice Arcade games."""
    _ensure_all_seeded(db)
    meta = next((g for g in ARCADE_GAME_CATALOG if g["game_id"] == req.game_id), ARCADE_GAME_CATALOG[0])
    count = req.question_count
    questions: list[ArcadeQuestion] = []

    if req.game_id == "kana_rush":
        picked, _ = _pick_kana_pool(db, user_id, req.script, req.difficulty, count)
        all_kana = list(db.scalars(select(KanaCharacter)).all())
        for idx, item in enumerate(picked):
            direction = "char_to_romaji" if idx % 2 == 0 or req.difficulty == "beginner" else "romaji_to_char"
            same_script = [c for c in all_kana if c.script == item["script"] and c.character != item["character"]]
            distractors = random.sample(same_script, k=min(3, len(same_script)))
            if direction == "char_to_romaji":
                opts = [item["romaji"], *[d.romaji for d in distractors]]
                random.shuffle(opts)
                questions.append(
                    ArcadeQuestion(
                        id=f"kr-{idx}",
                        format="multiple_choice",
                        item_type="kana",
                        item_id=item["item_id"],
                        skill="recognition",
                        prompt="Choose the matching sound",
                        prompt_jp=item["character"],
                        audio_text=item["character"],
                        options=opts,
                        correct_answer=item["romaji"],
                        explanation=item["note"],
                        jlpt_level=5,
                        in_srs=item["in_srs"],
                    )
                )
            else:
                opts = [item["character"], *[d.character for d in distractors]]
                random.shuffle(opts)
                questions.append(
                    ArcadeQuestion(
                        id=f"kr-{idx}",
                        format="multiple_choice",
                        item_type="kana",
                        item_id=item["item_id"],
                        skill="recognition",
                        prompt=f"Which {item['script']} character makes the sound “{item['romaji']}”?",
                        prompt_jp=item["romaji"],
                        audio_text=item["character"],
                        options=opts,
                        correct_answer=item["character"],
                        explanation=item["note"],
                        jlpt_level=5,
                        in_srs=item["in_srs"],
                    )
                )

    elif req.game_id == "kana_typing":
        picked, _ = _pick_kana_pool(db, user_id, req.script, req.difficulty, count)
        for idx, item in enumerate(picked):
            sc = "katakana" if item["script"] == "katakana" else "hiragana"
            questions.append(
                ArcadeQuestion(
                    id=f"kt-{idx}",
                    format="type_kana",
                    item_type="kana",
                    item_id=item["item_id"],
                    skill="typing",
                    prompt=f"Type the {sc} for “{item['romaji']}”",
                    prompt_jp=item["romaji"],
                    audio_text=item["character"],
                    input_mode=sc,
                    script_strict=True,
                    accepted_answers=[item["character"]],
                    correct_answer=item["character"],
                    explanation=item["note"],
                    jlpt_level=5,
                    in_srs=item["in_srs"],
                )
            )

    elif req.game_id == "vocab_match":
        rounds = max(2, min(4, count // 3))
        pair_size = 4 if req.difficulty in ("beginner", "easy") else 5
        picked, srs_ids = _pick_vocab_items(db, user_id, req.difficulty, rounds * pair_size, req.jlpt_level)
        for r in range(rounds):
            chunk = picked[r * pair_size : (r + 1) * pair_size]
            if len(chunk) < 2:
                break
            match_mode = "meaning" if r % 2 == 0 else "reading"
            pairs: list[ArcadePairItem] = []
            for v in chunk:
                right = v.meaning.split(";")[0].split("/")[0].strip() if match_mode == "meaning" else v.reading
                pairs.append(
                    ArcadePairItem(
                        left=v.word if match_mode == "reading" else (v.reading if v.jlpt_level == 5 and v.reading else v.word),
                        right=right,
                        item_type="vocab",
                        item_id=str(v.id),
                        reading=v.reading,
                    )
                )
            questions.append(
                ArcadeQuestion(
                    id=f"vm-{r}",
                    format="match_pairs",
                    item_type="vocab",
                    item_id=str(chunk[0].id),
                    skill="recognition",
                    prompt=(
                        "Match each Japanese word with its English meaning"
                        if match_mode == "meaning"
                        else "Match each Japanese word with its hiragana reading"
                    ),
                    pairs=pairs,
                    explanation="Each pair links the Japanese form directly to its reading or meaning.",
                    jlpt_level=chunk[0].jlpt_level,
                    in_srs=chunk[0].id in srs_ids,
                )
            )

    elif req.game_id == "vocab_recall":
        picked, srs_ids = _pick_vocab_items(db, user_id, req.difficulty, count, req.jlpt_level)
        hide_hints = req.difficulty in ("medium", "hard", "challenge")
        for idx, v in enumerate(picked):
            ex = v.examples[0] if v.examples else None
            ex_ja = _strip_furigana(ex.get("ja", "")) if ex else ""
            ex_en = str(ex.get("en", "")) if ex else ""
            accepted = list({x for x in [v.reading, v.word] if x})
            is_katakana = bool(v.word and all("\u30a0" <= ch <= "\u30ff" or ch == "ー" for ch in v.word))
            questions.append(
                ArcadeQuestion(
                    id=f"vr-{idx}",
                    format="type_kana",
                    item_type="vocab",
                    item_id=str(v.id),
                    skill="typing" if idx % 2 == 0 else "recall",
                    prompt=f"Type the Japanese word for “{v.meaning}”",
                    prompt_jp=v.meaning,
                    reading_hint="" if hide_hints else f"Starts with 「{v.reading[:1]}」 · {v.part_of_speech}",
                    audio_text=v.reading or v.word,
                    input_mode="katakana" if is_katakana else "hiragana",
                    script_strict=False,
                    accepted_answers=accepted,
                    correct_answer=v.reading or v.word,
                    explanation=f"{v.word} ({v.reading}) = {v.meaning} [{v.part_of_speech}, JLPT N{v.jlpt_level}]",
                    context_sentence=ex_ja,
                    context_translation=ex_en,
                    jlpt_level=v.jlpt_level,
                    in_srs=v.id in srs_ids,
                )
            )

    elif req.game_id == "kanji_builder":
        picked, srs_ids = _pick_kanji_items(db, user_id, req.difficulty, count, req.jlpt_level)
        all_kanji = list(
            db.scalars(
                select(KanjiItem).where(KanjiItem.item_type == "kanji").limit(200)
            ).all()
        )
        all_radicals = [k.radicals[0] for k in all_kanji if k.radicals]
        unique_radicals = list(dict.fromkeys(all_radicals))
        for idx, k in enumerate(picked):
            others = [o for o in all_kanji if o.id != k.id]
            mode_roll = idx % 4
            if mode_roll == 1 and k.radicals and len(unique_radicals) >= 4:
                correct_rad = k.radicals[0]
                rad_distractors = random.sample(
                    [r for r in unique_radicals if r != correct_rad], k=3
                )
                opts = [correct_rad, *rad_distractors]
                random.shuffle(opts)
                questions.append(
                    ArcadeQuestion(
                        id=f"kb-{idx}",
                        format="multiple_choice",
                        item_type="kanji",
                        item_id=str(k.id),
                        skill="recognition",
                        prompt="Which radical / building block belongs to this kanji?",
                        prompt_jp=k.character,
                        options=opts,
                        correct_answer=correct_rad,
                        explanation=f"{k.character} ({k.meaning}) uses {correct_rad}. {k.mnemonic or ''}".strip(),
                        jlpt_level=k.jlpt_level,
                        in_srs=k.id in srs_ids,
                    )
                )
            elif mode_roll == 2 and k.example_words:
                # Missing kanji inside a real vocabulary word
                word_with_k = next((w for w in k.example_words if k.character in w and len(w) >= 2), k.example_words[0])
                masked = word_with_k.replace(k.character, "＿", 1)
                distractors = random.sample(others, k=min(3, len(others)))
                opts = [k.character, *[d.character for d in distractors]]
                random.shuffle(opts)
                questions.append(
                    ArcadeQuestion(
                        id=f"kb-{idx}",
                        format="multiple_choice",
                        item_type="kanji",
                        item_id=str(k.id),
                        skill="recall",
                        prompt=f"Complete the word (hint: “{k.meaning}”)",
                        prompt_jp=masked,
                        audio_text=word_with_k,
                        options=opts,
                        correct_answer=k.character,
                        explanation=f"The full word is {word_with_k}. {k.character} means “{k.meaning}” (On: {k.onyomi or '—'} · Kun: {k.kunyomi or '—'}).",
                        jlpt_level=k.jlpt_level,
                        in_srs=k.id in srs_ids,
                    )
                )
            elif mode_roll == 3 and (k.kunyomi or k.onyomi):
                reading_raw = (k.kunyomi or k.onyomi).split("・")[0].split("、")[0].split(".")[0].strip()
                clean_reading = re.sub(r"[^ぁ-ゖァ-ヶー]", "", reading_raw)
                if clean_reading:
                    questions.append(
                        ArcadeQuestion(
                            id=f"kb-{idx}",
                            format="type_kana",
                            item_type="kanji",
                            item_id=str(k.id),
                            skill="typing",
                            prompt=f"Type a common reading for 「{k.character}」 ({k.meaning})",
                            prompt_jp=k.character,
                            reading_hint=f"Example words: {', '.join(k.example_words[:3])}" if k.example_words else "",
                            audio_text=clean_reading,
                            input_mode="hiragana",
                            script_strict=False,
                            accepted_answers=[
                                re.sub(r"[^ぁ-ゖァ-ヶー]", "", r.split(".")[0])
                                for r in re.split(r"[・、,\s]+", f"{k.kunyomi} {k.onyomi}")
                                if re.sub(r"[^ぁ-ゖァ-ヶー]", "", r.split(".")[0])
                            ]
                            or [clean_reading],
                            correct_answer=clean_reading,
                            explanation=f"{k.character} ({k.meaning}) — On'yomi: {k.onyomi or '—'} · Kun'yomi: {k.kunyomi or '—'}.",
                            jlpt_level=k.jlpt_level,
                            in_srs=k.id in srs_ids,
                        )
                    )
                    continue
                # Fallback to meaning
                distractors = random.sample(others, k=min(3, len(others)))
                opts = [k.meaning, *[d.meaning for d in distractors]]
                random.shuffle(opts)
                questions.append(
                    ArcadeQuestion(
                        id=f"kb-{idx}",
                        format="multiple_choice",
                        item_type="kanji",
                        item_id=str(k.id),
                        skill="recognition",
                        prompt="What does this kanji mean?",
                        prompt_jp=k.character,
                        options=opts,
                        correct_answer=k.meaning,
                        explanation=f"{k.character} means “{k.meaning}” ({k.stroke_count} strokes). On: {k.onyomi or '—'} · Kun: {k.kunyomi or '—'}.",
                        jlpt_level=k.jlpt_level,
                        in_srs=k.id in srs_ids,
                    )
                )
            else:
                distractors = random.sample(others, k=min(3, len(others)))
                opts = [k.meaning, *[d.meaning for d in distractors]]
                random.shuffle(opts)
                questions.append(
                    ArcadeQuestion(
                        id=f"kb-{idx}",
                        format="multiple_choice",
                        item_type="kanji",
                        item_id=str(k.id),
                        skill="recognition",
                        prompt="What does this kanji mean?",
                        prompt_jp=k.character,
                        reading_hint=f"Words: {', '.join(k.example_words[:3])}" if k.example_words else "",
                        options=opts,
                        correct_answer=k.meaning,
                        explanation=f"{k.character} means “{k.meaning}” ({k.stroke_count} strokes). On: {k.onyomi or '—'} · Kun: {k.kunyomi or '—'}.",
                        jlpt_level=k.jlpt_level,
                        in_srs=k.id in srs_ids,
                    )
                )

    elif req.game_id == "sentence_scramble":
        # Combine BEGINNER_SENTENCES + GrammarExample rows with complete token breakdowns
        candidates: list[dict[str, Any]] = []
        for s in BEGINNER_SENTENCES:
            toks = [t.text for t in s.tokens if t.text.strip()]
            if len(toks) >= 3:
                particle_notes = "; ".join(
                    f"{t.text}: {t.particle_note}" for t in s.tokens if t.is_particle and t.particle_note
                )
                candidates.append(
                    {
                        "item_type": "sentence",
                        "item_id": str(s.id),
                        "english": s.english,
                        "japanese": s.japanese,
                        "tiles": toks,
                        "explanation": particle_notes or f"Natural Japanese order: {s.japanese} ({s.english}).",
                        "jlpt_level": 5,
                    }
                )
        levels = _jlpt_levels_for_difficulty(req.difficulty, req.jlpt_level)
        g_examples = list(
            db.scalars(
                select(GrammarExample)
                .join(GrammarPoint, GrammarPoint.id == GrammarExample.grammar_point_id)
                .where(GrammarPoint.jlpt_level.in_(levels))
                .limit(60)
            ).all()
        )
        for ex in g_examples:
            toks = [str(b.get("token", "")).strip() for b in (ex.breakdown or []) if str(b.get("token", "")).strip()]
            if 3 <= len(toks) <= 7:
                candidates.append(
                    {
                        "item_type": "grammar",
                        "item_id": str(ex.grammar_point_id),
                        "english": ex.english,
                        "japanese": ex.japanese,
                        "tiles": toks,
                        "explanation": ex.explanation or f"Reading: {ex.reading} — {ex.english}",
                        "jlpt_level": ex.grammar_point.jlpt_level if ex.grammar_point else 5,
                    }
                )
        random.shuffle(candidates)
        for idx, c in enumerate(candidates[:count]):
            shuffled = list(c["tiles"])
            if len(shuffled) > 1:
                for _ in range(4):
                    random.shuffle(shuffled)
                    if shuffled != c["tiles"]:
                        break
            questions.append(
                ArcadeQuestion(
                    id=f"ss-{idx}",
                    format="sentence_order",
                    item_type=c["item_type"],
                    item_id=c["item_id"],
                    skill="grammar",
                    prompt=f"Build the Japanese sentence for: “{c['english']}”",
                    prompt_jp=c["english"],
                    audio_text=c["japanese"],
                    tiles=shuffled,
                    correct_answer=" / ".join(c["tiles"]),
                    explanation=c["explanation"],
                    context_sentence=c["japanese"],
                    context_translation=c["english"],
                    jlpt_level=c["jlpt_level"],
                )
            )

    elif req.game_id == "listening_challenge":
        picked, srs_ids = _pick_vocab_items(db, user_id, req.difficulty, count, req.jlpt_level)
        all_v = list(
            db.scalars(
                select(VocabItem).where(VocabItem.jlpt_level == 5).limit(120)
            ).all()
        )
        for idx, v in enumerate(picked):
            # Alternate listening recognition (choice) and listening transcription (type kana)
            if idx % 2 == 1 and req.difficulty != "beginner":
                is_katakana = bool(v.word and all("\u30a0" <= ch <= "\u30ff" or ch == "ー" for ch in v.word))
                questions.append(
                    ArcadeQuestion(
                        id=f"lc-{idx}",
                        format="listen_type",
                        item_type="vocab",
                        item_id=str(v.id),
                        skill="listening",
                        prompt="Listen carefully and type the Japanese word you hear",
                        audio_text=v.reading or v.word,
                        input_mode="katakana" if is_katakana else "hiragana",
                        script_strict=False,
                        accepted_answers=list({x for x in [v.reading, v.word] if x}),
                        correct_answer=v.reading or v.word,
                        explanation=f"Transcript: {v.word} ({v.reading}) — {v.meaning}.",
                        jlpt_level=v.jlpt_level,
                        in_srs=v.id in srs_ids,
                    )
                )
            else:
                distractors = random.sample([o for o in all_v if o.id != v.id], k=min(3, len(all_v) - 1))
                opts = [v.meaning, *[d.meaning for d in distractors]]
                random.shuffle(opts)
                questions.append(
                    ArcadeQuestion(
                        id=f"lc-{idx}",
                        format="listen_choice",
                        item_type="vocab",
                        item_id=str(v.id),
                        skill="listening",
                        prompt="Listen to the Japanese audio and choose its English meaning",
                        audio_text=v.reading or v.word,
                        options=opts,
                        correct_answer=v.meaning,
                        explanation=f"Transcript: {v.word} ({v.reading}) — {v.meaning}.",
                        jlpt_level=v.jlpt_level,
                        in_srs=v.id in srs_ids,
                    )
                )

    elif req.game_id == "memory_match":
        pair_count = 4 if req.difficulty == "beginner" else 6
        if req.difficulty == "beginner":
            kana_items, _ = _pick_kana_pool(db, user_id, req.script, req.difficulty, pair_count)
            pairs = [
                ArcadePairItem(
                    left=k["character"],
                    right=k["romaji"],
                    item_type="kana",
                    item_id=k["item_id"],
                    reading=k["romaji"],
                )
                for k in kana_items
            ]
            prompt = "Flip cards to match each kana character with its sound"
            item_type = "kana"
        elif req.difficulty == "hard":
            kanji_items, _ = _pick_kanji_items(db, user_id, req.difficulty, pair_count, req.jlpt_level)
            pairs = [
                ArcadePairItem(
                    left=k.character,
                    right=k.meaning.split(",")[0].strip(),
                    item_type="kanji",
                    item_id=str(k.id),
                    reading=k.kunyomi or k.onyomi,
                )
                for k in kanji_items
            ]
            prompt = "Flip cards to match each kanji with its core meaning"
            item_type = "kanji"
        else:
            vocab_items, _ = _pick_vocab_items(db, user_id, req.difficulty, pair_count, req.jlpt_level)
            pairs = [
                ArcadePairItem(
                    left=v.reading if v.jlpt_level == 5 and v.reading else v.word,
                    right=v.meaning.split(";")[0].split("/")[0].strip(),
                    item_type="vocab",
                    item_id=str(v.id),
                    reading=v.reading,
                )
                for v in vocab_items
            ]
            prompt = "Flip cards to match each Japanese word with its English meaning"
            item_type = "vocab"

        questions.append(
            ArcadeQuestion(
                id="mm-0",
                format="memory_board",
                item_type=item_type,
                item_id=pairs[0].item_id if pairs else "0",
                skill="recognition",
                prompt=prompt,
                pairs=pairs,
                explanation="All pairs matched! Visual links between Japanese and English strengthen recall.",
                jlpt_level=req.jlpt_level or 5,
            )
        )

    elif req.game_id == "mixed_practice":
        # Personalized blend: 3 kana typing/rush + 3 vocab recall + 2 kanji builder + 2 sentence scramble
        sub_specs: list[tuple[ArcadeGameId, int]] = [
            ("kana_typing", 3),
            ("vocab_recall", 3),
            ("kanji_builder", 2),
            ("sentence_scramble", 2),
        ]
        for sub_game, sub_cnt in sub_specs:
            sub_res = build_arcade_session(
                db,
                user_id,
                ArcadeSessionRequest(
                    game_id=sub_game,
                    difficulty=req.difficulty,
                    script=req.script,
                    timed=False,
                    question_count=max(4, sub_cnt),
                    jlpt_level=req.jlpt_level,
                ),
            )
            questions.extend(sub_res.questions[:sub_cnt])
        random.shuffle(questions)
        for idx, q in enumerate(questions):
            q.id = f"mp-{idx}"

    time_limit = (
        max(30, len(questions) * (10 if req.difficulty in ("beginner", "easy") else 8))
        if req.timed
        else None
    )

    return ArcadeSessionResponse(
        game_id=req.game_id,
        title=meta["title"],
        difficulty=req.difficulty,
        timed=req.timed,
        time_limit_seconds=time_limit,
        questions=questions,
    )


def _update_due_srs_if_present(
    db: Session,
    user_id: Any,
    ans: ArcadeAnswerRecord,
    now: datetime,
) -> tuple[bool, bool]:
    """
    Connect Arcade performance to SM-2 WITHOUT duplicating cards or polluting SRS:
    - Returns (srs_was_updated, already_has_srs_card).
    - Only updates an existing SM-2 card if it is already due (due_at <= now).
    """
    if not ans.item_id.isdigit():
        return False, False
    numeric_id = int(ans.item_id)
    rating = "good" if ans.is_correct else "again"

    if ans.item_type == "vocab":
        card = db.scalar(
            select(VocabSrsCard).where(
                VocabSrsCard.user_id == user_id, VocabSrsCard.vocab_id == numeric_id
            )
        )
        if card is None:
            return False, False
        if card.due_at <= now:
            ns = apply_sm2(
                Sm2State(card.state, card.ease_factor, card.interval_days, card.repetitions, card.lapses, card.due_at),
                rating=rating,
                now=now,
            )
            card.state, card.ease_factor, card.interval_days, card.repetitions, card.lapses, card.due_at = (
                ns.state, ns.ease_factor, ns.interval_days, ns.repetitions, ns.lapses, ns.due_at
            )
            card.last_reviewed_at = now
            db.add(VocabReviewLog(user_id=user_id, card_id=card.id, is_correct=ans.is_correct, rating=rating, reviewed_at=now))
            return True, True
        return False, True

    if ans.item_type == "kanji":
        card = db.scalar(
            select(KanjiSrsCard).where(
                KanjiSrsCard.user_id == user_id, KanjiSrsCard.kanji_id == numeric_id
            )
        )
        if card is None:
            return False, False
        if card.due_at <= now:
            ns = apply_sm2(
                Sm2State(card.state, card.ease_factor, card.interval_days, card.repetitions, card.lapses, card.due_at),
                rating=rating,
                now=now,
            )
            card.state, card.ease_factor, card.interval_days, card.repetitions, card.lapses, card.due_at = (
                ns.state, ns.ease_factor, ns.interval_days, ns.repetitions, ns.lapses, ns.due_at
            )
            card.last_reviewed_at = now
            db.add(KanjiReviewLog(user_id=user_id, card_id=card.id, is_correct=ans.is_correct, rating=rating, reviewed_at=now))
            return True, True
        return False, True

    if ans.item_type == "kana":
        card = db.scalar(
            select(KanaSrsCard).where(
                KanaSrsCard.user_id == user_id, KanaSrsCard.kana_id == numeric_id
            )
        )
        if card is None:
            return False, False
        if card.due_at <= now:
            ns = apply_sm2(
                Sm2State(card.state, card.ease_factor, card.interval_days, card.repetitions, card.lapses, card.due_at),
                rating=rating,
                now=now,
            )
            card.state, card.ease_factor, card.interval_days, card.repetitions, card.lapses, card.due_at = (
                ns.state, ns.ease_factor, ns.interval_days, ns.repetitions, ns.lapses, ns.due_at
            )
            card.last_reviewed_at = now
            db.add(KanaReviewLog(user_id=user_id, card_id=card.id, is_correct=ans.is_correct, rating=rating, reviewed_at=now))
            return True, True
        return False, True

    return False, False


def submit_arcade_session(
    db: Session, user_id: Any, payload: ArcadeSubmitRequest
) -> ArcadeSubmitResponse:
    """Record session results, update per-skill mastery, unlock tiers, award capped XP, and update weekly quests."""
    now = datetime.now(timezone.utc)
    profile = get_or_create_profile(db, user_id)
    today = local_today(profile.timezone, now)

    total = len(payload.answers)
    correct = sum(1 for a in payload.answers if a.is_correct)
    accuracy_pct = round((correct / total) * 100) if total > 0 else 0
    response_times = [a.response_ms for a in payload.answers if a.response_ms is not None]
    avg_ms = round(sum(response_times) / len(response_times)) if response_times else None

    srs_updated = 0
    mistakes_logged = 0
    kana_correct = 0
    vocab_correct = 0
    kanji_correct = 0

    for ans in payload.answers:
        mastery_row = record_skill_attempt(
            db,
            user_id,
            item_type=ans.item_type,
            item_id=ans.item_id,
            skill=ans.skill,
            is_correct=ans.is_correct,
            today=today,
            now_utc=now,
        )

        if ans.is_correct:
            if ans.item_type == "kana":
                kana_correct += 1
            elif ans.item_type == "vocab":
                vocab_correct += 1
            elif ans.item_type == "kanji":
                kanji_correct += 1

        updated, has_srs = _update_due_srs_if_present(db, user_id, ans, now)
        if updated:
            srs_updated += 1

        # Sensible rule for Mistake Notebook:
        # Log miss if item is already in SRS OR missed at least twice across mastery attempts.
        # Always allow correct answers to improve an existing mistake entry.
        misses_so_far = mastery_row.attempts - mastery_row.correct
        if ans.is_correct or has_srs or misses_so_far >= 2:
            entry = record_mistake_outcome(
                db,
                user_id,
                item_type=ans.item_type if ans.item_type in ("vocab", "kanji", "grammar", "sentence", "kana") else "vocab",
                item_key=f"{ans.item_type}:{ans.item_id}",
                source_item_id=ans.item_id,
                is_correct=ans.is_correct,
                prompt=ans.prompt or f"Practice {ans.item_type}",
                japanese=ans.japanese or ans.expected_answer,
                reading=ans.reading,
                expected_answer=ans.expected_answer,
                user_answer=ans.user_answer,
                explanation=ans.explanation,
                jlpt_level=ans.jlpt_level,
                category=payload.game_id,
                now_utc=now,
            )
            if not ans.is_correct and entry is not None:
                mistakes_logged += 1

    # Guess-resistant XP calculation + daily cap
    earned_today = _arcade_xp_earned_today(db, user_id, today, profile.timezone)
    remaining_cap = max(0, ARCADE_DAILY_XP_CAP - earned_today)
    tier_num = DIFFICULTY_TO_TIER[payload.difficulty]
    if total == 0 or accuracy_pct < MIN_XP_ACCURACY_PCT:
        xp_awarded = 0
        xp_note = f"Score {MIN_XP_ACCURACY_PCT}%+ accuracy to earn XP — take your time and learn from the hints!"
    else:
        raw_xp = min(40, correct * 3 + (tier_num - 1) * 3)
        xp_awarded = min(raw_xp, remaining_cap)
        if remaining_cap == 0:
            xp_note = f"Daily Practice Arcade XP cap ({ARCADE_DAILY_XP_CAP} XP) reached — mastery and personal bests still update!"
        else:
            xp_note = f"+{xp_awarded} XP earned for {accuracy_pct}% accuracy!"

    if xp_awarded > 0:
        record_meaningful_activity(
            db,
            user_id,
            source_type="arcade",
            source_id=f"{payload.game_id}:{payload.difficulty}",
            xp_amount=xp_awarded,
            is_review=srs_updated > 0,
            now_utc=now,
        )

    # Update ArcadeProgress, personal bests, and difficulty unlocks
    prog = get_or_create_arcade_progress(db, user_id, payload.game_id)
    prog.games_played += 1
    new_pb = False
    computed_score = payload.score or (correct * 100 + payload.best_streak * 25)
    if computed_score > prog.best_score:
        prog.best_score = computed_score
        new_pb = True
    if accuracy_pct > prog.best_accuracy:
        prog.best_accuracy = accuracy_pct
    if payload.best_streak > prog.best_streak:
        prog.best_streak = payload.best_streak
    if avg_ms is not None and (prog.best_speed_ms is None or avg_ms < prog.best_speed_ms):
        prog.best_speed_ms = avg_ms

    unlocked_new: DifficultyTier | None = None
    if (
        tier_num >= prog.unlocked_tier
        and prog.unlocked_tier < 5
        and accuracy_pct >= UNLOCK_ACCURACY_PCT
        and total >= UNLOCK_MIN_QUESTIONS
    ):
        prog.unlocked_tier += 1
        unlocked_new = TIER_TO_DIFFICULTY[prog.unlocked_tier]

    # Log ArcadeSession
    db.add(
        ArcadeSession(
            user_id=user_id,
            game_id=payload.game_id,
            difficulty=payload.difficulty,
            timed=payload.timed,
            total_questions=total,
            correct_count=correct,
            accuracy_pct=accuracy_pct,
            score=computed_score,
            best_streak=payload.best_streak,
            avg_response_ms=avg_ms,
            xp_awarded=xp_awarded,
            created_at=now,
        )
    )

    # Advance Weekly Challenges
    weekly_rows = ensure_weekly_challenges(db, user_id, today)
    weekly_completed: list[str] = []
    weekly_bonus_xp = 0
    for wc in weekly_rows:
        if wc.completed:
            continue
        if wc.challenge_code == "weekly_kana_50" and kana_correct > 0:
            wc.progress = min(wc.target, wc.progress + kana_correct)
        elif wc.challenge_code == "weekly_vocab_30" and vocab_correct > 0:
            wc.progress = min(wc.target, wc.progress + vocab_correct)
        elif wc.challenge_code == "weekly_kanji_25" and kanji_correct > 0:
            wc.progress = min(wc.target, wc.progress + kanji_correct)
        elif wc.challenge_code == "weekly_arcade_5" and accuracy_pct >= MIN_XP_ACCURACY_PCT and total > 0:
            wc.progress = min(wc.target, wc.progress + 1)

        if wc.progress >= wc.target and not wc.completed:
            wc.completed = True
            wc.completed_at = now
            weekly_completed.append(wc.challenge_code)
            weekly_bonus_xp += wc.xp_reward
            db.add(
                XpEvent(
                    user_id=user_id,
                    source_type="weekly_challenge",
                    source_id=wc.challenge_code,
                    xp_amount=wc.xp_reward,
                    created_at=now,
                )
            )

    if weekly_bonus_xp > 0:
        profile.total_xp += weekly_bonus_xp
        lvl, _, _ = calculate_level(profile.total_xp)
        profile.level = lvl

    db.commit()
    db.refresh(profile)

    return ArcadeSubmitResponse(
        game_id=payload.game_id,
        difficulty=payload.difficulty,
        total_questions=total,
        correct_count=correct,
        accuracy_pct=accuracy_pct,
        score=computed_score,
        best_streak=payload.best_streak,
        avg_response_ms=avg_ms,
        xp_awarded=xp_awarded + weekly_bonus_xp,
        xp_note=xp_note,
        new_personal_best=new_pb,
        unlocked_new_difficulty=unlocked_new,
        unlocked_tier=prog.unlocked_tier,
        srs_due_updated=srs_updated,
        mistakes_logged=mistakes_logged,
        weekly_challenges_completed=weekly_completed,
        total_xp=profile.total_xp,
        level=profile.level,
    )


def save_item_to_srs(
    db: Session, user_id: Any, item_type: str, item_id: int
) -> tuple[bool, str]:
    """Explicitly add a vocab/kanji/kana item to the user's SRS deck without duplicates."""
    now = datetime.now(timezone.utc)
    if item_type == "vocab":
        item = db.get(VocabItem, item_id)
        if item is None:
            raise ValueError("Vocabulary item not found")
        existing = db.scalar(
            select(VocabSrsCard).where(
                VocabSrsCard.user_id == user_id, VocabSrsCard.vocab_id == item_id
            )
        )
        if existing is not None:
            return True, f"「{item.word}」 is already in your Vocabulary review deck."
        db.add(VocabSrsCard(user_id=user_id, vocab_id=item_id, state="new", due_at=now))
        db.commit()
        return False, f"Added 「{item.word}」 to your Vocabulary review deck!"

    if item_type == "kanji":
        item = db.get(KanjiItem, item_id)
        if item is None:
            raise ValueError("Kanji item not found")
        existing = db.scalar(
            select(KanjiSrsCard).where(
                KanjiSrsCard.user_id == user_id, KanjiSrsCard.kanji_id == item_id
            )
        )
        if existing is not None:
            return True, f"「{item.character}」 is already in your Kanji review deck."
        db.add(KanjiSrsCard(user_id=user_id, kanji_id=item_id, state="new", due_at=now))
        db.commit()
        return False, f"Added 「{item.character}」 to your Kanji review deck!"

    if item_type == "kana":
        item = db.get(KanaCharacter, item_id)
        if item is None:
            raise ValueError("Kana character not found")
        existing = db.scalar(
            select(KanaSrsCard).where(
                KanaSrsCard.user_id == user_id, KanaSrsCard.kana_id == item_id
            )
        )
        if existing is not None:
            return True, f"「{item.character}」 is already in your Kana review deck."
        db.add(KanaSrsCard(user_id=user_id, kana_id=item_id, state="new", due_at=now))
        db.commit()
        return False, f"Added 「{item.character}」 to your Kana review deck!"

    raise ValueError("Unsupported item type")
