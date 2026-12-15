"""Official Japan Foundation / JEES JLPT examination specifications and study roadmaps.

Note: The Japan Foundation and JEES do not publish exhaustive official vocabulary or kanji lists
for each level. Estimated study scopes below are clearly labeled as unofficial educational estimates.
"""

from __future__ import annotations

from typing import Any

JLPT_LEVEL_SPECS: dict[int, dict[str, Any]] = {
    5: {
        "level": 5,
        "code": "N5",
        "name": "JLPT N5 — Beginner",
        "jp_name": "日本語能力試験 N5（初級）",
        "difficulty_label": "Beginner",
        "description": "Understand basic Japanese used in everyday situations, slow-spoken conversations, and short passages written in hiragana, katakana, and basic kanji.",
        "prerequisites": "Hiragana & Katakana fluency (Chapter 1 of Learning Path).",
        "estimated_vocab_scope": "~800 words (unofficial estimate)",
        "estimated_kanji_scope": "~100 kanji (unofficial estimate)",
        "total_minutes": 90,
        "overall_pass_score": 80,
        "max_score": 180,
        "test_sections": [
            {"key": "vocab", "label": "Language Knowledge (Vocabulary)", "minutes": 20, "categories": ["vocab", "kanji"]},
            {"key": "grammar_reading", "label": "Language Knowledge (Grammar) & Reading", "minutes": 40, "categories": ["grammar", "reading"]},
            {"key": "listening", "label": "Listening", "minutes": 30, "categories": ["listening"]},
        ],
        "scoring_sections": [
            {"key": "lang_and_reading", "label": "Language Knowledge & Reading", "max_points": 120, "min_pass": 38, "categories": ["vocab", "kanji", "grammar", "reading"]},
            {"key": "listening", "label": "Listening", "max_points": 60, "min_pass": 19, "categories": ["listening"]},
        ],
    },
    4: {
        "level": 4,
        "code": "N4",
        "name": "JLPT N4 — Elementary",
        "jp_name": "日本語能力試験 N4（初中級）",
        "difficulty_label": "Elementary",
        "description": "Understand everyday Japanese passages, conversations spoken slowly, and core grammar including て-form, conditionals, intentions, and passive/causative basics.",
        "prerequisites": "Strong N5 foundation (~800 words, ~100 kanji, core particles & polite/plain verbs).",
        "estimated_vocab_scope": "~1,500 cumulative words (unofficial estimate)",
        "estimated_kanji_scope": "~300 cumulative kanji (unofficial estimate)",
        "total_minutes": 115,
        "overall_pass_score": 90,
        "max_score": 180,
        "test_sections": [
            {"key": "vocab", "label": "Language Knowledge (Vocabulary)", "minutes": 25, "categories": ["vocab", "kanji"]},
            {"key": "grammar_reading", "label": "Language Knowledge (Grammar) & Reading", "minutes": 55, "categories": ["grammar", "reading"]},
            {"key": "listening", "label": "Listening", "minutes": 35, "categories": ["listening"]},
        ],
        "scoring_sections": [
            {"key": "lang_and_reading", "label": "Language Knowledge & Reading", "max_points": 120, "min_pass": 38, "categories": ["vocab", "kanji", "grammar", "reading"]},
            {"key": "listening", "label": "Listening", "max_points": 60, "min_pass": 19, "categories": ["listening"]},
        ],
    },
    3: {
        "level": 3,
        "code": "N3",
        "name": "JLPT N3 — Intermediate",
        "jp_name": "日本語能力試験 N3（中級）",
        "difficulty_label": "Intermediate",
        "description": "Bridge between basic and advanced Japanese: understand everyday articles, workplace schedules, nuanced opinions, and near-natural-speed conversations.",
        "prerequisites": "Solid N4 mastery (~1,500 words, ~300 kanji, everyday conversational fluency).",
        "estimated_vocab_scope": "~3,700 cumulative words (unofficial estimate)",
        "estimated_kanji_scope": "~650 cumulative kanji (unofficial estimate)",
        "total_minutes": 140,
        "overall_pass_score": 95,
        "max_score": 180,
        "test_sections": [
            {"key": "vocab", "label": "Language Knowledge (Vocabulary)", "minutes": 30, "categories": ["vocab", "kanji"]},
            {"key": "grammar_reading", "label": "Language Knowledge (Grammar) & Reading", "minutes": 70, "categories": ["grammar", "reading"]},
            {"key": "listening", "label": "Listening", "minutes": 40, "categories": ["listening"]},
        ],
        "scoring_sections": [
            {"key": "language_knowledge", "label": "Language Knowledge (Vocab & Grammar)", "max_points": 60, "min_pass": 19, "categories": ["vocab", "kanji", "grammar"]},
            {"key": "reading", "label": "Reading", "max_points": 60, "min_pass": 19, "categories": ["reading"]},
            {"key": "listening", "label": "Listening", "max_points": 60, "min_pass": 19, "categories": ["listening"]},
        ],
    },
    2: {
        "level": 2,
        "code": "N2",
        "name": "JLPT N2 — Upper Intermediate",
        "jp_name": "日本語能力試験 N2（中上級）",
        "difficulty_label": "Upper Intermediate",
        "description": "Read newspapers, critiques, and business notices; follow natural-speed conversations, implied speaker intent, and formal keigo in varied contexts.",
        "prerequisites": "Strong N3 foundation (~3,700 words, ~650 kanji, comfortable natural-speed listening).",
        "estimated_vocab_scope": "~6,000 cumulative words (unofficial estimate)",
        "estimated_kanji_scope": "~1,000 cumulative kanji (unofficial estimate)",
        "total_minutes": 155,
        "overall_pass_score": 90,
        "max_score": 180,
        "test_sections": [
            {"key": "lang_reading", "label": "Language Knowledge (Vocab/Grammar) & Reading", "minutes": 105, "categories": ["vocab", "kanji", "grammar", "reading"]},
            {"key": "listening", "label": "Listening", "minutes": 50, "categories": ["listening"]},
        ],
        "scoring_sections": [
            {"key": "language_knowledge", "label": "Language Knowledge (Vocab & Grammar)", "max_points": 60, "min_pass": 19, "categories": ["vocab", "kanji", "grammar"]},
            {"key": "reading", "label": "Reading", "max_points": 60, "min_pass": 19, "categories": ["reading"]},
            {"key": "listening", "label": "Listening", "max_points": 60, "min_pass": 19, "categories": ["listening"]},
        ],
    },
    1: {
        "level": 1,
        "code": "N1",
        "name": "JLPT N1 — Advanced",
        "jp_name": "日本語能力試験 N1（上級）",
        "difficulty_label": "Advanced",
        "description": "Comprehend logically complex essays, abstract critiques, nuanced literary & formal broadcasts, and subtle spoken implications at full native speed.",
        "prerequisites": "Strong N2 mastery (~6,000 words, ~1,000 kanji, business/news comprehension).",
        "estimated_vocab_scope": "~10,000+ cumulative words (unofficial estimate)",
        "estimated_kanji_scope": "~2,000+ cumulative kanji (unofficial estimate)",
        "total_minutes": 165,
        "overall_pass_score": 100,
        "max_score": 180,
        "test_sections": [
            {"key": "lang_reading", "label": "Language Knowledge (Vocab/Grammar) & Reading", "minutes": 110, "categories": ["vocab", "kanji", "grammar", "reading"]},
            {"key": "listening", "label": "Listening", "minutes": 55, "categories": ["listening"]},
        ],
        "scoring_sections": [
            {"key": "language_knowledge", "label": "Language Knowledge (Vocab & Grammar)", "max_points": 60, "min_pass": 19, "categories": ["vocab", "kanji", "grammar"]},
            {"key": "reading", "label": "Reading", "max_points": 60, "min_pass": 19, "categories": ["reading"]},
            {"key": "listening", "label": "Listening", "max_points": 60, "min_pass": 19, "categories": ["listening"]},
        ],
    },
}

ROADMAP_TEMPLATE: list[dict[str, str]] = [
    {
        "step": "vocab",
        "title": "Core Level Vocabulary",
        "objective": "Recognize readings, meanings, and natural collocations in context.",
        "tulumi_route": "/vocab",
        "practice_category": "vocab",
    },
    {
        "step": "kanji",
        "title": "Level Kanji & Readings",
        "objective": "Distinguish On'yomi/Kun'yomi readings and visually similar kanji.",
        "tulumi_route": "/kanji",
        "practice_category": "kanji",
    },
    {
        "step": "grammar",
        "title": "Grammar Patterns & Sentence Structure",
        "objective": "Master particles, conjugations, conjunctions, and star-order (★) assembly.",
        "tulumi_route": "/grammar",
        "practice_category": "grammar",
    },
    {
        "step": "reading",
        "title": "Timed Reading Comprehension",
        "objective": "Extract main ideas, specific details, and inference from authentic notices & passages.",
        "tulumi_route": "/reading",
        "practice_category": "reading",
    },
    {
        "step": "listening",
        "title": "Situational Listening Comprehension",
        "objective": "Follow natural dialogues, announcements, and speaker intent without transcripts.",
        "tulumi_route": "/listening",
        "practice_category": "listening",
    },
    {
        "step": "mock",
        "title": "Diagnostic & Full Mock Examination",
        "objective": "Demonstrate consistent readiness across all sections under realistic time limits.",
        "tulumi_route": "/jlpt",
        "practice_category": "mixed",
    },
]
