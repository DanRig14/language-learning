"""Structured curriculum for Tulumi Writing Studio.

Covers:
1. Sentence Construction (word-order scramble, particle fill-in-the-blank, free construction)
2. Guided Japanese Writing (6 structured prompts with vocabulary/grammar guides)
3. Daily Journal Prompts
"""

from __future__ import annotations

from typing import Any

SENTENCE_CONSTRUCTION_ITEMS: list[dict[str, Any]] = [
    # Word-order arrangement
    {
        "id": "sc-order-1",
        "kind": "arrange",
        "level": "beginner",
        "english": "I am a student.",
        "tokens": ["がくせい", "わたし", "です", "は"],
        "correct_japanese": "わたしはがくせいです",
        "accepted_answers": ["わたしはがくせいです", "私は学生です"],
        "grammar_explanation": "Topic (わたし) + topic particle は + predicate noun (がくせい) + polite copula です.",
    },
    {
        "id": "sc-order-2",
        "kind": "arrange",
        "level": "n5",
        "english": "I drink coffee every morning.",
        "tokens": ["のみます", "コーヒー", "まいあさ", "を"],
        "correct_japanese": "まいあさコーヒーをのみます",
        "accepted_answers": ["まいあさコーヒーをのみます", "毎朝コーヒーを飲みます"],
        "grammar_explanation": "Time word (まいあさ) comes first, then direct object + を, and the verb (のみます) always comes at the end.",
    },
    {
        "id": "sc-order-3",
        "kind": "arrange",
        "level": "n5",
        "english": "I study Japanese at the library.",
        "tokens": ["べんきょうします", "としょかん", "を", "にほんご", "で"],
        "correct_japanese": "としょかんでにほんごをべんきょうします",
        "accepted_answers": [
            "としょかんでにほんごをべんきょうします",
            "図書館で日本語を勉強します",
        ],
        "grammar_explanation": "Use で after the location where an action takes place (としょかんで), then object + を + verb.",
    },
    {
        "id": "sc-order-4",
        "kind": "arrange",
        "level": "n4",
        "english": "Because it is raining, I will take the train.",
        "tokens": ["でんしゃで", "あめが", "いきます", "ふっているので"],
        "correct_japanese": "あめがふっているのででんしゃでいきます",
        "accepted_answers": [
            "あめがふっているのででんしゃでいきます",
            "雨が降っているので電車で行きます",
        ],
        "grammar_explanation": "Reason clause (あめがふっているので) precedes the result clause (でんしゃでいきます). で marks means of transport.",
    },
    # Particle / word fill-in-the-blank
    {
        "id": "sc-blank-1",
        "kind": "fill_blank",
        "level": "n5",
        "english": "I wake up at 7 o'clock.",
        "sentence_template": "わたしは しちじ ___ おきます。",
        "options": ["に", "で", "を", "は"],
        "correct_japanese": "に",
        "accepted_answers": ["に"],
        "grammar_explanation": "Use に to mark specific points in time (しちじに = at 7 o'clock).",
    },
    {
        "id": "sc-blank-2",
        "kind": "fill_blank",
        "level": "n5",
        "english": "I eat lunch at school.",
        "sentence_template": "がっこう ___ ひるごはんを たべます。",
        "options": ["で", "に", "へ", "が"],
        "correct_japanese": "で",
        "accepted_answers": ["で"],
        "grammar_explanation": "Use で (not に) to mark the location where an active verb like たべます happens.",
    },
    {
        "id": "sc-blank-3",
        "kind": "fill_blank",
        "level": "n4",
        "english": "May I open the window?",
        "sentence_template": "まど ___ あけてもいいですか。",
        "options": ["を", "が", "に", "で"],
        "correct_japanese": "を",
        "accepted_answers": ["を"],
        "grammar_explanation": "あける (to open something) is transitive and takes the direct-object particle を.",
    },
    # Free construction (no word bank!)
    {
        "id": "sc-free-1",
        "kind": "free_construct",
        "level": "n5",
        "english": "This is a Japanese book.",
        "correct_japanese": "これはにほんごのほんです",
        "accepted_answers": [
            "これはにほんごのほんです",
            "これは日本語の本です",
            "これはにほんごの本です",
        ],
        "grammar_explanation": "これ (this) + は + にほんごのほん (Japanese book connected by の) + です.",
    },
    {
        "id": "sc-free-2",
        "kind": "free_construct",
        "level": "n5",
        "english": "I go to school by train.",
        "correct_japanese": "でんしゃでがっこうへいきます",
        "accepted_answers": [
            "でんしゃでがっこうへいきます",
            "でんしゃでがっこうにいきます",
            "電車で学校へ行きます",
            "電車で学校に行きます",
            "わたしはでんしゃでがっこうへいきます",
            "わたしはでんしゃでがっこうにいきます",
            "私は電車で学校へ行きます",
            "私は電車で学校に行きます",
        ],
        "grammar_explanation": "Means of transport takes で (でんしゃで), destination takes へ or に (がっこうへ/に), ending with いきます.",
    },
    {
        "id": "sc-free-3",
        "kind": "free_construct",
        "level": "n4",
        "english": "I want to go to Japan.",
        "correct_japanese": "にほんへいきたいです",
        "accepted_answers": [
            "にほんへいきたいです",
            "にほんにいきたいです",
            "日本へ行きたいです",
            "日本に行きたいです",
            "わたしはにほんへいきたいです",
            "わたしはにほんにいきたいです",
            "私は日本へ行きたいです",
            "私は日本に行きたいです",
        ],
        "grammar_explanation": "Attach たいです to the ます-stem (いき + たいです) to express wanting to do an action.",
    },
]

GUIDED_WRITING_PROMPTS: list[dict[str, Any]] = [
    {
        "slug": "gw-introduce-yourself",
        "title": "Introduce Yourself",
        "jp_title": "じこしょうかいを かこう",
        "level": "beginner",
        "instruction": "Write 2–3 sentences introducing your name, where you are from, and one thing you like.",
        "suggested_vocab": [
            {"word": "わたし", "reading": "わたし", "meaning": "I / me", "jlpt": 5},
            {"word": "学生", "reading": "がくせい", "meaning": "student", "jlpt": 5},
            {"word": "好き", "reading": "すき", "meaning": "like / favorite", "jlpt": 5},
            {"word": "日本語", "reading": "にほんご", "meaning": "Japanese language", "jlpt": 5},
        ],
        "grammar_patterns": ["〜は〜です", "〜からきました", "〜がすきです"],
        "natural_alternatives": [
            "はじめまして。わたしは[名前]です。アメリカからきました。にほんごのべんきょうがすきです。",
            "こんにちは、[名前]といいます。まいにちにほんごをべんきょうしています。",
        ],
    },
    {
        "slug": "gw-describe-family",
        "title": "Describe Your Family",
        "jp_title": "かぞくに ついて かこう",
        "level": "n5",
        "instruction": "Write about who is in your family, where they live, or what they are like.",
        "suggested_vocab": [
            {"word": "家族", "reading": "かぞく", "meaning": "family", "jlpt": 5},
            {"word": "母", "reading": "はは", "meaning": "my mother", "jlpt": 5},
            {"word": "父", "reading": "ちち", "meaning": "my father", "jlpt": 5},
            {"word": "やさしい", "reading": "やさしい", "meaning": "kind / gentle", "jlpt": 5},
        ],
        "grammar_patterns": ["〜人かぞくです", "〜にすんでいます", "〜はやさしいです"],
        "natural_alternatives": [
            "わたしのかぞくはよにんです。ちちとははとあにがいます。みんなやさしいです。",
            "かぞくといっしょにすんでいます。ははのりょうりがとてもおいしいです。",
        ],
    },
    {
        "slug": "gw-daily-routine",
        "title": "Explain Your Daily Routine",
        "jp_title": "まいにちの せいかつ",
        "level": "n5",
        "instruction": "Describe what time you wake up, what you do during the day, and when you go to sleep.",
        "suggested_vocab": [
            {"word": "毎日", "reading": "まいにち", "meaning": "every day", "jlpt": 5},
            {"word": "起きます", "reading": "おきます", "meaning": "wake up", "jlpt": 5},
            {"word": "朝ごはん", "reading": "あさごはん", "meaning": "breakfast", "jlpt": 5},
            {"word": "寝ます", "reading": "ねます", "meaning": "sleep", "jlpt": 5},
        ],
        "grammar_patterns": ["〜じにおきます", "それから〜ます", "〜で〜をします"],
        "natural_alternatives": [
            "まいにちしちじにおきます。あさごはんをたべてから、がっこうへいきます。",
            "よるはじゅうじごろにほんをよんで、じゅういちじにねます。",
        ],
    },
    {
        "slug": "gw-what-you-ate",
        "title": "Describe What You Ate",
        "jp_title": "きのう・きょう たべたもの",
        "level": "n5",
        "instruction": "Write about a meal you ate recently, where you ate it, and how it tasted.",
        "suggested_vocab": [
            {"word": "食べました", "reading": "たべました", "meaning": "ate (past polite)", "jlpt": 5},
            {"word": "おいしい", "reading": "おいしい", "meaning": "delicious", "jlpt": 5},
            {"word": "昼ごはん", "reading": "ひるごはん", "meaning": "lunch", "jlpt": 5},
            {"word": "飲みました", "reading": "のみました", "meaning": "drank", "jlpt": 5},
        ],
        "grammar_patterns": ["〜で〜をたべました", "とてもおいしかったです"],
        "natural_alternatives": [
            "きょうのひるごはんは、うちでラーメンをたべました。とてもおいしかったです。",
            "あさカフェでコーヒーをのんで、パンをたべました。",
        ],
    },
    {
        "slug": "gw-hobbies",
        "title": "Write About Your Hobbies",
        "jp_title": "わたしの しゅみ",
        "level": "n4",
        "instruction": "Explain what your hobby is, how often you do it, and why you enjoy it.",
        "suggested_vocab": [
            {"word": "趣味", "reading": "しゅみ", "meaning": "hobby", "jlpt": 4},
            {"word": "音楽", "reading": "おんがく", "meaning": "music", "jlpt": 5},
            {"word": "楽しい", "reading": "たのしい", "meaning": "fun / enjoyable", "jlpt": 5},
            {"word": "週末", "reading": "しゅうまつ", "meaning": "weekend", "jlpt": 4},
        ],
        "grammar_patterns": ["しゅみは〜ことです", "〜のでたのしいです"],
        "natural_alternatives": [
            "わたしのしゅみはおんがくをきくことです。しゅうまつによくききます。",
            "りょうりをつくるのがすきなので、まいしゅうあたらしいレシピをためしています。",
        ],
    },
    {
        "slug": "gw-recent-experience",
        "title": "Describe a Recent Experience",
        "jp_title": "さいきんの できごと",
        "level": "n4",
        "instruction": "Share something interesting or memorable you did recently using past tense and reasons.",
        "suggested_vocab": [
            {"word": "最近", "reading": "さいきん", "meaning": "recently", "jlpt": 4},
            {"word": "友達", "reading": "ともだち", "meaning": "friend", "jlpt": 5},
            {"word": "経験", "reading": "けいけん", "meaning": "experience", "jlpt": 4},
            {"word": "思い出", "reading": "おもいで", "meaning": "memory", "jlpt": 4},
        ],
        "grammar_patterns": ["〜たことがあります", "〜て、〜ました", "〜から/〜ので"],
        "natural_alternatives": [
            "せんしゅうともだちとこうえんへいって、しゃしんをとりました。とてもたのしいおもいでになりました。",
            "さいきんはじめてにほんのえいがをみました。すこしむずかしかったですが、おもしろかったです。",
        ],
    },
]

JOURNAL_DAILY_PROMPTS: list[dict[str, str]] = [
    {
        "slug": "journal-today",
        "title": "Today's Highlight",
        "jp_prompt": "きょう いちばん よかったことは なんですか。",
        "en_prompt": "What was the best part of your day today?",
        "level": "n5",
    },
    {
        "slug": "journal-weekend",
        "title": "Weekend Plans",
        "jp_prompt": "こんどの しゅうまつは なにを したいですか。",
        "en_prompt": "What do you want to do this coming weekend?",
        "level": "n5",
    },
    {
        "slug": "journal-japanese-goal",
        "title": "My Japanese Goal",
        "jp_prompt": "にほんごが じょうずに なったら、なにを したいですか。",
        "en_prompt": "When your Japanese improves, what do you want to do?",
        "level": "n4",
    },
    {
        "slug": "journal-free",
        "title": "Free Writing",
        "jp_prompt": "すきなことを じゆうに かいてみましょう。",
        "en_prompt": "Write freely about anything on your mind in Japanese!",
        "level": "n5",
    },
]

GUIDED_PROMPT_BY_SLUG = {p["slug"]: p for p in GUIDED_WRITING_PROMPTS}
SENTENCE_ITEM_BY_ID = {s["id"]: s for s in SENTENCE_CONSTRUCTION_ITEMS}
