"""Seed data for all 46 basic Hiragana and 46 basic Katakana characters."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.kana import KanaCharacter

HIRAGANA_46: list[tuple[str, str]] = [
    ("あ", "a"), ("い", "i"), ("う", "u"), ("え", "e"), ("お", "o"),
    ("か", "ka"), ("き", "ki"), ("く", "ku"), ("け", "ke"), ("こ", "ko"),
    ("さ", "sa"), ("し", "shi"), ("す", "su"), ("せ", "se"), ("そ", "so"),
    ("た", "ta"), ("ち", "chi"), ("つ", "tsu"), ("て", "te"), ("と", "to"),
    ("な", "na"), ("に", "ni"), ("ぬ", "nu"), ("ね", "ne"), ("の", "no"),
    ("は", "ha"), ("ひ", "hi"), ("ふ", "fu"), ("へ", "he"), ("ほ", "ho"),
    ("ま", "ma"), ("み", "mi"), ("む", "mu"), ("め", "me"), ("も", "mo"),
    ("や", "ya"), ("ゆ", "yu"), ("よ", "yo"),
    ("ら", "ra"), ("り", "ri"), ("る", "ru"), ("れ", "re"), ("ろ", "ro"),
    ("わ", "wa"), ("を", "wo"), ("ん", "n"),
]

KATAKANA_46: list[tuple[str, str]] = [
    ("ア", "a"), ("イ", "i"), ("ウ", "u"), ("エ", "e"), ("オ", "o"),
    ("カ", "ka"), ("キ", "ki"), ("ク", "ku"), ("ケ", "ke"), ("コ", "ko"),
    ("サ", "sa"), ("シ", "shi"), ("ス", "su"), ("セ", "se"), ("ソ", "so"),
    ("タ", "ta"), ("チ", "chi"), ("ツ", "tsu"), ("テ", "te"), ("ト", "to"),
    ("ナ", "na"), ("ニ", "ni"), ("ヌ", "nu"), ("ネ", "ne"), ("ノ", "no"),
    ("ハ", "ha"), ("ヒ", "hi"), ("フ", "fu"), ("ヘ", "he"), ("ホ", "ho"),
    ("マ", "ma"), ("ミ", "mi"), ("ム", "mu"), ("メ", "me"), ("モ", "mo"),
    ("ヤ", "ya"), ("ユ", "yu"), ("ヨ", "yo"),
    ("ラ", "ra"), ("リ", "ri"), ("ル", "ru"), ("レ", "re"), ("ロ", "ro"),
    ("ワ", "wa"), ("ヲ", "wo"), ("ン", "n"),
]


def seed_kana_characters(db: Session) -> None:
    """Idempotently seed all 46 Hiragana and 46 Katakana characters."""
    existing_count = len(db.scalars(select(KanaCharacter.id)).all())
    if existing_count >= len(HIRAGANA_46) + len(KATAKANA_46):
        return

    existing_pairs = set(
        db.execute(select(KanaCharacter.script, KanaCharacter.character)).all()
    )

    to_insert: list[KanaCharacter] = []
    for script_name, items in (("hiragana", HIRAGANA_46), ("katakana", KATAKANA_46)):
        for idx, (character, romaji) in enumerate(items):
            if (script_name, character) in existing_pairs:
                continue
            to_insert.append(
                KanaCharacter(
                    script=script_name,
                    character=character,
                    romaji=romaji,
                    batch_number=(idx // 5) + 1,
                    sort_order=idx + 1,
                )
            )

    if to_insert:
        db.add_all(to_insert)
        db.commit()
