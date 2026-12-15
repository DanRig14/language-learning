"""Tests for Tulumi Japanese Immersion World: scenarios, evaluator, modes, memory, and SRS."""

from sqlalchemy import func, select

from app.models.vocab_kanji import VocabItem, VocabSrsCard
from tests.test_auth import (  # noqa: F401
    TestingSessionLocal,
    clean_tables,
    client,
    setup_test_database,
)


def _auth_headers(client, email: str = "immersion@example.com", username: str = "immerse") -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"username": username, "email": email, "password": "Password123!"},
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_immersion_overview_categories_and_levels(client):
    headers = _auth_headers(client, "imm_overview@example.com", "immover")

    res = client.get("/api/v1/immersion/overview", headers=headers)
    assert res.status_code == 200, res.text
    data = res.json()

    assert data["stats"]["total_scenarios"] == 14
    assert len(data["categories"]) == 5
    cat_keys = {c["key"] for c in data["categories"]}
    assert cat_keys == {
        "everyday_life",
        "travel",
        "social_life",
        "school_work",
        "daily_challenges",
    }

    # Verify all 5 JLPT levels N5..N1 are represented and every scenario has >= 5 stages
    levels = {s["jlpt_level"] for s in data["scenarios"]}
    assert levels == {1, 2, 3, 4, 5}
    for sc in data["scenarios"]:
        assert sc["stages_count"] >= 5
        assert sc["objectives_count"] >= 5


def test_immersion_restaurant_e2e_memory_evaluation_modes_and_report(client):
    headers_a = _auth_headers(client, "imm_rest_a@example.com", "immresta")
    headers_b = _auth_headers(client, "imm_rest_b@example.com", "immrestb")

    # 1. Enter flagship Japanese Restaurant scenario in Guided mode
    start = client.post(
        "/api/v1/immersion/scenarios/japanese-restaurant/start",
        headers=headers_a,
        json={"mode": "guided"},
    )
    assert start.status_code == 201, start.text
    att = start.json()
    attempt_id = att["id"]
    assert att["total_stages"] == 6
    assert att["mode"] == "guided"

    # User B cannot access User A's attempt
    assert client.get(f"/api/v1/immersion/attempts/{attempt_id}", headers=headers_b).status_code == 404

    # Stage 1: Free-form Japanese party size ("二人です") -> character remembers 二名様
    r1 = client.post(
        f"/api/v1/immersion/attempts/{attempt_id}/respond",
        headers=headers_a,
        json={"response_text": "二人です", "input_method": "text"},
    )
    assert r1.status_code == 200, r1.text
    assert r1.json()["turn"]["passed_stage"] is True
    assert r1.json()["attempt"]["context_memory"].get("party_size") == "二名様"
    assert "二名様" in r1.json()["turn"]["npc_reaction_japanese"]

    # Switch to Immersion mode mid-scenario without losing progress
    sw = client.put(
        f"/api/v1/immersion/attempts/{attempt_id}/mode",
        headers=headers_a,
        json={"mode": "immersion"},
    )
    assert sw.status_code == 200
    assert sw.json()["mode"] == "immersion"
    assert sw.json()["current_stage_index"] == 1

    # Stage 2: Ask recommendation
    r2 = client.post(
        f"/api/v1/immersion/attempts/{attempt_id}/respond",
        headers=headers_a,
        json={"response_text": "おすすめは何ですか？", "input_method": "speech"},
    )
    assert r2.status_code == 200
    assert r2.json()["turn"]["passed_stage"] is True

    # Stage 3: Particle omission ("これ、ください") -> accepted with polish tip
    r3 = client.post(
        f"/api/v1/immersion/attempts/{attempt_id}/respond",
        headers=headers_a,
        json={"response_text": "これ、ください", "input_method": "text"},
    )
    assert r3.status_code == 200
    assert r3.json()["turn"]["passed_stage"] is True
    assert r3.json()["turn"]["evaluation_verdict"] == "correct_slightly_unnatural"
    assert r3.json()["turn"]["more_natural_alternative"] is not None

    # Stage 4: Off-topic Japanese ("おはよう") -> rejected, stage does not advance
    r4_bad = client.post(
        f"/api/v1/immersion/attempts/{attempt_id}/respond",
        headers=headers_a,
        json={"response_text": "おはようございます", "input_method": "text"},
    )
    assert r4_bad.status_code == 200
    assert r4_bad.json()["turn"]["passed_stage"] is False
    assert r4_bad.json()["turn"]["evaluation_verdict"] == "contextually_inappropriate"
    assert r4_bad.json()["attempt"]["current_stage_index"] == 3

    # Stage 4 retry: valid decline ("お水で大丈夫です")
    r4_ok = client.post(
        f"/api/v1/immersion/attempts/{attempt_id}/respond",
        headers=headers_a,
        json={"response_text": "お水で大丈夫です", "input_method": "text", "listening_replays_delta": 2},
    )
    assert r4_ok.status_code == 200
    assert r4_ok.json()["turn"]["passed_stage"] is True

    # Stage 5: Polite request
    r5 = client.post(
        f"/api/v1/immersion/attempts/{attempt_id}/respond",
        headers=headers_a,
        json={"response_text": "大丈夫です！いただきます。", "input_method": "choice"},
    )
    assert r5.status_code == 200
    assert r5.json()["turn"]["passed_stage"] is True

    # Stage 6: Pay bill & finish -> completes scenario, awards XP, generates report
    r6 = client.post(
        f"/api/v1/immersion/attempts/{attempt_id}/respond",
        headers=headers_a,
        json={"response_text": "お会計お願いします。ごちそうさまでした！", "input_method": "text"},
    )
    assert r6.status_code == 200, r6.text
    final_att = r6.json()["attempt"]
    assert final_att["status"] == "completed"
    assert final_att["xp_awarded"] >= 25
    assert final_att["summary_report"] is not None
    assert final_att["summary_report"]["objectives_completed"] == 6
    assert final_att["listening_replays"] == 2

    # Completed attempt cannot accept further responses (409 Conflict)
    locked = client.post(
        f"/api/v1/immersion/attempts/{attempt_id}/respond",
        headers=headers_a,
        json={"response_text": "ありがとう", "input_method": "text"},
    )
    assert locked.status_code == 409


def test_immersion_vocab_discovery_and_srs_save_without_duplicates(client):
    headers = _auth_headers(client, "imm_vocab@example.com", "immvoc")

    # First save creates SRS card
    s1 = client.post(
        "/api/v1/immersion/vocab/save",
        headers=headers,
        json={
            "scenario_slug": "japanese-restaurant",
            "word": "お会計",
            "reading": "おかいけい",
            "meaning": "bill / check",
        },
    )
    assert s1.status_code == 200, s1.text
    b1 = s1.json()
    assert b1["saved_to_srs"] is True
    assert b1["already_existed_in_srs"] is False

    # Second save of the same word does NOT duplicate VocabItem or VocabSrsCard
    s2 = client.post(
        "/api/v1/immersion/vocab/save",
        headers=headers,
        json={
            "scenario_slug": "japanese-restaurant",
            "word": "お会計",
            "reading": "おかいけい",
            "meaning": "bill / check",
        },
    )
    assert s2.status_code == 200
    assert s2.json()["already_existed_in_srs"] is True

    with TestingSessionLocal() as db:
        vocab_count = db.scalar(select(func.count(VocabItem.id)).where(VocabItem.word == "お会計"))
        srs_count = db.scalar(select(func.count(VocabSrsCard.id)))
        assert vocab_count == 1
        assert srs_count == 1
