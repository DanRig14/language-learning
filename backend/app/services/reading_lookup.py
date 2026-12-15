"""Reading tokenization, JMdict/OpenJLPT word lookup, romaji conversion, and SRS integration."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models.reading import ReadingBook, ReadingSavedVocab, UserReadingPreference
from app.models.vocab_kanji import KanjiItem, VocabItem, VocabSrsCard

PUNCT_RE = re.compile(r"^[\s。、．，！？!?「」『』（）()・…〜―—\-:;\n\r]+$")
KANJI_CHAR_RE = re.compile(r"[\u4e00-\u9faf々]")
KATAKANA_RUN_RE = re.compile(r"^[ァ-ヶー]+")

# Common particles & copulas so tokenization keeps natural sentence boundaries cleanly
COMMON_PARTICLES = {
    "は", "が", "を", "に", "へ", "で", "と", "も", "の", "や", "か", "ね", "よ", "よね",
    "から", "まで", "より", "ほど", "だけ", "しか", "ばかり", "ながら", "ので", "のに",
    "けれど", "けれども", "けど", "そして", "それから", "しかし", "でも", "また",
    "です", "でした", "ません", "ました", "ません", "ない", "ます", "だ", "だった",
}

DIGRAPH_ROMAJI = {
    "きゃ": "kya", "きゅ": "kyu", "きょ": "kyo",
    "しゃ": "sha", "しゅ": "shu", "しょ": "sho",
    "ちゃ": "cha", "ちゅ": "chu", "ちょ": "cho",
    "にゃ": "nya", "にゅ": "nyu", "にょ": "nyo",
    "ひゃ": "hya", "ひゅ": "hyu", "ひょ": "hyo",
    "みゃ": "mya", "みゅ": "myu", "みょ": "myo",
    "りゃ": "rya", "りゅ": "ryu", "りょ": "ryo",
    "ぎゃ": "gya", "ぎゅ": "gyu", "ぎょ": "gyo",
    "じゃ": "ja", "じゅ": "ju", "じょ": "jo",
    "びゃ": "bya", "びゅ": "byu", "びょ": "byo",
    "ぴゃ": "pya", "ぴゅ": "pyu", "ぴょ": "pyo",
}

MONO_ROMAJI = {
    "あ": "a", "い": "i", "う": "u", "え": "e", "お": "o",
    "か": "ka", "き": "ki", "く": "ku", "け": "ke", "こ": "ko",
    "さ": "sa", "し": "shi", "す": "su", "せ": "se", "そ": "so",
    "た": "ta", "ち": "chi", "つ": "tsu", "て": "te", "と": "to",
    "な": "na", "に": "ni", "ぬ": "nu", "ね": "ne", "の": "no",
    "は": "ha", "ひ": "hi", "ふ": "fu", "へ": "he", "ほ": "ho",
    "ま": "ma", "み": "mi", "む": "mu", "め": "me", "も": "mo",
    "や": "ya", "ゆ": "yu", "よ": "yo",
    "ら": "ra", "り": "ri", "る": "ru", "れ": "re", "ろ": "ro",
    "わ": "wa", "を": "o", "ん": "n",
    "が": "ga", "ぎ": "gi", "ぐ": "gu", "げ": "ge", "ご": "go",
    "ざ": "za", "じ": "ji", "ず": "zu", "ぜ": "ze", "ぞ": "zo",
    "だ": "da", "ぢ": "ji", "づ": "zu", "で": "de", "ど": "do",
    "ば": "ba", "び": "bi", "ぶ": "bu", "べ": "be", "ぼ": "bo",
    "ぱ": "pa", "ぴ": "pi", "ぷ": "pu", "ぺ": "pe", "ぽ": "po",
    "ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o",
    "ゃ": "ya", "ゅ": "yu", "ょ": "yo",
}


def katakana_to_hiragana(text: str) -> str:
    """Normalize katakana characters to hiragana for romaji and dictionary comparison."""
    out = []
    for ch in text:
        code = ord(ch)
        if 0x30A1 <= code <= 0x30F6:
            out.append(chr(code - 0x60))
        else:
            out.append(ch)
    return "".join(out)


def kana_to_romaji(kana: str) -> str:
    """Convert hiragana or katakana reading cleanly into Hepburn romaji."""
    hira = katakana_to_hiragana(kana.strip())
    out: list[str] = []
    i = 0
    while i < len(hira):
        ch = hira[i]
        if ch == "っ" and i + 1 < len(hira):
            nxt_digraph = DIGRAPH_ROMAJI.get(hira[i + 1 : i + 3])
            nxt_mono = MONO_ROMAJI.get(hira[i + 1])
            nxt_rom = nxt_digraph or nxt_mono or ""
            if nxt_rom:
                out.append("t" if nxt_rom.startswith("ch") else nxt_rom[0])
            i += 1
            continue
        if ch == "ー" and out:
            last = out[-1]
            if last:
                out.append(last[-1])
            i += 1
            continue
        if i + 1 < len(hira) and hira[i : i + 2] in DIGRAPH_ROMAJI:
            out.append(DIGRAPH_ROMAJI[hira[i : i + 2]])
            i += 2
            continue
        out.append(MONO_ROMAJI.get(ch, ch))
        i += 1
    return "".join(out)


def candidate_dictionary_forms(surface: str) -> list[str]:
    """Generate likely dictionary base candidates for inflected Japanese verbs/adjectives."""
    s = surface.strip()
    cands: list[str] = [s]
    if not s:
        return cands

    # Verb ます-forms -> dictionary stems
    masu_rules = [
        ("ませんでした", ["る", "う", "く", "ぐ", "す", "つ", "ぬ", "ぶ", "む"]),
        ("ました", ["る", "う", "く", "ぐ", "す", "つ", "ぬ", "ぶ", "む"]),
        ("ません", ["る", "う", "く", "ぐ", "す", "つ", "ぬ", "ぶ", "む"]),
        ("ます", ["る", "う", "く", "ぐ", "す", "つ", "ぬ", "ぶ", "む"]),
        ("しています", ["する"]),
        ("しました", ["する"]),
        ("します", ["する"]),
        ("している", ["する"]),
        ("した", ["する"]),
        ("して", ["する"]),
        ("きます", ["くる"]),
        ("きました", ["くる"]),
    ]
    for suffix, repls in masu_rules:
        if s.endswith(suffix) and len(s) > len(suffix):
            stem = s[: -len(suffix)]
            if suffix in ("ます", "ました", "ません", "ませんでした"):
                # Group 2 candidate (`stem + る`)
                cands.append(stem + "る")
                # Group 1 i-row -> u-row mapping
                i_to_u = {"い": "う", "き": "く", "ぎ": "ぐ", "し": "す", "ち": "つ", "に": "ぬ", "び": "ぶ", "み": "む", "り": "る"}
                if stem[-1] in i_to_u:
                    cands.append(stem[:-1] + i_to_u[stem[-1]])
            else:
                for r in repls:
                    cands.append(stem + r)

    # Te / Ta forms
    if s.endswith(("って", "った")) and len(s) > 2:
        st = s[:-2]
        for tail in ("う", "つ", "る"):
            cands.append(st + tail)
    elif s.endswith(("んで", "んだ")) and len(s) > 2:
        st = s[:-2]
        for tail in ("む", "ぶ", "ぬ"):
            cands.append(st + tail)
    elif s.endswith(("いて", "いた")) and len(s) > 2:
        cands.append(s[:-2] + "く")
        cands.append(s[:-2] + "く")
    elif s.endswith(("いで", "いだ")) and len(s) > 2:
        cands.append(s[:-2] + "ぐ")
    elif s.endswith(("て", "た")) and len(s) > 1:
        cands.append(s[:-1] + "る")

    # い-adjective inflections (`かった`, `くない`, `くて`)
    for adj_suf in ("くなかった", "かった", "くない", "くて"):
        if s.endswith(adj_suf) and len(s) > len(adj_suf):
            cands.append(s[: -len(adj_suf)] + "い")

    # Plain negative verbs (`ない`)
    if s.endswith("ない") and len(s) > 2:
        st = s[:-2]
        cands.append(st + "る")
        a_to_u = {"わ": "う", "か": "く", "が": "ぐ", "さ": "す", "た": "つ", "な": "ぬ", "ば": "ぶ", "ま": "む", "ら": "る"}
        if st[-1] in a_to_u:
            cands.append(st[:-1] + a_to_u[st[-1]])

    return list(dict.fromkeys(cands))


def build_vocab_index(db: Session) -> tuple[dict[str, VocabItem], dict[str, VocabItem]]:
    """Load VocabItem lookup maps by exact surface word and by reading."""
    rows = list(db.scalars(select(VocabItem).order_by(VocabItem.frequency_rank)).all())
    by_word: dict[str, VocabItem] = {}
    by_reading: dict[str, VocabItem] = {}
    for item in rows:
        by_word.setdefault(item.word, item)
        by_reading.setdefault(item.reading, item)
    return by_word, by_reading


def tokenize_paragraph(
    japanese: str,
    ruby_segments: list[dict[str, str | None]],
    by_word: dict[str, VocabItem],
    by_reading: dict[str, VocabItem],
    saved_vocab_ids: set[int],
) -> list[dict[str, Any]]:
    """Split a paragraph cleanly into clickable Japanese tokens aligned with dictionary items & ruby."""
    # Map character positions of kanji ruby readings so merged tokens retain accurate readings
    char_readings: dict[int, tuple[int, str]] = {}
    cursor = 0
    for seg in ruby_segments:
        surf = seg.get("surface") or ""
        rd = seg.get("reading")
        if rd and surf:
            char_readings[cursor] = (len(surf), rd)
        cursor += len(surf)

    tokens: list[dict[str, Any]] = []
    i = 0
    n = len(japanese)

    while i < n:
        ch = japanese[i]
        # Preserve contiguous punctuation/whitespace cleanly as non-word tokens
        if PUNCT_RE.match(ch):
            j = i + 1
            while j < n and PUNCT_RE.match(japanese[j]):
                j += 1
            tokens.append(
                {
                    "surface": japanese[i:j],
                    "reading": None,
                    "dictionary_form": None,
                    "vocab_id": None,
                    "is_word": False,
                    "is_saved": False,
                }
            )
            i = j
            continue

        matched_word: str | None = None
        matched_vocab: VocabItem | None = None
        matched_dict_form: str | None = None

        # 1. Greedy longest match against VocabItem words & known inflections (window 10 down to 1)
        max_w = min(10, n - i)
        for length in range(max_w, 0, -1):
            sub = japanese[i : i + length]
            if any(PUNCT_RE.match(c) for c in sub):
                continue
            if sub in by_word:
                matched_word = sub
                matched_vocab = by_word[sub]
                matched_dict_form = matched_vocab.word
                break
            # Check inflections (`食べます`, `起きました`, `高かった`) when sub contains kanji
            if KANJI_CHAR_RE.search(sub) and length >= 2:
                for cand in candidate_dictionary_forms(sub)[1:]:
                    if cand in by_word:
                        matched_word = sub
                        matched_vocab = by_word[cand]
                        matched_dict_form = cand
                        break
                if matched_word:
                    break
            # Check particle / common copula boundaries when pure kana
            if sub in COMMON_PARTICLES:
                matched_word = sub
                matched_dict_form = sub
                break

        # 2. If ruby segment spans farther at position i, honor explicit ruby unit (`田中`, `蜘蛛`, etc.)
        if i in char_readings:
            r_len, r_rd = char_readings[i]
            if not matched_word or len(matched_word) < r_len:
                matched_word = japanese[i : i + r_len]
                matched_vocab = by_word.get(matched_word)
                matched_dict_form = matched_vocab.word if matched_vocab else matched_word

        # 3. Fallback: contiguous katakana run OR kana vocab match OR kanji run
        if not matched_word:
            km = KATAKANA_RUN_RE.match(japanese[i:])
            if km:
                matched_word = km.group(0)
                matched_vocab = by_word.get(matched_word) or by_reading.get(
                    katakana_to_hiragana(matched_word)
                )
            elif KANJI_CHAR_RE.match(ch):
                j = i + 1
                while j < n and KANJI_CHAR_RE.match(japanese[j]):
                    j += 1
                matched_word = japanese[i:j]
                matched_vocab = by_word.get(matched_word)
            else:
                # Try longest hiragana VocabItem reading >= 2 chars, else single hiragana character
                for length in range(min(5, n - i), 1, -1):
                    sub = japanese[i : i + length]
                    if sub in by_reading:
                        matched_word = sub
                        matched_vocab = by_reading[sub]
                        matched_dict_form = matched_vocab.word
                        break
                if not matched_word:
                    matched_word = ch

        # Compute reading for the token
        token_reading: str | None = None
        if i in char_readings and char_readings[i][0] == len(matched_word):
            token_reading = char_readings[i][1]
        elif matched_vocab:
            token_reading = matched_vocab.reading
        elif i in char_readings:
            # Kanji ruby + trailing okurigana (`起` + `きます` -> `おきます`)
            r_len, r_rd = char_readings[i]
            token_reading = r_rd + matched_word[r_len:]

        tokens.append(
            {
                "surface": matched_word,
                "reading": token_reading,
                "dictionary_form": matched_dict_form or matched_word,
                "vocab_id": matched_vocab.id if matched_vocab else None,
                "is_word": True,
                "is_saved": bool(matched_vocab and matched_vocab.id in saved_vocab_ids),
            }
        )
        i += len(matched_word)

    return tokens


def lookup_word_details(
    db: Session,
    user_id: Any,
    word: str,
    dictionary_form: str | None = None,
    sentence: str = "",
) -> dict[str, Any]:
    """Look up meanings, readings, POS, JLPT level, kanji breakdown & SRS save status."""
    clean_word = word.strip()
    candidates = candidate_dictionary_forms(clean_word)
    if dictionary_form and dictionary_form.strip() not in candidates:
        candidates.insert(0, dictionary_form.strip())
    hira_cands = [katakana_to_hiragana(c) for c in candidates]
    all_keys = list(dict.fromkeys([*candidates, *hira_cands]))

    matches_rows = list(
        db.scalars(
            select(VocabItem)
            .where(
                or_(
                    VocabItem.word.in_(all_keys),
                    VocabItem.reading.in_(all_keys),
                )
            )
            .order_by(VocabItem.frequency_rank)
            .limit(8)
        ).all()
    )

    saved_ids = set(
        db.scalars(
            select(VocabSrsCard.vocab_id).where(VocabSrsCard.user_id == user_id)
        ).all()
    ) | set(
        db.scalars(
            select(ReadingSavedVocab.vocab_id).where(ReadingSavedVocab.user_id == user_id)
        ).all()
    )

    matches_out: list[dict[str, Any]] = []
    for item in matches_rows:
        ex_sent = None
        if item.examples:
            ex0 = item.examples[0]
            if isinstance(ex0, dict):
                ex_sent = ex0.get("jp") or ex0.get("japanese")
                if ex0.get("en") or ex0.get("english"):
                    ex_sent = f"{ex_sent} — {ex0.get('en') or ex0.get('english')}"
        matches_out.append(
            {
                "vocab_id": item.id,
                "word": item.word,
                "reading": item.reading,
                "romaji": kana_to_romaji(item.reading),
                "meaning": item.meaning,
                "part_of_speech": item.part_of_speech,
                "jlpt_level": item.jlpt_level,
                "source_name": item.source_name,
                "example_sentence": ex_sent or (sentence or None),
                "already_saved": item.id in saved_ids,
            }
        )

    # Kanji character breakdown from existing KanjiItem table
    kanji_chars = list(dict.fromkeys(KANJI_CHAR_RE.findall(clean_word + (dictionary_form or ""))))
    kanji_rows = (
        list(
            db.scalars(
                select(KanjiItem).where(
                    KanjiItem.item_type == "kanji",
                    KanjiItem.character.in_(kanji_chars),
                )
            ).all()
        )
        if kanji_chars
        else []
    )
    kanji_by_char = {k.character: k for k in kanji_rows}
    kanji_breakdown = [
        {
            "character": ch,
            "meaning": kanji_by_char[ch].meaning,
            "onyomi": kanji_by_char[ch].onyomi,
            "kunyomi": kanji_by_char[ch].kunyomi,
            "stroke_count": kanji_by_char[ch].stroke_count,
            "jlpt_level": kanji_by_char[ch].jlpt_level,
        }
        for ch in kanji_chars
        if ch in kanji_by_char
    ]

    pref = db.get(UserReadingPreference, user_id)
    show_romaji = bool(pref.show_romaji_in_lookup) if pref else False
    primary_reading = matches_out[0]["reading"] if matches_out else clean_word

    return {
        "query": clean_word,
        "dictionary_form": matches_out[0]["word"] if matches_out else dictionary_form,
        "romaji": kana_to_romaji(primary_reading),
        "matches": matches_out,
        "kanji_breakdown": kanji_breakdown,
        "context_sentence": sentence,
        "show_romaji": show_romaji,
    }


def save_reading_vocab_to_srs(
    db: Session,
    user_id: Any,
    *,
    book: ReadingBook,
    vocab_id: int | None,
    word: str,
    reading: str,
    meaning: str,
    part_of_speech: str,
    context_sentence: str,
) -> dict[str, Any]:
    """Save or link a reading encounter into existing VocabItem + VocabSrsCard tables."""
    now = datetime.now(timezone.utc)
    item = db.get(VocabItem, vocab_id) if vocab_id else None
    if item is None:
        item = db.scalar(select(VocabItem).where(VocabItem.word == word.strip()))

    if item is None:
        clean_word = word.strip()
        clean_reading = reading.strip() or clean_word
        max_rank = db.scalar(select(VocabItem.frequency_rank).order_by(VocabItem.frequency_rank.desc()).limit(1)) or 9000
        item = VocabItem(
            word=clean_word,
            reading=clean_reading,
            meaning=meaning.strip() or "Encountered in reading",
            part_of_speech=part_of_speech.strip() or "noun",
            category="nouns",
            jlpt_level=book.jlpt_level if book.jlpt_level in (1, 2, 3, 4, 5) else 4,
            frequency_rank=int(max_rank) + 1,
            source_name="reading_import",
            source_id=book.slug,
            examples=[{"jp": context_sentence, "en": ""}] if context_sentence else [],
        )
        db.add(item)
        db.flush()

    existing_card = db.scalar(
        select(VocabSrsCard).where(
            VocabSrsCard.user_id == user_id,
            VocabSrsCard.vocab_id == item.id,
        )
    )
    existing_saved = db.scalar(
        select(ReadingSavedVocab).where(
            ReadingSavedVocab.user_id == user_id,
            ReadingSavedVocab.vocab_id == item.id,
        )
    )

    already_saved = existing_card is not None or existing_saved is not None

    if existing_card is None:
        db.add(
            VocabSrsCard(
                user_id=user_id,
                vocab_id=item.id,
                state="new",
                ease_factor=2.5,
                interval_days=0,
                repetitions=0,
                lapses=0,
                due_at=now,
            )
        )
    if existing_saved is None:
        db.add(
            ReadingSavedVocab(
                user_id=user_id,
                book_id=book.id,
                vocab_id=item.id,
                surface_word=word.strip() or item.word,
                context_sentence=context_sentence,
                saved_at=now,
            )
        )
    elif context_sentence and not existing_saved.context_sentence:
        existing_saved.context_sentence = context_sentence

    db.commit()

    return {
        "vocab_id": item.id,
        "word": item.word,
        "already_saved": already_saved,
        "message": (
            f"「{item.word}」 is already in your Vocabulary SRS deck (encounter linked)."
            if already_saved
            else f"Saved 「{item.word}」 to your Vocabulary SRS deck!"
        ),
    }
