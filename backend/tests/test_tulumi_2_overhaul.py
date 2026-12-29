"""Integration tests for Tulumi 2.0 Phases 1–12 upgrades."""

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.models.engagement import XpEvent
from app.models.reading import ReadingBook
from app.models.srs_mistakes import MistakeEntry
from app.models.user import User
from app.models.vocab_kanji import VocabItem
from app.services.stage_assessments import STAGE_ASSESSMENT_XP, build_stage_questions
from tests.test_auth import TestingSessionLocal, client  # noqa: F401


def _register_headers(test_client: TestClient, email: str) -> dict[str, str]:
    res = test_client.post(
        "/api/v1/auth/register",
        json={"email": email, "username": "Aoi", "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_vocab_intelligence_six_dimensions_and_weak_words(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "vocab_intel@example.com")

    with TestingSessionLocal() as db:
        v = db.scalar(select(VocabItem).limit(1))
        if v is None:
            v = VocabItem(
                word="水",
                reading="みず",
                meaning="water",
                part_of_speech="noun",
                category="fruits_food",
                jlpt_level=5,
                frequency_rank=1,
                source_name="test",
            )
            db.add(v)
            db.commit()
            db.refresh(v)
        vocab_id = v.id
        user = db.scalar(select(User).where(User.email == "vocab_intel@example.com"))
        assert user is not None
        db.add(
            MistakeEntry(
                user_id=user.id,
                item_type="vocab",
                item_key=f"vocab:{vocab_id}",
                source_item_id=str(vocab_id),
                prompt="Meaning of 水",
                japanese="水",
                reading="みず",
                expected_answer="water",
                miss_count=3,
                status="needs_review",
            )
        )
        db.commit()

    res = client.get("/api/v1/vocab/intelligence", headers=headers)
    assert res.status_code == 200
    data = res.json()
    keys = [d["key"] for d in data["dimensions"]]
    assert keys == ["recognition", "meaning", "reading", "listening", "recall", "application"]
    assert data["active_vocab_mistakes"] == 1
    assert len(data["weak_words"]) == 1
    assert data["weak_words"][0]["vocab_id"] == vocab_id


def test_all_ten_stage_assessments_build_valid_unique_questions() -> None:
    for stage_num in range(1, 11):
        qs = build_stage_questions(stage_num)
        min_expected = 10 if stage_num == 1 else 15
        assert len(qs) >= min_expected, f"Stage {stage_num} has too few questions: {len(qs)}"
        prompts = [q["prompt"] for q in qs]
        assert len(prompts) == len(set(prompts)), f"Duplicate prompts in Stage {stage_num}"
        for q in qs:
            if q["question_type"] == "sentence_order":
                assert len(q["tiles"]) >= 2
            else:
                assert q["correct_answer"] in q["options"]


def test_stage_assessment_grading_mistake_capture_and_idempotent_xp(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "stage_assess@example.com")

    get_res = client.get("/api/v1/path/stages/1/assessment", headers=headers)
    assert get_res.status_code == 200
    payload = get_res.json()
    assert payload["stage_number"] == 1
    assert payload["completed"] is False
    assert len(payload["questions"]) >= 5
    # Verify answers are NOT leaked on GET
    for q in payload["questions"]:
        assert "correct_answer" not in q

    # Answer every question correctly using server-side truth
    truth = {q["id"]: q["correct_answer"] for q in build_stage_questions(1)}
    pass_res = client.post(
        "/api/v1/path/stages/1/assessment/submit",
        json={"answers": truth},
        headers=headers,
    )
    assert pass_res.status_code == 200
    pr = pass_res.json()
    assert pr["passed"] is True
    assert pr["score"] == 100
    assert pr["xp_gained"] >= STAGE_ASSESSMENT_XP

    # Re-submit passing answers — XP must NOT be duplicated
    dup_res = client.post(
        "/api/v1/path/stages/1/assessment/submit",
        json={"answers": truth},
        headers=headers,
    ).json()
    assert dup_res["passed"] is True
    assert dup_res["xp_gained"] == 0

    with TestingSessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "stage_assess@example.com"))
        assert user is not None
        events = db.scalars(
            select(XpEvent).where(
                XpEvent.user_id == user.id,
                XpEvent.source_type == "stage_assessment",
                XpEvent.source_id == "stage-1",
            )
        ).all()
        assert len(events) == 1

    # Stage 2: intentionally miss everything -> verify weak_lessons & MistakeEntry capture
    wrong = {q["id"]: "__wrong__" for q in build_stage_questions(2)}
    fail_res = client.post(
        "/api/v1/path/stages/2/assessment/submit",
        json={"answers": wrong},
        headers=headers,
    ).json()
    assert fail_res["passed"] is False
    assert fail_res["xp_gained"] == 0
    assert fail_res["attempt_number"] == 1
    assert len(fail_res["skill_breakdown"]) >= 1
    assert len(fail_res["remediation_links"]) >= 1
    assert len(fail_res["weak_lessons"]) >= 1

    # Retake Stage 2 passing -> verify score_delta & persistent history
    with TestingSessionLocal() as db:
        u = db.scalar(select(User).where(User.email == "stage_assess@example.com"))
        assert u is not None
        s2_truth = {q["id"]: q["correct_answer"] for q in build_stage_questions(2, db=db, user_id=u.id)}
    retake_res = client.post(
        "/api/v1/path/stages/2/assessment/submit",
        json={"answers": s2_truth},
        headers=headers,
    ).json()
    assert retake_res["passed"] is True
    assert retake_res["attempt_number"] == 2
    assert retake_res["score_delta"] == 100

    # Global history endpoint returns all 4 attempts across Stages 1 and 2
    hist = client.get("/api/v1/path/assessments/history", headers=headers).json()
    assert hist["total_attempts"] == 4
    assert hist["unique_passed"] == 2
    assert hist["latest_score"] == 100

    # User isolation: a second user sees 0 attempts
    other_headers = _register_headers(client, "stage_other@example.com")
    other_hist = client.get("/api/v1/path/assessments/history", headers=other_headers).json()
    assert other_hist["total_attempts"] == 0

    mistakes = client.get("/api/v1/mistakes", headers=headers).json()
    assert mistakes["summary"]["needs_review"] >= 1


def test_reading_quiz_logs_mistakes_into_review_notebook(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "reading_mistake@example.com")

    with TestingSessionLocal() as db:
        existing = db.scalar(select(ReadingBook).where(ReadingBook.slug == "qa-test-book"))
        if existing is None:
            book = ReadingBook(
                slug="qa-test-book",
                title="あさのコーヒー",
                english_title="Morning Coffee",
                difficulty="beginner",
                jlpt_level=5,
                genre="everyday_life",
                source_name="Tulumi QA",
                source_url="https://example.com",
                license="CC-BY-4.0",
                quiz=[
                    {
                        "question": "What did Ken drink?",
                        "options": ["coffee", "tea", "water", "juice"],
                        "correct_answer": "coffee",
                        "explanation": "He drank coffee (コーヒー) in the morning.",
                    }
                ],
            )
            db.add(book)
            db.commit()

    res = client.post(
        "/api/v1/reading/books/qa-test-book/quiz",
        json={"answers": {0: "tea"}},
        headers=headers,
    )
    assert res.status_code == 200
    assert res.json()["passed"] is False

    nb = client.get("/api/v1/mistakes", headers=headers).json()
    assert any(item["item_key"] == "reading:qa-test-book:q0" for item in nb["items"])


def test_vocab_kana_kanji_reviews_sync_skill_mastery(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "mastery_sync@example.com")

    # Kana review updates ItemMastery
    hiragana = client.get("/api/v1/kana/hiragana", headers=headers).json()["characters"][0]
    kr = client.post(
        "/api/v1/kana/review",
        json={"kana_id": hiragana["id"], "is_correct": True},
        headers=headers,
    )
    assert kr.status_code == 200

    # Vocab review with explicit skill="recall" updates ItemMastery AND /vocab/intelligence
    with TestingSessionLocal() as db:
        v = db.scalar(select(VocabItem).limit(1))
        if v is None:
            v = VocabItem(
                word="猫",
                reading="ねこ",
                meaning="cat",
                part_of_speech="noun",
                category="nouns",
                jlpt_level=5,
                frequency_rank=2,
                source_name="test",
            )
            db.add(v)
            db.commit()
            db.refresh(v)
        vid = v.id

    vr = client.post(
        "/api/v1/vocab/review",
        json={"vocab_id": vid, "is_correct": True, "skill": "recall"},
        headers=headers,
    )
    assert vr.status_code == 200

    intel = client.get("/api/v1/vocab/intelligence", headers=headers).json()
    recall_dim = next(d for d in intel["dimensions"] if d["key"] == "recall")
    assert recall_dim["score_pct"] == 100
    assert recall_dim["items_practiced"] == 1

    # Kanji review updates ItemMastery
    kanji_items = client.get("/api/v1/kanji/items/numbers_nature", headers=headers).json()
    if kanji_items:
        kjr = client.post(
            "/api/v1/kanji/review",
            json={"kanji_id": kanji_items[0]["id"], "is_correct": True},
            headers=headers,
        )
        assert kjr.status_code == 200
