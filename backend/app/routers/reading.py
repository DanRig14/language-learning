"""Japanese Reading Library, Book Reader, Word Lookup, Vocabulary SRS Save, Bookmarks, Quizzes & Stats routes."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.data.reading_importer import (
    ALLOWED_DIFFICULTIES,
    ALLOWED_GENRES,
    DIFFICULTY_TO_JLPT,
    parse_html_content,
    parse_plain_text,
    seed_reading_books,
)
from app.data.kanji_seed import seed_kanji_items
from app.data.vocab_seed import seed_vocab_items
from app.models.engagement import DailyActivityLog
from app.models.kana import KanaSrsCard
from app.models.reading import (
    ReadingBook,
    ReadingBookmark,
    ReadingProgress,
    ReadingQuizAttempt,
    ReadingSavedVocab,
    UserReadingPreference,
)
from app.models.user import User
from app.models.vocab_kanji import KanjiItem, VocabItem, VocabSrsCard
from app.routers.auth import get_current_user
from app.schemas.reading import (
    ClickableTokenOut,
    CreateBookmarkRequest,
    ImportBookRequest,
    ReaderChapterOut,
    ReaderPageOut,
    ReaderParagraphOut,
    ReaderSentenceOut,
    ReadingBookDetailOut,
    ReadingBookSummaryOut,
    ReadingBookmarkOut,
    ReadingLibraryResponse,
    ReadingPreferencesOut,
    ReadingPreferencesUpdate,
    ReadingProgressOut,
    ReadingProgressTimelineItem,
    ReadingQuizAttemptOut,
    ReadingQuizQuestionOut,
    ReadingStatsResponse,
    RubySegmentOut,
    SaveReadingVocabRequest,
    SaveReadingVocabResponse,
    SubmitReadingQuizRequest,
    SubmitReadingQuizResponse,
    UpdateReadingProgressRequest,
    WordLookupResponse,
)
from app.services.concept_mastery import record_concept_evidence
from app.services.engagement import get_or_create_profile, record_meaningful_activity
from app.services.srs_mistakes import record_mistake_outcome
from app.services.reading_lookup import (
    build_vocab_index,
    lookup_word_details,
    save_reading_vocab_to_srs,
    tokenize_paragraph,
)

router = APIRouter(prefix="/reading", tags=["reading"])

READING_QUIZ_PASS_SCORE = 75


def _ensure_vocab_for_lookup(db: Session) -> None:
    if (db.scalar(select(func.count(VocabItem.id))) or 0) < 100:
        seed_vocab_items(db)
    if (db.scalar(select(func.count(KanjiItem.id))) or 0) < 50:
        seed_kanji_items(db)


def _get_or_create_prefs(db: Session, user_id: Any) -> UserReadingPreference:
    pref = db.get(UserReadingPreference, user_id)
    if pref is None:
        pref = UserReadingPreference(
            user_id=user_id,
            furigana_enabled=True,
            translation_mode="below",
            reader_mode="paginated",
            font_size="md",
            show_romaji_in_lookup=False,
        )
        db.add(pref)
        db.flush()
    return pref


def _count_book_pages(book: ReadingBook) -> int:
    total = sum(len(ch.get("pages", [])) for ch in (book.chapters or []))
    return max(1, total)


def _estimate_user_target_jlpt(db: Session, user_id: Any) -> int:
    """Estimate appropriate JLPT reading level (6=Beginner, 5..1=N5..N1) from user SRS progress."""
    kana_learned = int(
        db.scalar(
            select(func.count(KanaSrsCard.id)).where(
                KanaSrsCard.user_id == user_id, KanaSrsCard.repetitions > 0
            )
        )
        or 0
    )
    vocab_levels = list(
        db.scalars(
            select(VocabItem.jlpt_level)
            .join(VocabSrsCard, VocabSrsCard.vocab_id == VocabItem.id)
            .where(VocabSrsCard.user_id == user_id, VocabSrsCard.repetitions > 0)
        ).all()
    )
    if len(vocab_levels) < 15:
        return 6 if kana_learned < 46 else 5
    counts: dict[int, int] = {}
    for lvl in vocab_levels:
        counts[lvl] = counts.get(lvl, 0) + 1
    if counts.get(2, 0) >= 25 or counts.get(1, 0) >= 10:
        return 2
    if counts.get(3, 0) >= 25:
        return 3
    if counts.get(4, 0) >= 25:
        return 4
    return 5


def _book_to_summary(
    book: ReadingBook,
    progress: ReadingProgress | None = None,
    recommendation_reason: str | None = None,
) -> ReadingBookSummaryOut:
    prog_out = None
    if progress is not None:
        prog_out = ReadingProgressOut(
            current_chapter=progress.current_chapter,
            current_page=progress.current_page,
            pages_completed=progress.pages_completed,
            total_pages=progress.total_pages,
            percent_completed=progress.percent_completed,
            total_reading_seconds=progress.total_reading_seconds,
            completed=progress.completed,
            completed_at=progress.completed_at,
            last_read_at=progress.last_read_at,
        )

    return ReadingBookSummaryOut(
        id=book.id,
        slug=book.slug,
        title=book.title,
        english_title=book.english_title,
        romaji_title=book.romaji_title,
        author=book.author,
        difficulty=book.difficulty,
        jlpt_level=book.jlpt_level,
        genre=book.genre,
        genres=book.genres or [book.genre],
        description=book.description,
        estimated_minutes=book.estimated_minutes,
        word_count=book.word_count,
        cover_theme=book.cover_theme,
        cover_image_url=book.cover_image_url,
        source_name=book.source_name,
        source_url=book.source_url,
        license=book.license,
        copyright_notice=book.copyright_notice,
        is_featured=book.is_featured,
        is_external_only=book.is_external_only,
        external_url=book.external_url,
        has_audio=book.has_audio,
        has_furigana=book.has_furigana,
        has_translation=book.has_translation,
        quiz_count=len(book.quiz or []),
        total_pages=_count_book_pages(book),
        progress=prog_out,
        recommendation_reason=recommendation_reason,
    )


@router.get("/books", response_model=ReadingLibraryResponse)
def list_reading_books(
    difficulties: str | None = Query(default=None),
    genres: str | None = Query(default=None),
    q: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReadingLibraryResponse:
    """Return organized Reading bookshelf sections with multi-select difficulty & genre filtering."""
    books = seed_reading_books(db)
    progress_rows = {
        p.book_id: p
        for p in db.scalars(
            select(ReadingProgress).where(ReadingProgress.user_id == current_user.id)
        ).all()
    }

    diff_filter = (
        {d.strip().lower() for d in difficulties.split(",") if d.strip()}
        if difficulties
        else set()
    )
    genre_filter = (
        {g.strip().lower() for g in genres.split(",") if g.strip()}
        if genres
        else set()
    )
    query_text = q.strip().lower() if q else ""

    def matches_filters(book: ReadingBook) -> bool:
        if diff_filter and "all" not in diff_filter:
            if book.difficulty.lower() not in diff_filter:
                return False
        if genre_filter and "all" not in genre_filter:
            book_genres = {g.lower() for g in (book.genres or [book.genre])}
            if not (book_genres & genre_filter):
                return False
        if query_text:
            haystack = " ".join(
                [
                    book.title,
                    book.english_title,
                    book.romaji_title,
                    book.author,
                    book.description,
                ]
            ).lower()
            if query_text not in haystack:
                return False
        return True

    filtered_books = [b for b in books if matches_filters(b)]
    target_jlpt = _estimate_user_target_jlpt(db, current_user.id)

    # Fetch user's known vocabulary words for content-based recommendations
    known_vocab_words = set(
        db.scalars(
            select(VocabItem.word)
            .join(VocabSrsCard, VocabSrsCard.vocab_id == VocabItem.id)
            .where(VocabSrsCard.user_id == current_user.id, VocabSrsCard.repetitions > 0)
        ).all()
    )

    featured = [
        _book_to_summary(b, progress_rows.get(b.id))
        for b in filtered_books
        if b.is_featured
    ][:8]

    continue_reading_pairs = [
        (b, progress_rows[b.id])
        for b in filtered_books
        if b.id in progress_rows and not progress_rows[b.id].completed
    ]
    continue_reading_pairs.sort(key=lambda pair: pair[1].last_read_at, reverse=True)
    continue_reading = [_book_to_summary(b, pr) for b, pr in continue_reading_pairs]

    completed = [
        _book_to_summary(b, progress_rows[b.id])
        for b in filtered_books
        if b.id in progress_rows and progress_rows[b.id].completed
    ]

    recently_added = [
        _book_to_summary(b, progress_rows.get(b.id))
        for b in sorted(filtered_books, key=lambda x: (x.imported_at, x.id), reverse=True)[:8]
    ]

    # Personalized recommendations based on user's JLPT level & learned vocabulary overlap
    rec_scored: list[tuple[int, ReadingBook, str]] = []
    for b in filtered_books:
        if b.id in progress_rows and progress_rows[b.id].completed:
            continue
        b_lvl = b.jlpt_level or 5
        overlap = len(set(b.vocab_keywords or []) & known_vocab_words)
        score = 0
        reason = ""
        if b_lvl == target_jlpt or (target_jlpt == 6 and b_lvl in (6, 5)):
            score += 40
            reason = f"Matches your current {'Beginner' if target_jlpt == 6 else f'JLPT N{target_jlpt}'} level"
        elif b_lvl == max(1, target_jlpt - 1):
            score += 22
            reason = f"Slightly challenging stretch (JLPT N{b_lvl})"
        elif b_lvl > target_jlpt:
            score += 12
            reason = "Comfortable confidence-building review"
        else:
            score += 5
            reason = f"Challenging advanced reading (JLPT N{b_lvl} — above your current level)"

        if overlap >= 2:
            score += overlap * 5
            reason += f" · Reinforces {overlap} words you've studied"
        elif b.has_furigana and b.has_audio:
            score += 8
            if target_jlpt >= 5:
                reason += " · With furigana & audio"
        rec_scored.append((score, b, reason))

    rec_scored.sort(key=lambda t: (-t[0], t[1].id))
    recommended = [
        _book_to_summary(b, progress_rows.get(b.id), recommendation_reason=reason)
        for _, b, reason in rec_scored[:6]
    ]

    all_summaries = [_book_to_summary(b, progress_rows.get(b.id)) for b in filtered_books]

    return ReadingLibraryResponse(
        featured=featured,
        continue_reading=continue_reading,
        recently_added=recently_added,
        recommended=recommended,
        completed=completed,
        all_books=all_summaries,
        user_target_jlpt=target_jlpt,
    )


@router.get("/books/{slug}", response_model=ReadingBookDetailOut)
def get_reading_book(
    slug: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReadingBookDetailOut:
    """Fetch full book text, ruby furigana, clickable tokenized words, progress, bookmarks & preferences."""
    seed_reading_books(db)
    _ensure_vocab_for_lookup(db)

    book = db.scalar(select(ReadingBook).where(ReadingBook.slug == slug))
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found")

    progress = db.scalar(
        select(ReadingProgress).where(
            ReadingProgress.user_id == current_user.id,
            ReadingProgress.book_id == book.id,
        )
    )
    bookmarks = list(
        db.scalars(
            select(ReadingBookmark)
            .where(
                ReadingBookmark.user_id == current_user.id,
                ReadingBookmark.book_id == book.id,
            )
            .order_by(ReadingBookmark.chapter_index, ReadingBookmark.page_index, ReadingBookmark.created_at)
        ).all()
    )
    attempts = list(
        db.scalars(
            select(ReadingQuizAttempt)
            .where(
                ReadingQuizAttempt.user_id == current_user.id,
                ReadingQuizAttempt.book_id == book.id,
            )
            .order_by(desc(ReadingQuizAttempt.attempted_at))
        ).all()
    )
    pref = _get_or_create_prefs(db, current_user.id)
    db.commit()

    by_word, by_reading = build_vocab_index(db)
    saved_vocab_ids = set(
        db.scalars(
            select(VocabSrsCard.vocab_id).where(VocabSrsCard.user_id == current_user.id)
        ).all()
    ) | set(
        db.scalars(
            select(ReadingSavedVocab.vocab_id).where(ReadingSavedVocab.user_id == current_user.id)
        ).all()
    )

    chapters_out: list[ReaderChapterOut] = []
    for ch in book.chapters or []:
        pages_out: list[ReaderPageOut] = []
        for pg in ch.get("pages", []):
            paras_out: list[ReaderParagraphOut] = []
            for p in pg.get("paragraphs", []):
                jp = p.get("japanese", "")
                segs = p.get("reading_segments") or [{"surface": jp, "reading": None}]
                toks = tokenize_paragraph(jp, segs, by_word, by_reading, saved_vocab_ids)
                paras_out.append(
                    ReaderParagraphOut(
                        japanese=jp,
                        reading_segments=[RubySegmentOut(**s) for s in segs],
                        tokens=[ClickableTokenOut(**t) for t in toks],
                        english=p.get("english"),
                        romanization=p.get("romanization"),
                        audio_url=p.get("audio_url"),
                        sentences=[ReaderSentenceOut(**sn) for sn in (p.get("sentences") or [])],
                    )
                )
            pages_out.append(
                ReaderPageOut(page_index=pg.get("page_index", len(pages_out)), paragraphs=paras_out)
            )
        chapters_out.append(
            ReaderChapterOut(
                chapter_index=ch.get("chapter_index", len(chapters_out)),
                title=ch.get("title", "Chapter"),
                vocab_notes=ch.get("vocab_notes", []),
                grammar_notes=ch.get("grammar_notes", []),
                pages=pages_out,
            )
        )

    return ReadingBookDetailOut(
        book=_book_to_summary(book, progress),
        audio_url=book.audio_url,
        chapters=chapters_out,
        quiz=[ReadingQuizQuestionOut(**q) for q in (book.quiz or [])],
        bookmarks=[
            ReadingBookmarkOut(
                id=str(bm.id),
                chapter_index=bm.chapter_index,
                page_index=bm.page_index,
                paragraph_index=bm.paragraph_index,
                note=bm.note,
                excerpt=bm.excerpt,
                created_at=bm.created_at,
            )
            for bm in bookmarks
        ],
        quiz_attempts=[
            ReadingQuizAttemptOut(
                id=str(a.id),
                score=a.score,
                passed=a.passed,
                attempted_at=a.attempted_at,
            )
            for a in attempts
        ],
        preferences=ReadingPreferencesOut(
            furigana_enabled=pref.furigana_enabled,
            translation_mode=pref.translation_mode,  # type: ignore[arg-type]
            reader_mode=pref.reader_mode,  # type: ignore[arg-type]
            font_size=pref.font_size,  # type: ignore[arg-type]
            show_romaji_in_lookup=pref.show_romaji_in_lookup,
        ),
    )


@router.get("/lookup", response_model=WordLookupResponse)
def lookup_word(
    word: str = Query(min_length=1, max_length=64),
    dictionary_form: str | None = Query(default=None),
    sentence: str = Query(default=""),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WordLookupResponse:
    """Look up any tapped Japanese word against existing JMdict/OpenJLPT VocabItem and KanjiItem tables."""
    _ensure_vocab_for_lookup(db)
    data = lookup_word_details(
        db,
        current_user.id,
        word=word,
        dictionary_form=dictionary_form,
        sentence=sentence,
    )
    return WordLookupResponse(**data)


@router.post("/vocab/save", response_model=SaveReadingVocabResponse)
def save_vocab_from_reading(
    payload: SaveReadingVocabRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SaveReadingVocabResponse:
    """Save a reading encounter directly into the existing Vocabulary SRS deck (VocabSrsCard)."""
    book = db.get(ReadingBook, payload.book_id)
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found")

    res = save_reading_vocab_to_srs(
        db,
        current_user.id,
        book=book,
        vocab_id=payload.vocab_id,
        word=payload.word,
        reading=payload.reading,
        meaning=payload.meaning,
        part_of_speech=payload.part_of_speech,
        context_sentence=payload.context_sentence,
    )
    if not res["already_saved"]:
        record_meaningful_activity(
            db,
            current_user.id,
            source_type="reading",
            source_id=f"vocab:{res['vocab_id']}",
            xp_amount=5,
        )
        db.commit()
    return SaveReadingVocabResponse(**res)


@router.patch("/preferences", response_model=ReadingPreferencesOut)
def update_reading_preferences(
    payload: ReadingPreferencesUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReadingPreferencesOut:
    """Persist Furigana, Translation layout, Scroll/Paginated mode, Font size & Romaji preference."""
    pref = _get_or_create_prefs(db, current_user.id)
    if payload.furigana_enabled is not None:
        pref.furigana_enabled = payload.furigana_enabled
    if payload.translation_mode is not None:
        pref.translation_mode = payload.translation_mode
    if payload.reader_mode is not None:
        pref.reader_mode = payload.reader_mode
    if payload.font_size is not None:
        pref.font_size = payload.font_size
    if payload.show_romaji_in_lookup is not None:
        pref.show_romaji_in_lookup = payload.show_romaji_in_lookup
    db.commit()
    return ReadingPreferencesOut(
        furigana_enabled=pref.furigana_enabled,
        translation_mode=pref.translation_mode,  # type: ignore[arg-type]
        reader_mode=pref.reader_mode,  # type: ignore[arg-type]
        font_size=pref.font_size,  # type: ignore[arg-type]
        show_romaji_in_lookup=pref.show_romaji_in_lookup,
    )


@router.post("/books/{slug}/progress", response_model=ReadingProgressOut)
def update_book_progress(
    slug: str,
    payload: UpdateReadingProgressRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReadingProgressOut:
    """Persist reading position, time spent, pages read, and explicit completion."""
    book = db.scalar(select(ReadingBook).where(ReadingBook.slug == slug))
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found")

    total_pages = _count_book_pages(book)
    now = datetime.now(timezone.utc)
    prog = db.scalar(
        select(ReadingProgress).where(
            ReadingProgress.user_id == current_user.id,
            ReadingProgress.book_id == book.id,
        )
    )
    if prog is None:
        prog = ReadingProgress(
            user_id=current_user.id,
            book_id=book.id,
            total_pages=total_pages,
            current_chapter=0,
            current_page=0,
            pages_completed=0,
            percent_completed=0,
            total_reading_seconds=0,
            completed=False,
            last_read_at=now,
        )
        db.add(prog)

    prog.total_pages = total_pages
    prog.current_chapter = payload.current_chapter
    prog.current_page = min(payload.current_page, max(0, total_pages - 1))

    inferred_read = (
        payload.pages_completed
        if payload.pages_completed is not None
        else min(total_pages, prog.current_page + 1)
    )
    page_advanced = inferred_read > prog.pages_completed
    prog.pages_completed = min(total_pages, max(prog.pages_completed, inferred_read))
    prog.total_reading_seconds += payload.elapsed_seconds

    newly_completed = False
    if payload.mark_completed and not prog.completed:
        prog.completed = True
        prog.completed_at = now
        prog.pages_completed = total_pages
        prog.percent_completed = 100
        newly_completed = True
    elif prog.completed:
        prog.percent_completed = 100
    else:
        # Cap at 95% until explicitly marked complete so opening the last page alone doesn't mark complete
        raw_pct = round((prog.pages_completed / max(1, total_pages)) * 100)
        prog.percent_completed = min(95, max(prog.percent_completed, raw_pct))

    prog.last_read_at = now

    if newly_completed or page_advanced or payload.elapsed_seconds >= 15:
        record_meaningful_activity(
            db,
            current_user.id,
            source_type="reading",
            source_id=book.slug,
            xp_amount=25 if newly_completed else 5,
            is_lesson=newly_completed,
            now_utc=now,
        )

    db.commit()
    return ReadingProgressOut(
        current_chapter=prog.current_chapter,
        current_page=prog.current_page,
        pages_completed=prog.pages_completed,
        total_pages=prog.total_pages,
        percent_completed=prog.percent_completed,
        total_reading_seconds=prog.total_reading_seconds,
        completed=prog.completed,
        completed_at=prog.completed_at,
        last_read_at=prog.last_read_at,
    )


@router.post("/books/{slug}/bookmarks", response_model=ReadingBookmarkOut)
def create_bookmark(
    slug: str,
    payload: CreateBookmarkRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReadingBookmarkOut:
    """Create a bookmark at a specific chapter, page, and optional paragraph."""
    book = db.scalar(select(ReadingBook).where(ReadingBook.slug == slug))
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found")

    bm = ReadingBookmark(
        user_id=current_user.id,
        book_id=book.id,
        chapter_index=payload.chapter_index,
        page_index=payload.page_index,
        paragraph_index=payload.paragraph_index,
        note=payload.note.strip(),
        excerpt=payload.excerpt.strip()[:240],
    )
    db.add(bm)
    db.commit()
    db.refresh(bm)
    return ReadingBookmarkOut(
        id=str(bm.id),
        chapter_index=bm.chapter_index,
        page_index=bm.page_index,
        paragraph_index=bm.paragraph_index,
        note=bm.note,
        excerpt=bm.excerpt,
        created_at=bm.created_at,
    )


@router.delete("/books/{slug}/bookmarks/{bookmark_id}")
def delete_bookmark(
    slug: str,
    bookmark_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Delete a user's bookmark."""
    _ = slug
    try:
        bm_uuid = uuid.UUID(bookmark_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid bookmark id") from exc

    bm = db.get(ReadingBookmark, bm_uuid)
    if bm is None or bm.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bookmark not found")
    db.delete(bm)
    db.commit()
    return {"status": "deleted"}


@router.post("/books/{slug}/quiz", response_model=SubmitReadingQuizResponse)
def submit_reading_quiz(
    slug: str,
    payload: SubmitReadingQuizRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SubmitReadingQuizResponse:
    """Grade a book's reading comprehension quiz (75% passing threshold, retryable)."""
    book = db.scalar(select(ReadingBook).where(ReadingBook.slug == slug))
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found")

    questions = book.quiz or []
    if not questions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="This book does not have a quiz."
        )

    correct_count = 0
    results: list[dict[str, Any]] = []
    for idx, q in enumerate(questions):
        user_ans = (payload.answers.get(idx) or "").strip()
        expected = (q.get("correct_answer") or "").strip()
        is_right = user_ans.lower() == expected.lower() if user_ans else False
        if is_right:
            correct_count += 1
        else:
            record_mistake_outcome(
                db,
                current_user.id,
                item_type="sentence",
                item_key=f"reading:{book.slug}:q{idx}",
                source_item_id=f"{book.slug}:q{idx}",
                is_correct=False,
                prompt=q.get("question") or q.get("prompt") or f"Reading comprehension: {book.title}",
                japanese=book.title,
                reading="",
                expected_answer=expected,
                user_answer=user_ans,
                explanation=q.get("explanation", ""),
                jlpt_level=book.jlpt_level if isinstance(book.jlpt_level, int) else 5,
                category=f"reading-{book.slug}",
            )
        results.append(
            {
                "index": idx,
                "user_answer": user_ans,
                "correct_answer": expected,
                "is_correct": is_right,
                "explanation": q.get("explanation", ""),
            }
        )

    score = round((correct_count / len(questions)) * 100)
    passed = score >= READING_QUIZ_PASS_SCORE
    now = datetime.now(timezone.utc)

    db.add(
        ReadingQuizAttempt(
            user_id=current_user.id,
            book_id=book.id,
            score=score,
            passed=passed,
            answers={str(k): v for k, v in payload.answers.items()},
            attempted_at=now,
        )
    )
    xp_res = record_meaningful_activity(
        db,
        current_user.id,
        source_type="reading",
        source_id=f"quiz:{book.slug}",
        xp_amount=25 if passed else 5,
        is_lesson=passed,
        now_utc=now,
    )
    record_concept_evidence(
        db,
        current_user.id,
        concept_id=f"reading.{book.slug}",
        category="reading_comprehension",
        evidence_type="reading",
        question_type="reading_comprehension",
        is_correct=passed,
        used_hint=False,
        source_context="reading_quiz",
        prompt=f"Comprehension quiz: {book.title}",
        selected_answer=f"{correct_count}/{len(questions)}",
        expected_answer=f">={READING_QUIZ_PASS_SCORE}%",
        now_utc=now,
    )
    db.commit()

    return SubmitReadingQuizResponse(
        score=score,
        passed=passed,
        passing_score=READING_QUIZ_PASS_SCORE,
        correct_count=correct_count,
        total_questions=len(questions),
        xp_gained=xp_res["xp_gained"],
        results=results,
    )


@router.get("/intelligence")
def get_reading_intelligence(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """7-Level Progressive Japanese Reading Intelligence overview."""
    books = db.scalars(select(ReadingBook).order_by(ReadingBook.id.asc())).all()
    progress_by_book = {
        p.book_id: p
        for p in db.scalars(
            select(ReadingProgress).where(ReadingProgress.user_id == current_user.id)
        ).all()
    }
    quiz_attempts = db.scalars(
        select(ReadingQuizAttempt).where(ReadingQuizAttempt.user_id == current_user.id)
    ).all()
    saved_vocab_n = int(
        db.scalar(
            select(func.count(ReadingSavedVocab.id)).where(
                ReadingSavedVocab.user_id == current_user.id
            )
        )
        or 0
    )

    level_defs = [
        (1, "Level 1 — Basic Kana", "beginner", "Short kana-first passages and everyday words."),
        (2, "Level 2 — Basic Sentences", "n5", "Simple word order, core particles, and daily verbs."),
        (3, "Level 3 — Beginner Paragraphs", "n5", "Connected sentences and short dialogues."),
        (4, "Level 4 — Elementary Reading", "n4", "Everyday narratives with common conjugations."),
        (5, "Level 5 — Lower Intermediate", "n3", "Connected paragraphs with reasons and comparisons."),
        (6, "Level 6 — Intermediate", "n2", "Longer narratives and informational texts."),
        (7, "Level 7 — Advanced", "n1", "Natural literary and nuanced Japanese articles."),
    ]
    levels_out = []
    for lvl_no, label, diff_key, desc in level_defs:
        matching = [b for b in books if (b.difficulty or "").lower() == diff_key]
        if lvl_no == 2:
            matching = matching[: max(1, len(matching) // 2)]
        elif lvl_no == 3:
            matching = matching[max(1, len(matching) // 2) :]
        done = sum(
            1
            for b in matching
            if b.id in progress_by_book and progress_by_book[b.id].completed
        )
        levels_out.append(
            {
                "level": lvl_no,
                "label": label,
                "difficulty": diff_key,
                "description": desc,
                "passages_total": len(matching),
                "passages_completed": done,
            }
        )

    avg_comp = (
        round(sum(q.score for q in quiz_attempts) / len(quiz_attempts))
        if quiz_attempts
        else None
    )
    target_jlpt = _estimate_user_target_jlpt(db, current_user.id)
    target_diff = "beginner" if target_jlpt == 6 else f"n{target_jlpt}"
    recommended = next(
        (
            b
            for b in books
            if not b.is_external_only
            and b.difficulty == target_diff
            and not (b.id in progress_by_book and progress_by_book[b.id].completed)
        ),
        None,
    )
    return {
        "levels": levels_out,
        "total_passages": len(books),
        "completed_passages": sum(1 for p in progress_by_book.values() if p.completed),
        "quiz_attempts_count": len(quiz_attempts),
        "avg_comprehension_pct": avg_comp,
        "saved_words_count": saved_vocab_n,
        "recommended_passage": (
            {
                "slug": recommended.slug,
                "title": recommended.title,
                "english_title": recommended.english_title,
                "difficulty": recommended.difficulty,
                "estimated_minutes": recommended.estimated_minutes,
            }
            if recommended
            else None
        ),
    }


@router.get("/stats", response_model=ReadingStatsResponse)
def get_reading_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReadingStatsResponse:
    """Return real database statistics for the Reading section."""
    prog_rows = list(
        db.scalars(
            select(ReadingProgress).where(ReadingProgress.user_id == current_user.id)
        ).all()
    )
    books_started = len(prog_rows)
    books_completed = sum(1 for p in prog_rows if p.completed)
    total_pages_read = sum(p.pages_completed for p in prog_rows)
    total_reading_seconds = sum(p.total_reading_seconds for p in prog_rows)

    profile = get_or_create_profile(db, current_user.id)
    saved_rows = list(
        db.execute(
            select(ReadingSavedVocab, VocabItem)
            .join(VocabItem, VocabItem.id == ReadingSavedVocab.vocab_id)
            .where(ReadingSavedVocab.user_id == current_user.id)
            .order_by(desc(ReadingSavedVocab.saved_at))
            .limit(12)
        ).all()
    )
    vocab_saved_count = int(
        db.scalar(
            select(func.count(ReadingSavedVocab.id)).where(
                ReadingSavedVocab.user_id == current_user.id
            )
        )
        or 0
    )

    attempts = list(
        db.scalars(
            select(ReadingQuizAttempt).where(
                ReadingQuizAttempt.user_id == current_user.id
            )
        ).all()
    )
    avg_score = (
        round(sum(a.score for a in attempts) / len(attempts), 1) if attempts else None
    )
    best_score = max((a.score for a in attempts), default=None)

    logs = list(
        db.scalars(
            select(DailyActivityLog)
            .where(DailyActivityLog.user_id == current_user.id)
            .order_by(DailyActivityLog.activity_date.desc())
            .limit(14)
        ).all()
    )
    logs.reverse()

    return ReadingStatsResponse(
        books_started=books_started,
        books_completed=books_completed,
        total_pages_read=total_pages_read,
        total_reading_seconds=total_reading_seconds,
        current_reading_streak=profile.current_streak,
        vocab_saved_count=vocab_saved_count,
        quiz_attempts_count=len(attempts),
        average_quiz_score=avg_score,
        best_quiz_score=best_score,
        recent_saved_vocab=[
            {
                "vocab_id": vi.id,
                "word": vi.word,
                "reading": vi.reading,
                "meaning": vi.meaning,
                "context_sentence": sv.context_sentence,
            }
            for sv, vi in saved_rows
        ],
        timeline=[
            ReadingProgressTimelineItem(
                date=str(log.activity_date),
                pages_or_events=log.lessons_completed + log.reviews_completed,
                xp_earned=log.xp_earned,
            )
            for log in logs
        ],
    )


@router.post("/import", response_model=ReadingBookSummaryOut)
def import_custom_book(
    payload: ImportBookRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReadingBookSummaryOut:
    """Import plain-text or HTML Japanese reading material cleanly into the catalog."""
    _ = current_user
    diff = payload.difficulty.lower()
    if diff not in ALLOWED_DIFFICULTIES:
        diff = "unclassified"
    genre = payload.genre.lower()
    if genre not in ALLOWED_GENRES:
        genre = "everyday_life"

    chapters = (
        parse_html_content(payload.content, chapter_title=payload.title)
        if payload.format == "html"
        else parse_plain_text(payload.content, chapter_title=payload.title)
    )
    if not chapters or not chapters[0]["pages"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not extract readable Japanese paragraphs from provided content.",
        )

    slug = f"import-{uuid.uuid4().hex[:10]}"
    char_count = sum(
        len(p.get("japanese", ""))
        for ch in chapters
        for pg in ch.get("pages", [])
        for p in pg.get("paragraphs", [])
    )
    has_furigana = any(
        s.get("reading")
        for ch in chapters
        for pg in ch.get("pages", [])
        for p in pg.get("paragraphs", [])
        for s in p.get("reading_segments", [])
    )

    book = ReadingBook(
        slug=slug,
        title=payload.title.strip(),
        english_title=payload.english_title.strip(),
        romaji_title="",
        author=payload.author.strip() or "Imported",
        difficulty=diff,
        jlpt_level=DIFFICULTY_TO_JLPT.get(diff),
        genre=genre,
        genres=[genre],
        description=f"Imported reading text ({payload.format}).",
        estimated_minutes=max(1, round(char_count / 240)),
        word_count=char_count,
        cover_theme="dusty",
        source_name=payload.source_name,
        source_url=payload.source_url or "local://import",
        license=payload.license,
        is_featured=False,
        is_external_only=False,
        has_audio=False,
        has_furigana=has_furigana,
        has_translation=False,
        chapters=chapters,
        quiz=[],
        vocab_keywords=[],
    )
    db.add(book)
    db.commit()
    db.refresh(book)
    return _book_to_summary(book)
