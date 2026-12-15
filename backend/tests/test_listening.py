"""Tests for Tulumi's Japanese Listening Practice System."""

from sqlalchemy import select

from app.models.arcade import ItemMastery
from app.models.srs_mistakes import MistakeEntry
from app.models.vocab_kanji import VocabSrsCard
from tests.test_auth import (  # noqa: F401
    TestingSessionLocal,
    clean_tables,
    client,
    setup_test_database,
)


def _auth_headers(client, email: str = "listener@example.com") -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "username": "listener",
            "email": email,
            "password": "Password123!",
        },
    )
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_listening_overview_and_lesson_detail(client):
    headers = _auth_headers(client, "listen_overview@example.com")
    res = client.get("/api/v1/listening/overview", headers=headers)
    assert res.status_code == 200, res.text
    data = res.json()

    level_ids = [lvl["id"] for lvl in data["levels"]]
    assert level_ids == ["beginner", "n5", "n4", "n3", "n2", "n1"]
    assert data["recommended_level"] == "beginner"
    assert len(data["lessons"]) == 12
    assert len(data["exercise_types"]) == 8

    # Beginner lesson 1 should be unlocked and recommended; lesson 2 should be locked initially
    beg1 = next(l for l in data["lessons"] if l["slug"] == "beg-01-sounds-greetings")
    beg2 = next(l for l in data["lessons"] if l["slug"] == "beg-02-introductions-numbers")
    assert beg1["locked"] is False
    assert beg1["recommended"] is True
    assert beg2["locked"] is True

    # Lesson detail has intro, key_vocab, grammar_focus, dialogue, and 10 exercises
    detail_res = client.get("/api/v1/listening/lessons/beg-01-sounds-greetings", headers=headers)
    assert detail_res.status_code == 200, detail_res.text
    detail = detail_res.json()
    assert len(detail["key_vocab"]) >= 5
    assert len(detail["dialogue"]) >= 2
    assert len(detail["exercises"]) == 10

    # Unknown slug returns 404
    missing_res = client.get("/api/v1/listening/lessons/does-not-exist", headers=headers)
    assert missing_res.status_code == 404


def test_listening_lesson_pass_threshold_replay_xp_and_mastery(client):
    headers = _auth_headers(client, "listen_submit@example.com")
    detail = client.get(
        "/api/v1/listening/lessons/beg-01-sounds-greetings", headers=headers
    ).json()
    exercises = detail["exercises"]

    # 1. Failing attempt (< 75%) should NOT complete lesson and should log mistakes
    failing_answers = []
    for idx, ex in enumerate(exercises):
        failing_answers.append(
            {
                "exercise_id": ex["id"],
                "exercise_type": ex["type"],
                "is_correct": idx < 4,  # 4/9 graded = 44%
                "user_answer": "wrong" if idx >= 4 else (ex["correct_answer"] or "ok"),
                "expected_answer": ex["correct_answer"] or ex["expected_japanese"] or ex["audio_text"],
                "audio_text": ex["audio_text"],
                "reading": ex["reading"],
                "explanation": ex["explanation"],
                "item_key": ex["item_key"],
                "item_type": ex["item_type"],
            }
        )

    fail_res = client.post(
        "/api/v1/listening/lessons/beg-01-sounds-greetings/submit",
        headers=headers,
        json={"answers": failing_answers, "listening_seconds": 90},
    )
    assert fail_res.status_code == 200, fail_res.text
    fail_data = fail_res.json()
    assert fail_data["passed"] is False
    assert fail_data["first_completion"] is False
    assert fail_data["mistakes_logged"] > 0

    # 2. Passing attempt (>= 75%) completes lesson, awards full 25 XP, unlocks beg-02 & n5
    passing_answers = [
        {
            "exercise_id": ex["id"],
            "exercise_type": ex["type"],
            "is_correct": True,
            "user_answer": ex["correct_answer"] or ex["expected_japanese"] or "ok",
            "expected_answer": ex["correct_answer"] or ex["expected_japanese"] or ex["audio_text"],
            "audio_text": ex["audio_text"],
            "reading": ex["reading"],
            "explanation": ex["explanation"],
            "item_key": ex["item_key"],
            "item_type": ex["item_type"],
        }
        for ex in exercises
    ]
    pass_res = client.post(
        "/api/v1/listening/lessons/beg-01-sounds-greetings/submit",
        headers=headers,
        json={"answers": passing_answers, "listening_seconds": 120},
    )
    assert pass_res.status_code == 200, pass_res.text
    pass_data = pass_res.json()
    assert pass_data["passed"] is True
    assert pass_data["first_completion"] is True
    assert pass_data["accuracy_pct"] == 100
    assert pass_data["xp_awarded"] == detail["xp_reward"]

    # 3. Replay with lower passing score (89%) gives non-duplicate 5 XP and preserves best_score 100
    replay_answers = [
        {**ans, "is_correct": idx != 0} for idx, ans in enumerate(passing_answers)
    ]
    replay_res = client.post(
        "/api/v1/listening/lessons/beg-01-sounds-greetings/submit",
        headers=headers,
        json={"answers": replay_answers, "listening_seconds": 80},
    )
    assert replay_res.status_code == 200, replay_res.text
    replay_data = replay_res.json()
    assert replay_data["passed"] is True
    assert replay_data["first_completion"] is False
    assert replay_data["xp_awarded"] == 5
    assert replay_data["best_score"] == 100

    # Verify listening mastery is tracked under skill='listening' and mistakes were logged
    with TestingSessionLocal() as db:
        mastery_rows = db.scalars(
            select(ItemMastery).where(ItemMastery.skill == "listening")
        ).all()
        assert len(mastery_rows) >= 5
        mistake_rows = db.scalars(
            select(MistakeEntry).where(MistakeEntry.category == "listening")
        ).all()
        assert len(mistake_rows) >= 1

    # Verify overview reflects unlocked next lesson & updated stats
    overview = client.get("/api/v1/listening/overview", headers=headers).json()
    beg2 = next(l for l in overview["lessons"] if l["slug"] == "beg-02-introductions-numbers")
    n5_level = next(lvl for lvl in overview["levels"] if lvl["id"] == "n5")
    assert beg2["locked"] is False
    assert n5_level["unlocked"] is True
    assert overview["stats"]["completed_lessons_count"] == 1
    assert overview["stats"]["words_recognized_by_audio"] >= 5


def test_quick_practice_all_8_exercise_types_and_vocab_save(client):
    headers = _auth_headers(client, "listen_drills@example.com")
    all_types = [
        "listen_identify",
        "listen_choose_jp",
        "listen_type",
        "sentence_comprehension",
        "conversation_comprehension",
        "blind_listening",
        "shadowing",
        "dictation",
    ]
    for ex_type in all_types:
        res = client.post(
            "/api/v1/listening/quick-practice",
            headers=headers,
            json={"exercise_type": ex_type, "level": "beginner", "count": 4},
        )
        assert res.status_code == 200, f"Failed for {ex_type}: {res.text}"
        body = res.json()
        assert body["exercise_type"] == ex_type
        assert len(body["questions"]) >= 1

    # Submit a quick practice drill
    sub_res = client.post(
        "/api/v1/listening/quick-practice/submit",
        headers=headers,
        json={
            "exercise_type": "dictation",
            "level": "n5",
            "listening_seconds": 45,
            "answers": [
                {
                    "exercise_id": "n501-q9",
                    "exercise_type": "dictation",
                    "is_correct": True,
                    "user_answer": "うちであさごはんをたべます",
                    "expected_answer": "うちであさごはんをたべます",
                    "audio_text": "うちであさごはんをたべます。",
                    "reading": "うちであさごはんをたべます。",
                    "explanation": "Particles で and を.",
                }
            ],
        },
    )
    assert sub_res.status_code == 200, sub_res.text
    assert sub_res.json()["accuracy_pct"] == 100

    # Save unfamiliar vocabulary to SRS without duplicates
    save1 = client.post(
        "/api/v1/listening/vocab/save",
        headers=headers,
        json={"word": "美術", "reading": "びじゅつ", "meaning": "fine arts", "jlpt_level": 4},
    )
    assert save1.status_code == 200, save1.text
    assert save1.json()["saved"] is True
    assert save1.json()["already_existed"] is False

    save2 = client.post(
        "/api/v1/listening/vocab/save",
        headers=headers,
        json={"word": "美術", "reading": "びじゅつ", "meaning": "fine arts", "jlpt_level": 4},
    )
    assert save2.status_code == 200, save2.text
    assert save2.json()["already_existed"] is True

    with TestingSessionLocal() as db:
        cards = db.scalars(select(VocabSrsCard)).all()
        assert len(cards) == 1

    # Audio endpoint returns either valid audio (> 1000 bytes) or clean 204 fallback
    audio_res = client.get("/api/v1/listening/audio?text=こんにちは&rate=1.0")
    assert audio_res.status_code in (200, 204)
    if audio_res.status_code == 200:
        assert len(audio_res.content) > 1000
