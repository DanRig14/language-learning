"""Seed data for WaniKani-style Radicals (20) and OpenJLPT / KANJIDIC2 N5–N1 Kanji (1,200+)."""

import json
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.vocab_kanji import KanjiItem

SEEDS_DIR = Path(__file__).resolve().parents[2] / "seeds"
OPENJLPT_KANJI_DIR = SEEDS_DIR / "openjlpt" / "kanji"

# (character, meaning, mnemonic, stroke_count, sort_order)
RADICALS_20: list[tuple[str, str, str, int, int]] = [
    ("一", "Ground / One", "A flat horizontal line representing the ground or the number one.", 1, 1),
    ("口", "Mouth", "A square box shaped like a wide-open mouth.", 3, 2),
    ("日", "Sun / Day", "A window looking out at the bright sun.", 4, 3),
    ("月", "Moon / Month", "A crescent moon with two horizontal clouds across it.", 4, 4),
    ("木", "Tree", "A trunk with branches going out and roots going down.", 4, 5),
    ("水", "Water", "Splashes of water flying off a central stream.", 4, 6),
    ("火", "Fire", "A person waving their arms with sparks flying off.", 4, 7),
    ("土", "Earth / Dirt", "A cross planted firmly into the ground.", 3, 8),
    ("人", "Person", "Two legs walking forward like a person.", 2, 9),
    ("山", "Mountain", "Three tall peaks rising into the sky.", 3, 10),
    ("川", "River", "Three parallel streams of water flowing downward.", 3, 11),
    ("田", "Rice Field", "A square plot of land divided into four rice paddies.", 5, 12),
    ("目", "Eye", "An eye turned sideways with two lines for the iris.", 5, 13),
    ("手", "Hand", "Fingers spread out from a palm.", 4, 14),
    ("心", "Heart", "A beating heart with three drops of emotion.", 4, 15),
    ("言", "Say / Words", "Sound waves rising out of a mouth.", 7, 16),
    ("女", "Woman", "A graceful figure kneeling or dancing.", 3, 17),
    ("子", "Child", "A small child with arms stretched out.", 3, 18),
    ("力", "Power", "A flexed arm showing muscle power.", 2, 19),
    ("門", "Gate", "Two swinging doors forming a traditional gate.", 8, 20),
]

# (category, character, meaning, onyomi, kunyomi, radicals, mnemonic, stroke_count, sort_order)
KANJI_50: list[tuple[str, str, str, str, str, list[str], str, int, int]] = [
    # Level 1: Numbers & Nature (15)
    ("numbers_nature", "一", "One", "イチ", "ひと", ["Ground / One (一)"], "One single horizontal line on the ground.", 1, 1),
    ("numbers_nature", "二", "Two", "ニ", "ふた", ["Ground / One (一)"], "Two lines stacked together equals two.", 2, 2),
    ("numbers_nature", "三", "Three", "サン", "みっ", ["Ground / One (一)"], "Three horizontal lines stacked up.", 3, 3),
    ("numbers_nature", "日", "Sun / Day", "ニチ・ジツ", "ひ・か", ["Sun (日)"], "The sun rising each day.", 4, 4),
    ("numbers_nature", "月", "Moon / Month", "ゲツ・ガツ", "つき", ["Moon (月)"], "One full cycle of the moon is a month.", 4, 5),
    ("numbers_nature", "火", "Fire", "カ", "ひ", ["Fire (火)"], "Flames and sparks leaping up from a fire.", 4, 6),
    ("numbers_nature", "水", "Water", "スイ", "みず", ["Water (水)"], "Cool flowing water.", 4, 7),
    ("numbers_nature", "木", "Tree / Wood", "モク・ボク", "き・こ", ["Tree (木)"], "A sturdy tree made of wood.", 4, 8),
    ("numbers_nature", "金", "Gold / Money", "キン・コン", "かね", ["Person (人)", "Earth (土)"], "A roof covering nuggets of gold buried in the earth.", 8, 9),
    ("numbers_nature", "土", "Earth / Soil", "ド・ト", "つち", ["Earth (土)"], "Rich soil piled on the ground.", 3, 10),
    ("numbers_nature", "山", "Mountain", "サン", "やま", ["Mountain (山)"], "Three mountain peaks.", 3, 11),
    ("numbers_nature", "川", "River", "セン", "かわ", ["River (川)"], "Three flowing streams forming a river.", 3, 12),
    ("numbers_nature", "田", "Rice Field", "デン", "た", ["Rice Field (田)"], "A divided rice paddy field.", 5, 13),
    ("numbers_nature", "雨", "Rain", "ウ", "あめ", ["Ground (一)"], "Raindrops falling beneath a cloud cover.", 8, 14),
    ("numbers_nature", "花", "Flower", "カ", "はな", ["Person (亻)"], "Plants transforming into blooming flowers.", 7, 15),
    # Level 2: People & Body (15)
    ("people_body", "人", "Person", "ジン・ニン", "ひと", ["Person (人)"], "A person walking on two legs.", 2, 16),
    ("people_body", "男", "Man", "ダン・ナン", "おとこ", ["Rice Field (田)", "Power (力)"], "Power working in the rice field represents a man.", 7, 17),
    ("people_body", "女", "Woman", "ジョ・ニョ", "おんな", ["Woman (女)"], "The radical for woman itself.", 3, 18),
    ("people_body", "子", "Child", "シ・ス", "こ", ["Child (子)"], "A little child with outstretched arms.", 3, 19),
    ("people_body", "目", "Eye", "モク", "め", ["Eye (目)"], "An eye looking straight at you.", 5, 20),
    ("people_body", "口", "Mouth", "コウ・ク", "くち", ["Mouth (口)"], "An open mouth.", 3, 21),
    ("people_body", "耳", "Ear", "ジ", "みみ", ["Eye (目)"], "Shaped like a side-view of a human ear.", 6, 22),
    ("people_body", "手", "Hand", "シュ", "て", ["Hand (手)"], "A hand with spread fingers.", 4, 23),
    ("people_body", "足", "Foot / Leg", "ソク", "あし・た.りる", ["Mouth (口)"], "A kneecap above a stride—your foot and leg.", 7, 24),
    ("people_body", "心", "Heart / Mind", "シン", "こころ", ["Heart (心)"], "The beating heart and mind.", 4, 25),
    ("people_body", "力", "Power / Strength", "リョク・リキ", "ちから", ["Power (力)"], "A flexed muscle full of strength.", 2, 26),
    ("people_body", "友", "Friend", "ユウ", "とも", ["Hand (手)"], "Two hands reaching out together—a friend.", 4, 27),
    ("people_body", "父", "Father", "フ", "ちち", ["Person (人)"], "Crossed axes held by a father.", 4, 28),
    ("people_body", "母", "Mother", "ボ", "はは", ["Woman (女)"], "A nurturing mother figure.", 5, 29),
    ("people_body", "先", "Ahead / Previous", "セン", "さき", ["Earth (土)", "Person (人)"], "Legs walking ahead of the rest.", 6, 30),
    # Level 3: Time & Everyday Actions (20)
    ("actions_time", "今", "Now", "コン・キン", "いま", ["Person (人)"], "A roof capturing this exact moment—now.", 4, 31),
    ("actions_time", "時", "Time / Hour", "ジ", "とき", ["Sun (日)", "Earth (土)"], "The sun moving across a temple marks the time.", 10, 32),
    ("actions_time", "分", "Minute / Divide", "フン・ブン", "わ.ける", ["Power (力)"], "A knife dividing something into minutes or parts.", 4, 33),
    ("actions_time", "年", "Year", "ネン", "とし", ["Ground (一)"], "One harvest cycle equals one year.", 6, 34),
    ("actions_time", "本", "Book / Origin", "ホン", "もと", ["Tree (木)", "Ground (一)"], "A mark at the root of a tree—the origin (and books made of wood).", 5, 35),
    ("actions_time", "学", "Study / Learn", "ガク", "まな.ぶ", ["Child (子)"], "A child under a school roof learning.", 8, 36),
    ("actions_time", "校", "School", "コウ", "", ["Tree (木)", "Father (父)"], "Wooden buildings where people mingle—a school.", 10, 37),
    ("actions_time", "休", "Rest", "キュウ", "やす.む", ["Person (亻)", "Tree (木)"], "A person leaning against a tree is taking a rest.", 6, 38),
    ("actions_time", "見", "See / Look", "ケン", "み.る", ["Eye (目)", "Person (人)"], "An eye on legs walking around to see things.", 7, 39),
    ("actions_time", "聞", "Hear / Ask", "ブン・モン", "き.く", ["Gate (門)", "Ear (耳)"], "An ear pressed against a gate to hear what is inside.", 14, 40),
    ("actions_time", "食", "Eat / Food", "ショク", "た.べる", ["Person (人)"], "A roof over good food ready to eat.", 9, 41),
    ("actions_time", "飲", "Drink", "イン", "の.む", ["Food (食)"], "Opening wide to drink beside food.", 12, 42),
    ("actions_time", "行", "Go", "コウ・ギョウ", "い.く", ["Person (亻)"], "A crossroads street where you go.", 6, 43),
    ("actions_time", "来", "Come", "ライ", "く.る", ["Tree (木)", "Rice (米)"], "Wheat coming up from the ground.", 7, 44),
    ("actions_time", "言", "Say / Word", "ゲン・ゴン", "い.う", ["Say (言)"], "Words rising out of a mouth.", 7, 45),
    ("actions_time", "話", "Speak / Story", "ワ", "はな.す", ["Say (言)", "Mouth (口)"], "Saying words with your tongue to tell a story.", 13, 46),
    ("actions_time", "読", "Read", "ドク", "よ.む", ["Say (言)"], "Selling words that people buy to read.", 14, 47),
    ("actions_time", "書", "Write", "ショ", "か.く", ["Sun (日)"], "A brush writing words down by daylight.", 10, 48),
    ("actions_time", "買", "Buy", "バイ", "か.う", ["Eye (目)"], "A net over a shell (ancient money) used to buy things.", 12, 49),
    ("actions_time", "出", "Exit / Go Out", "シュツ", "で.る・だ.す", ["Mountain (山)"], "Two mountains stacked—pushing out to exit.", 5, 50),
]


def seed_kanji_items(db: Session) -> None:
    """Idempotently seed 20 radicals and OpenJLPT / KANJIDIC2 N5–N1 kanji."""
    existing_by_pair: dict[tuple[str, str], KanjiItem] = {
        (item.item_type, item.character): item
        for item in db.scalars(select(KanjiItem)).all()
    }
    if len(existing_by_pair) >= 1000:
        return

    to_insert: list[KanjiItem] = []

    for char, meaning, mnemonic, strokes, order in RADICALS_20:
        pair = ("radical", char)
        if pair in existing_by_pair:
            continue
        item = KanjiItem(
            item_type="radical",
            category="radicals",
            jlpt_level=0,
            character=char,
            meaning=meaning,
            onyomi="",
            kunyomi="",
            radicals=[meaning],
            mnemonic=mnemonic,
            stroke_count=strokes,
            sort_order=order,
            source_name="wanikani_radical_primer",
            source_id=f"radical:{char}",
        )
        existing_by_pair[pair] = item
        to_insert.append(item)

    for category, char, meaning, onyomi, kunyomi, rads, mnemonic, strokes, order in KANJI_50:
        pair = ("kanji", char)
        if pair in existing_by_pair:
            continue
        item = KanjiItem(
            item_type="kanji",
            category=category,
            jlpt_level=5,
            character=char,
            meaning=meaning,
            onyomi=onyomi,
            kunyomi=kunyomi,
            radicals=rads,
            mnemonic=mnemonic,
            stroke_count=strokes,
            sort_order=order,
            source_name="openjlpt",
            source_id=f"kanjidic2:{char}",
        )
        existing_by_pair[pair] = item
        to_insert.append(item)

    sort_counter = 51
    level_caps: list[tuple[int, int | None]] = [
        (5, None),
        (4, None),
        (3, None),
        (2, None),
        (1, 200),
    ]

    for target_level, cap in level_caps:
        file_path = OPENJLPT_KANJI_DIR / f"n{target_level}.json"
        if not file_path.exists():
            continue
        entries: list[dict] = json.loads(file_path.read_text(encoding="utf-8"))
        added_for_level = 0
        for entry in entries:
            if cap is not None and added_for_level >= cap:
                break
            char = str(entry.get("character", "")).strip()
            if not char:
                continue

            meanings = entry.get("meanings") or []
            if not meanings:
                continue
            meaning_str = ", ".join(str(m).strip() for m in meanings[:4] if str(m).strip())
            if not meaning_str:
                continue

            onyomi = "・".join(str(r) for r in (entry.get("onyomi") or [])[:3])[:120]
            kunyomi = "・".join(str(r) for r in (entry.get("kunyomi") or [])[:3])[:120]
            radical = str(entry.get("radical") or "").strip()
            radicals = [radical] if radical else []
            strokes = int(entry.get("strokes") or 1)
            example_words = [str(w) for w in (entry.get("words") or [])[:6]]
            source_id = f"kanjidic2:{char}"

            pair = ("kanji", char)
            existing = existing_by_pair.get(pair)
            if existing is not None:
                if not existing.source_id:
                    existing.source_name = "openjlpt"
                    existing.source_id = source_id
                if not existing.example_words and example_words:
                    existing.example_words = example_words
                continue

            item = KanjiItem(
                item_type="kanji",
                category=f"n{target_level}",
                jlpt_level=target_level,
                character=char,
                meaning=meaning_str,
                onyomi=onyomi,
                kunyomi=kunyomi,
                radicals=radicals,
                mnemonic="",
                stroke_count=strokes,
                sort_order=sort_counter,
                source_name="openjlpt",
                source_id=source_id,
                example_words=example_words,
            )
            existing_by_pair[pair] = item
            to_insert.append(item)
            sort_counter += 1
            added_for_level += 1

    if to_insert:
        db.add_all(to_insert)
    db.commit()
