"""Unified Integrated Japanese Dictionary router across Vocab, Kanji & Grammar."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.data.grammar_seeder import seed_grammar_knowledge_base
from app.data.kanji_seed import seed_kanji_items
from app.data.vocab_seed import seed_vocab_items
from app.models.grammar import GrammarExample, GrammarPoint
from app.models.user import User
from app.models.vocab_kanji import KanjiItem, VocabItem, VocabSrsCard
from app.routers.auth import get_current_user
from app.services.audio import to_hiragana

router = APIRouter(prefix="/dictionary", tags=["dictionary"])

# Lightweight romaji-to-hiragana converter for English-keyboard dictionary search
_ROMAJI_TABLE: list[tuple[str, str]] = [
    ("sha", "しゃ"), ("shu", "しゅ"), ("sho", "しょ"),
    ("chi", "ち"), ("tsu", "つ"), ("shi", "し"), ("cha", "ちゃ"), ("chu", "ちゅ"), ("cho", "ちょ"),
    ("kya", "きゃ"), ("kyu", "きゅ"), ("kyo", "きょ"),
    ("nya", "にゃ"), ("nyu", "にゅ"), ("nyo", "にょ"),
    ("hya", "ひゃ"), ("hyu", "ひゅ"), ("hyo", "ひょ"),
    ("mya", "みゃ"), ("myu", "みゅ"), ("myo", "みょ"),
    ("rya", "りゃ"), ("ryu", "りゅ"), ("ryo", "りょ"),
    ("gya", "ぎゃ"), ("gyu", "ぎゅ"), ("gyo", "ぎょ"),
    ("bya", "びゃ"), ("byu", "びゅ"), ("byo", "びょ"),
    ("pya", "ぴゃ"), ("pyu", "ぴゅ"), ("pyo", "ぴょ"),
    ("ja", "じゃ"), ("ju", "じゅ"), ("jo", "じょ"),
    ("ka", "か"), ("ki", "き"), ("ku", "く"), ("ke", "け"), ("ko", "こ"),
    ("sa", "さ"), ("su", "す"), ("se", "せ"), ("so", "そ"),
    ("ta", "た"), ("te", "て"), ("to", "と"),
    ("na", "な"), ("ni", "に"), ("nu", "ぬ"), ("ne", "ね"), ("no", "の"),
    ("ha", "は"), ("hi", "ひ"), ("fu", "ふ"), ("he", "へ"), ("ho", "ほ"),
    ("ma", "ま"), ("mi", "み"), ("mu", "む"), ("me", "め"), ("mo", "も"),
    ("ya", "や"), ("yu", "ゆ"), ("yo", "よ"),
    ("ra", "ら"), ("ri", "り"), ("ru", "る"), ("re", "れ"), ("ro", "ろ"),
    ("wa", "わ"), ("wo", "を"),
    ("ga", "が"), ("gi", "ぎ"), ("gu", "ぐ"), ("ge", "げ"), ("go", "ご"),
    ("za", "ざ"), ("ji", "じ"), ("zu", "ず"), ("ze", "ぜ"), ("zo", "ぞ"),
    ("da", "だ"), ("de", "で"), ("do", "ど"),
    ("ba", "ば"), ("bi", "び"), ("bu", "ぶ"), ("be", "べ"), ("bo", "ぼ"),
    ("pa", "ぱ"), ("pi", "ぴ"), ("pu", "ぷ"), ("pe", "ぺ"), ("po", "ぽ"),
    ("a", "あ"), ("i", "い"), ("u", "う"), ("e", "え"), ("o", "お"),
]


def romaji_to_hiragana_query(text: str) -> str:
    """Convert pure ASCII romaji query into hiragana for seamless Japanese lookup."""
    s = text.strip().lower()
    if not s or not all("a" <= ch <= "z" or ch in ("'", "-") for ch in s):
        return ""
    out: list[str] = []
    i = 0
    n = len(s)
    while i < n:
        if s[i] == "'":
            i += 1
            continue
        if i + 1 < n and s[i] == s[i + 1] and s[i] not in "aeioun":
            out.append("っ")
            i += 1
            continue
        if s[i] == "n":
            if i + 1 == n:
                out.append("ん")
                i += 1
                continue
            if s[i + 1] == "n":
                out.append("ん")
                i += 2
                continue
            if s[i + 1] not in "aeiouy":
                out.append("ん")
                i += 1
                continue
        matched = False
        for rom, kana in _ROMAJI_TABLE:
            if s.startswith(rom, i):
                out.append(kana)
                i += len(rom)
                matched = True
                break
        if not matched:
            return ""
    return "".join(out)


class DictionaryExampleOut(BaseModel):
    japanese: str
    reading: str
    english: str


class DictionaryVocabOut(BaseModel):
    id: int
    word: str
    reading: str
    meaning: str
    part_of_speech: str
    category: str
    jlpt_level: int
    in_srs: bool = False
    examples: list[DictionaryExampleOut] = Field(default_factory=list)


class DictionaryKanjiOut(BaseModel):
    id: int
    character: str
    meaning: str
    on_readings: str
    kun_readings: str
    stroke_count: int
    jlpt_level: int
    mnemonic: str | None = None


class DictionaryGrammarOut(BaseModel):
    slug: str
    pattern: str
    meaning: str
    category: str
    jlpt_level: int
    explanation: str


class DictionarySearchResponse(BaseModel):
    query: str
    hiragana_query: str | None = None
    vocab: list[DictionaryVocabOut]
    kanji: list[DictionaryKanjiOut]
    grammar: list[DictionaryGrammarOut]


class DictionarySaveVocabRequest(BaseModel):
    vocab_id: int


class DictionarySaveVocabResponse(BaseModel):
    vocab_id: int
    word: str
    reading: str
    meaning: str
    saved_to_srs: bool
    already_existed: bool


@router.get("/search", response_model=DictionarySearchResponse)
def dictionary_search(
    q: str = Query(default="", max_length=100),
    jlpt_level: int | None = Query(default=None, ge=1, le=5),
    limit: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DictionarySearchResponse:
    """Search Vocabulary, Kanji & Grammar by Japanese, Kana, Kanji, Romaji, or English."""
    if (db.scalar(select(func.count(VocabItem.id))) or 0) == 0:
        seed_vocab_items(db)
    if (db.scalar(select(func.count(KanjiItem.id))) or 0) == 0:
        seed_kanji_items(db)
    seed_grammar_knowledge_base(db)

    query = q.strip()
    hira_q = romaji_to_hiragana_query(query) or (to_hiragana(query) if query else "")
    saved_vocab_ids = set(
        db.scalars(
            select(VocabSrsCard.vocab_id).where(VocabSrsCard.user_id == current_user.id)
        ).all()
    )

    # 1. Vocabulary search
    v_stmt = select(VocabItem)
    if jlpt_level is not None:
        v_stmt = v_stmt.where(VocabItem.jlpt_level == jlpt_level)
    if query:
        like_q = f"%{query}%"
        v_filters = [
            VocabItem.word.ilike(like_q),
            VocabItem.reading.ilike(like_q),
            VocabItem.meaning.ilike(like_q),
        ]
        if hira_q and hira_q != query:
            v_filters.append(VocabItem.reading.ilike(f"%{hira_q}%"))
            v_filters.append(VocabItem.word.ilike(f"%{hira_q}%"))
        v_stmt = v_stmt.where(or_(*v_filters))
    v_rows = db.scalars(
        v_stmt.order_by(VocabItem.jlpt_level.desc(), VocabItem.frequency_rank.asc()).limit(limit)
    ).all()

    # Attach matching example sentences for top vocab results
    vocab_out: list[DictionaryVocabOut] = []
    for idx, v in enumerate(v_rows):
        ex_list: list[DictionaryExampleOut] = []
        if idx < 8:
            ex_rows = db.scalars(
                select(GrammarExample)
                .where(
                    or_(
                        GrammarExample.japanese.contains(v.word),
                        GrammarExample.reading.contains(v.reading),
                    )
                )
                .limit(2)
            ).all()
            ex_list = [
                DictionaryExampleOut(japanese=e.japanese, reading=e.reading, english=e.english)
                for e in ex_rows
            ]
        vocab_out.append(
            DictionaryVocabOut(
                id=v.id,
                word=v.word,
                reading=v.reading,
                meaning=v.meaning,
                part_of_speech=v.part_of_speech,
                category=v.category,
                jlpt_level=v.jlpt_level,
                in_srs=v.id in saved_vocab_ids,
                examples=ex_list,
            )
        )

    # 2. Kanji search (also matches individual kanji characters inside a searched word!)
    k_stmt = select(KanjiItem).where(KanjiItem.item_type == "kanji")
    if jlpt_level is not None:
        k_stmt = k_stmt.where(KanjiItem.jlpt_level == jlpt_level)
    if query:
        kanji_chars = [ch for ch in query if 0x4E00 <= ord(ch) <= 0x9FFF]
        like_q = f"%{query}%"
        k_filters = [
            KanjiItem.character.ilike(like_q),
            KanjiItem.meaning.ilike(like_q),
            KanjiItem.onyomi.ilike(like_q),
            KanjiItem.kunyomi.ilike(like_q),
        ]
        if kanji_chars:
            k_filters.append(KanjiItem.character.in_(kanji_chars))
        if hira_q and hira_q != query:
            k_filters.append(KanjiItem.kunyomi.ilike(f"%{hira_q}%"))
            k_filters.append(KanjiItem.onyomi.ilike(f"%{hira_q}%"))
        k_stmt = k_stmt.where(or_(*k_filters))
    k_rows = db.scalars(
        k_stmt.order_by(KanjiItem.jlpt_level.desc(), KanjiItem.sort_order.asc()).limit(12)
    ).all()

    # 3. Grammar search
    g_stmt = select(GrammarPoint)
    if jlpt_level is not None:
        g_stmt = g_stmt.where(GrammarPoint.jlpt_level == jlpt_level)
    if query:
        like_q = f"%{query}%"
        g_filters = [
            GrammarPoint.pattern.ilike(like_q),
            GrammarPoint.meaning.ilike(like_q),
            GrammarPoint.explanation.ilike(like_q),
        ]
        if hira_q and hira_q != query:
            g_filters.append(GrammarPoint.pattern.ilike(f"%{hira_q}%"))
        g_stmt = g_stmt.where(or_(*g_filters))
    g_rows = db.scalars(
        g_stmt.order_by(GrammarPoint.jlpt_level.desc(), GrammarPoint.id.asc()).limit(8)
    ).all()

    return DictionarySearchResponse(
        query=query,
        hiragana_query=hira_q if hira_q and hira_q != query else None,
        vocab=vocab_out,
        kanji=[
            DictionaryKanjiOut(
                id=k.id,
                character=k.character,
                meaning=k.meaning,
                on_readings=k.onyomi,
                kun_readings=k.kunyomi,
                stroke_count=k.stroke_count,
                jlpt_level=k.jlpt_level,
                mnemonic=k.mnemonic,
            )
            for k in k_rows
        ],
        grammar=[
            DictionaryGrammarOut(
                slug=g.slug,
                pattern=g.pattern,
                meaning=g.meaning,
                category=g.category,
                jlpt_level=g.jlpt_level,
                explanation=g.explanation[:220],
            )
            for g in g_rows
        ],
    )


@router.post("/save-vocab", response_model=DictionarySaveVocabResponse)
def dictionary_save_vocab(
    payload: DictionarySaveVocabRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DictionarySaveVocabResponse:
    """Save a dictionary vocabulary word into the learner's SRS deck without duplicating records."""
    item = db.get(VocabItem, payload.vocab_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Vocabulary entry not found"
        )

    existing = db.scalar(
        select(VocabSrsCard).where(
            VocabSrsCard.user_id == current_user.id,
            VocabSrsCard.vocab_id == item.id,
        )
    )
    if existing is not None:
        return DictionarySaveVocabResponse(
            vocab_id=item.id,
            word=item.word,
            reading=item.reading,
            meaning=item.meaning,
            saved_to_srs=True,
            already_existed=True,
        )

    db.add(
        VocabSrsCard(
            user_id=current_user.id,
            vocab_id=item.id,
            state="new",
            ease_factor=2.5,
            interval_days=0,
            repetitions=0,
            lapses=0,
            due_at=datetime.now(timezone.utc),
        )
    )
    db.commit()
    return DictionarySaveVocabResponse(
        vocab_id=item.id,
        word=item.word,
        reading=item.reading,
        meaning=item.meaning,
        saved_to_srs=True,
        already_existed=False,
    )
