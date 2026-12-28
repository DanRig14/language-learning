"""Achievement catalog and 12-chapter Guided Island Learning Path (Zero to Strong N5 + Intro N4)."""

from typing import Any

from app.data.ch1_kana_curriculum import CHAPTER_1
from app.data.ch2_vocab_curriculum import CHAPTER_2
from app.data.ch3_kanji_curriculum import CHAPTER_3
from app.data.ch4_n5_particles_curriculum import CHAPTER_4
from app.data.ch5_n5_verbs_adj_curriculum import CHAPTER_5
from app.data.ch6_n5_grammar_curriculum import CHAPTER_6
from app.data.ch7_n5_everyday_curriculum import CHAPTER_7
from app.data.ch8_n5_reading_curriculum import CHAPTER_8
from app.data.ch9_n4_potential_curriculum import CHAPTER_9
from app.data.ch10_n4_extensions_curriculum import CHAPTER_10
from app.data.ch11_n4_conditionals_curriculum import CHAPTER_11
from app.data.ch12_n4_reading_curriculum import CHAPTER_12
from app.data.lesson_exercise_builder import enrich_all_chapters

ACHIEVEMENTS_SEED: list[dict[str, Any]] = [
    # Vocabulary milestones
    {"code": "vocab_10", "category": "vocab", "title": "First 10 Words", "description": "Learn 10 vocabulary words through SRS reviews.", "badge_icon": "📘", "threshold": 10, "xp_reward": 25},
    {"code": "vocab_50", "category": "vocab", "title": "Word Collector", "description": "Learn 50 vocabulary words.", "badge_icon": "📚", "threshold": 50, "xp_reward": 50},
    {"code": "vocab_250", "category": "vocab", "title": "Core Speaker", "description": "Learn 250 vocabulary words.", "badge_icon": "🗣️", "threshold": 250, "xp_reward": 100},
    {"code": "vocab_1000", "category": "vocab", "title": "Lexicon Builder", "description": "Learn 1,000 vocabulary words.", "badge_icon": "🏛️", "threshold": 1000, "xp_reward": 200},
    # Kanji milestones
    {"code": "kanji_10", "category": "kanji", "title": "First 10 Kanji", "description": "Learn 10 radicals or kanji.", "badge_icon": "漢", "threshold": 10, "xp_reward": 25},
    {"code": "kanji_50", "category": "kanji", "title": "Kanji Apprentice", "description": "Learn 50 radicals or kanji.", "badge_icon": "🏯", "threshold": 50, "xp_reward": 60},
    {"code": "kanji_250", "category": "kanji", "title": "Kanji Scholar", "description": "Learn 250 radicals or kanji.", "badge_icon": "📜", "threshold": 250, "xp_reward": 150},
    {"code": "kanji_1000", "category": "kanji", "title": "Kanji Master", "description": "Learn 1,000 kanji.", "badge_icon": "🐉", "threshold": 1000, "xp_reward": 300},
    # Consecutive-day streak achievements
    {"code": "streak_3", "category": "streak", "title": "3-Day Spark", "description": "Maintain a 3-day learning streak.", "badge_icon": "🔥", "threshold": 3, "xp_reward": 25},
    {"code": "streak_7", "category": "streak", "title": "Weekly Flame", "description": "Maintain a 7-day learning streak.", "badge_icon": "⚡", "threshold": 7, "xp_reward": 50},
    {"code": "streak_30", "category": "streak", "title": "Monthly Dedication", "description": "Maintain a 30-day learning streak.", "badge_icon": "🌟", "threshold": 30, "xp_reward": 150},
    {"code": "streak_100", "category": "streak", "title": "Unstoppable Habit", "description": "Maintain a 100-day learning streak.", "badge_icon": "👑", "threshold": 100, "xp_reward": 350},
    # Kana & JLPT level completion achievements
    {"code": "kana_hiragana", "category": "jlpt", "title": "Hiragana Mastery", "description": "Learn all 46 basic Hiragana characters.", "badge_icon": "あ", "threshold": 46, "xp_reward": 50},
    {"code": "kana_katakana", "category": "jlpt", "title": "Katakana Mastery", "description": "Learn all 46 basic Katakana characters.", "badge_icon": "ア", "threshold": 46, "xp_reward": 50},
    {"code": "jlpt_n5", "category": "jlpt", "title": "JLPT N5 Conqueror", "description": "Learn all JLPT N5 vocabulary & kanji.", "badge_icon": "N5", "threshold": 5, "xp_reward": 150},
    {"code": "jlpt_n4", "category": "jlpt", "title": "JLPT N4 Graduate", "description": "Learn all JLPT N4 vocabulary & kanji.", "badge_icon": "N4", "threshold": 4, "xp_reward": 200},
    {"code": "jlpt_n3", "category": "jlpt", "title": "JLPT N3 Navigator", "description": "Learn all JLPT N3 vocabulary & kanji.", "badge_icon": "N3", "threshold": 3, "xp_reward": 250},
    {"code": "jlpt_n2", "category": "jlpt", "title": "JLPT N2 Fluency", "description": "Learn all JLPT N2 vocabulary & kanji.", "badge_icon": "N2", "threshold": 2, "xp_reward": 300},
    {"code": "jlpt_n1", "category": "jlpt", "title": "JLPT N1 Summit", "description": "Learn all JLPT N1 vocabulary & kanji.", "badge_icon": "N1", "threshold": 1, "xp_reward": 400},
    # Real-world communication & adventure milestones
    {"code": "first_lesson", "category": "journey", "title": "First Lesson", "description": "Complete your first guided Learning Path lesson.", "badge_icon": "🌱", "threshold": 1, "xp_reward": 20},
    {"code": "first_island", "category": "journey", "title": "First Island Completed", "description": "Complete all lessons in Island 1 (Kana Gardens).", "badge_icon": "🏝️", "threshold": 1, "xp_reward": 75},
    {"code": "first_conversation", "category": "communication", "title": "First Conversation", "description": "Finish a real-world Japanese conversation in Immersion World or Speaking Studio.", "badge_icon": "💬", "threshold": 1, "xp_reward": 40},
    {"code": "restaurant_ready", "category": "communication", "title": "Restaurant Ready", "description": "Complete the Ramen Restaurant or Coffee Shop conversation scenario.", "badge_icon": "🍜", "threshold": 1, "xp_reward": 50},
    {"code": "travel_ready", "category": "communication", "title": "Travel Ready", "description": "Complete a Train Station, Hotel, or Asking Directions scenario.", "badge_icon": "🚄", "threshold": 1, "xp_reward": 50},
    {"code": "social_builder", "category": "communication", "title": "Social Connector", "description": "Complete Making Friends or Casual Hangout in Immersion World.", "badge_icon": "🤝", "threshold": 1, "xp_reward": 50},
    {"code": "listening_beginner", "category": "listening", "title": "Listening Beginner", "description": "Complete your first Listening Studio lesson.", "badge_icon": "🎧", "threshold": 1, "xp_reward": 35},
    {"code": "first_story", "category": "reading", "title": "First Japanese Story", "description": "Finish reading a story in the Graded Reading Library.", "badge_icon": "📖", "threshold": 1, "xp_reward": 40},
]

GUIDED_CHAPTERS: list[dict[str, Any]] = [
    CHAPTER_1,
    CHAPTER_2,
    CHAPTER_3,
    CHAPTER_4,
    CHAPTER_5,
    CHAPTER_6,
    CHAPTER_7,
    CHAPTER_8,
    CHAPTER_9,
    CHAPTER_10,
    CHAPTER_11,
    CHAPTER_12,
]

enrich_all_chapters(GUIDED_CHAPTERS)

LESSON_BY_SLUG: dict[str, tuple[int, dict[str, Any]]] = {}
for _chapter in GUIDED_CHAPTERS:
    for _lesson in _chapter["lessons"]:
        LESSON_BY_SLUG[_lesson["slug"]] = (_chapter["chapter_number"], _lesson)
        for _legacy_slug in _lesson.get("legacy_slugs", []):
            LESSON_BY_SLUG.setdefault(_legacy_slug, (_chapter["chapter_number"], _lesson))

CHALLENGE_BY_SLUG: dict[str, tuple[int, dict[str, Any]]] = {}
for _chapter in GUIDED_CHAPTERS:
    if "challenge" in _chapter:
        _ch_challenge = _chapter["challenge"]
        CHALLENGE_BY_SLUG[_ch_challenge["slug"]] = (_chapter["chapter_number"], _ch_challenge)
        if _chapter["chapter_number"] <= 8:
            CHALLENGE_BY_SLUG.setdefault(
                f"ch{_chapter['chapter_number']}-challenge",
                (_chapter["chapter_number"], _ch_challenge),
            )
