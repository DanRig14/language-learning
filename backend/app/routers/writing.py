"""FastAPI router for Tulumi Writing Studio."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.writing import (
    GuidedWritingEvaluateRequest,
    GuidedWritingEvaluateResponse,
    HandwritingSubmitRequest,
    HandwritingSubmitResponse,
    JournalEntryCreateRequest,
    JournalEntryOut,
    SentenceCheckRequest,
    SentenceCheckResponse,
    VocabSpellingSubmitRequest,
    VocabSpellingSubmitResponse,
    WritingOverviewResponse,
)
from app.services.writing import (
    check_sentence_construction,
    create_journal_entry,
    delete_journal_entry,
    evaluate_guided_writing,
    get_writing_overview,
    list_journal_entries,
    submit_handwriting,
    submit_vocab_spelling,
)

router = APIRouter(prefix="/writing", tags=["writing"])


@router.get("/overview", response_model=WritingOverviewResponse)
def writing_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WritingOverviewResponse:
    """Return Writing Studio drills, guided prompts, journal prompts, and separate skill stats."""
    return get_writing_overview(db, current_user.id)


@router.post("/handwriting/submit", response_model=HandwritingSubmitResponse)
def writing_handwriting_submit(
    payload: HandwritingSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> HandwritingSubmitResponse:
    """Record a Kana or Kanji handwriting attempt with stroke-order feedback."""
    return submit_handwriting(db, current_user.id, payload)


@router.post("/vocab/check", response_model=VocabSpellingSubmitResponse)
def writing_vocab_check(
    payload: VocabSpellingSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VocabSpellingSubmitResponse:
    """Check vocabulary writing (from audio or meaning) and reinforce missed words in SRS."""
    res = submit_vocab_spelling(db, current_user.id, payload)
    if res is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vocabulary item not found",
        )
    return res


@router.post("/sentences/check", response_model=SentenceCheckResponse)
def writing_sentences_check(
    payload: SentenceCheckRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SentenceCheckResponse:
    """Check word-order, fill-in-the-blank, or free sentence construction."""
    res = check_sentence_construction(db, current_user.id, payload)
    if res is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sentence construction item not found",
        )
    return res


@router.post("/guided/evaluate", response_model=GuidedWritingEvaluateResponse)
def writing_guided_evaluate(
    payload: GuidedWritingEvaluateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GuidedWritingEvaluateResponse:
    """Evaluate free Japanese writing with corrections, explanations, and natural alternatives."""
    return evaluate_guided_writing(db, current_user.id, payload)


@router.get("/journal", response_model=list[JournalEntryOut])
def writing_journal_list(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[JournalEntryOut]:
    """List saved Japanese journal entries with correction history."""
    return list_journal_entries(db, current_user.id)


@router.post("/journal", response_model=JournalEntryOut, status_code=status.HTTP_201_CREATED)
def writing_journal_create(
    payload: JournalEntryCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> JournalEntryOut:
    """Save a new Japanese journal entry with automatic correction & feedback."""
    return create_journal_entry(db, current_user.id, payload)


@router.delete("/journal/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def writing_journal_delete(
    entry_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a saved Japanese journal entry owned by the current user."""
    deleted = delete_journal_entry(db, current_user.id, entry_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Journal entry not found",
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
