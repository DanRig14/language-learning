"""Character-focused worked examples, strict 2-3 word vocab cap, and kana exercise generator for Chapter 1.

Ensures every ordinary Kana lesson (1.1 through 1.13) focuses primarily on:
- Individual character recognition & sound connection
- Kana-to-pronunciation matching
- Visually similar (lookalike) character discrimination
- Reading short sequences built strictly from already-taught kana
- At most 2-3 simple, real Japanese vocabulary words (using ONLY already-taught kana)

Lesson 1.14 remains the dedicated Mixed Kana Fluency & Vocabulary Reading Unit.
"""

from __future__ import annotations

import hashlib
from typing import Any

# Each entry: (kana, sound, tip, lookalikes)
CharSpec = tuple[str, str, str, list[str]]
# Each vocab entry: (word, reading, meaning) — strictly using ONLY already-taught kana!
VocabSpec = tuple[str, str, str]

CH1_LESSON_SPECS: dict[str, dict[str, Any]] = {
    "ch1-hiragana-vowels": {
        "chars": [
            ("あ", "a", "Pronounced like 'a' in 'father'. Has a horizontal cross stroke with no detached dot.", ["お", "め", "ぬ"]),
            ("い", "i", "Pronounced like 'ee' in 'meet'. Two short parallel curves.", ["り", "こ", "う"]),
            ("う", "u", "Relaxed 'oo' without pouting lips. Curved hook with a small top tick.", ["つ", "ら", "え"]),
            ("え", "e", "Crisp 'e' in 'pet'. Looks like a stylized 'Z' with a top tick.", ["ん", "そ", "う"]),
            ("お", "o", "Crisp 'o' in 'or'. Notice the detached dot on the top-right.", ["あ", "す", "む"]),
        ],
        "vocab": [
            ("あお", "a-o", "blue"),
            ("いえ", "i-e", "house"),
            ("うえ", "u-e", "above"),
        ],
    },
    "ch1-hiragana-k-s-rows": {
        "chars": [
            ("か", "ka", "K-row 'ka'. Curved hook with a crossing slash and small right stroke.", ["や", "が", "わ"]),
            ("き", "ki", "K-row 'ki'. Has TWO horizontal bars (unlike さ which has one).", ["さ", "ち", "ま"]),
            ("く", "ku", "K-row 'ku'. Simple left-pointing angle bracket shape.", ["へ", "し", "つ"]),
            ("け", "ke", "K-row 'ke'. Left vertical line with a crossed right curve.", ["は", "ほ", "に"]),
            ("こ", "ko", "K-row 'ko'. Two short horizontal curves stacked.", ["い", "に", "た"]),
            ("さ", "sa", "S-row 'sa'. Has ONE horizontal bar (count bars vs. き).", ["き", "ち", "せ"]),
            ("し", "shi", "Special shift: pronounced 'shi' (not 'si'). Smooth fishhook curve.", ["く", "つ", "ん"]),
            ("す", "su", "S-row 'su'. Horizontal bar with a downward loop tail.", ["む", "お", "ま"]),
            ("せ", "se", "S-row 'se'. Horizontal bar crossed by two vertical curves.", ["さ", "き", "そ"]),
            ("そ", "so", "S-row 'so'. Continuous zigzag dropping into a bottom curve.", ["え", "る", "ろ"]),
        ],
        "vocab": [
            ("かお", "ka-o", "face"),
            ("えき", "e-ki", "station"),
            ("すし", "su-shi", "sushi"),
        ],
    },
    "ch1-hiragana-t-n-rows": {
        "chars": [
            ("た", "ta", "T-row 'ta'. Left cross like a 't' plus a small こ on the right.", ["な", "に", "こ"]),
            ("ち", "chi", "Special shift: pronounced 'chi' (not 'ti'). Looks like a stylized 5.", ["さ", "ら", "き"]),
            ("つ", "tsu", "Special shift: pronounced 'tsu' (not 'tu'). Smooth curling wave.", ["う", "し", "て"]),
            ("て", "te", "T-row 'te'. Horizontal line curving smoothly back like a hand.", ["そ", "つ", "と"]),
            ("と", "to", "T-row 'to'. Short angled line meeting a curved base.", ["て", "こ", "く"]),
            ("な", "na", "N-row 'na'. Left cross with a floating dot and bottom loop.", ["た", "は", "ま"]),
            ("に", "ni", "N-row 'ni'. Left vertical stroke beside a small こ.", ["こ", "た", "け"]),
            ("ぬ", "nu", "N-row 'nu'. Ends with an extra loop tail (unlike め).", ["め", "ね", "の"]),
            ("ね", "ne", "N-row 'ne'. Straight vertical spine with a looped right curve.", ["れ", "わ", "ぬ"]),
            ("の", "no", "N-row 'no'. Single smooth inward spiral.", ["め", "ぬ", "あ"]),
        ],
        "vocab": [
            ("つき", "tsu-ki", "moon"),
            ("いぬ", "i-nu", "dog"),
            ("ねこ", "ne-ko", "cat"),
        ],
    },
    "ch1-hiragana-h-m-rows": {
        "chars": [
            ("は", "ha", "H-row 'ha'. Left spine plus ONE cross-bar with a loop.", ["ほ", "ま", "け"]),
            ("ひ", "hi", "H-row 'hi'. Wide smiling U-shape.", ["し", "く", "て"]),
            ("ふ", "fu", "Special shift: soft air-blown 'fu' between English f and h.", ["む", "ほ", "ま"]),
            ("へ", "he", "H-row 'he'. Gentle mountain peak (same shape in Katakana!).", ["く", "つ", "て"]),
            ("ほ", "ho", "H-row 'ho'. Left spine plus TWO cross-bars under a roof.", ["は", "ま", "な"]),
            ("ま", "ma", "M-row 'ma'. Two horizontal bars with a center spine & loop (no left line).", ["ほ", "は", "も"]),
            ("み", "mi", "M-row 'mi'. Loops like a cursive 2 crossed by a short slash.", ["む", "め", "ぬ"]),
            ("む", "mu", "M-row 'mu'. Looped body with a floating dot on the top-right.", ["す", "お", "み"]),
            ("め", "me", "M-row 'me'. Smooth open tail—NO loop at the end (unlike ぬ).", ["ぬ", "の", "あ"]),
            ("も", "mo", "M-row 'mo'. Vertical hook crossed by two horizontal bars.", ["ま", "き", "し"]),
        ],
        "vocab": [
            ("はな", "ha-na", "flower"),
            ("みみ", "mi-mi", "ear"),
            ("ほし", "ho-shi", "star"),
        ],
    },
    "ch1-hiragana-y-r-w-n": {
        "chars": [
            ("や", "ya", "Y-row 'ya'. Only 3 kana in the Y-row (や・ゆ・よ).", ["か", "せ", "ゆ"]),
            ("ゆ", "yu", "Y-row 'yu'. Rounded fish-like loop crossed vertically.", ["め", "ぬ", "や"]),
            ("よ", "yo", "Y-row 'yo'. Short right bar atop a vertical spine with bottom loop.", ["ま", "は", "な"]),
            ("ら", "ra", "R-row 'ra'. Light tongue tap between English r and l.", ["ち", "う", "ろ"]),
            ("り", "ri", "R-row 'ri'. Two vertical strokes, right one curving down.", ["い", "け", "に"]),
            ("る", "ru", "R-row 'ru'. Closes into a bottom loop (unlike open ろ).", ["ろ", "そ", "れ"]),
            ("れ", "re", "R-row 're'. Vertical spine with a right curve kicking outward.", ["ね", "わ", "る"]),
            ("ろ", "ro", "R-row 'ro'. Open bottom curve with NO loop (unlike る).", ["る", "そ", "ら"]),
            ("わ", "wa", "W-row 'wa'. Vertical spine with a smooth inward-curving belly.", ["れ", "ね", "る"]),
            ("を", "wo", "Particle 'o' (written wo). Used as the direct-object particle.", ["お", "ち", "さ"]),
            ("ん", "n", "Standalone nasal 'n'. Only consonant-only kana; looks like cursive 'h'.", ["え", "し", "く"]),
        ],
        "vocab": [
            ("やま", "ya-ma", "mountain"),
            ("そら", "so-ra", "sky"),
            ("ほん", "ho-n", "book"),
        ],
    },
    "ch1-hiragana-dakuten": {
        "chars": [
            ("が", "ga", "か + dakuten (゛) voices /k/ → /g/.", ["か", "ざ", "だ"]),
            ("ぎ", "gi", "き + dakuten (゛) → 'gi'.", ["き", "じ", "び"]),
            ("ぐ", "gu", "く + dakuten (゛) → 'gu'.", ["く", "ず", "ぶ"]),
            ("げ", "ge", "け + dakuten (゛) → 'ge'.", ["け", "ぜ", "べ"]),
            ("ご", "go", "こ + dakuten (゛) → 'go'.", ["こ", "ぞ", "ど"]),
            ("ざ", "za", "さ + dakuten (゛) voices /s/ → /z/.", ["さ", "が", "だ"]),
            ("じ", "ji", "し + dakuten (゛) → 'ji'.", ["し", "ぢ", "ぎ"]),
            ("ず", "zu", "す + dakuten (゛) → 'zu'.", ["す", "ぐ", "ぶ"]),
            ("ぜ", "ze", "せ + dakuten (゛) → 'ze'.", ["せ", "げ", "で"]),
            ("ぞ", "zo", "そ + dakuten (゛) → 'zo'.", ["そ", "ご", "ど"]),
            ("だ", "da", "た + dakuten (゛) voices /t/ → /d/.", ["た", "が", "ざ"]),
            ("で", "de", "て + dakuten (゛) → 'de'.", ["て", "ぜ", "べ"]),
            ("ど", "do", "と + dakuten (゛) → 'do'.", ["と", "ご", "ぞ"]),
            ("ば", "ba", "は + dakuten (゛) voices /h/ → /b/.", ["は", "ぱ", "ぼ"]),
            ("び", "bi", "ひ + dakuten (゛) → 'bi'.", ["ひ", "ぴ", "ぎ"]),
            ("ぶ", "bu", "ふ + dakuten (゛) → 'bu'.", ["ふ", "ぷ", "ぐ"]),
            ("べ", "be", "へ + dakuten (゛) → 'be'.", ["へ", "ぺ", "で"]),
            ("ぼ", "bo", "ほ + dakuten (゛) → 'bo'.", ["ほ", "ぽ", "ば"]),
        ],
        "vocab": [
            ("みず", "mi-zu", "water"),
            ("かぜ", "ka-ze", "wind"),
            ("まど", "ma-do", "window"),
        ],
    },
    "ch1-hiragana-handakuten-combos": {
        "chars": [
            ("ぱ", "pa", "は + handakuten (゜) turns /h/ → crisp /p/.", ["ば", "は", "ぽ"]),
            ("ぴ", "pi", "ひ + handakuten (゜) → 'pi'.", ["び", "ひ", "ぷ"]),
            ("ぷ", "pu", "ふ + handakuten (゜) → 'pu'.", ["ぶ", "ふ", "ぴ"]),
            ("ぺ", "pe", "へ + handakuten (゜) → 'pe'.", ["べ", "へ", "ぱ"]),
            ("ぽ", "po", "ほ + handakuten (゜) → 'po'.", ["ぼ", "ほ", "ぱ"]),
            ("きゃ", "kya", "き + small ゃ blends into 1 beat 'kya'.", ["きや", "しゃ", "ちゃ"]),
            ("しゃ", "sha", "し + small ゃ blends into 1 beat 'sha'.", ["しや", "ちゃ", "きゃ"]),
            ("しゅ", "shu", "し + small ゅ blends into 1 beat 'shu'.", ["しゆ", "ちゅ", "きゅ"]),
            ("しょ", "sho", "し + small ょ blends into 1 beat 'sho'.", ["しよ", "ちょ", "きょ"]),
            ("ちゃ", "cha", "ち + small ゃ blends into 1 beat 'cha'.", ["ちや", "しゃ", "きゃ"]),
            ("ちょ", "cho", "ち + small ょ blends into 1 beat 'cho'.", ["ちよ", "しょ", "きょ"]),
        ],
        "vocab": [
            ("おちゃ", "o-cha", "tea"),
            ("しゃしん", "sha-shi-n", "photo"),
            ("でんしゃ", "de-n-sha", "train"),
        ],
    },
    "ch1-hiragana-sokuon-long": {
        "chars": [
            ("っ", "double consonant", "Small っ pauses 1 beat and doubles the following consonant.", ["つ", "う", "し"]),
            ("きって", "ki-t-te", "Small っ holds a crisp pause before て (3 beats: ki-t-te).", ["きて", "きゅう", "きょう"]),
            ("きょう", "kyō", "Trailing う extends the /o/ vowel (きょ + う = long 'kyō').", ["きょ", "きゅう", "こう"]),
            ("せんせい", "sensei", "Trailing い extends the /e/ vowel (せ + ん + せ + い).", ["せんせ", "せい", "きょう"]),
            ("おおきい", "ōkii", "Special long /o/ spelled with おお + double い.", ["おきい", "おおい", "きょう"]),
            ("は (particle)", "wa", "Topic particle は is pronounced 'wa' (not 'ha').", ["わ", "へ", "を"]),
            ("へ (particle)", "e", "Direction particle へ is pronounced 'e' (not 'he').", ["え", "は", "を"]),
        ],
        "vocab": [
            ("きって", "ki-t-te", "postage stamp"),
            ("きょう", "kyō", "today"),
            ("せんせい", "se-n-se-i", "teacher"),
        ],
    },
    "ch1-katakana-rows-1-5": {
        "chars": [
            ("ア", "a", "Katakana 'a' — sharp angular hook.", ["マ", "ヤ", "イ"]),
            ("イ", "i", "Katakana 'i' — slanting top stroke + vertical drop.", ["ト", "ノ", "ア"]),
            ("ウ", "u", "Katakana 'u' — has a short top mohawk tick (unlike ワ).", ["ワ", "ク", "フ"]),
            ("エ", "e", "Katakana 'e' — looks like a capital letter 'I'.", ["ユ", "コ", "ニ"]),
            ("オ", "o", "Katakana 'o' — cross with a diagonal kick.", ["ホ", "ナ", "チ"]),
            ("カ", "ka", "Katakana 'ka' — angular version of か without the dot.", ["ク", "ケ", "タ"]),
            ("キ", "ki", "Katakana 'ki' — two parallel bars crossed by a slant.", ["チ", "テ", "モ"]),
            ("ク", "ku", "Katakana 'ku' — no inner tick (unlike タ) and no extra bar (unlike ケ).", ["ケ", "タ", "ワ"]),
            ("ケ", "ke", "Katakana 'ke' — extends horizontally to the right (unlike ク).", ["ク", "タ", "テ"]),
            ("コ", "ko", "Katakana 'ko' — square corner stopping cleanly at the right edge.", ["ユ", "ヨ", "エ"]),
            ("サ", "sa", "Katakana 'sa' — horizontal bar with two downward strokes.", ["セ", "キ", "ナ"]),
            ("シ", "shi", "Katakana 'shi' — 2 dots stacked on LEFT, stroke sweeps UPWARD.", ["ツ", "ン", "ソ"]),
            ("ス", "su", "Katakana 'su' — angled top curve with a right kicking leg.", ["ヌ", "フ", "マ"]),
            ("セ", "se", "Katakana 'se' — angular mirror of Hiragana せ.", ["サ", "ヒ", "モ"]),
            ("ソ", "so", "Katakana 'so' — dot at TOP, stroke drops DOWNWARD.", ["ン", "ツ", "ノ"]),
            ("タ", "ta", "Katakana 'ta' — like ク with a small tick tucked inside.", ["ク", "ケ", "ヌ"]),
            ("チ", "chi", "Katakana 'chi' — top slant, horizontal bar, curving leg.", ["テ", "キ", "ナ"]),
            ("ツ", "tsu", "Katakana 'tsu' — 2 dots side-by-side at TOP, stroke drops DOWNWARD.", ["シ", "ソ", "ン"]),
            ("テ", "te", "Katakana 'te' — two horizontal bars with a curving bottom drop.", ["チ", "デ", "ナ"]),
            ("ト", "to", "Katakana 'to' — vertical line with a short right tick.", ["イ", "ノ", "ヒ"]),
            ("ナ", "na", "Katakana 'na' — cross with curving downward leg.", ["メ", "チ", "テ"]),
            ("ニ", "ni", "Katakana 'ni' — two clean horizontal bars (shorter on top).", ["エ", "ミ", "コ"]),
            ("ヌ", "nu", "Katakana 'nu' — like ス with an extra crossing slash.", ["ス", "タ", "メ"]),
            ("ネ", "ne", "Katakana 'ne' — top tick, roof, vertical stem, right tick.", ["ホ", "オ", "キ"]),
            ("ノ", "no", "Katakana 'no' — single smooth diagonal sweep.", ["ソ", "ン", "メ"]),
        ],
        "vocab": [
            ("アイス", "a-i-su", "ice cream"),
            ("テニス", "te-ni-su", "tennis"),
            ("ノート", "nō-to", "notebook"),
        ],
    },
    "ch1-katakana-rows-6-10": {
        "chars": [
            ("ハ", "ha", "Katakana 'ha' — two outward-slanting strokes.", ["ル", "ソ", "ノ"]),
            ("ヒ", "hi", "Katakana 'hi' — L-shape with a short bar.", ["セ", "ト", "レ"]),
            ("フ", "fu", "Katakana 'fu' — simple top-right corner sweep (no inner tick).", ["ワ", "ウ", "ク"]),
            ("ヘ", "he", "Katakana 'he' — same mountain peak as Hiragana へ.", ["ク", "フ", "ハ"]),
            ("ホ", "ho", "Katakana 'ho' — cross with two small side ticks.", ["オ", "ネ", "キ"]),
            ("マ", "ma", "Katakana 'ma' — sharp angle with a short bottom tick.", ["ア", "ム", "ス"]),
            ("ミ", "mi", "Katakana 'mi' — three parallel slanting strokes.", ["ニ", "シ", "メ"]),
            ("ム", "mu", "Katakana 'mu' — triangle base with a closing tick.", ["マ", "ヌ", "メ"]),
            ("メ", "me", "Katakana 'me' — diagonal sweep crossed by a short slash (X-like).", ["ナ", "ヌ", "ノ"]),
            ("モ", "mo", "Katakana 'mo' — two horizontal bars with an L-shaped drop.", ["キ", "ヨ", "コ"]),
            ("ヤ", "ya", "Katakana 'ya' — angular version of や.", ["ア", "マ", "カ"]),
            ("ユ", "yu", "Katakana 'yu' — like コ with the bottom line extending outward.", ["コ", "ヨ", "エ"]),
            ("ヨ", "yo", "Katakana 'yo' — backwards capital E.", ["コ", "ユ", "モ"]),
            ("ラ", "ra", "Katakana 'ra' — short top bar above a フ curve.", ["フ", "ヲ", "ク"]),
            ("リ", "ri", "Katakana 'ri' — two vertical strokes, right one longer.", ["ル", "ソ", "イ"]),
            ("ル", "ru", "Katakana 'ru' — left curve + right upward hook.", ["レ", "ハ", "リ"]),
            ("レ", "re", "Katakana 're' — single sharp check-mark hook.", ["ル", "ヒ", "ノ"]),
            ("ロ", "ro", "Katakana 'ro' — clean square box.", ["コ", "ヨ", "ユ"]),
            ("ワ", "wa", "Katakana 'wa' — flat top with NO mohawk tick (unlike ウ).", ["ウ", "フ", "ク"]),
            ("ン", "n", "Katakana 'n' — single dot on LEFT, stroke lifts UPWARD.", ["ソ", "シ", "ツ"]),
        ],
        "vocab": [
            ("カメラ", "ka-me-ra", "camera"),
            ("ホテル", "ho-te-ru", "hotel"),
            ("パン", "pa-n", "bread"),
        ],
    },
    "ch1-katakana-long-sokuon-combos": {
        "chars": [
            ("ー", "long vowel", "Katakana dash ー extends the preceding vowel by 1 full beat.", ["ニ", "エ", "ノ"]),
            ("ッ", "double consonant", "Small ッ creates a 1-beat crisp consonant pause.", ["ツ", "シ", "ソ"]),
            ("キャ", "kya", "キ + small ャ = 1 beat 'kya'.", ["キヤ", "シャ", "チャ"]),
            ("シャ", "sha", "シ + small ャ = 1 beat 'sha'.", ["シヤ", "チャ", "キャ"]),
            ("シュ", "shu", "シ + small ュ = 1 beat 'shu'.", ["シユ", "チュ", "キュ"]),
            ("ショ", "sho", "シ + small ョ = 1 beat 'sho'.", ["シヨ", "チョ", "キョ"]),
            ("チャ", "cha", "チ + small ャ = 1 beat 'cha'.", ["チヤ", "シャ", "キャ"]),
            ("チョ", "cho", "チ + small ョ = 1 beat 'cho'.", ["チヨ", "ショ", "キョ"]),
        ],
        "vocab": [
            ("コーヒー", "kō-hī", "coffee"),
            ("カップ", "ka-p-pu", "cup"),
            ("シャツ", "sha-tsu", "shirt"),
        ],
    },
    "ch1-katakana-foreign-combos": {
        "chars": [
            ("ティ", "ti", "テ + small ィ represents foreign 'ti'.", ["チ", "ディ", "トゥ"]),
            ("ディ", "di", "デ + small ィ represents foreign 'di'.", ["ジ", "ティ", "デ"]),
            ("ファ", "fa", "フ + small ァ represents 'fa'.", ["ハ", "フィ", "フォ"]),
            ("フィ", "fi", "フ + small ィ represents 'fi'.", ["ヒ", "ファ", "フェ"]),
            ("フェ", "fe", "フ + small ェ represents 'fe'.", ["ヘ", "ファ", "フォ"]),
            ("フォ", "fo", "フ + small ォ represents 'fo'.", ["ホ", "ファ", "フェ"]),
            ("ウォ", "wo", "ウ + small ォ represents 'wo' (as in water).", ["オ", "フォ", "ワ"]),
            ("ヴァ", "va", "ヴ + small ァ represents 'va'.", ["バ", "ファ", "ヴ"]),
        ],
        "vocab": [
            ("カフェ", "ka-fe", "cafe"),
            ("フォーク", "fō-ku", "fork"),
            ("パーティー", "pā-tī", "party"),
        ],
    },
    "ch1-kana-discrimination-lab": {
        "chars": [
            ("ぬ", "nu", "Has a loop tail at the end (compare with open め).", ["め", "ね", "の"]),
            ("め", "me", "Smooth open end with NO loop tail (compare with ぬ).", ["ぬ", "の", "あ"]),
            ("わ", "wa", "Curves inward smoothly (compare with れ and ね).", ["れ", "ね", "る"]),
            ("れ", "re", "Kicks outward to the right (compare with わ and ね).", ["わ", "ね", "る"]),
            ("ね", "ne", "Ends in a small right loop (compare with わ and れ).", ["わ", "れ", "ぬ"]),
            ("る", "ru", "Closes into a bottom loop (compare with open ろ).", ["ろ", "そ", "れ"]),
            ("ろ", "ro", "Stays open at the bottom with NO loop (compare with る).", ["る", "そ", "ら"]),
            ("シ", "shi", "2 dots stacked on LEFT, stroke sweeps UPWARD (compare with ツ).", ["ツ", "ン", "ソ"]),
            ("ツ", "tsu", "2 dots side-by-side at TOP, stroke drops DOWNWARD (compare with シ).", ["シ", "ソ", "ン"]),
            ("ソ", "so", "Dot at TOP, stroke drops DOWNWARD (compare with ン).", ["ン", "ツ", "ノ"]),
            ("ン", "n", "Dot on LEFT, stroke lifts UPWARD (compare with ソ).", ["ソ", "シ", "ツ"]),
            ("ウ", "u", "Has a short top mohawk stroke (compare with flat-top ワ).", ["ワ", "フ", "ク"]),
            ("ワ", "wa", "Flat top with NO mohawk stroke (compare with ウ).", ["ウ", "フ", "ク"]),
        ],
        "vocab": [],
    },
}


def _det_shuffle(seed_key: str, items: list[str]) -> list[str]:
    return sorted(
        items,
        key=lambda val: hashlib.sha256(f"{seed_key}:{val}".encode("utf-8")).hexdigest(),
    )


def _det_pick(seed_key: str, pool: list[str], exclude: str, k: int = 3) -> list[str]:
    candidates = [x for x in dict.fromkeys(pool) if x and x != exclude]
    candidates.sort(
        key=lambda val: hashlib.sha256(f"{seed_key}:{val}".encode("utf-8")).hexdigest()
    )
    return candidates[:k]


def _make_kana_recog_q(
    slug: str, idx: int, spec: CharSpec, all_kana: list[str], *, use_lookalikes: bool = False
) -> dict[str, Any]:
    kana, sound, tip, lookalikes = spec
    if use_lookalikes and lookalikes:
        dist = [x for x in lookalikes if x != kana][:3]
        if len(dist) < 3:
            extra = _det_pick(f"{slug}:la_pad:{idx}:{kana}", all_kana, kana, 3)
            for e in extra:
                if e not in dist and len(dist) < 3:
                    dist.append(e)
        prompt = f'Look closely! Which character makes the "{sound}" sound?'
        tag = "Similar Character Identification"
    else:
        dist = _det_pick(f"{slug}:kr:{idx}:{kana}", all_kana, kana, 3)
        prompt = f'Which character makes the "{sound}" sound?'
        tag = "Character Recognition"

    options = _det_shuffle(f"{slug}:kr_opts:{idx}:{kana}", [kana, *dist[:3]])
    return {
        "question_type": "kana_recognition",
        "question": prompt,
        "reading_hint": None,
        "passage": None,
        "options": options,
        "tiles": [],
        "pairs": [],
        "correct_answer": kana,
        "explanation": f"「{kana}」 makes the \"{sound}\" sound. {tip}",
        "hint": tip,
        "concept_tag": tag,
    }


def _make_sound_recog_q(
    slug: str, idx: int, spec: CharSpec, all_sounds: list[str]
) -> dict[str, Any]:
    kana, sound, tip, _ = spec
    dist = _det_pick(f"{slug}:sr:{idx}:{kana}", all_sounds, sound, 3)
    options = _det_shuffle(f"{slug}:sr_opts:{idx}:{kana}", [sound, *dist[:3]])
    return {
        "question_type": "multiple_choice",
        "question": f"What sound does 「{kana}」 make?",
        "reading_hint": None,
        "passage": None,
        "options": options,
        "tiles": [],
        "pairs": [],
        "correct_answer": sound,
        "explanation": f"「{kana}」 is pronounced \"{sound}\". {tip}",
        "hint": "Listen to the audio or recall the row order (a-i-u-e-o).",
        "concept_tag": "Sound Recognition",
    }


def _make_kana_match_q(
    slug: str, idx: int, specs: list[CharSpec]
) -> dict[str, Any] | None:
    deduped: list[tuple[str, str]] = []
    seen_k: set[str] = set()
    seen_s: set[str] = set()
    for kana, sound, _, _ in specs:
        if kana not in seen_k and sound not in seen_s:
            seen_k.add(kana)
            seen_s.add(sound)
            deduped.append((kana, sound))
    if len(deduped) < 4:
        return None
    use_pairs = deduped[:4]
    canonical = " | ".join(f"{k}={s}" for k, s in use_pairs)
    return {
        "question_type": "matching",
        "question": "Match each kana character to its correct pronunciation:",
        "reading_hint": None,
        "passage": None,
        "options": [],
        "tiles": [],
        "pairs": [{"left": k, "right": s} for k, s in use_pairs],
        "correct_answer": canonical,
        "explanation": "Connect each character directly to its sound without translating.",
        "hint": "Pair the characters you recognize fastest first.",
        "concept_tag": "Character Matching",
    }


def _make_sequence_reading_q(
    slug: str, idx: int, seq_specs: list[CharSpec], pool_specs: list[CharSpec]
) -> dict[str, Any] | None:
    # Only use single-syllable readings (skip long notes like "double consonant")
    clean_seq = [s for s in seq_specs if " " not in s[1]]
    if len(clean_seq) < 3:
        return None
    picked = clean_seq[:3]
    seq_kana = "".join(s[0] for s in picked)
    seq_sound = "-".join(s[1] for s in picked)

    clean_pool = [s for s in pool_specs if " " not in s[1]]
    distractors: list[str] = []
    for offset in (1, 2, 3, 4, 5):
        if len(distractors) >= 3:
            break
        alt = [
            clean_pool[(i + offset) % len(clean_pool)][1]
            for i in range(3)
        ]
        alt_str = "-".join(alt)
        if alt_str != seq_sound and alt_str not in distractors:
            distractors.append(alt_str)

    if len(distractors) < 3:
        return None

    options = _det_shuffle(f"{slug}:seq_opts:{idx}:{seq_kana}", [seq_sound, *distractors])
    return {
        "question_type": "multiple_choice",
        "question": f"Read this kana sequence out loud: 「{seq_kana}」",
        "reading_hint": None,
        "passage": None,
        "options": options,
        "tiles": [],
        "pairs": [],
        "correct_answer": seq_sound,
        "explanation": " + ".join(f"{s[0]} ({s[1]})" for s in picked) + f" = {seq_sound}.",
        "hint": "Read one character at a time from left to right.",
        "concept_tag": "Kana Reading Practice",
    }


def apply_character_focused_kana_enrichment(ch1: dict[str, Any]) -> None:
    """Replace vocabulary-heavy examples/exercises in Chapter 1 Lessons 1.1-1.13 with
    character recognition, sound recognition, kana matching, lookalike discrimination,
    kana sequence reading, and at most 2-3 supplementary taught-kana words."""
    taught_so_far: list[CharSpec] = []

    for les in ch1["lessons"]:
        slug = les["slug"]
        spec_entry = CH1_LESSON_SPECS.get(slug)
        if not spec_entry:
            # Lesson 1.14 (ch1-mixed-kana-fluency) is the dedicated final reading/vocab unit!
            continue

        chars: list[CharSpec] = spec_entry["chars"]
        vocab: list[VocabSpec] = spec_entry["vocab"][:3]  # Strict max 2-3 words!

        prior_chars = list(taught_so_far)
        taught_so_far.extend(chars)

        all_kana = [c[0] for c in taught_so_far]
        all_sounds = [c[1] for c in taught_so_far]

        # 1. Cap vocab_notes strictly at <= 3 taught-kana words
        les["vocab_notes"] = [f"{w} ({rd}) = {en}" for w, rd, en in vocab]

        # 2. Rebuild worked examples: concise character-focused examples + at most 2-3 vocab words
        new_examples: list[dict[str, str]] = []
        target_char_ex = max(7, 10 - len(vocab))
        for i in range(min(target_char_ex, len(chars))):
            kana, sound, tip, lookalikes = chars[i]
            la_note = f" Compare with: {' / '.join(lookalikes[:2])}." if lookalikes else ""
            new_examples.append(
                {
                    "japanese": kana,
                    "reading": sound,
                    "english": f"Sound: {sound}",
                    "breakdown": f"{kana} = {sound}",
                    "explanation": f"Listen to the pronunciation and recognize {kana} ({sound}). {tip}{la_note}",
                }
            )
        # If lesson has fewer than target_char_ex chars (e.g. 5 vowels in L1), add short kana sequence examples
        seq_idx = 0
        while len(new_examples) < 10 - len(vocab) and len(chars) >= 2:
            c1 = chars[seq_idx % len(chars)]
            c2 = chars[(seq_idx + 1) % len(chars)]
            seq_idx += 1
            if " " in c1[1] or " " in c2[1]:
                break
            new_examples.append(
                {
                    "japanese": f"{c1[0]}{c2[0]}",
                    "reading": f"{c1[1]}-{c2[1]}",
                    "english": f"Reading practice: {c1[1]}-{c2[1]}",
                    "breakdown": f"{c1[0]} ({c1[1]}) + {c2[0]} ({c2[1]})",
                    "explanation": f"Read each kana cleanly with equal timing: {c1[0]} ({c1[1]}) then {c2[0]} ({c2[1]}).",
                }
            )
        # Add at most 2-3 supplementary real words using ONLY already-taught kana
        for w, rd, en in vocab:
            new_examples.append(
                {
                    "japanese": w,
                    "reading": rd,
                    "english": en,
                    "breakdown": f"{w} ({rd})",
                    "explanation": f"Supplementary word using learned kana: {w} ({rd}) means '{en}'.",
                }
            )
        les["examples"] = new_examples

        # 3. Build >= 15 character-focused interactive practice exercises (ZERO vocab matching spam!)
        practice: list[dict[str, Any]] = []
        seen_prompts: set[str] = set()

        def _add_pr(item: dict[str, Any] | None) -> None:
            if item and item["question"] not in seen_prompts:
                seen_prompts.add(item["question"])
                practice.append(item)

        # Round A: Character recognition (sound -> kana) for new characters
        for i, c in enumerate(chars[:5]):
            _add_pr(_make_kana_recog_q(slug, i, c, all_kana, use_lookalikes=False))

        # Round B: Kana-to-sound matching (characters <-> pronunciation, NOT vocabulary!)
        _add_pr(_make_kana_match_q(slug, 0, chars[:4]))
        if len(chars) >= 8:
            _add_pr(_make_kana_match_q(slug, 1, chars[4:8]))

        # Round C: Sound recognition (kana -> sound)
        for i, c in enumerate(chars[:5]):
            _add_pr(_make_sound_recog_q(slug, i, c, all_sounds))

        # Round D: Lookalike discrimination (similar characters)
        for i, c in enumerate(chars):
            if len(practice) >= 13:
                break
            if c[3]:
                _add_pr(_make_kana_recog_q(slug, 50 + i, c, all_kana, use_lookalikes=True))

        # Round E: Kana reading sequence using ONLY previously taught + current kana
        pool_for_seq = (chars + prior_chars[:4]) if prior_chars else chars
        _add_pr(_make_sequence_reading_q(slug, 0, pool_for_seq, taught_so_far))
        if len(pool_for_seq) >= 6:
            _add_pr(_make_sequence_reading_q(slug, 1, pool_for_seq[3:], taught_so_far))

        # Round F: Cumulative recognition from earlier lessons
        for i, pc in enumerate(prior_chars[-3:]):
            if len(practice) >= 16:
                break
            _add_pr(_make_kana_recog_q(slug, 80 + i, pc, all_kana, use_lookalikes=False))

        # Pad to >= 15 with remaining characters if needed
        for i, c in enumerate(chars):
            if len(practice) >= 15:
                break
            _add_pr(_make_sound_recog_q(slug, 100 + i, c, all_sounds))

        # Supplementary: at most 1 simple word reading question from the 2-3 vocab words
        if vocab:
            w, rd, en = vocab[0]
            word_dist = _det_pick(
                f"{slug}:vdist",
                ["blue", "house", "above", "face", "station", "sushi", "moon", "dog", "cat", "flower", "ear", "star", "mountain", "sky", "book", "water", "wind", "tea", "coffee", "hotel", "camera", "bread"],
                en,
                3,
            )
            _add_pr(
                {
                    "question_type": "jp_to_en",
                    "question": f"Bonus Word Reading: Read 「{w}」 — what does it mean?",
                    "reading_hint": None,
                    "passage": None,
                    "options": _det_shuffle(f"{slug}:vopts", [en, *word_dist]),
                    "tiles": [],
                    "pairs": [],
                    "correct_answer": en,
                    "explanation": f"「{w}」 ({rd}) means '{en}'.",
                    "hint": "Sound out each kana from left to right.",
                    "concept_tag": "Supplementary Word Reading",
                }
            )

        les["practice"] = practice

        # 4. Build >= 10 character-focused quiz items (used by Island 1 ~20-minute Final Assessment!)
        quiz: list[dict[str, Any]] = []
        seen_qz: set[str] = set()

        def _add_qz(item: dict[str, Any] | None) -> None:
            if item and item["question"] not in seen_qz:
                seen_qz.add(item["question"])
                quiz.append(item)

        for i, c in enumerate(chars):
            if len(quiz) >= 10:
                break
            if i % 3 == 0:
                _add_qz(_make_kana_recog_q(slug, 200 + i, c, all_kana, use_lookalikes=True))
            elif i % 3 == 1:
                _add_qz(_make_sound_recog_q(slug, 200 + i, c, all_sounds))
            else:
                _add_qz(_make_kana_recog_q(slug, 300 + i, c, all_kana, use_lookalikes=False))

        _add_qz(_make_kana_match_q(slug, 200, chars[:4]))
        _add_qz(_make_sequence_reading_q(slug, 200, pool_for_seq, taught_so_far))

        for i, c in enumerate(chars):
            if len(quiz) >= 10:
                break
            _add_qz(_make_sound_recog_q(slug, 400 + i, c, all_sounds))
            if len(quiz) < 10:
                _add_qz(_make_kana_recog_q(slug, 500 + i, c, all_kana, use_lookalikes=False))

        les["quiz"] = quiz
