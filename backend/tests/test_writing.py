"""Tests for Tulumi Writing Studio: handwriting, spelling + SRS, sentences, guided writing, and journal."""

from sqlalchemy import select

from app.models.arcade import ItemMastery
from app.models.vocab_kanji import VocabItem, VocabSrsCard
from tests.test_auth import (  # noqa: F401
    TestingSessionLocal,
    clean_tables,
    client,
    setup_test_database,
)


def _auth_headers(client, email: str = "writer@example.com") -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "username": "writer",
            "email": email,
            "password": "Password123!",
        },
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_writing_handwriting_spelling_srs_and_sentence_tracking(client):
    headers = _auth_headers(client, "write_skills@example.com")

    # Seed one vocab item for spelling drill
    with TestingSessionLocal() as db:
        v = VocabItem(
            word="学校",
            reading="がっこう",
            meaning="school",
            part_of_speech="noun",
            category="school",
            jlpt_level=5,
            frequency_rank=1,
            source_name="test",
        )
        db.add(v)
        db.commit()
        vocab_id = v.id

    # 1. Handwriting submission tracks skill='handwriting'
    hw_res = client.post(
        "/api/v1/writing/handwriting/submit",
        headers=headers,
        json={
            "character": "十",
            "script_type": "kanji",
            "mode": "independent",
            "stroke_count": 2,
            "correct_strokes": 2,
            "wrong_order_count": 0,
            "level": "n5",
        },
    )
    assert hw_res.status_code == 200, hw_res.text
    assert hw_res.json()["passed"] is True
    assert hw_res.json()["xp_awarded"] == 15

    # 2. Missed vocabulary spelling reinforces word in VocabSrsCard and tracks skill='spelling'
    sp_miss = client.post(
        "/api/v1/writing/vocab/check",
        headers=headers,
        json={"vocab_id": vocab_id, "mode": "audio_dictation", "user_input": "がこう"},
    )
    assert sp_miss.status_code == 200, sp_miss.text
    assert sp_miss.json()["correct"] is False
    assert sp_miss.json()["reinforced_in_srs"] is True
    assert "っ" in sp_miss.json()["feedback"]

    sp_ok = client.post(
        "/api/v1/writing/vocab/check",
        headers=headers,
        json={"vocab_id": vocab_id, "mode": "meaning_to_jp", "user_input": "がっこう"},
    )
    assert sp_ok.status_code == 200, sp_ok.text
    assert sp_ok.json()["correct"] is True

    # 3. Sentence construction tracks skill='sentence_construction'
    sc_res = client.post(
        "/api/v1/writing/sentences/check",
        headers=headers,
        json={"item_id": "sc-order-1", "user_answer": "わたしはがくせいです"},
    )
    assert sc_res.status_code == 200, sc_res.text
    assert sc_res.json()["correct"] is True
    assert sc_res.json()["grammar_explanation"]

    # Verify all 3 writing skills are tracked separately in ItemMastery + SRS reinforced
    with TestingSessionLocal() as db:
        skills = set(db.scalars(select(ItemMastery.skill)).all())
        assert "handwriting" in skills
        assert "spelling" in skills
        assert "sentence_construction" in skills
        srs_cards = db.scalars(select(VocabSrsCard)).all()
        assert len(srs_cards) == 1


def test_guided_writing_corrections_and_journal_persistence(client):
    headers = _auth_headers(client, "write_journal@example.com")

    # 1. Guided writing detects わ->は, お->を, and missing 。 while preserving original
    gw_res = client.post(
        "/api/v1/writing/guided/evaluate",
        headers=headers,
        json={
            "prompt_slug": "gw-what-you-ate",
            "level": "n5",
            "text_japanese": "わたしわラーメンおたべました",
        },
    )
    assert gw_res.status_code == 200, gw_res.text
    gw = gw_res.json()
    assert gw["original_sentence"] == "わたしわラーメンおたべました"
    assert gw["corrected_sentence"] == "わたしはラーメンをたべました。"
    assert len(gw["mistakes"]) >= 2
    assert len(gw["natural_alternatives"]) >= 1
    assert len(gw["vocab_suggestions"]) >= 1

    # 2. Create, list, and delete a Japanese Journal entry with saved correction history
    create_res = client.post(
        "/api/v1/writing/journal",
        headers=headers,
        json={
            "title": "きょうのにっき",
            "prompt_slug": "journal-today",
            "level": "n5",
            "content_japanese": "きょうわてんきがいかった",
        },
    )
    assert create_res.status_code == 201, create_res.text
    entry = create_res.json()
    assert entry["corrected_japanese"] == "きょうはてんきがよかった。"
    assert len(entry["feedback_json"]["mistakes"]) >= 2

    list_res = client.get("/api/v1/writing/journal", headers=headers)
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1

    ov_res = client.get("/api/v1/writing/overview", headers=headers)
    assert ov_res.status_code == 200
    assert ov_res.json()["stats"]["journal_entries_count"] == 1

    del_res = client.delete(f"/api/v1/writing/journal/{entry['id']}", headers=headers)
    assert del_res.status_code == 204
    assert len(client.get("/api/v1/writing/journal", headers=headers).json()) == 0
