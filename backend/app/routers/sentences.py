"""Dynamic Sentence & Kana-Unlocked Vocabulary endpoint."""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.data.kana_seed import seed_kana_characters
from app.data.vocab_seed import seed_vocab_items
from app.models.kana import KanaCharacter, KanaSrsCard
from app.models.user import User
from app.models.vocab_kanji import VocabItem, VocabSrsCard
from app.routers.auth import get_current_user
from app.services.engagement import record_meaningful_activity
from app.services.srs_mistakes import record_mistake_outcome

router = APIRouter(prefix="/sentences", tags=["sentences"])


class UnlockedWord(BaseModel):
    """A popular kana word unlocked by the user's learned kana."""

    word: str
    reading: str
    meaning: str


class SentenceToken(BaseModel):
    """A single word or particle inside a sentence."""

    text: str
    reading: str
    meaning: str
    pos: str
    is_particle: bool = False
    particle_note: str = ""


class SentenceExample(BaseModel):
    """A beginner Japanese sentence with English translation and token breakdown."""

    id: int
    japanese: str
    english: str
    tokens: list[SentenceToken]


class SentencePageResponse(BaseModel):
    """Payload for the dynamic Sentence & Kana-Unlocked Vocab page."""

    learned_kana_count: int
    kana_milestone_target: int
    learned_vocab_count: int
    unlocked_words: list[UnlockedWord]
    sentences: list[SentenceExample]


BEGINNER_SENTENCES: list[SentenceExample] = [
    SentenceExample(
        id=1,
        japanese="先生はやさしいです。",
        english="The teacher is nice.",
        tokens=[
            SentenceToken(text="先生", reading="せんせい", meaning="teacher", pos="noun"),
            SentenceToken(
                text="は",
                reading="wa",
                meaning="topic marker",
                pos="particle",
                is_particle=True,
                particle_note="Marks 'teacher' as the topic we are talking about (pronounced 'wa').",
            ),
            SentenceToken(text="やさしい", reading="やさしい", meaning="kind / nice", pos="i-adjective"),
            SentenceToken(text="です", reading="です", meaning="is / polite ending", pos="copula"),
        ],
    ),
    SentenceExample(
        id=2,
        japanese="私はりんごを食べます。",
        english="I eat an apple.",
        tokens=[
            SentenceToken(text="私", reading="わたし", meaning="I / me", pos="pronoun"),
            SentenceToken(
                text="は",
                reading="wa",
                meaning="topic marker",
                pos="particle",
                is_particle=True,
                particle_note="Marks 'I' as the topic of the sentence.",
            ),
            SentenceToken(text="りんご", reading="りんご", meaning="apple", pos="noun"),
            SentenceToken(
                text="を",
                reading="o",
                meaning="direct object marker",
                pos="particle",
                is_particle=True,
                particle_note="Marks 'apple' as the direct object receiving the action (eat).",
            ),
            SentenceToken(text="食べます", reading="たべます", meaning="eat (polite)", pos="verb"),
        ],
    ),
    SentenceExample(
        id=3,
        japanese="友達と学校へ行きます。",
        english="I go to school with my friend.",
        tokens=[
            SentenceToken(text="友達", reading="ともだち", meaning="friend", pos="noun"),
            SentenceToken(
                text="と",
                reading="to",
                meaning="with / together with",
                pos="particle",
                is_particle=True,
                particle_note="Means 'with' someone when doing an action together.",
            ),
            SentenceToken(text="学校", reading="がっこう", meaning="school", pos="noun"),
            SentenceToken(
                text="へ",
                reading="e",
                meaning="direction marker",
                pos="particle",
                is_particle=True,
                particle_note="Points toward the destination 'school' (pronounced 'e').",
            ),
            SentenceToken(text="行きます", reading="いきます", meaning="go (polite)", pos="verb"),
        ],
    ),
    SentenceExample(
        id=4,
        japanese="図書館で本を読みます。",
        english="I read a book at the library.",
        tokens=[
            SentenceToken(text="図書館", reading="としょかん", meaning="library", pos="noun"),
            SentenceToken(
                text="で",
                reading="de",
                meaning="location of action",
                pos="particle",
                is_particle=True,
                particle_note="Marks the place where an action ('reading') happens.",
            ),
            SentenceToken(text="本", reading="ほん", meaning="book", pos="noun"),
            SentenceToken(
                text="を",
                reading="o",
                meaning="direct object marker",
                pos="particle",
                is_particle=True,
                particle_note="Marks 'book' as the object being read.",
            ),
            SentenceToken(text="読みます", reading="よみます", meaning="read (polite)", pos="verb"),
        ],
    ),
    SentenceExample(
        id=5,
        japanese="猫が机の下にいます。",
        english="A cat is under the desk.",
        tokens=[
            SentenceToken(text="猫", reading="ねこ", meaning="cat", pos="noun"),
            SentenceToken(
                text="が",
                reading="ga",
                meaning="subject marker",
                pos="particle",
                is_particle=True,
                particle_note="Identifies 'cat' as the subject that exists here.",
            ),
            SentenceToken(text="机", reading="つくえ", meaning="desk", pos="noun"),
            SentenceToken(
                text="の",
                reading="no",
                meaning="possessive / linking",
                pos="particle",
                is_particle=True,
                particle_note="Connects two nouns: 'the desk's under' = under the desk.",
            ),
            SentenceToken(text="下", reading="した", meaning="under / below", pos="noun"),
            SentenceToken(
                text="に",
                reading="ni",
                meaning="location of existence",
                pos="particle",
                is_particle=True,
                particle_note="Marks where something or someone exists ('is at/under').",
            ),
            SentenceToken(text="います", reading="います", meaning="exists (living)", pos="verb"),
        ],
    ),
    SentenceExample(
        id=6,
        japanese="コーヒーも好きです。",
        english="I like coffee too.",
        tokens=[
            SentenceToken(text="コーヒー", reading="こーひー", meaning="coffee", pos="noun"),
            SentenceToken(
                text="も",
                reading="mo",
                meaning="also / too",
                pos="particle",
                is_particle=True,
                particle_note="Replaces は/が to mean 'also' or 'too'.",
            ),
            SentenceToken(text="好き", reading="すき", meaning="like / favorite", pos="na-adjective"),
            SentenceToken(text="です", reading="です", meaning="is (polite)", pos="copula"),
        ],
    ),
    SentenceExample(
        id=7,
        japanese="これは私の本ですか。",
        english="Is this my book?",
        tokens=[
            SentenceToken(text="これ", reading="これ", meaning="this", pos="pronoun"),
            SentenceToken(
                text="は",
                reading="wa",
                meaning="topic marker",
                pos="particle",
                is_particle=True,
                particle_note="Marks 'this' as the topic.",
            ),
            SentenceToken(text="私", reading="わたし", meaning="I / me", pos="pronoun"),
            SentenceToken(
                text="の",
                reading="no",
                meaning="possessive",
                pos="particle",
                is_particle=True,
                particle_note="Shows possession: 'my' book.",
            ),
            SentenceToken(text="本", reading="ほん", meaning="book", pos="noun"),
            SentenceToken(text="です", reading="です", meaning="is", pos="copula"),
            SentenceToken(
                text="か",
                reading="ka",
                meaning="question marker",
                pos="particle",
                is_particle=True,
                particle_note="Turns a polite statement into a yes/no question.",
            ),
        ],
    ),
    SentenceExample(
        id=8,
        japanese="毎日日本語を勉強します。",
        english="I study Japanese every day.",
        tokens=[
            SentenceToken(text="毎日", reading="まいにち", meaning="every day", pos="time"),
            SentenceToken(text="日本語", reading="にほんご", meaning="Japanese language", pos="noun"),
            SentenceToken(
                text="を",
                reading="o",
                meaning="direct object marker",
                pos="particle",
                is_particle=True,
                particle_note="Marks 'Japanese' as the thing being studied.",
            ),
            SentenceToken(text="勉強します", reading="べんきょうします", meaning="study (polite)", pos="verb"),
        ],
    ),
]


@router.get("/overview", response_model=SentencePageResponse)
def get_sentences_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SentencePageResponse:
    """Return kana-unlocked vocab flashcards and beginner sentences with particle notes."""
    if not db.scalars(select(KanaCharacter.id)).first():
        seed_kana_characters(db)
    if not db.scalars(select(VocabItem.id)).first():
        seed_vocab_items(db)

    learned_kana_ids = set(
        db.scalars(
            select(KanaSrsCard.kana_id).where(
                KanaSrsCard.user_id == current_user.id,
                KanaSrsCard.repetitions > 0,
            )
        ).all()
    )
    learned_kana_chars = set(
        db.scalars(
            select(KanaCharacter.character).where(KanaCharacter.id.in_(learned_kana_ids))
        ).all()
    )

    learned_vocab_count = len(
        db.scalars(
            select(VocabSrsCard.id).where(
                VocabSrsCard.user_id == current_user.id,
                VocabSrsCard.repetitions > 0,
            )
        ).all()
    )

    # Match pure-kana or kana-readable beginner words whose characters are all learned
    kana_vocab_candidates = db.scalars(
        select(VocabItem)
        .where(VocabItem.jlpt_level == 5)
        .order_by(VocabItem.frequency_rank)
        .limit(400)
    ).all()

    unlocked_words: list[UnlockedWord] = []
    if learned_kana_chars:
        for item in kana_vocab_candidates:
            # Check if the word's reading (ignoring small kana / long vowel mark) is covered
            chars = [ch for ch in item.reading if ch not in ("ー", "っ", "ゃ", "ゅ", "ょ", "ャ", "ュ", "ョ")]
            if chars and all(ch in learned_kana_chars for ch in chars):
                unlocked_words.append(
                    UnlockedWord(
                        word=item.word,
                        reading=item.reading,
                        meaning=item.meaning,
                    )
                )
            if len(unlocked_words) >= 24:
                break

    return SentencePageResponse(
        learned_kana_count=len(learned_kana_chars),
        kana_milestone_target=20,
        learned_vocab_count=learned_vocab_count,
        unlocked_words=unlocked_words,
        sentences=BEGINNER_SENTENCES,
    )


@router.post("/{sentence_id}/practice")
def complete_sentence_practice(
    sentence_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Record meaningful sentence practice activity and award sentence XP."""
    if not any(s.id == sentence_id for s in BEGINNER_SENTENCES):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Sentence not found"
        )
    result = record_meaningful_activity(
        db,
        current_user.id,
        source_type="sentence",
        source_id=str(sentence_id),
        xp_amount=10,
        is_lesson=True,
    )
    db.commit()
    return result


class SentenceCheckRequest(BaseModel):
    user_answer: str
    is_correct: bool


@router.post("/{sentence_id}/check")
def check_sentence_exercise(
    sentence_id: int,
    payload: SentenceCheckRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Grade an interactive sentence comprehension/particle exercise and capture mistakes."""
    target = next((s for s in BEGINNER_SENTENCES if s.id == sentence_id), None)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Sentence not found"
        )
    particles = ", ".join(t.text for t in target.tokens if t.is_particle)
    reading = " ".join(t.reading for t in target.tokens)
    record_mistake_outcome(
        db,
        current_user.id,
        item_type="sentence",
        item_key=f"sentence:{target.id}",
        source_item_id=str(target.id),
        is_correct=payload.is_correct,
        prompt=f"Translate or explain: {target.japanese}",
        japanese=target.japanese,
        reading=reading,
        expected_answer=target.english,
        user_answer=payload.user_answer,
        explanation=f"{target.japanese} = {target.english}" + (f" (Particles: {particles})" if particles else ""),
        jlpt_level=5,
        category="sentence",
    )
    xp_res = record_meaningful_activity(
        db,
        current_user.id,
        source_type="sentence",
        source_id=str(sentence_id),
        xp_amount=10 if payload.is_correct else 3,
        is_review=True,
    )
    db.commit()
    return {
        "sentence_id": sentence_id,
        "is_correct": payload.is_correct,
        "expected_answer": target.english,
        "xp_gained": xp_res["xp_gained"],
    }
