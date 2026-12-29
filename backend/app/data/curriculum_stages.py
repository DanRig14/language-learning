"""Authoritative 10-Stage Beginner-to-Conversational-Independence Curriculum Blueprint.

Maps Tulumi's existing 12 Guided Path chapters (134 lessons) into a clear pedagogical
progression without changing any existing chapter numbers, lesson slugs, or user progress:

  Recognition -> Recall -> Understanding -> Construction -> Application -> Independent Communication

Note on Stages 1–3: Chapter 1 currently contains Discovering Japanese concepts,
complete Hiragana mastery, and complete Katakana mastery. Each stage references its
exact lesson slugs so progress tracking is accurate and transparent without duplicating
or splitting existing lesson IDs.
"""

from typing import Any

PROGRESSION_PHASES: tuple[str, ...] = (
    "Recognition",
    "Recall",
    "Understanding",
    "Construction",
    "Application",
    "Independent Communication",
)

CURRICULUM_STAGES: list[dict[str, Any]] = [
    {
        "stage_number": 1,
        "title": "Discovering Japanese",
        "jp_subtitle": "日本語のしくみ",
        "goal": "Understand the three writing systems, mora rhythm, vowels, long/short sounds, and how romaji supports you at the start.",
        "progression_phase": "Recognition",
        "prerequisite_stages": [],
        "chapter_numbers": [1],
        "lesson_slugs": [
            "ch1-hiragana-vowels",
            "ch1-hiragana-sokuon-long",
        ],
        "milestone_statement": "You understand Japanese sounds, mora rhythm, and how to read your first vowels.",
        "linked_missions": [],
        "practice_routes": [
            {"label": "Listening Warm-Up", "route": "/listening"},
            {"label": "Hiragana Chart", "route": "/kana/hiragana"},
        ],
        "accent": "pink",
    },
    {
        "stage_number": 2,
        "title": "Hiragana Foundations",
        "jp_subtitle": "ひらがな基礎",
        "goal": "Recognize and read all 46 basic hiragana, voiced dakuten/handakuten, and combined y-sounds independently.",
        "progression_phase": "Recognition",
        "prerequisite_stages": [1],
        "chapter_numbers": [1],
        "lesson_slugs": [
            "ch1-hiragana-vowels",
            "ch1-hiragana-k-s-rows",
            "ch1-hiragana-t-n-rows",
            "ch1-hiragana-h-m-rows",
            "ch1-hiragana-y-r-w-n",
            "ch1-hiragana-dakuten",
            "ch1-hiragana-handakuten-combos",
            "ch1-hiragana-sokuon-long",
        ],
        "milestone_statement": "You can recognize and read core hiragana syllables, combinations, and long vowels.",
        "linked_missions": [],
        "practice_routes": [
            {"label": "Hiragana Drills", "route": "/kana/hiragana"},
            {"label": "Practice Arcade", "route": "/arcade"},
        ],
        "accent": "pink",
    },
    {
        "stage_number": 3,
        "title": "Katakana Foundations",
        "jp_subtitle": "カタカナ基礎",
        "goal": "Read katakana loanwords, long vowel marks (ー), small ッ, and everyday Japanese signs and menus.",
        "progression_phase": "Recall",
        "prerequisite_stages": [2],
        "chapter_numbers": [1],
        "lesson_slugs": [
            "ch1-katakana-rows-1-5",
            "ch1-katakana-rows-6-10",
            "ch1-katakana-long-sokuon-combos",
            "ch1-katakana-foreign-combos",
            "ch1-kana-discrimination-lab",
            "ch1-mixed-kana-fluency",
        ],
        "milestone_statement": "You can read everyday katakana words like コーヒー, ホテル, and レストラン.",
        "linked_missions": [],
        "practice_routes": [
            {"label": "Katakana Drills", "route": "/kana/katakana"},
            {"label": "Reading Library", "route": "/reading"},
        ],
        "accent": "coral",
    },
    {
        "stage_number": 4,
        "title": "First Words & Expressions",
        "jp_subtitle": "はじめのことば",
        "goal": "Build essential everyday vocabulary: greetings, pronouns, numbers, prices, dates, family, food, and places.",
        "progression_phase": "Recall",
        "prerequisite_stages": [3],
        "chapter_numbers": [2],
        "lesson_slugs": [],  # All lessons in chapter_numbers
        "milestone_statement": "You know core everyday Japanese words for greetings, numbers, food, and daily life.",
        "linked_missions": ["first-greetings", "convenience-store"],
        "practice_routes": [
            {"label": "Vocabulary Decks", "route": "/vocab"},
            {"label": "Review Studio", "route": "/review"},
        ],
        "accent": "yellow",
    },
    {
        "stage_number": 5,
        "title": "Constructing First Sentences",
        "jp_subtitle": "はじめての文づくり",
        "goal": "Learn foundational kanji radicals and build clear sentences using Japanese word order, は, が, を, に, で, の, も, and demonstratives.",
        "progression_phase": "Understanding",
        "prerequisite_stages": [4],
        "chapter_numbers": [3, 4],
        "lesson_slugs": [],
        "milestone_statement": "You understand core N5 kanji and how Japanese particles link nouns, places, and actions.",
        "linked_missions": ["coffee-shop", "asking-directions"],
        "practice_routes": [
            {"label": "Kanji Decks", "route": "/kanji"},
            {"label": "Sentence Builder", "route": "/sentences"},
        ],
        "accent": "blue",
    },
    {
        "stage_number": 6,
        "title": "Essential Grammar",
        "jp_subtitle": "きほん文法",
        "goal": "Master N5 verb groups, polite and plain conjugations, い/な adjectives, negatives, past forms, and comparisons.",
        "progression_phase": "Construction",
        "prerequisite_stages": [5],
        "chapter_numbers": [5],
        "lesson_slugs": [],
        "milestone_statement": "You can conjugate essential verbs and adjectives to describe actions, likes, and comparisons.",
        "linked_missions": ["clothing-store"],
        "practice_routes": [
            {"label": "Grammar Guide", "route": "/grammar"},
            {"label": "Writing Studio", "route": "/writing"},
        ],
        "accent": "purple",
    },
    {
        "stage_number": 7,
        "title": "Everyday Life & Communication",
        "jp_subtitle": "日常コミュニケーション",
        "goal": "Apply your vocabulary and grammar in real-life Japanese situations: self-introductions, family, food ordering, transit, and routines.",
        "progression_phase": "Application",
        "prerequisite_stages": [6],
        "chapter_numbers": [7],
        "lesson_slugs": [],
        "milestone_statement": "You can introduce yourself, order food, ask directions, and talk about everyday life politely.",
        "linked_missions": ["japanese-restaurant", "train-station", "hotel-checkin"],
        "practice_routes": [
            {"label": "Reading Library", "route": "/reading"},
            {"label": "Listening Studio", "route": "/listening"},
        ],
        "accent": "teal",
    },
    {
        "stage_number": 8,
        "title": "Expanding Communication",
        "jp_subtitle": "表現をひろげる",
        "goal": "Chain sentences with て-form, ask permission, make polite requests, give reasons, and synthesize N5 reading passages.",
        "progression_phase": "Application",
        "prerequisite_stages": [6],
        "chapter_numbers": [6, 8],
        "lesson_slugs": [],
        "milestone_statement": "You can connect multiple actions, make requests, and read complete N5 passages with confidence.",
        "linked_missions": ["making-friends", "casual-hangout"],
        "practice_routes": [
            {"label": "Reading Library", "route": "/reading"},
            {"label": "JLPT N5 Practice", "route": "/jlpt"},
        ],
        "accent": "green",
    },
    {
        "stage_number": 9,
        "title": "Developing Conversations",
        "jp_subtitle": "会話をふかめる",
        "goal": "Express ability (potential), intentions (volitional), completed/prepared states (てしまう/ておく), obligations, and purpose.",
        "progression_phase": "Application",
        "prerequisite_stages": [7, 8],
        "chapter_numbers": [9, 10],
        "lesson_slugs": [],
        "milestone_statement": "You can share plans, abilities, reasons, and multi-clause thoughts in natural conversation.",
        "linked_missions": ["visiting-doctor", "lost-item-report"],
        "practice_routes": [
            {"label": "Immersion World", "route": "/immersion"},
            {"label": "Smart Review", "route": "/review"},
        ],
        "accent": "purple",
    },
    {
        "stage_number": 10,
        "title": "Practical Conversational Independence",
        "jp_subtitle": "実践的な会話力へ",
        "goal": "Combine conditionals, conjecture, favors, casual contractions, and integrated N4 reading to handle real conversations independently.",
        "progression_phase": "Independent Communication",
        "prerequisite_stages": [9],
        "chapter_numbers": [11, 12],
        "lesson_slugs": [],
        "milestone_statement": "You have built a strong N5 + introductory N4 foundation for real, everyday Japanese conversations.",
        "linked_missions": ["workplace-help", "resolving-misunderstanding", "job-interview"],
        "practice_routes": [
            {"label": "Immersion World", "route": "/immersion"},
            {"label": "JLPT N4 Practice", "route": "/jlpt"},
        ],
        "accent": "green",
    },
]


def compute_stage_progress(
    chapters_out: list[Any],
    completed_lesson_slugs: set[str],
) -> list[dict[str, Any]]:
    """Compute honest live progress for all 10 curriculum stages from completed lesson slugs."""
    chapter_map = {ch.chapter_number: ch for ch in chapters_out}
    stages_result: list[dict[str, Any]] = []

    # First pass: compute completion counts
    stage_done_map: dict[int, bool] = {}
    raw_items: list[dict[str, Any]] = []

    for stage in CURRICULUM_STAGES:
        explicit_slugs: list[str] = stage.get("lesson_slugs", [])
        if explicit_slugs:
            total = len(explicit_slugs)
            done = sum(1 for slug in explicit_slugs if slug in completed_lesson_slugs)
        else:
            total = 0
            done = 0
            for ch_num in stage["chapter_numbers"]:
                ch = chapter_map.get(ch_num)
                if ch is not None:
                    total += ch.total_lessons
                    done += ch.completed_lessons

        is_completed = total > 0 and done >= total
        stage_done_map[stage["stage_number"]] = is_completed
        raw_items.append(
            {
                **stage,
                "completed_lessons": done,
                "total_lessons": total,
                "progress_pct": round((done / total) * 100) if total > 0 else 0,
                "is_completed": is_completed,
            }
        )

    # Second pass: assign honest status (completed / current / upcoming)
    assigned_current = False
    for item in raw_items:
        if item["is_completed"]:
            status = "completed"
        elif not assigned_current:
            status = "current"
            assigned_current = True
        else:
            status = "upcoming"
        item["status"] = status
        # Only unlock milestone statement once the stage is genuinely completed
        item["milestone_unlocked"] = item["is_completed"]
        stages_result.append(item)

    return stages_result
