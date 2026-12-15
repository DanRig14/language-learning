"""Seed data for JLPT N5–N1 Japanese vocabulary words from OpenJLPT / JMdict / Tatoeba."""

import json
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.vocab_kanji import VocabItem

SEEDS_DIR = Path(__file__).resolve().parents[2] / "seeds"
OPENJLPT_VOCAB_DIR = SEEDS_DIR / "openjlpt" / "vocab"

# (word, reading, meaning, part_of_speech, category, frequency_rank)
VOCAB_SEED_100: list[tuple[str, str, str, str, str, int]] = [
    # Fruits & Food (20)
    ("りんご", "りんご", "apple", "noun", "fruits_food", 6),
    ("みかん", "みかん", "mandarin orange", "noun", "fruits_food", 16),
    ("バナナ", "ばなな", "banana", "noun", "fruits_food", 21),
    ("いちご", "いちご", "strawberry", "noun", "fruits_food", 26),
    ("ぶどう", "ぶどう", "grapes", "noun", "fruits_food", 31),
    ("もも", "もも", "peach", "noun", "fruits_food", 36),
    ("すいか", "すいか", "watermelon", "noun", "fruits_food", 41),
    ("ご飯", "ごはん", "cooked rice / meal", "noun", "fruits_food", 2),
    ("水", "みず", "water", "noun", "fruits_food", 1),
    ("お茶", "おちゃ", "green tea", "noun", "fruits_food", 11),
    ("パン", "ぱん", "bread", "noun", "fruits_food", 22),
    ("肉", "にく", "meat", "noun", "fruits_food", 32),
    ("魚", "さかな", "fish", "noun", "fruits_food", 37),
    ("卵", "たまご", "egg", "noun", "fruits_food", 42),
    ("野菜", "やさい", "vegetable", "noun", "fruits_food", 46),
    ("果物", "くだもの", "fruit", "noun", "fruits_food", 51),
    ("牛乳", "ぎゅうにゅう", "milk", "noun", "fruits_food", 56),
    ("コーヒー", "こーひー", "coffee", "noun", "fruits_food", 61),
    ("料理", "りょうり", "cooking / dish", "noun", "fruits_food", 66),
    ("お菓子", "おかし", "snacks / sweets", "noun", "fruits_food", 71),
    # Everyday Nouns (20)
    ("人", "ひと", "person", "noun", "nouns", 3),
    ("友達", "ともだち", "friend", "noun", "nouns", 7),
    ("家", "いえ", "house / home", "noun", "nouns", 12),
    ("学校", "がっこう", "school", "noun", "nouns", 17),
    ("本", "ほん", "book", "noun", "nouns", 13),
    ("先生", "せんせい", "teacher", "noun", "nouns", 18),
    ("学生", "がくせい", "student", "noun", "nouns", 23),
    ("車", "くるま", "car", "noun", "nouns", 27),
    ("電車", "でんしゃ", "train", "noun", "nouns", 33),
    ("駅", "えき", "station", "noun", "nouns", 38),
    ("名前", "なまえ", "name", "noun", "nouns", 28),
    ("電話", "でんわ", "telephone", "noun", "nouns", 43),
    ("お金", "おかね", "money", "noun", "nouns", 47),
    ("仕事", "しごと", "work / job", "noun", "nouns", 52),
    ("部屋", "へや", "room", "noun", "nouns", 57),
    ("机", "つくえ", "desk", "noun", "nouns", 62),
    ("犬", "いぬ", "dog", "noun", "nouns", 67),
    ("猫", "ねこ", "cat", "noun", "nouns", 72),
    ("天気", "てんき", "weather", "noun", "nouns", 76),
    ("言葉", "ことば", "word / language", "noun", "nouns", 81),
    # Adjectives (20)
    ("大きい", "おおきい", "big / large", "i-adjective", "adjectives", 4),
    ("小さい", "ちいさい", "small / little", "i-adjective", "adjectives", 8),
    ("新しい", "あたらしい", "new", "i-adjective", "adjectives", 14),
    ("古い", "ふるい", "old (things)", "i-adjective", "adjectives", 24),
    ("良い", "いい", "good", "i-adjective", "adjectives", 9),
    ("悪い", "わるい", "bad", "i-adjective", "adjectives", 29),
    ("高い", "たかい", "high / expensive", "i-adjective", "adjectives", 19),
    ("安い", "やすい", "cheap / inexpensive", "i-adjective", "adjectives", 34),
    ("美味しい", "おいしい", "delicious", "i-adjective", "adjectives", 39),
    ("楽しい", "たのしい", "fun / enjoyable", "i-adjective", "adjectives", 44),
    ("難しい", "むずかしい", "difficult", "i-adjective", "adjectives", 48),
    ("易しい", "やさしい", "easy / kind", "i-adjective", "adjectives", 53),
    ("暑い", "あつい", "hot (weather)", "i-adjective", "adjectives", 58),
    ("寒い", "さむい", "cold (weather)", "i-adjective", "adjectives", 63),
    ("好き", "すき", "to like / favorite", "na-adjective", "adjectives", 49),
    ("嫌い", "きらい", "to dislike", "na-adjective", "adjectives", 68),
    ("綺麗", "きれい", "pretty / clean", "na-adjective", "adjectives", 73),
    ("静か", "しずか", "quiet", "na-adjective", "adjectives", 77),
    ("元気", "げんき", "healthy / energetic", "na-adjective", "adjectives", 82),
    ("便利", "べんり", "convenient", "na-adjective", "adjectives", 86),
    # Common Verbs (20)
    ("食べる", "たべる", "to eat", "verb", "verbs", 5),
    ("飲む", "のむ", "to drink", "verb", "verbs", 10),
    ("行く", "いく", "to go", "verb", "verbs", 15),
    ("来る", "くる", "to come", "verb", "verbs", 20),
    ("見る", "みる", "to see / watch", "verb", "verbs", 25),
    ("聞く", "きく", "to listen / ask", "verb", "verbs", 30),
    ("話す", "はなす", "to speak / talk", "verb", "verbs", 35),
    ("読む", "よむ", "to read", "verb", "verbs", 40),
    ("書く", "かく", "to write", "verb", "verbs", 45),
    ("買う", "かう", "to buy", "verb", "verbs", 50),
    ("作る", "つくる", "to make", "verb", "verbs", 54),
    ("寝る", "ねる", "to sleep", "verb", "verbs", 59),
    ("起きる", "おきる", "to wake up", "verb", "verbs", 64),
    ("勉強する", "べんきょうする", "to study", "verb", "verbs", 69),
    ("働く", "はたらく", "to work", "verb", "verbs", 74),
    ("休む", "やすむ", "to rest / take a break", "verb", "verbs", 78),
    ("会う", "あう", "to meet", "verb", "verbs", 83),
    ("待つ", "まつ", "to wait", "verb", "verbs", 87),
    ("帰る", "かえる", "to return home", "verb", "verbs", 91),
    ("分かる", "わかる", "to understand", "verb", "verbs", 95),
    # Time & Numbers (20)
    ("今日", "きょう", "today", "time", "time_numbers", 55),
    ("明日", "あした", "tomorrow", "time", "time_numbers", 60),
    ("昨日", "きのう", "yesterday", "time", "time_numbers", 65),
    ("今", "いま", "now", "time", "time_numbers", 70),
    ("朝", "あさ", "morning", "time", "time_numbers", 75),
    ("夜", "よる", "night / evening", "time", "time_numbers", 79),
    ("毎日", "まいにち", "every day", "time", "time_numbers", 80),
    ("時間", "じかん", "time / hour", "time", "time_numbers", 84),
    ("年", "とし", "year", "time", "time_numbers", 85),
    ("週", "しゅう", "week", "time", "time_numbers", 88),
    ("一", "いち", "one", "number", "time_numbers", 89),
    ("二", "に", "two", "number", "time_numbers", 90),
    ("三", "さん", "three", "number", "time_numbers", 92),
    ("四", "よん", "four", "number", "time_numbers", 93),
    ("五", "ご", "five", "number", "time_numbers", 94),
    ("六", "ろく", "six", "number", "time_numbers", 96),
    ("七", "なな", "seven", "number", "time_numbers", 97),
    ("八", "はち", "eight", "number", "time_numbers", 98),
    ("九", "きゅう", "nine", "number", "time_numbers", 99),
    ("十", "じゅう", "ten", "number", "time_numbers", 100),
]


def _extract_examples(entry: dict) -> list[dict]:
    """Keep up to 3 Tatoeba example sentences with attribution IDs."""
    raw = entry.get("examples") or []
    cleaned: list[dict] = []
    for ex in raw[:3]:
        ja = str(ex.get("ja", "")).strip()
        en = str(ex.get("en", "")).strip()
        if not ja or not en:
            continue
        cleaned.append(
            {
                "ja": ja,
                "furigana": str(ex.get("furigana") or "").strip(),
                "en": en,
                "tatoeba_id": ex.get("tatoeba_id"),
            }
        )
    return cleaned


def seed_vocab_items(db: Session) -> None:
    """Idempotently seed core N5 words and OpenJLPT N5–N1 vocabulary without overwriting SRS."""
    existing_by_word: dict[str, VocabItem] = {
        item.word: item for item in db.scalars(select(VocabItem)).all()
    }
    if len(existing_by_word) >= 5000:
        return

    to_insert: list[VocabItem] = []

    for word, reading, meaning, pos, category, rank in VOCAB_SEED_100:
        if word in existing_by_word:
            continue
        item = VocabItem(
            word=word,
            reading=reading,
            meaning=meaning,
            part_of_speech=pos,
            category=category,
            jlpt_level=5,
            frequency_rank=rank,
            source_name="core_n5",
        )
        existing_by_word[word] = item
        to_insert.append(item)

    rank_counter = 101
    level_caps: list[tuple[int, int | None]] = [
        (5, None),
        (4, None),
        (3, None),
        (2, None),
        (1, 300),
    ]

    for jlpt_level, cap in level_caps:
        file_path = OPENJLPT_VOCAB_DIR / f"n{jlpt_level}.json"
        if not file_path.exists():
            continue
        entries: list[dict] = json.loads(file_path.read_text(encoding="utf-8"))
        added_for_level = 0
        for entry in entries:
            if cap is not None and added_for_level >= cap:
                break
            word = str(entry.get("word", "")).strip()
            if not word or len(word) > 120:
                continue

            meanings = entry.get("meanings") or []
            meaning = ", ".join(str(m).strip() for m in meanings if str(m).strip())
            if not meaning:
                continue

            reading = str(entry.get("reading") or word).strip()[:120]
            pos_list = entry.get("pos") or []
            pos_str = (", ".join(str(p).strip() for p in pos_list if str(p).strip()) or "vocab")[:60]
            source_id = str(entry.get("id") or "").strip() or None
            jmdict_id = entry.get("jmdict_id")
            examples = _extract_examples(entry)

            existing = existing_by_word.get(word)
            if existing is not None:
                # Enrich existing row's trusted metadata without altering its id or SRS progress
                if not existing.source_id and source_id:
                    existing.source_name = "openjlpt"
                    existing.source_id = source_id
                if existing.jmdict_id is None and isinstance(jmdict_id, int):
                    existing.jmdict_id = jmdict_id
                if not existing.examples and examples:
                    existing.examples = examples
                continue

            item = VocabItem(
                word=word,
                reading=reading,
                meaning=meaning,
                part_of_speech=pos_str,
                category=f"n{jlpt_level}",
                jlpt_level=jlpt_level,
                frequency_rank=rank_counter,
                source_name="openjlpt",
                source_id=source_id,
                jmdict_id=jmdict_id if isinstance(jmdict_id, int) else None,
                examples=examples,
            )
            existing_by_word[word] = item
            to_insert.append(item)
            rank_counter += 1
            added_for_level += 1

    if to_insert:
        db.add_all(to_insert)
    db.commit()
