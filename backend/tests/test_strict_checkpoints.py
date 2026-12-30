"""Acceptance tests for mandatory 46/46 kana checkpoints & server-graded island checkpoints."""

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.data.kana_seed import HIRAGANA_46, KATAKANA_46
from app.models.kana import KanaSrsCard
from app.models.srs_mistakes import MistakeEntry
from app.models.user import User
from app.services.checkpoint_engine import (
    build_island_checkpoint_questions,
    build_kana_46_questions,
)
from tests.test_auth import TestingSessionLocal, client  # noqa: F401


def _register_headers(test_client: TestClient, email: str) -> dict[str, str]:
    res = test_client.post(
        "/api/v1/auth/register",
        json={"email": email, "username": "Ren", "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _answer_for_kana_q(q: dict) -> str:
    return q["romaji"] if q["kind"] in ("typed_recall", "kana_to_sound") else q["target_kana"]


def test_hiragana_and_katakana_46_checkpoints_enforce_all_46_zero_skip(
    client: TestClient,  # noqa: F811
) -> None:
    email = "kana46@example.com"
    headers = _register_headers(client, email)

    for script, expected_pairs in (("hiragana", HIRAGANA_46), ("katakana", KATAKANA_46)):
        expected_chars = {c for c, _ in expected_pairs}
        get_res = client.get(f"/api/v1/kana/{script}/checkpoint", headers=headers)
        assert get_res.status_code == 200
        body = get_res.json()
        assert body["total_characters"] == 46
        assert len(body["questions"]) == 46
        assert {q["target_kana"] for q in body["questions"]} == expected_chars
        assert len({q["kind"] for q in body["questions"]}) == 5
        for q in body["questions"]:
            assert "romaji" not in q
            assert "correct_answer" not in q

        truth_qs = build_kana_46_questions(script, attempt_seed=body["attempt_seed"])
        # 1. Missing ONE character (45/46 = 98%) MUST FAIL
        almost_all = {q["id"]: _answer_for_kana_q(q) for q in truth_qs[:-1]}
        almost_res = client.post(
            f"/api/v1/kana/{script}/checkpoint/submit",
            json={"answers": almost_all, "attempt_seed": body["attempt_seed"]},
            headers=headers,
        ).json()
        assert almost_res["passed"] is False
        assert almost_res["skipped_count"] == 1
        assert almost_res["score"] == 98

        # 2. Wrong answer on ONE character (45/46 = 98%) MUST FAIL & log MistakeEntry
        next_get = client.get(f"/api/v1/kana/{script}/checkpoint", headers=headers).json()
        next_qs = build_kana_46_questions(script, attempt_seed=next_get["attempt_seed"])
        # Verify order reshuffled on retake
        assert [q["target_kana"] for q in next_qs] != [q["target_kana"] for q in truth_qs]
        one_wrong = {q["id"]: _answer_for_kana_q(q) for q in next_qs}
        one_wrong[next_qs[0]["id"]] = "__wrong__"
        wrong_res = client.post(
            f"/api/v1/kana/{script}/checkpoint/submit",
            json={"answers": one_wrong, "attempt_seed": next_get["attempt_seed"]},
            headers=headers,
        ).json()
        assert wrong_res["passed"] is False
        assert len(wrong_res["missed_characters"]) == 1
        assert wrong_res["missed_characters"][0]["kana"] == next_qs[0]["target_kana"]

        # 3. Answering ALL 46 accurately PASSES and schedules SM-2 KanaSrsCard
        final_get = client.get(f"/api/v1/kana/{script}/checkpoint", headers=headers).json()
        final_qs = build_kana_46_questions(script, attempt_seed=final_get["attempt_seed"])
        all_right = {q["id"]: _answer_for_kana_q(q) for q in final_qs}
        pass_res = client.post(
            f"/api/v1/kana/{script}/checkpoint/submit",
            json={"answers": all_right, "attempt_seed": final_get["attempt_seed"]},
            headers=headers,
        ).json()
        assert pass_res["passed"] is True
        assert pass_res["correct_count"] == 46
        assert pass_res["score"] == 100

    with TestingSessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        assert user is not None
        cards = db.scalars(
            select(KanaSrsCard).where(KanaSrsCard.user_id == user.id)
        ).all()
        assert len(cards) == 92
        mistakes = db.scalars(
            select(MistakeEntry).where(
                MistakeEntry.user_id == user.id,
                MistakeEntry.item_type == "kana",
            )
        ).all()
        assert len(mistakes) >= 2


def test_island_1_checkpoint_directly_covers_all_92_kana_and_blocks_missed_char(
    client: TestClient,  # noqa: F811
) -> None:
    headers = _register_headers(client, "island1_strict@example.com")
    get_res = client.get("/api/v1/path/chapters/1/assessment", headers=headers)
    assert get_res.status_code == 200
    body = get_res.json()
    assert len(body["challenge"]["questions"]) >= 110
    for q in body["challenge"]["questions"]:
        assert q["correct_answer"] == ""

    truth_qs = build_island_checkpoint_questions(1, attempt_seed=body["attempt_seed"])
    h_direct = {
        q["correct_answer"]
        for q in truth_qs
        if q.get("question_type") == "kana_recognition" and q["correct_answer"] in {c for c, _ in HIRAGANA_46}
    } | {q["target_kana"] for q in truth_qs if q.get("kana_script") == "hiragana"}
    k_direct = {
        q["correct_answer"]
        for q in truth_qs
        if q.get("question_type") == "kana_recognition" and q["correct_answer"] in {c for c, _ in KATAKANA_46}
    } | {q["target_kana"] for q in truth_qs if q.get("kana_script") == "katakana"}
    assert h_direct == {c for c, _ in HIRAGANA_46}
    assert k_direct == {c for c, _ in KATAKANA_46}

    # Miss just ONE mandatory kana item while acing everything else (>99%) -> MUST FAIL!
    one_bad = {q["id"]: q["correct_answer"] for q in truth_qs}
    target_q = next(q for q in truth_qs if q.get("target_kana"))
    one_bad[target_q["id"]] = "__wrong__"
    fail_res = client.post(
        "/api/v1/path/chapters/1/assessment/submit",
        json={"answers": one_bad, "attempt_seed": body["attempt_seed"]},
        headers=headers,
    ).json()
    assert fail_res["passed"] is False
    assert fail_res["score"] >= 95
    assert len(fail_res["failed_kana_characters"]) == 1

    # Pass cleanly when every single kana & concept is right
    next_get = client.get("/api/v1/path/chapters/1/assessment", headers=headers).json()
    next_qs = build_island_checkpoint_questions(1, attempt_seed=next_get["attempt_seed"])
    all_right = {q["id"]: q["correct_answer"] for q in next_qs}
    pass_res = client.post(
        "/api/v1/path/chapters/1/assessment/submit",
        json={"answers": all_right, "attempt_seed": next_get["attempt_seed"]},
        headers=headers,
    ).json()
    assert pass_res["passed"] is True
    assert pass_res["score"] == 100
    assert pass_res["failed_kana_characters"] == []


def test_island_2_server_graded_concept_floor_blocks_skipped_concept(
    client: TestClient,  # noqa: F811
) -> None:
    headers = _register_headers(client, "island2_floor@example.com")
    get_res = client.get("/api/v1/path/chapters/2/assessment", headers=headers).json()
    qs = build_island_checkpoint_questions(2, attempt_seed=get_res["attempt_seed"])
    # Bomb one entire lesson concept while acing every other concept
    bombed_slug = qs[0]["lesson_slug"]
    answers = {
        q["id"]: ("__wrong__" if q.get("lesson_slug") == bombed_slug else q["correct_answer"])
        for q in qs
    }
    fail_res = client.post(
        "/api/v1/path/chapters/2/assessment/submit",
        json={"answers": answers, "attempt_seed": get_res["attempt_seed"]},
        headers=headers,
    ).json()
    assert fail_res["passed"] is False
    assert len(fail_res["failed_concepts"]) >= 1
    assert fail_res["xp_gained"] == 0
