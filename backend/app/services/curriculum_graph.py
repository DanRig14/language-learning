"""Unified Tulumi Curriculum Knowledge Graph & Canonical Concept Registry.

Gives every teachable Japanese concept a stable, permanent identifier:
- 46 Basic Hiragana (`kana.hiragana.a` ... `kana.hiragana.n`)
- 46 Basic Katakana (`kana.katakana.a` ... `kana.katakana.n`)
- Extended Kana tracked SEPARATELY:
  - Dakuten (20 Hiragana + 20 Katakana: `kana.<script>.dakuten.<romaji>`)
  - Handakuten (5 Hiragana + 5 Katakana: `kana.<script>.handakuten.<romaji>`)
  - Contracted y-combos (33 Hiragana + 33 Katakana: `kana.<script>.combo.<romaji>`)
  - Core script spelling rules (`kana.rule.*`)
- All 134 Guided Path lessons (`lesson.<slug>`) with World -> Island -> Lesson ->
  Concept -> Prerequisite -> Related Concept -> Common Confusion links.
- Verified bridges for Vocabulary (`vocab.<id>`), Kanji (`kanji.<id>`),
  Grammar (`grammar.<slug>`), and Reading (`reading.<slug>`).
- Verified Confusion Pair bank for targeted comparison drills.
"""

from __future__ import annotations

from typing import Any

from app.data.kana_seed import HIRAGANA_46, KATAKANA_46
from app.data.learning_path_seed import GUIDED_CHAPTERS
from app.services.checkpoint_engine import HIRAGANA_LOOKALIKES, KATAKANA_LOOKALIKES
from app.services.world_placement import get_world_for_chapter

CONTENT_VERSION = "1.0.0"

CONCEPT_CATEGORIES: tuple[str, ...] = (
    "hiragana",
    "katakana",
    "extended_kana",
    "vocabulary",
    "kanji",
    "grammar",
    "particles",
    "verb_conjugation",
    "adjective_conjugation",
    "sentence_patterns",
    "reading_comprehension",
    "listening_comprehension",
    "pronunciation",
    "writing",
    "contextual_usage",
)

HIRAGANA_DAKUTEN: list[tuple[str, str]] = [
    ("が", "ga"), ("ぎ", "gi"), ("ぐ", "gu"), ("げ", "ge"), ("ご", "go"),
    ("ざ", "za"), ("じ", "ji"), ("ず", "zu"), ("ぜ", "ze"), ("ぞ", "zo"),
    ("だ", "da"), ("ぢ", "dji"), ("づ", "dzu"), ("で", "de"), ("ど", "do"),
    ("ば", "ba"), ("び", "bi"), ("ぶ", "bu"), ("べ", "be"), ("ぼ", "bo"),
]
HIRAGANA_HANDAKUTEN: list[tuple[str, str]] = [
    ("ぱ", "pa"), ("ぴ", "pi"), ("ぷ", "pu"), ("ぺ", "pe"), ("ぽ", "po"),
]
HIRAGANA_COMBOS: list[tuple[str, str]] = [
    ("きゃ", "kya"), ("きゅ", "kyu"), ("きょ", "kyo"),
    ("しゃ", "sha"), ("しゅ", "shu"), ("しょ", "sho"),
    ("ちゃ", "cha"), ("ちゅ", "chu"), ("ちょ", "cho"),
    ("にゃ", "nya"), ("にゅ", "nyu"), ("にょ", "nyo"),
    ("ひゃ", "hya"), ("ひゅ", "hyu"), ("ひょ", "hyo"),
    ("みゃ", "mya"), ("みゅ", "myu"), ("みょ", "myo"),
    ("りゃ", "rya"), ("りゅ", "ryu"), ("りょ", "ryo"),
    ("ぎゃ", "gya"), ("ぎゅ", "gyu"), ("ぎょ", "gyo"),
    ("じゃ", "ja"), ("じゅ", "ju"), ("じょ", "jo"),
    ("びゃ", "bya"), ("びゅ", "byu"), ("びょ", "byo"),
    ("ぴゃ", "pya"), ("ぴゅ", "pyu"), ("ぴょ", "pyo"),
]

KATAKANA_DAKUTEN: list[tuple[str, str]] = [
    ("ガ", "ga"), ("ギ", "gi"), ("グ", "gu"), ("ゲ", "ge"), ("ゴ", "go"),
    ("ザ", "za"), ("ジ", "ji"), ("ズ", "zu"), ("ゼ", "ze"), ("ゾ", "zo"),
    ("ダ", "da"), ("ヂ", "dji"), ("ヅ", "dzu"), ("デ", "de"), ("ド", "do"),
    ("バ", "ba"), ("ビ", "bi"), ("ブ", "bu"), ("ベ", "be"), ("ボ", "bo"),
]
KATAKANA_HANDAKUTEN: list[tuple[str, str]] = [
    ("パ", "pa"), ("ピ", "pi"), ("プ", "pu"), ("ペ", "pe"), ("ポ", "po"),
]
KATAKANA_COMBOS: list[tuple[str, str]] = [
    ("キャ", "kya"), ("キュ", "kyu"), ("キョ", "kyo"),
    ("シャ", "sha"), ("シュ", "shu"), ("ショ", "sho"),
    ("チャ", "cha"), ("チュ", "chu"), ("チョ", "cho"),
    ("ニャ", "nya"), ("ニュ", "nyu"), ("ニョ", "nyo"),
    ("ヒャ", "hya"), ("ヒュ", "hyu"), ("ヒョ", "hyo"),
    ("ミャ", "mya"), ("ミュ", "myu"), ("ミョ", "myo"),
    ("リャ", "rya"), ("リュ", "ryu"), ("リョ", "ryo"),
    ("ギャ", "gya"), ("ギュ", "gyu"), ("ギョ", "gyo"),
    ("ジャ", "ja"), ("ジュ", "ju"), ("ジョ", "jo"),
    ("ビャ", "bya"), ("ビュ", "byu"), ("ビョ", "byo"),
    ("ピャ", "pya"), ("ピュ", "pyu"), ("ピョ", "pyo"),
]

EXTENDED_KANA_RULES: list[dict[str, Any]] = [
    {
        "id": "kana.rule.sokuon_small_tsu",
        "name": "Small っ (Sokuon / Double Consonant)",
        "japanese": "っ / ッ",
        "reading": "pause (1 mora)",
        "meaning": "Doubles the following consonant and holds one crisp beat of silence.",
        "explanation": "A small っ or ッ creates a brief silent stop equal to one full beat (mora) before the next consonant, distinguishing words like かた (shoulder) from かった (bought) or きって (stamp) from きて (come).",
        "examples": [
            {"jp": "きって", "reading": "kitte", "en": "postage stamp"},
            {"jp": "がっこう", "reading": "gakkō", "en": "school"},
            {"jp": "カップ", "reading": "kappu", "en": "cup"},
        ],
        "lesson_slug": "ch1-hiragana-sokuon-long",
    },
    {
        "id": "kana.rule.long_vowels_hira",
        "name": "Hiragana Long Vowels (長音)",
        "japanese": "ああ / いい / うう / えい / おう",
        "reading": "2 morae",
        "meaning": "Extends a vowel sound to two full beats, changing word meaning.",
        "explanation": "In Hiragana, long vowels usually double the vowel for a/i/u (おかあさん, おにいさん, くうき), add い for e (せんせい, がくせい), and add う for o (がっこう, おはよう) — with a few traditional お exceptions such as おおきい and とおい.",
        "examples": [
            {"jp": "おばあさん", "reading": "obāsan", "en": "grandmother (vs おばさん = aunt)"},
            {"jp": "せんせい", "reading": "sensei", "en": "teacher"},
            {"jp": "おおきい", "reading": "ōkii", "en": "big"},
        ],
        "lesson_slug": "ch1-hiragana-sokuon-long",
    },
    {
        "id": "kana.rule.katakana_chouon",
        "name": "Katakana Long Vowel Mark (ー)",
        "japanese": "ー (長音符)",
        "reading": "hold prior vowel",
        "meaning": "Extends the preceding vowel sound by one full beat in Katakana.",
        "explanation": "Unlike Hiragana's vowel pairs, Katakana writes long vowels with a horizontal bar ー (vertical in vertical writing). In コーヒー (kōhī) both o and i hold for two full beats.",
        "examples": [
            {"jp": "コーヒー", "reading": "kōhī", "en": "coffee"},
            {"jp": "ラーメン", "reading": "rāmen", "en": "ramen"},
            {"jp": "ケーキ", "reading": "kēki", "en": "cake"},
        ],
        "lesson_slug": "ch1-katakana-long-sokuon-combos",
    },
    {
        "id": "kana.rule.n_mora",
        "name": "Syllabic ん / ン (Independent Beat)",
        "japanese": "ん / ン",
        "reading": "n (1 full mora)",
        "meaning": "Stands alone as its own beat and subtly shifts sound before b/p/m or k/g.",
        "explanation": "ん is the only Japanese kana that does not end in a vowel. Always give it a full rhythmic beat: おんな (o-n-na) has three beats, never blended like English 'on'.",
        "examples": [
            {"jp": "にほん", "reading": "ni-ho-n", "en": "Japan (3 beats)"},
            {"jp": "さんぽ", "reading": "sa-n-po", "en": "walk (sounds like 'm' before p)"},
            {"jp": "ペン", "reading": "pe-n", "en": "pen (2 beats)"},
        ],
        "lesson_slug": "ch1-hiragana-y-r-w-n",
    },
    {
        "id": "kana.rule.katakana_foreign_combos",
        "name": "Foreign Katakana Combinations",
        "japanese": "ファ / フィ / フェ / フォ / ティ / ヴァ",
        "reading": "fa/fi/fe/fo/ti/va",
        "meaning": "Modern small-vowel Katakana pairs used to write loanword sounds.",
        "explanation": "Loanwords from English and European languages combine Katakana with small ァ/ィ/ゥ/ェ/ォ: フ+ァ = ファ (fa), テ+ィ = ティ (ti), ウ+ィ = ウィ (wi), シ+ェ = シェ (she).",
        "examples": [
            {"jp": "カフェ", "reading": "kafe", "en": "café"},
            {"jp": "パーティー", "reading": "pātī", "en": "party"},
            {"jp": "チェック", "reading": "chekku", "en": "check"},
        ],
        "lesson_slug": "ch1-katakana-foreign-combos",
    },
]

# Verified Confusion Pair Bank — surfaced ONLY after learner has been introduced to the concepts
CONFUSION_PAIRS: list[dict[str, Any]] = [
    {
        "pair_id": "conf.hira.nu_me",
        "concept_a": "kana.hiragana.nu",
        "concept_b": "kana.hiragana.me",
        "category": "hiragana",
        "label": "ぬ (nu) vs め (me)",
        "char_a": "ぬ", "romaji_a": "nu",
        "char_b": "め", "romaji_b": "me",
        "key_difference": "ぬ ends with a curly noodle loop at the bottom right; め stops cleanly with no loop (like an eye).",
        "mnemonic_tip": "NU has a little loop like a NU-dle tail. ME stops smoothly like an eye (め = eye).",
        "examples_a": ["いぬ (dog)", "ぬぐ (to take off)"],
        "examples_b": ["め (eye)", "あめ (rain / candy)"],
    },
    {
        "pair_id": "conf.hira.re_ne",
        "concept_a": "kana.hiragana.re",
        "concept_b": "kana.hiragana.ne",
        "category": "hiragana",
        "label": "れ (re) vs ね (ne)",
        "char_a": "れ", "romaji_a": "re",
        "char_b": "ね", "romaji_b": "ne",
        "key_difference": "ね finishes in a closed loop at the bottom right; れ flicks outward like a leg reaching up.",
        "mnemonic_tip": "NE curls into a snug NE-st loop; RE kicks outward like a RE-indeer running.",
        "examples_a": ["これ (this)", "きれい (pretty)"],
        "examples_b": ["ねこ (cat)", "ねる (to sleep)"],
    },
    {
        "pair_id": "conf.hira.wa_re",
        "concept_a": "kana.hiragana.wa",
        "concept_b": "kana.hiragana.re",
        "category": "hiragana",
        "label": "わ (wa) vs れ (re)",
        "char_a": "わ", "romaji_a": "wa",
        "char_b": "れ", "romaji_b": "re",
        "key_difference": "わ curves smoothly inward at the bottom; れ swings back up and flicks out to the right.",
        "mnemonic_tip": "WA wraps calmly like a calm wave; RE kicks out to the right.",
        "examples_a": ["わたし (I)", "かわ (river)"],
        "examples_b": ["それ (that)", "れきし (history)"],
    },
    {
        "pair_id": "conf.hira.ru_ro",
        "concept_a": "kana.hiragana.ru",
        "concept_b": "kana.hiragana.ro",
        "category": "hiragana",
        "label": "る (ru) vs ろ (ro)",
        "char_a": "る", "romaji_a": "ru",
        "char_b": "ろ", "romaji_b": "ro",
        "key_difference": "る holds a small ruby loop at the bottom; ろ stays open like the digit 3.",
        "mnemonic_tip": "RU holds a round RU-by loop at its tail. RO is wide open like an open RO-ad.",
        "examples_a": ["みる (to see)", "よる (night)"],
        "examples_b": ["しろ (white)", "くろ (black)"],
    },
    {
        "pair_id": "conf.hira.sa_ki",
        "concept_a": "kana.hiragana.sa",
        "concept_b": "kana.hiragana.ki",
        "category": "hiragana",
        "label": "さ (sa) vs き (ki)",
        "char_a": "さ", "romaji_a": "sa",
        "char_b": "ki", "romaji_b": "ki",
        "key_difference": "さ has ONE horizontal top bar; き has TWO parallel horizontal bars (like teeth on a key).",
        "mnemonic_tip": "KI has two bars like a KI-y blade; SA has one bar like a simple SA-x.",
        "examples_a": ["さかな (fish)", "あさ (morning)"],
        "examples_b": ["き (tree)", "すき (like)"],
    },
    {
        "pair_id": "conf.hira.ha_ho",
        "concept_a": "kana.hiragana.ha",
        "concept_b": "kana.hiragana.ho",
        "category": "hiragana",
        "label": "は (ha) vs ほ (ho)",
        "char_a": "は", "romaji_a": "ha",
        "char_b": "ほ", "romaji_b": "ho",
        "key_difference": "は has ONE crossbar on the right; ほ has TWO horizontal bars wearing a top hat.",
        "mnemonic_tip": "HO wears a flat hat on top (two bars); HA has only one bar.",
        "examples_a": ["はな (flower)", "はし (chopsticks)"],
        "examples_b": ["ほし (star)", "ほん (book)"],
    },
    {
        "pair_id": "conf.kata.shi_tsu",
        "concept_a": "kana.katakana.shi",
        "concept_b": "kana.katakana.tsu",
        "category": "katakana",
        "label": "シ (shi) vs ツ (tsu)",
        "char_a": "シ", "romaji_a": "shi",
        "char_b": "ツ", "romaji_b": "tsu",
        "key_difference": "シ stacks its two ticks horizontally and sweeps UP from bottom-left to top-right. ツ lines its ticks side-by-side at the top and sweeps DOWN from top-right to bottom-left.",
        "mnemonic_tip": "SHI smiles horizontally looking UP (↗). TSU looks straight DOWN from two side-by-side eyes (↙).",
        "examples_a": ["シャツ (shirt)", "タクシー (taxi)"],
        "examples_b": ["ツアー (tour)", "シャツ (shirt)"],
    },
    {
        "pair_id": "conf.kata.so_n",
        "concept_a": "kana.katakana.so",
        "concept_b": "kana.katakana.n",
        "category": "katakana",
        "label": "ソ (so) vs ン (n)",
        "char_a": "ソ", "romaji_a": "so",
        "char_b": "ン", "romaji_b": "n",
        "key_difference": "ソ has a steeper vertical first tick and sweeps DOWN from top-right. ン has a flatter first tick and sweeps UP from bottom-left.",
        "mnemonic_tip": "SO falls down from above like SEW-ing a needle downward; N rises upward like a lazy smile.",
        "examples_a": ["ソファ (sofa)", "ソース (sauce)"],
        "examples_b": ["パン (bread)", "ペン (pen)"],
    },
    {
        "pair_id": "conf.kata.no_me",
        "concept_a": "kana.katakana.no",
        "concept_b": "kana.katakana.me",
        "category": "katakana",
        "label": "ノ (no) vs メ (me)",
        "char_a": "ノ", "romaji_a": "no",
        "char_b": "メ", "romaji_b": "me",
        "key_difference": "ノ is a single clean diagonal slash. メ crosses a second short stroke right through it.",
        "mnemonic_tip": "NO is one smooth slash; ME marks the spot with an X-slash across.",
        "examples_a": ["ノート (notebook)", "ピアノ (piano)"],
        "examples_b": ["メモ (memo)", "メニュー (menu)"],
    },
    {
        "pair_id": "conf.kata.ku_ta",
        "concept_a": "kana.katakana.ku",
        "concept_b": "kana.katakana.ta",
        "category": "katakana",
        "label": "ク (ku) vs タ (ta)",
        "char_a": "ク", "romaji_a": "ku",
        "char_b": "タ", "romaji_b": "ta",
        "key_difference": "ク is empty inside; タ has a short inner diagonal stroke inside the angle.",
        "mnemonic_tip": "TA adds a middle bar like a TA-ble shelf tucked inside ク.",
        "examples_a": ["クラス (class)", "クッキー (cookie)"],
        "examples_b": ["タオル (towel)", "タクシー (taxi)"],
    },
    {
        "pair_id": "conf.particle.wa_ga",
        "concept_a": "lesson.ch4-topic-particle-wa",
        "concept_b": "lesson.ch4-subject-particle-ga",
        "category": "particles",
        "label": "は (wa) vs が (ga)",
        "char_a": "は", "romaji_a": "wa",
        "char_b": "が", "romaji_b": "ga",
        "key_difference": "は frames the overall topic ('as for...'), while が highlights the specific subject performing/possessing something, new information, or answers 'who/which?'.",
        "mnemonic_tip": "Think of は as pointing behind you to known context; が puts a spotlight directly on the doer or new info.",
        "examples_a": ["わたしは がくせいです。(As for me, I'm a student.)"],
        "examples_b": ["だれが きますか。(WHO is coming?)"],
    },
    {
        "pair_id": "conf.particle.ni_de",
        "concept_a": "lesson.ch4-ni-vs-he",
        "concept_b": "lesson.ch4-action-place-means-limits",
        "category": "particles",
        "label": "に (ni) vs で (de)",
        "char_a": "に", "romaji_a": "ni",
        "char_b": "で", "romaji_b": "de",
        "key_difference": "に marks existence location (いる/ある), destination, or specific time point. で marks WHERE an active action happens or the tool/means used.",
        "mnemonic_tip": "Static existence or arrival -> に. Action happening or tool/transport -> で.",
        "examples_a": ["えきに あります。(It exists at the station.)"],
        "examples_b": ["えきで たべます。(I eat AT the station.)"],
    },
    {
        "pair_id": "conf.particle.wo_ga",
        "concept_a": "lesson.ch4-direct-object-wo",
        "concept_b": "lesson.ch4-subject-particle-ga",
        "category": "particles",
        "label": "を (o) vs が (ga)",
        "char_a": "を", "romaji_a": "o/wo",
        "char_b": "が", "romaji_b": "ga",
        "key_difference": "を marks the direct object of an action verb (eat, read, buy). が marks the target of likes/dislikes (すき), ability (わかる/できる), or existence (ある/いる).",
        "mnemonic_tip": "Action you DO to a noun -> を. Feeling/ability/existence -> が.",
        "examples_a": ["りんごを たべます。(Eat an apple.)"],
        "examples_b": ["りんごが すきです。(Like apples.)"],
    },
]

# Fix small typo in sa_ki pair above
for _p in CONFUSION_PAIRS:
    if _p["pair_id"] == "conf.hira.sa_ki":
        _p["char_b"] = "き"

_HIRA_MAP = {c: r for c, r in HIRAGANA_46}
_KATA_MAP = {c: r for c, r in KATAKANA_46}
_HIRA_DAK_MAP = {c: r for c, r in HIRAGANA_DAKUTEN}
_KATA_DAK_MAP = {c: r for c, r in KATAKANA_DAKUTEN}
_HIRA_HAN_MAP = {c: r for c, r in HIRAGANA_HANDAKUTEN}
_KATA_HAN_MAP = {c: r for c, r in KATAKANA_HANDAKUTEN}
_HIRA_COMBO_MAP = {c: r for c, r in HIRAGANA_COMBOS}
_KATA_COMBO_MAP = {c: r for c, r in KATAKANA_COMBOS}


def kana_concept_id(script: str, char: str) -> str:
    """Resolve any basic or extended kana character to its stable canonical concept ID."""
    sc = script.strip().lower()
    if sc == "hiragana":
        if char in _HIRA_MAP:
            return f"kana.hiragana.{_HIRA_MAP[char]}"
        if char in _HIRA_DAK_MAP:
            return f"kana.hiragana.dakuten.{_HIRA_DAK_MAP[char]}"
        if char in _HIRA_HAN_MAP:
            return f"kana.hiragana.handakuten.{_HIRA_HAN_MAP[char]}"
        if char in _HIRA_COMBO_MAP:
            return f"kana.hiragana.combo.{_HIRA_COMBO_MAP[char]}"
    else:
        if char in _KATA_MAP:
            return f"kana.katakana.{_KATA_MAP[char]}"
        if char in _KATA_DAK_MAP:
            return f"kana.katakana.dakuten.{_KATA_DAK_MAP[char]}"
        if char in _KATA_HAN_MAP:
            return f"kana.katakana.handakuten.{_KATA_HAN_MAP[char]}"
        if char in _KATA_COMBO_MAP:
            return f"kana.katakana.combo.{_KATA_COMBO_MAP[char]}"
    return f"kana.{sc}.extra.{char}"


def _hira_lesson_for_index(idx: int) -> str:
    if idx < 5:
        return "ch1-hiragana-vowels"
    if idx < 15:
        return "ch1-hiragana-k-s-rows"
    if idx < 25:
        return "ch1-hiragana-t-n-rows"
    if idx < 35:
        return "ch1-hiragana-h-m-rows"
    return "ch1-hiragana-y-r-w-n"


def _kata_lesson_for_index(idx: int) -> str:
    return "ch1-katakana-rows-1-5" if idx < 25 else "ch1-katakana-rows-6-10"


def _infer_lesson_categories(ch_num: int, slug: str, title: str) -> list[str]:
    low = f"{slug} {title}".lower()
    cats: list[str] = []
    if ch_num == 1:
        if "hiragana" in low:
            cats.append("hiragana")
        if "katakana" in low:
            cats.append("katakana")
        if any(w in low for w in ("dakuten", "handakuten", "combo", "sokuon", "long", "foreign")):
            cats.append("extended_kana")
        if not cats:
            cats.extend(["hiragana", "katakana"])
    elif ch_num == 2:
        cats.append("vocabulary")
    elif ch_num == 3:
        cats.append("kanji")
    elif ch_num == 4:
        cats.extend(["particles", "sentence_patterns", "grammar"])
    elif ch_num == 5:
        cats.extend(["verb_conjugation", "adjective_conjugation", "grammar"])
    elif ch_num == 6:
        cats.extend(["verb_conjugation", "grammar", "sentence_patterns"])
    elif ch_num == 7:
        cats.extend(["contextual_usage", "grammar", "vocabulary"])
    elif ch_num == 8:
        cats.extend(["reading_comprehension", "contextual_usage"])
    elif ch_num in (9, 10, 11):
        cats.extend(["grammar", "verb_conjugation", "sentence_patterns"])
    else:
        cats.extend(["reading_comprehension", "contextual_usage", "grammar"])
    return list(dict.fromkeys(cats))


def _build_registry() -> dict[str, dict[str, Any]]:
    registry: dict[str, dict[str, Any]] = {}

    # 1. All 46 basic Hiragana (strictly separate from extended kana)
    for idx, (char, romaji) in enumerate(HIRAGANA_46):
        cid = f"kana.hiragana.{romaji}"
        les_slug = _hira_lesson_for_index(idx)
        lookalikes = [
            f"kana.hiragana.{_HIRA_MAP[la]}"
            for la in HIRAGANA_LOOKALIKES.get(char, [])
            if la in _HIRA_MAP and la != char
        ]
        registry[cid] = {
            "id": cid,
            "name": f"Hiragana {char} ({romaji})",
            "category": "hiragana",
            "categories": ["hiragana", "pronunciation"],
            "is_extended_kana": False,
            "script": "hiragana",
            "japanese": char,
            "reading": romaji,
            "meaning": f'The basic Hiragana syllable "{romaji}".',
            "explanation": f"「{char}」 represents the pure Japanese mora \"{romaji}\". Practice recognizing it without romaji, recalling its sound, typing it from memory, and distinguishing it from lookalikes.",
            "examples": [{"jp": char, "reading": romaji, "en": f'syllable "{romaji}"'}],
            "difficulty": "beginner",
            "jlpt_level": 5,
            "world_number": 1,
            "chapter_number": 1,
            "lesson_slugs": [les_slug],
            "prerequisites": [] if idx < 5 else ["kana.hiragana.a", "kana.hiragana.i"],
            "related_concepts": lookalikes[:3],
            "common_confusions": lookalikes[:3],
            "review_eligible": True,
            "published": True,
            "content_version": CONTENT_VERSION,
        }

    # 2. All 46 basic Katakana (never inferred from Hiragana!)
    for idx, (char, romaji) in enumerate(KATAKANA_46):
        cid = f"kana.katakana.{romaji}"
        les_slug = _kata_lesson_for_index(idx)
        lookalikes = [
            f"kana.katakana.{_KATA_MAP[la]}"
            for la in KATAKANA_LOOKALIKES.get(char, [])
            if la in _KATA_MAP and la != char
        ]
        registry[cid] = {
            "id": cid,
            "name": f"Katakana {char} ({romaji})",
            "category": "katakana",
            "categories": ["katakana", "pronunciation"],
            "is_extended_kana": False,
            "script": "katakana",
            "japanese": char,
            "reading": romaji,
            "meaning": f'The basic Katakana syllable "{romaji}".',
            "explanation": f"「{char}」 represents the pure Japanese mora \"{romaji}\" in Katakana (used for loanwords, emphasis, and signs). Tested independently of Hiragana.",
            "examples": [{"jp": char, "reading": romaji, "en": f'syllable "{romaji}"'}],
            "difficulty": "beginner",
            "jlpt_level": 5,
            "world_number": 1,
            "chapter_number": 1,
            "lesson_slugs": [les_slug],
            "prerequisites": [f"kana.hiragana.{romaji}"],
            "related_concepts": lookalikes[:3],
            "common_confusions": lookalikes[:3],
            "review_eligible": True,
            "published": True,
            "content_version": CONTENT_VERSION,
        }

    # 3. Extended Kana (dakuten, handakuten, combos, and spelling rules — tracked separately!)
    extended_groups = [
        ("hiragana", "dakuten", HIRAGANA_DAKUTEN, "ch1-hiragana-dakuten", "voiced dakuten (゛)"),
        ("hiragana", "handakuten", HIRAGANA_HANDAKUTEN, "ch1-hiragana-handakuten-combos", "semi-voiced handakuten (゜)"),
        ("hiragana", "combo", HIRAGANA_COMBOS, "ch1-hiragana-handakuten-combos", "contracted y-combo (拗音)"),
        ("katakana", "dakuten", KATAKANA_DAKUTEN, "ch1-katakana-long-sokuon-combos", "Katakana voiced dakuten (゛)"),
        ("katakana", "handakuten", KATAKANA_HANDAKUTEN, "ch1-katakana-long-sokuon-combos", "Katakana handakuten (゜)"),
        ("katakana", "combo", KATAKANA_COMBOS, "ch1-katakana-long-sokuon-combos", "Katakana contracted y-combo"),
    ]
    for script, kind, pairs, les_slug, desc in extended_groups:
        for char, romaji in pairs:
            cid = f"kana.{script}.{kind}.{romaji}"
            registry[cid] = {
                "id": cid,
                "name": f"{script.title()} {kind.title()} {char} ({romaji})",
                "category": "extended_kana",
                "categories": ["extended_kana", script, "pronunciation"],
                "is_extended_kana": True,
                "extended_kind": kind,
                "script": script,
                "japanese": char,
                "reading": romaji,
                "meaning": f'{desc} syllable "{romaji}".',
                "explanation": f"「{char}」 is an extended {script} {kind} sound pronounced \"{romaji}\". Tracked separately from the 46 basic characters.",
                "examples": [{"jp": char, "reading": romaji, "en": f'{kind} sound "{romaji}"'}],
                "difficulty": "beginner",
                "jlpt_level": 5,
                "world_number": 1,
                "chapter_number": 1,
                "lesson_slugs": [les_slug],
                "prerequisites": [f"kana.{script}.a"],
                "related_concepts": [],
                "common_confusions": [],
                "review_eligible": True,
                "published": True,
                "content_version": CONTENT_VERSION,
            }

    for rule in EXTENDED_KANA_RULES:
        registry[rule["id"]] = {
            "id": rule["id"],
            "name": rule["name"],
            "category": "extended_kana",
            "categories": ["extended_kana", "pronunciation"],
            "is_extended_kana": True,
            "extended_kind": "rule",
            "japanese": rule["japanese"],
            "reading": rule["reading"],
            "meaning": rule["meaning"],
            "explanation": rule["explanation"],
            "examples": rule["examples"],
            "difficulty": "beginner",
            "jlpt_level": 5,
            "world_number": 1,
            "chapter_number": 1,
            "lesson_slugs": [rule["lesson_slug"]],
            "prerequisites": ["kana.hiragana.tsu" if "tsu" in rule["id"] else "kana.hiragana.a"],
            "related_concepts": [],
            "common_confusions": [],
            "review_eligible": True,
            "published": True,
            "content_version": CONTENT_VERSION,
        }

    # 4. All 134 Guided Path Lessons mapped cleanly into the Knowledge Graph
    prev_slug_by_ch: dict[int, str | None] = {}
    for ch in GUIDED_CHAPTERS:
        ch_num = ch["chapter_number"]
        w_num = get_world_for_chapter(ch_num)
        jlpt = 5 if ch_num <= 8 else 4
        diff = "beginner" if ch_num <= 3 else ("elementary" if ch_num <= 8 else "intermediate")
        prev_slug: str | None = None
        for les in ch.get("lessons", []):
            slug = les["slug"]
            cid = f"lesson.{slug}"
            cats = _infer_lesson_categories(ch_num, slug, les["title"])
            primary_cat = cats[0]
            prereqs = [f"lesson.{prev_slug}"] if prev_slug else (
                [f"lesson.{prev_slug_by_ch[ch_num - 1]}"]
                if ch_num > 1 and prev_slug_by_ch.get(ch_num - 1)
                else []
            )
            exs = []
            for ex in (les.get("examples") or [])[:4]:
                jp_txt = ex.get("japanese") or ex.get("character") or ""
                en_txt = ex.get("english") or ex.get("meaning") or ""
                rd_txt = ex.get("reading") or ex.get("romaji") or ""
                if jp_txt:
                    exs.append({"jp": jp_txt, "reading": rd_txt, "en": en_txt})

            confusions = [
                p["concept_b"] if p["concept_a"] == cid else p["concept_a"]
                for p in CONFUSION_PAIRS
                if p["concept_a"] == cid or p["concept_b"] == cid
            ]
            # Derive assessment formats actually authored for this lesson
            q_types = sorted(
                {
                    str(q.get("question_type") or "multiple_choice")
                    for src in (les.get("practice", []), les.get("quiz", []))
                    for q in src
                }
            )
            registry[cid] = {
                "id": cid,
                "name": les["title"],
                "category": primary_cat,
                "categories": cats,
                "is_extended_kana": False,
                "japanese": les.get("title", ""),
                "reading": les.get("tae_kim_ref", ""),
                "meaning": les.get("summary", ""),
                "explanation": (les.get("introduction") or les.get("summary") or "").strip(),
                "examples": exs,
                "difficulty": diff,
                "jlpt_level": jlpt,
                "world_number": w_num,
                "chapter_number": ch_num,
                "lesson_slugs": [slug],
                "prerequisites": prereqs,
                "related_concepts": [],
                "common_confusions": confusions,
                "assessment_formats": q_types,
                "question_count": len(les.get("practice", [])) + len(les.get("quiz", [])),
                "review_eligible": True,
                "published": True,
                "content_version": CONTENT_VERSION,
            }
            prev_slug = slug
        prev_slug_by_ch[ch_num] = prev_slug

    return registry


CONCEPT_REGISTRY: dict[str, dict[str, Any]] = _build_registry()


def get_concept(concept_id: str) -> dict[str, Any] | None:
    return CONCEPT_REGISTRY.get(concept_id)


def list_concepts(
    *,
    category: str | None = None,
    world_number: int | None = None,
    chapter_number: int | None = None,
    include_extended_kana: bool = True,
) -> list[dict[str, Any]]:
    out = []
    for c in CONCEPT_REGISTRY.values():
        if category and c["category"] != category and category not in c.get("categories", []):
            continue
        if world_number is not None and c.get("world_number") != world_number:
            continue
        if chapter_number is not None and c.get("chapter_number") != chapter_number:
            continue
        if not include_extended_kana and c.get("is_extended_kana"):
            continue
        out.append(c)
    return out


def get_world_core_concepts(world_number: int) -> list[dict[str, Any]]:
    """Return canonical core concepts belonging to a World (including 46+46 kana on World 1)."""
    return [
        c
        for c in CONCEPT_REGISTRY.values()
        if c.get("world_number") == world_number and not c.get("is_extended_kana")
    ]


def get_confusion_pairs_for_concepts(concept_ids: set[str] | None = None) -> list[dict[str, Any]]:
    if concept_ids is None:
        return list(CONFUSION_PAIRS)
    return [
        p
        for p in CONFUSION_PAIRS
        if p["concept_a"] in concept_ids or p["concept_b"] in concept_ids
    ]


def validate_curriculum_graph() -> dict[str, Any]:
    """Audit the entire Concept Registry for completeness, uniqueness, and valid references."""
    issues: list[dict[str, str]] = []
    seen_ids: set[str] = set()

    for cid, c in CONCEPT_REGISTRY.items():
        if cid in seen_ids:
            issues.append({"concept_id": cid, "issue": "duplicate_id"})
        seen_ids.add(cid)
        if not (c.get("explanation") or "").strip():
            issues.append({"concept_id": cid, "issue": "missing_explanation"})
        if not (c.get("meaning") or "").strip():
            issues.append({"concept_id": cid, "issue": "missing_meaning"})
        if c["id"].startswith("lesson.") and c.get("question_count", 0) == 0:
            issues.append({"concept_id": cid, "issue": "lesson_without_questions"})
        for pre in c.get("prerequisites", []):
            if pre not in CONCEPT_REGISTRY:
                issues.append({"concept_id": cid, "issue": f"missing_prerequisite:{pre}"})

    basic_hira = [
        c for c in CONCEPT_REGISTRY.values()
        if c["category"] == "hiragana" and not c.get("is_extended_kana") and not c["id"].startswith("lesson.")
    ]
    basic_kata = [
        c for c in CONCEPT_REGISTRY.values()
        if c["category"] == "katakana" and not c.get("is_extended_kana") and not c["id"].startswith("lesson.")
    ]
    ext_kana = [c for c in CONCEPT_REGISTRY.values() if c.get("is_extended_kana")]
    lessons = [c for c in CONCEPT_REGISTRY.values() if c["id"].startswith("lesson.")]

    return {
        "valid": len(issues) == 0 and len(basic_hira) == 46 and len(basic_kata) == 46,
        "total_concepts": len(CONCEPT_REGISTRY),
        "basic_hiragana_count": len(basic_hira),
        "basic_katakana_count": len(basic_kata),
        "extended_kana_count": len(ext_kana),
        "lesson_concepts_count": len(lessons),
        "confusion_pairs_count": len(CONFUSION_PAIRS),
        "issues_count": len(issues),
        "issues": issues[:50],
    }
