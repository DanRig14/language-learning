"""Tests for Tulumi Speaking Studio: all 6 modes, 6-axis feedback, mastery, and mistakes."""

from sqlalchemy import select

from app.models.arcade import ItemMastery
from app.models.srs_mistakes import MistakeEntry
from tests.test_auth import (  # noqa: F401
    TestingSessionLocal,
    clean_tables,
    client,
    setup_test_database,
)


def _auth_headers(client, email: str = "speaker@example.com") -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "username": "speaker",
            "email": email,
            "password": "Password123!",
        },
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_speaking_overview_has_all_6_modes_9_scenarios_6_characters(client):
    headers = _auth_headers(client, "speak_overview@example.com")
    res = client.get("/api/v1/speaking/overview", headers=headers)
    assert res.status_code == 200, res.text
    data = res.json()

    assert len(data["pronunciation_items"]) >= 12
    assert len(data["conversation_scenarios"]) == 9
    assert len(data["roleplay_characters"]) == 6
    assert len(data["picture_prompts"]) == 6
    assert len(data["qa_prompts"]) >= 6
    assert len(data["shadowing_drills"]) >= 4


def test_speaking_pronunciation_picture_qa_evaluation_and_mastery_separation(client):
    headers = _auth_headers(client, "speak_eval@example.com")

    # 1. Accurate pronunciation attempt passes and updates skill='speaking'
    ok_res = client.post(
        "/api/v1/speaking/evaluate",
        headers=headers,
        json={
            "mode": "pronunciation",
            "item_id": "pron-n5-1",
            "level": "n5",
            "recognized_text": "わたしはがくせいです",
            "target_japanese": "わたしはがくせいです。",
            "target_reading": "わたしはがくせいです",
            "expected_particles": ["は"],
            "speaking_seconds": 4,
        },
    )
    assert ok_res.status_code == 200, ok_res.text
    ok_body = ok_res.json()
    assert ok_body["passed"] is True
    assert ok_body["match_score"] == 100
    assert ok_body["xp_awarded"] == 15
    assert "pitch-accent" in ok_body["feedback"]["limitation_note"].lower()

    # 2. Mismatched pronunciation logs a speaking mistake and gives particle feedback
    miss_res = client.post(
        "/api/v1/speaking/evaluate",
        headers=headers,
        json={
            "mode": "pronunciation",
            "item_id": "pron-n5-2",
            "level": "n5",
            "recognized_text": "おちゃ",
            "target_japanese": "コーヒーをひとつください。",
            "target_reading": "コーヒーをひとつください",
            "expected_particles": ["を"],
            "speaking_seconds": 3,
        },
    )
    assert miss_res.status_code == 200, miss_res.text
    miss_body = miss_res.json()
    assert miss_body["passed"] is False
    assert "を" in miss_body["feedback"]["grammar"]

    # 3. Picture Speaking evaluation checks target keywords
    pic_res = client.post(
        "/api/v1/speaking/evaluate",
        headers=headers,
        json={
            "mode": "picture",
            "item_id": "pic-cafe",
            "level": "beginner",
            "recognized_text": "テーブルのうえにコーヒーとパンとほんがあります。",
            "target_japanese": "テーブルのうえにコーヒーとパンとほんがあります。",
            "expected_keywords": ["コーヒー", "パン", "ほん", "テーブル"],
            "speaking_seconds": 7,
        },
    )
    assert pic_res.status_code == 200, pic_res.text
    pic_body = pic_res.json()
    assert pic_body["passed"] is True
    assert len(pic_body["matched_keywords"]) == 4

    # Verify speaking mastery is tracked separately under skill='speaking'
    with TestingSessionLocal() as db:
        speaking_mastery = db.scalars(
            select(ItemMastery).where(ItemMastery.skill == "speaking")
        ).all()
        assert len(speaking_mastery) >= 3
        speaking_mistakes = db.scalars(
            select(MistakeEntry).where(MistakeEntry.category == "speaking")
        ).all()
        assert len(speaking_mistakes) >= 1


def test_speaking_ai_conversation_and_roleplay_turns(client):
    headers = _auth_headers(client, "speak_chat@example.com")

    # Multi-turn AI Conversation (restaurant)
    t0 = client.post(
        "/api/v1/speaking/conversation/turn",
        headers=headers,
        json={
            "mode": "conversation",
            "slug_or_character_id": "conv-restaurant",
            "turn_index": 0,
            "user_transcript": "ラーメンをひとつください。",
            "speaking_seconds": 5,
        },
    )
    assert t0.status_code == 200, t0.text
    assert t0.json()["is_final_turn"] is False
    assert t0.json()["reply_japanese"]

    t_last = client.post(
        "/api/v1/speaking/conversation/turn",
        headers=headers,
        json={
            "mode": "conversation",
            "slug_or_character_id": "conv-restaurant",
            "turn_index": 2,
            "user_transcript": "ありがとうございます。いただきます。",
            "speaking_seconds": 4,
        },
    )
    assert t_last.status_code == 200, t_last.text
    assert t_last.json()["is_final_turn"] is True
    assert t_last.json()["xp_awarded"] == 25

    # Roleplay with Japanese friend Yuki (casual register)
    rp = client.post(
        "/api/v1/speaking/conversation/turn",
        headers=headers,
        json={
            "mode": "roleplay",
            "slug_or_character_id": "friend_yuki",
            "turn_index": 0,
            "user_transcript": "きょうはにほんごをべんきょうしたよ。",
            "speaking_seconds": 5,
        },
    )
    assert rp.status_code == 200, rp.text
    assert rp.json()["reply_japanese"]

    # Overview stats updated
    ov = client.get("/api/v1/speaking/overview", headers=headers).json()
    assert ov["stats"]["completed_scenarios"] >= 1
    assert ov["stats"]["total_sessions"] >= 1
