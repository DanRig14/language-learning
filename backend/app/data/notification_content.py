"""Structured kana-only Smart Daily Notification content library (170+ unique messages).

STRICT RULE: Every Japanese text field in this module MUST use hiragana, katakana,
and Japanese punctuation ONLY — zero kanji anywhere. `validate_notification_library()`
is executed on import and tested in pytest so kanji can never leak in.
"""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass
from typing import Literal

LanguageMode = Literal["english", "japanese_only", "mixed"]
TimeOfDay = Literal["morning", "afternoon", "evening", "night", "any"]
Season = Literal["spring", "summer", "autumn", "winter"]

# Matches ANY CJK Unified Ideograph, Extension A, Compatibility Ideograph, or iteration mark (々/〆/〇)
KANJI_PATTERN = re.compile(r"[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u3005\u3006\u3007]")


def contains_kanji(text: str | None) -> bool:
    """Return True if text contains any kanji / CJK ideograph."""
    if not text:
        return False
    return bool(KANJI_PATTERN.search(text))


def validate_kana_only_text(text: str, field_name: str = "japanese") -> None:
    """Raise ValueError if a Japanese notification field contains any kanji."""
    if contains_kanji(text):
        raise ValueError(f"Kanji is not allowed in notification {field_name}: {text!r}")


@dataclass(frozen=True)
class NotificationMessage:
    id: str
    category: str
    title: str
    body: str
    language_mode: LanguageMode
    japanese: str = ""
    hiragana_reading: str = ""
    romaji: str = ""
    english: str = ""
    explanation: str = ""
    time_of_day: TimeOfDay = "any"
    deep_link: str = "/"
    audio_text: str = ""
    jlpt_level: str = "N5"
    season: Season | None = None
    is_study_reminder: bool = False
    active: bool = True

    def to_dict(self) -> dict:
        return asdict(self)


def _jp(
    msg_id: str,
    category: str,
    jp_title: str,
    jp_body: str,
    english: str,
    romaji: str,
    explanation: str,
    time_of_day: TimeOfDay = "any",
    deep_link: str | None = None,
    season: Season | None = None,
) -> NotificationMessage:
    return NotificationMessage(
        id=msg_id,
        category=category,
        title=jp_title,
        body=jp_body,
        language_mode="japanese_only",
        japanese=jp_body,
        hiragana_reading=jp_body,
        romaji=romaji,
        english=english,
        explanation=explanation,
        time_of_day=time_of_day,
        deep_link=deep_link or f"/phrases/{msg_id}",
        audio_text=jp_body,
        jlpt_level="N5",
        season=season,
        is_study_reminder=False,
    )


def _mix(
    msg_id: str,
    category: str,
    title: str,
    jp: str,
    english: str,
    romaji: str,
    explanation: str,
    time_of_day: TimeOfDay = "any",
    body: str | None = None,
    deep_link: str | None = None,
    season: Season | None = None,
    is_study_reminder: bool = False,
) -> NotificationMessage:
    return NotificationMessage(
        id=msg_id,
        category=category,
        title=title,
        body=body or f"{jp} — {english}",
        language_mode="mixed",
        japanese=jp,
        hiragana_reading=jp,
        romaji=romaji,
        english=english,
        explanation=explanation,
        time_of_day=time_of_day,
        deep_link=deep_link or f"/phrases/{msg_id}",
        audio_text=jp,
        jlpt_level="N5",
        season=season,
        is_study_reminder=is_study_reminder,
    )


def _en(
    msg_id: str,
    category: str,
    title: str,
    body: str,
    time_of_day: TimeOfDay = "any",
    deep_link: str = "/",
    explanation: str = "",
    season: Season | None = None,
    is_study_reminder: bool = False,
) -> NotificationMessage:
    return NotificationMessage(
        id=msg_id,
        category=category,
        title=title,
        body=body,
        language_mode="english",
        english=body,
        explanation=explanation or body,
        time_of_day=time_of_day,
        deep_link=deep_link,
        jlpt_level="N5",
        season=season,
        is_study_reminder=is_study_reminder,
    )


def _vocab(
    msg_id: str,
    word_kana: str,
    english: str,
    romaji: str,
    explanation: str,
    mode: LanguageMode = "mixed",
    season: Season | None = None,
) -> NotificationMessage:
    jp_line = f"きょうのことば：{word_kana}"
    if mode == "japanese_only":
        return NotificationMessage(
            id=msg_id,
            category="daily_vocabulary",
            title="きょうのことば",
            body=word_kana,
            language_mode="japanese_only",
            japanese=word_kana,
            hiragana_reading=word_kana,
            romaji=romaji,
            english=english,
            explanation=explanation,
            time_of_day="afternoon",
            deep_link=f"/phrases/{msg_id}",
            audio_text=word_kana,
            jlpt_level="N5",
            season=season,
        )
    if mode == "english":
        return NotificationMessage(
            id=msg_id,
            category="daily_vocabulary",
            title="Word of the moment",
            body=f"Today's kana word: {word_kana} ({english})",
            language_mode="english",
            japanese=word_kana,
            hiragana_reading=word_kana,
            romaji=romaji,
            english=english,
            explanation=explanation,
            time_of_day="afternoon",
            deep_link=f"/phrases/{msg_id}",
            audio_text=word_kana,
            jlpt_level="N5",
            season=season,
        )
    return NotificationMessage(
        id=msg_id,
        category="daily_vocabulary",
        title=jp_line,
        body=f"{word_kana} — {english}",
        language_mode="mixed",
        japanese=word_kana,
        hiragana_reading=word_kana,
        romaji=romaji,
        english=english,
        explanation=explanation,
        time_of_day="afternoon",
        deep_link=f"/phrases/{msg_id}",
        audio_text=word_kana,
        jlpt_level="N5",
        season=season,
    )


NOTIFICATION_CATEGORIES: list[dict[str, str]] = [
    {"key": "morning_greetings", "label": "Morning greetings"},
    {"key": "casual_greetings", "label": "Casual greetings"},
    {"key": "evening_night", "label": "Evening & night"},
    {"key": "everyday_expressions", "label": "Everyday expressions"},
    {"key": "playful", "label": "Cute & playful"},
    {"key": "daily_vocabulary", "label": "Daily vocabulary"},
    {"key": "encouragement", "label": "Encouragement"},
    {"key": "fun_questions", "label": "Fun questions"},
    {"key": "culture_seasonal", "label": "Culture & seasonal"},
    {"key": "learning_reminders", "label": "Learning reminders"},
]

ALL_CATEGORY_KEYS: list[str] = [c["key"] for c in NOTIFICATION_CATEGORIES]
COMPANION_CATEGORY_KEYS: set[str] = {
    k for k in ALL_CATEGORY_KEYS if k != "learning_reminders"
}


NOTIFICATION_LIBRARY: list[NotificationMessage] = [
    # ==================== 1. MORNING GREETINGS (18) ====================
    _jp("morn-01", "morning_greetings", "おはよう！", "きょうもいいひになりますように！", "Good morning! I hope you have a wonderful day!", "Kyou mo ii hi ni narimasu you ni!", "A warm morning wish you can say to friends and classmates.", "morning"),
    _jp("morn-02", "morning_greetings", "おはよう！", "あたらしいいちにちがはじまったよ！", "Good morning! A brand new day has begun!", "Atarashii ichinichi ga hajimatta yo!", "Casual and bright way to greet the morning.", "morning"),
    _jp("morn-03", "morning_greetings", "おはよう！", "きょうはどんなひになるかな？", "Good morning! I wonder what kind of day today will be?", "Kyou wa donna hi ni naru kana?", "かな adds a gentle wondering tone.", "morning"),
    _jp("morn-04", "morning_greetings", "おはよう！", "すてきないちにちを！", "Good morning! Have a lovely day!", "Suteki na ichinichi o!", "すてきな means lovely or wonderful.", "morning"),
    _jp("morn-05", "morning_greetings", "おはよう！", "きょうもよろしくね！", "Good morning! Looking forward to today with you!", "Kyou mo yoroshiku ne!", "Friendly way to greet someone you spend time with daily.", "morning"),
    _jp("morn-06", "morning_greetings", "おはよう！", "よくねられた？", "Good morning! Did you sleep well?", "Yoku nerareta?", "Casual check-in question about sleep.", "morning"),
    _mix("morn-07", "morning_greetings", "A little Japanese!", "おはよう！", "Good morning!", "Ohayou!", "Casual morning greeting. Add ございます to make it polite.", "morning", body="おはよう means good morning!"),
    _mix("morn-08", "morning_greetings", "Polite morning greeting", "おはようございます！", "Good morning! (polite)", "Ohayou gozaimasu!", "Use this polite version with teachers, coworkers, or strangers.", "morning"),
    _mix("morn-09", "morning_greetings", "きょうのひとこと", "いいあさだね！", "It's a nice morning, isn't it?", "Ii asa da ne!", "あさ means morning, and ね invites friendly agreement.", "morning"),
    _mix("morn-10", "morning_greetings", "Morning wish", "きょうもいいひになりますように", "May today be a good day", "Kyou mo ii hi ni narimasu you ni", "よう に expresses a warm hope or wish.", "morning"),
    _mix("morn-11", "morning_greetings", "Fresh start", "あさごはんはたべた？", "Did you eat breakfast?", "Asagohan wa tabeta?", "あさごはん literally combines morning + meal.", "morning"),
    _mix("morn-12", "morning_greetings", "Bright morning", "おはよう、きょうもすてきに！", "Good morning, have a wonderful day!", "Ohayou, kyou mo suteki ni!", "すてき describes something lovely or charming.", "morning"),
    _en("morn-13", "morning_greetings", "Good morning!", "Your Japanese garden is ready to grow today.", "morning"),
    _en("morn-14", "morning_greetings", "Good morning!", "A fresh day, a fresh chance to enjoy a little Japanese.", "morning"),
    _en("morn-15", "morning_greetings", "Rise and shine!", "Even one small word today helps your Japanese bloom.", "morning"),
    _en("morn-16", "morning_greetings", "Morning sunshine!", "Hope your morning starts softly and calmly.", "morning"),
    _en("morn-17", "morning_greetings", "Hello, new day!", "Take a deep breath and enjoy whatever today brings.", "morning"),
    _en("morn-18", "morning_greetings", "Good morning!", "Tiny daily moments add up to real confidence.", "morning"),

    # ==================== 2. CASUAL GREETINGS (18) ====================
    _jp("cas-01", "casual_greetings", "こんにちは！", "げんきにしてる？", "Hello! Have you been doing well?", "Genki ni shiteru?", "げんき means healthy, energetic, and doing well.", "afternoon"),
    _jp("cas-02", "casual_greetings", "やあ！", "またあえたね！", "Hey! Nice to see you again!", "Mata aeta ne!", "また means again — friendly and warm.", "afternoon"),
    _jp("cas-03", "casual_greetings", "こんにちは！", "ちょっとひとやすみ？", "Hello! Taking a little break?", "Chotto hitoyasumi?", "ひとやすみ is a short, cozy breather.", "afternoon"),
    _jp("cas-04", "casual_greetings", "げんき？", "きょうはどう？", "How are you? How's today going?", "Kyou wa dou?", "Super common casual check-in with friends.", "afternoon"),
    _jp("cas-05", "casual_greetings", "こんにちは！", "なにしてる？", "Hi! What are you up to?", "Nani shiteru?", "Casual way to ask what someone is doing right now.", "afternoon"),
    _jp("cas-06", "casual_greetings", "おひさしぶり！", "げんきだった？", "Long time no see! Have you been well?", "Genki datta?", "Fun greeting when catching up after a break.", "any"),
    _mix("cas-07", "casual_greetings", "Friendly hello", "こんにちは！", "Hello / Good afternoon!", "Konnichiwa!", "The classic daytime greeting in Japanese.", "afternoon"),
    _mix("cas-08", "casual_greetings", "Quick check-in", "げんきですか？", "How are you?", "Genki desu ka?", "Polite way to ask if someone is doing well.", "afternoon"),
    _mix("cas-09", "casual_greetings", "Casual wave", "やあ！きょうはどう？", "Hey! How's today going?", "Yaa! Kyou wa dou?", "やあ is a light, friendly 'hey!'.", "afternoon"),
    _mix("cas-10", "casual_greetings", "Taking a breather", "ちょっとひとやすみしよう", "Let's take a short break", "Chotto hitoyasumi shiyou", "A great reminder during a busy afternoon.", "afternoon"),
    _mix("cas-11", "casual_greetings", "Checking in", "いいかんじ？", "Feeling good / going well?", "Ii kanji?", "かんじ means feeling or vibe.", "afternoon"),
    _mix("cas-12", "casual_greetings", "Afternoon hello", "またあえたね！", "Nice to see you again!", "Mata aeta ne!", "あえた is the casual 'got to meet' form.", "afternoon"),
    _en("cas-13", "casual_greetings", "Hey there!", "Just popping in to say hi — no pressure to study right now.", "afternoon"),
    _en("cas-14", "casual_greetings", "Afternoon pause", "Stretch your shoulders and drink a glass of water.", "afternoon"),
    _en("cas-15", "casual_greetings", "Hi from Tulumi!", "Hope your afternoon is going smoothly.", "afternoon"),
    _en("cas-16", "casual_greetings", "Friendly wave", "Just checking in on you today. You're doing great.", "afternoon"),
    _en("cas-17", "casual_greetings", "Midday moment", "Take a quiet minute for yourself today.", "afternoon"),
    _en("cas-18", "casual_greetings", "Hello again!", "Glad to be part of your Japanese journey.", "any"),

    # ==================== 3. EVENING AND NIGHT (18) ====================
    _jp("eve-01", "evening_night", "こんばんは！", "きょうもおつかれさま！", "Good evening! Thanks for your hard work today!", "Kyou mo otsukaresama!", "One of the warmest phrases in Japanese culture.", "evening"),
    _jp("eve-02", "evening_night", "おつかれさま！", "ゆっくりしてね。", "Good work today! Please take it easy.", "Yukkuri shite ne.", "ゆっくり means slowly, comfortably, or relaxed.", "evening"),
    _jp("eve-03", "evening_night", "こんばんは！", "きょうもよくがんばったね！", "Good evening! You tried your best today!", "Kyou mo yoku ganbatta ne!", "Gentle praise at the end of a full day.", "evening"),
    _jp("eve-04", "evening_night", "おやすみ！", "いいゆめをみてね。", "Good night! Sweet dreams.", "Ii yume o mite ne.", "In Japanese, you 'see' a dream (ゆめをみる).", "night"),
    _jp("eve-05", "evening_night", "こんばんは！", "あしたもたのしみだね！", "Good evening! Tomorrow will be fun too!", "Ashita mo tanoshimi da ne!", "たのしみ means looking forward to something.", "evening"),
    _jp("eve-06", "evening_night", "きょうのよる", "ほっとするじかんを！", "May you have a cozy, relaxing evening!", "Hotto suru jikan o!", "ほっとする describes a warm sigh of relief.", "evening"),
    _mix("eve-07", "evening_night", "Evening greeting", "こんばんは！", "Good evening!", "Konbanwa!", "Notice the は is pronounced 'wa' because it's the topic particle.", "evening"),
    _mix("eve-08", "evening_night", "End of the day", "おつかれさま！", "Good work today!", "Otsukaresama!", "Said to appreciate someone's effort at the end of the day.", "evening"),
    _mix("eve-09", "evening_night", "Wind down", "ゆっくりしてね", "Take it easy / relax", "Yukkuri shite ne", "A soft way to tell someone to rest.", "evening"),
    _mix("eve-10", "evening_night", "Sweet dreams", "おやすみなさい", "Good night (polite)", "Oyasuminasai", "Drop なさい to say casual おやすみ to friends.", "night"),
    _mix("eve-11", "evening_night", "Tomorrow awaits", "またあしたね！", "See you tomorrow!", "Mata ashita ne!", "あした means tomorrow.", "evening"),
    _mix("eve-12", "evening_night", "Cozy night", "いいゆめをみてね", "Have sweet dreams", "Ii yume o mite ne", "ゆめ means dream.", "night"),
    _en("eve-13", "evening_night", "Good evening!", "Hope you can unwind and enjoy a peaceful night.", "evening"),
    _en("eve-14", "evening_night", "Nice work today", "Whatever you got done today is enough. Rest well.", "evening"),
    _en("eve-15", "evening_night", "Cozy evening", "A calm night helps everything you learned settle in.", "evening"),
    _en("eve-16", "evening_night", "Evening note", "You made it through another day — treat yourself kindly.", "evening"),
    _en("eve-17", "evening_night", "Almost night", "Slow down and enjoy something comforting tonight.", "evening"),
    _en("eve-18", "evening_night", "Wind-down time", "Sleep actually helps lock new words into memory.", "night"),

    # ==================== 4. EVERYDAY EXPRESSIONS (20) ====================
    _jp("exp-01", "everyday_expressions", "ありがとう！", "いつもありがとうね！", "Thank you! Thank you as always!", "Itsumo arigatou ne!", "いつも means always.", "any"),
    _jp("exp-02", "everyday_expressions", "いいね！", "とってもいいよ！", "That's great! Really nice!", "Tottemo ii yo!", "とっても adds cheerful emphasis.", "any"),
    _jp("exp-03", "everyday_expressions", "すごい！", "ほんとうにすごいね！", "Amazing! That's truly awesome!", "Hontou ni sugoi ne!", "すごい is one of the most useful reactions in Japanese.", "any"),
    _jp("exp-04", "everyday_expressions", "だいじょうぶ？", "むりしないでね。", "Are you okay? Don't push yourself too hard.", "Muri shinaide ne.", "Kind expression meaning 'don't overdo it'.", "any"),
    _jp("exp-05", "everyday_expressions", "おいしい！", "あついうちにたべよう！", "Delicious! Let's eat while it's warm!", "Atsui uchi ni tabeyou!", "Used for tasty food and drinks.", "afternoon"),
    _mix("exp-06", "everyday_expressions", "Everyday Japanese", "ありがとう！", "Thank you!", "Arigatou!", "Add ございます for the polite form.", "any"),
    _mix("exp-07", "everyday_expressions", "Everyday Japanese", "どういたしまして！", "You're welcome!", "Dou itashimashite!", "Polite reply to ありがとうございます.", "any"),
    _mix("exp-08", "everyday_expressions", "Everyday Japanese", "すみません！", "Excuse me / Sorry!", "Sumimasen!", "Useful for apologizing, thanking, or calling a server.", "any"),
    _mix("exp-09", "everyday_expressions", "Everyday Japanese", "いただきます！", "Let's eat! (before a meal)", "Itadakimasu!", "Shows gratitude before starting a meal.", "afternoon"),
    _mix("exp-10", "everyday_expressions", "Everyday Japanese", "ごちそうさま！", "Thank you for the meal!", "Gochisousama!", "Said when you finish eating.", "evening"),
    _mix("exp-11", "everyday_expressions", "Everyday Japanese", "いってきます！", "I'm heading out!", "Ittekimasu!", "Said as you leave home (literally 'I go and come back').", "morning"),
    _mix("exp-12", "everyday_expressions", "Everyday Japanese", "いってらっしゃい！", "Have a good trip / see you later!", "Itterasshai!", "The warm reply when someone says いってきます.", "morning"),
    _mix("exp-13", "everyday_expressions", "Everyday Japanese", "ただいま！", "I'm home!", "Tadaima!", "Said when stepping back through your front door.", "evening"),
    _mix("exp-14", "everyday_expressions", "Everyday Japanese", "おかえり！", "Welcome home!", "Okaeri!", "The cozy reply to ただいま.", "evening"),
    _mix("exp-15", "everyday_expressions", "Everyday Japanese", "だいじょうぶ！", "It's okay / I'm alright!", "Daijoubu!", "Works as both a reassurance and a question.", "any"),
    _mix("exp-16", "everyday_expressions", "Everyday Japanese", "おねがいします！", "Please! (when making a request)", "Onegaishimasu!", "Polite and versatile phrase for ordering or asking help.", "any"),
    _mix("exp-17", "everyday_expressions", "Everyday Japanese", "すごいね！", "That's amazing!", "Sugoi ne!", "Warm reaction to celebrate someone's effort.", "any"),
    _mix("exp-18", "everyday_expressions", "Everyday Japanese", "おいしい！", "Delicious!", "Oishii!", "One of the very first words travelers love using.", "afternoon"),
    _en("exp-19", "everyday_expressions", "Japanese phrase tip", "Japanese has paired home greetings: いってきます when leaving and おかえり when returning.", "any", deep_link="/grammar"),
    _en("exp-20", "everyday_expressions", "Politeness superpower", "すみません can mean 'excuse me', 'sorry', and even a gentle 'thank you'!", "any", deep_link="/grammar"),

    # ==================== 5. CUTE AND PLAYFUL (18) ====================
    _jp("play-01", "playful", "こんにちは！", "ねこがすき？", "Do you like cats?", "Neko ga suki?", "すき means to like or be fond of.", "afternoon"),
    _jp("play-02", "playful", "ねえねえ", "いぬがすき？", "Do you like dogs?", "Inu ga suki?", "Try answering はい (yes) or どっちも (both)!", "afternoon"),
    _jp("play-03", "playful", "ひとやすみ", "おちゃをのもう！", "Let's drink some tea!", "Ocha o nomou!", "おちゃ is tea, and のもう means 'let's drink'.", "afternoon"),
    _jp("play-04", "playful", "きょうのひとこと", "にこにこしてる？", "Are you smiling?", "Nikoniko shiteru?", "にこにこ is an adorable sound-word for smiling warmly.", "any"),
    _jp("play-05", "playful", "ふふっ", "あまいものはすき？", "Do you like sweet treats?", "Amai mono wa suki?", "あまい means sweet.", "afternoon"),
    _jp("play-06", "playful", "きょうのごはん", "きょうはなにをたべた？", "What did you eat today?", "Kyou wa nani o tabeta?", "なに means what.", "evening"),
    _mix("play-07", "playful", "Japanese moment", "ねこがすき？", "Do you like cats?", "Neko ga suki?", "ねこ = cat, すき = like.", "afternoon"),
    _mix("play-08", "playful", "Cozy suggestion", "おちゃをのもう！", "Let's have some tea!", "Ocha o nomou!", "おちゃ usually refers to green tea in Japan.", "afternoon"),
    _mix("play-09", "playful", "Playful sound word", "にこにこ", "Smiling brightly", "Nikoniko", "Japanese loves cute repeated words (onomatopoeia) like にこにこ.", "any"),
    _mix("play-10", "playful", "Snack check", "あまいものはすき？", "Do you like sweets?", "Amai mono wa suki?", "Try saying はい、すきです！ if you do.", "afternoon"),
    _mix("play-11", "playful", "Sleepy mood", "ねむい？", "Feeling sleepy?", "Nemui?", "A short, cute everyday adjective.", "evening"),
    _mix("play-12", "playful", "Tiny joy", "わくわくする！", "I'm excited!", "Wakuwaku suru!", "わくわく captures joyful anticipation.", "any"),
    _en("play-13", "playful", "Fun fact!", "Japanese has sound words for almost every mood — even smiling (にこにこ) and twinkling (きらきら).", "afternoon"),
    _en("play-14", "playful", "Tea or coffee?", "Even a two-minute break with your favorite drink is great self-care.", "afternoon"),
    _en("play-15", "playful", "Tiny tulip thought", "Good things grow quietly, just like your Japanese.", "any"),
    _en("play-16", "playful", "Smile check", "Hope something small makes you smile today.", "any"),
    _en("play-17", "playful", "Cat energy", "Remember to stretch like a sleepy cat today.", "afternoon"),
    _en("play-18", "playful", "Cozy vibe", "No rush, no race — enjoy the sounds of Japanese.", "any"),

    # ==================== 6. DAILY VOCABULARY (22) ====================
    _vocab("voc-01", "はな", "flower", "hana", "はな means flower (and also nose — context makes it clear!).", "mixed"),
    _vocab("voc-02", "ねこ", "cat", "neko", "A classic beginner word you'll spot everywhere in Japan.", "mixed"),
    _vocab("voc-03", "いぬ", "dog", "inu", "Simple two-syllable word for dog.", "mixed"),
    _vocab("voc-04", "そら", "sky", "sora", "そら means sky — often used in songs and anime titles.", "japanese_only"),
    _vocab("voc-05", "みず", "water", "mizu", "Essential travel word. Say おみずください for water please!", "mixed"),
    _vocab("voc-06", "ともだち", "friend", "tomodachi", "A warm, everyday noun meaning friend.", "mixed"),
    _vocab("voc-07", "ゆめ", "dream", "yume", "Used for both sleep dreams and life dreams.", "japanese_only"),
    _vocab("voc-08", "やま", "mountain", "yama", "Japan is full of mountains — やま appears in many place names.", "mixed"),
    _vocab("voc-09", "うみ", "sea / ocean", "umi", "Short, rhythmic word for the sea or ocean.", "japanese_only"),
    _vocab("voc-10", "さくら", "cherry blossom", "sakura", "Iconic spring flower in Japan.", "mixed", season="spring"),
    _vocab("voc-11", "つき", "moon", "tsuki", "つき means moon — and also month.", "japanese_only"),
    _vocab("voc-12", "ほし", "star", "hoshi", "ほし means star in the night sky.", "mixed"),
    _vocab("voc-13", "あめ", "rain / candy", "ame", "Pitch accent separates rain and candy in speech.", "mixed"),
    _vocab("voc-14", "かぜ", "wind / breeze", "kaze", "かぜ means wind or gentle breeze (and also a cold).", "english"),
    _vocab("voc-15", "ほん", "book", "hon", "ほん means book — you'll see it in ほんや (bookstore).", "mixed"),
    _vocab("voc-16", "おちゃ", "tea", "ocha", "Adding お gives tea a polite, cozy everyday feel.", "mixed"),
    _vocab("voc-17", "りんご", "apple", "ringo", "A favorite beginner noun for practicing り and ん.", "english"),
    _vocab("voc-18", "うた", "song", "uta", "うた means song; うたう means to sing.", "english"),
    _vocab("voc-19", "えがお", "smile", "egao", "Literally 'smiling face' — a lovely positive word.", "mixed"),
    _vocab("voc-20", "あさ", "morning", "asa", "Short everyday time word — appears in あさごはん (breakfast).", "english"),
    _vocab("voc-21", "よる", "night", "yoru", "Pairs nicely with あさ (morning).", "japanese_only"),
    _vocab("voc-22", "でんしゃ", "train", "densha", "Essential word for getting around Japanese cities.", "mixed"),

    # ==================== 7. ENCOURAGEMENT (16) ====================
    _jp("enc-01", "encouragement", "すこしずつ！", "あせらなくていいよ。", "Little by little! No need to rush.", "Aseranakute ii yo.", "Gentle reassurance when learning feels big.", "any"),
    _jp("enc-02", "encouragement", "がんばって！", "きみならできる！", "You've got this! You can do it!", "Kimi nara dekiru!", "Warm, cheering phrase.", "any"),
    _jp("enc-03", "encouragement", "すごいね！", "じょうずになってるよ！", "Awesome! You're getting better!", "Jouzu ni natteru yo!", "じょうず means skillful or good at something.", "any"),
    _jp("enc-04", "encouragement", "そのちょうし！", "まいにちすこしずつ！", "Keep it up! A little every day!", "Mainichi sukoshi zutsu!", "Celebrating steady progress.", "any"),
    _jp("enc-05", "encouragement", "いっぽずつ", "いっぽずつすすもう！", "Let's move forward one step at a time!", "Ippo zutsu susumou!", "いっぽ means one step.", "any"),
    _mix("enc-06", "encouragement", "Gentle reminder", "すこしずつ！", "Little by little!", "Sukoshi zutsu!", "The secret to lasting Japanese fluency.", "any"),
    _mix("enc-07", "encouragement", "No rush", "あせらなくていいよ", "You don't need to hurry", "Aseranakute ii yo", "Every learner moves at their own natural pace.", "any"),
    _mix("enc-08", "encouragement", "Cheering for you", "きみならできる！", "You can do it!", "Kimi nara dekiru!", "A friendly boost whenever you need one.", "any"),
    _mix("enc-09", "encouragement", "Steady growth", "まいにちすこしずつ", "A little bit every day", "Mainichi sukoshi zutsu", "Small habits outlast big bursts.", "any"),
    _mix("enc-10", "encouragement", "Way to go!", "そのちょうし！", "Keep it up / nice groove!", "Sono choushi!", "Encouraging expression for steady momentum.", "any"),
    _en("enc-11", "encouragement", "You're growing!", "Every kana you recognize used to look completely mysterious.", "any"),
    _en("enc-12", "encouragement", "No guilt here", "Missed a day? That's normal. Just pick up gently whenever you're ready.", "any"),
    _en("enc-13", "encouragement", "Progress counts", "Recognizing even one familiar word is a real win.", "any"),
    _en("enc-14", "encouragement", "Keep blooming", "Language grows like a tulip — quietly beneath the surface first.", "any"),
    _en("enc-15", "encouragement", "Proud of you", "Showing up with curiosity is the hardest part, and you're doing it.", "any"),
    _en("enc-16", "encouragement", "One small step", "Short, calm sessions build stronger memory than long cramming.", "any"),

    # ==================== 8. FUN QUESTIONS (16) ====================
    _jp("q-01", "fun_questions", "きょうのしつもん", "コーヒーとおちゃ、どっちがすき？", "Coffee or tea, which do you like better?", "Koohii to ocha, docchi ga suki?", "どっち means 'which one' between two choices.", "afternoon"),
    _jp("q-02", "fun_questions", "きょうのしつもん", "いぬとねこ、どっちがすき？", "Dogs or cats, which do you prefer?", "Inu to neko, docchi ga suki?", "Classic friendly icebreaker question in Japanese!", "afternoon"),
    _jp("q-03", "fun_questions", "きょうのしつもん", "にほんにいきたい？", "Do you want to go to Japan?", "Nihon ni ikitai?", "〜たい expresses wanting to do something.", "any"),
    _jp("q-04", "fun_questions", "きょうのしつもん", "すきなたべものはなに？", "What is your favorite food?", "Suki na tabemono wa nani?", "たべもの means food.", "afternoon"),
    _jp("q-05", "fun_questions", "きょうのしつもん", "どんなおんがくがすき？", "What kind of music do you like?", "Donna ongaku ga suki?", "おんがく means music.", "evening"),
    _mix("q-06", "fun_questions", "Quick question!", "コーヒーとおちゃ、どっちがすき？", "Coffee or tea — which do you prefer?", "Koohii to ocha, docchi ga suki?", "Great pattern for practicing choices in Japanese.", "afternoon", deep_link="/arcade"),
    _mix("q-07", "fun_questions", "Quick question!", "にほんにいきたい？", "Do you want to visit Japan?", "Nihon ni ikitai?", "Answer はい！(yes) or いつか！(someday!).", "any", deep_link="/immersion"),
    _mix("q-08", "fun_questions", "Quick question!", "すきなたべものはなに？", "What food do you like?", "Suki na tabemono wa nani?", "Try naming your favorite in Japanese!", "afternoon", deep_link="/vocab"),
    _mix("q-09", "fun_questions", "Quick question!", "あさはつよい？", "Are you a morning person?", "Asa wa tsuyoi?", "Literally 'are you strong in the morning?' — super natural idiom!", "morning"),
    _mix("q-10", "fun_questions", "Quick question!", "きょうはなにをする？", "What are you doing today?", "Kyou wa nani o suru?", "なに = what, する = do.", "morning"),
    _en("q-11", "fun_questions", "Quick thought", "If you woke up in Tokyo tomorrow, what's the very first thing you'd eat?", "afternoon", deep_link="/immersion"),
    _en("q-12", "fun_questions", "Mini quiz vibe", "Can you remember what ねこ and いぬ mean? Tap to play a fast round!", "afternoon", deep_link="/arcade"),
    _en("q-13", "fun_questions", "Dream trip", "City lights in Tokyo or quiet temples in Kyoto — which sounds better?", "evening", deep_link="/immersion"),
    _en("q-14", "fun_questions", "Fun question", "Do you prefer reading kana charts or listening to spoken Japanese?", "afternoon", deep_link="/listening"),
    _en("q-15", "fun_questions", "Pick one", "Ramen, sushi, or curry — which Japanese dish wins for you?", "evening", deep_link="/vocab"),
    _en("q-16", "fun_questions", "Curiosity check", "What made you smile when you first started learning Japanese?", "any", deep_link="/achievements"),

    # ==================== 9. CULTURE AND SEASONAL (16) ====================
    _jp("cul-01", "culture_seasonal", "はるのひとこと", "さくらがきれいだね！", "The cherry blossoms are pretty!", "Sakura ga kirei da ne!", "Spring flower-viewing is called はなみ.", "afternoon", season="spring"),
    _mix("cul-02", "culture_seasonal", "Spring in Japan", "はるだね！", "It's spring!", "Haru da ne!", "Japanese schools and new jobs often start in spring (April).", "morning", season="spring"),
    _en("cul-03", "culture_seasonal", "Cultural note", "In Japan, spring (はる) brings cherry blossoms and picnics called はなみ.", "afternoon", season="spring", deep_link="/reading"),
    _en("cul-04", "culture_seasonal", "Spring greeting", "Spring is the season of fresh starts in Japan — a lovely time to learn something new.", "morning", season="spring"),
    _jp("cul-05", "culture_seasonal", "なつのひとこと", "あついね！みずをのもう。", "It's hot! Let's drink water.", "Atsui ne! Mizu o nomou.", "Common warm-weather reminder in Japan.", "afternoon", season="summer"),
    _mix("cul-06", "culture_seasonal", "Summer in Japan", "なつまつり", "Summer festival", "Natsu matsuri", "Many towns hold lively evening festivals with lanterns in summer.", "evening", season="summer"),
    _en("cul-07", "culture_seasonal", "Cultural note", "In summer (なつ), shaved ice called かきごおり is a beloved festival treat.", "afternoon", season="summer", deep_link="/reading"),
    _en("cul-08", "culture_seasonal", "Warm-weather tip", "Staying hydrated matters — in Japanese, you say みずをのもう!", "afternoon", season="summer"),
    _jp("cul-09", "culture_seasonal", "あきのひとこと", "すずしくなったね。", "It's gotten cool and refreshing.", "Suzushiku natta ne.", "A natural greeting phrase as autumn arrives.", "afternoon", season="autumn"),
    _mix("cul-10", "culture_seasonal", "Autumn in Japan", "あきだね！", "It's autumn!", "Aki da ne!", "Autumn is celebrated for crisp skies, warm food, and colorful leaves.", "afternoon", season="autumn"),
    _en("cul-11", "culture_seasonal", "Cultural note", "In Japan, autumn (あき) is often called a favorite season for reading and good food.", "evening", season="autumn", deep_link="/reading"),
    _en("cul-12", "culture_seasonal", "Seasonal word", "すずしい describes a pleasant, comfortable coolness in the breeze.", "afternoon", season="autumn"),
    _jp("cul-13", "culture_seasonal", "ふゆのひとこと", "さむいね！あたたかくしてね。", "It's cold! Stay warm.", "Samui ne! Atatakaku shite ne.", "Thoughtful winter greeting in Japanese.", "morning", season="winter"),
    _mix("cul-14", "culture_seasonal", "Winter in Japan", "あたたかくしてね", "Keep warm!", "Atatakaku shite ne", "A warm, caring thing to say on chilly days.", "evening", season="winter"),
    _en("cul-15", "culture_seasonal", "Cultural note", "Cozy winter dishes like なべ (hot pot) bring people together in Japan.", "evening", season="winter", deep_link="/reading"),
    _en("cul-16", "culture_seasonal", "Winter greeting", "On cold days, hot tea (あたたかいおちゃ) makes study time extra cozy.", "afternoon", season="winter"),

    # ==================== 10. LEARNING REMINDERS (14) ====================
    _en("rem-01", "learning_reminders", "Your garden is waiting", "Ready to grow your Japanese a little today?", "evening", deep_link="/", is_study_reminder=True),
    _en("rem-02", "learning_reminders", "A gentle study nudge", "Even 5 calm minutes keeps your Japanese fresh.", "evening", deep_link="/path", is_study_reminder=True),
    _en("rem-03", "learning_reminders", "Continue your journey", "Your next Japanese lesson is ready when you are.", "evening", deep_link="/path", is_study_reminder=True),
    _en("rem-04", "learning_reminders", "Kana refresh", "Let's recognize a few more kana together today!", "evening", deep_link="/kana/hiragana/learn", is_study_reminder=True),
    _en("rem-05", "learning_reminders", "Small steps add up", "A little practice goes a long way. Ready to jump in?", "evening", deep_link="/", is_study_reminder=True),
    _en("rem-06", "learning_reminders", "Word check", "Want to learn a few new Japanese words today?", "afternoon", deep_link="/vocab/learn", is_study_reminder=True),
    _en("rem-07", "learning_reminders", "Story time?", "A short beginner passage is waiting in your Reading Library.", "evening", deep_link="/reading", is_study_reminder=True),
    _en("rem-08", "learning_reminders", "Playful practice", "Try a quick recall round in the Practice Arcade.", "afternoon", deep_link="/arcade", is_study_reminder=True),
    _en("rem-09", "learning_reminders", "Listening moment", "Train your ear with a short Japanese audio clip.", "evening", deep_link="/listening", is_study_reminder=True),
    _en("rem-10", "learning_reminders", "Review time", "A quick review helps lock what you learned into memory.", "evening", deep_link="/review", is_study_reminder=True),
    _mix("rem-11", "learning_reminders", "すこしだけ！", "Just a little bit!", "Sukoshi dake!", "Even a tiny Japanese session counts today.", "evening", body="すこしだけ！ Ready for a quick 5-minute practice?", deep_link="/path", is_study_reminder=True),
    _mix("rem-12", "learning_reminders", "がんばろう！", "Let's give it a try!", "Ganbarou!", "Your next Tulumi lesson is waiting whenever you're ready.", "evening", body="がんばろう！ Continue your Japanese path whenever you're ready.", deep_link="/path", is_study_reminder=True),
    _en("rem-13", "learning_reminders", "Evening check-in", "You still have time for one easy Japanese activity today.", "evening", deep_link="/", is_study_reminder=True),
    _en("rem-14", "learning_reminders", "Grow one word today", "Open Tulumi for a calm, quick learning moment.", "evening", deep_link="/", is_study_reminder=True),
]


_LIBRARY_BY_ID: dict[str, NotificationMessage] = {m.id: m for m in NOTIFICATION_LIBRARY}


def validate_notification_library(library: list[NotificationMessage] | None = None) -> None:
    """Validate unique IDs, kana-only Japanese fields, and minimum library size."""
    items = library if library is not None else NOTIFICATION_LIBRARY
    if len(items) < 150:
        raise ValueError(f"Notification library must have >= 150 messages (got {len(items)})")
    seen_ids: set[str] = set()
    for msg in items:
        if msg.id in seen_ids:
            raise ValueError(f"Duplicate notification message ID: {msg.id}")
        seen_ids.add(msg.id)
        # Every single text field on a notification must stay strictly kanji-free
        validate_kana_only_text(msg.title, f"{msg.id}.title")
        validate_kana_only_text(msg.body, f"{msg.id}.body")
        validate_kana_only_text(msg.japanese, f"{msg.id}.japanese")
        validate_kana_only_text(msg.hiragana_reading, f"{msg.id}.hiragana_reading")
        validate_kana_only_text(msg.audio_text, f"{msg.id}.audio_text")
        validate_kana_only_text(msg.explanation, f"{msg.id}.explanation")


# Validate eagerly on import so zero kanji can ever slip into production.
validate_notification_library()


def get_notification_message_by_id(phrase_id: str) -> NotificationMessage | None:
    return _LIBRARY_BY_ID.get(phrase_id)


def current_season_for_date(month: int, hemisphere: str = "north") -> Season:
    """Return the astronomical/meteorological season for a month and hemisphere."""
    if month in (3, 4, 5):
        base: Season = "spring"
    elif month in (6, 7, 8):
        base = "summer"
    elif month in (9, 10, 11):
        base = "autumn"
    else:
        base = "winter"

    if hemisphere == "south":
        flip: dict[Season, Season] = {
            "spring": "autumn",
            "summer": "winter",
            "autumn": "spring",
            "winter": "summer",
        }
        return flip[base]
    return base
