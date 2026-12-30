"""Tests for Tulumi 4-World structure and World Placement (Skip) Challenges."""

from fastapi.testclient import TestClient

from app.services.world_placement import (
    PLACEMENT_PASS_SCORE,
    PLACEMENT_XP_REWARD,
    build_world_placement_questions,
)
from tests.test_auth import client  # noqa: F401


def _register_headers(test_client: TestClient, email: str) -> dict[str, str]:
    res = test_client.post(
        "/api/v1/auth/register",
        json={"email": email, "username": "Haru", "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_path_groups_all_12_islands_into_4_worlds_preserving_order(
    client: TestClient,  # noqa: F811
) -> None:
    headers = _register_headers(client, "worlds_order@example.com")
    res = client.get("/api/v1/path", headers=headers)
    assert res.status_code == 200
    data = res.json()

    worlds = data["worlds"]
    assert len(worlds) == 4
    assert [w["world_number"] for w in worlds] == [1, 2, 3, 4]
    assert [cn for w in worlds for cn in w["chapter_numbers"]] == list(range(1, 13))
    assert worlds[0]["status"] == "current"
    assert worlds[1]["status"] == "locked"
    assert worlds[2]["status"] == "locked"
    assert worlds[3]["status"] == "locked"
    assert sum(w["total_lessons"] for w in worlds) == 134


def test_placement_endpoints_for_all_worlds_never_leak_answers(
    client: TestClient,  # noqa: F811
) -> None:
    headers = _register_headers(client, "placement_get@example.com")

    assert client.get("/api/v1/path/worlds/1/placement", headers=headers).status_code == 404
    assert client.get("/api/v1/path/worlds/5/placement", headers=headers).status_code == 404

    for w_num in (2, 3, 4):
        res = client.get(f"/api/v1/path/worlds/{w_num}/placement", headers=headers)
        assert res.status_code == 200
        body = res.json()
        assert body["world_number"] == w_num
        assert body["passing_score"] == PLACEMENT_PASS_SCORE
        assert len(body["questions"]) == 12
        assert len(body["prerequisite_chapters"]) >= 2
        for q in body["questions"]:
            assert "correct_answer" not in q
            assert "explanation" not in q
            assert q["lesson_slug"]
            assert q["lesson_title"]


def test_world_placement_fail_then_pass_unlocks_without_faking_lesson_progress(
    client: TestClient,  # noqa: F811
) -> None:
    headers = _register_headers(client, "placement_flow@example.com")
    w2_questions = build_world_placement_questions(2)
    assert len(w2_questions) == 12

    # 1. Fail attempt (all wrong)
    wrong_answers = {q["id"]: "__wrong_choice__" for q in w2_questions}
    fail_res = client.post(
        "/api/v1/path/worlds/2/placement/submit",
        json={"answers": wrong_answers},
        headers=headers,
    )
    assert fail_res.status_code == 200
    fr = fail_res.json()
    assert fr["passed"] is False
    assert fr["unlocked_world"] is False
    assert fr["xp_gained"] == 0
    assert len(fr["weak_lessons"]) >= 1
    assert len(fr["skill_breakdown"]) >= 1

    path_after_fail = client.get("/api/v1/path", headers=headers).json()
    assert path_after_fail["worlds"][1]["status"] == "locked"
    assert path_after_fail["worlds"][1]["placement_attempts"] == 1
    assert path_after_fail["chapters"][3]["status"] == "locked"

    # 2. Pass attempt (server truth)
    truth = {q["id"]: q["correct_answer"] for q in w2_questions}
    pass_res = client.post(
        "/api/v1/path/worlds/2/placement/submit",
        json={"answers": truth},
        headers=headers,
    )
    assert pass_res.status_code == 200
    pr = pass_res.json()
    assert pr["passed"] is True
    assert pr["score"] == 100
    assert pr["unlocked_world"] is True
    assert pr["xp_gained"] >= PLACEMENT_XP_REWARD

    # 3. Verify persistence across refresh AND that skipped World 1 lessons are NOT falsely marked completed
    path_after_pass = client.get("/api/v1/path", headers=headers).json()
    assert path_after_pass["current_chapter_number"] == 4
    w1, w2, w3, w4 = path_after_pass["worlds"]
    assert w1["completed_lessons"] == 0
    assert w1["status"] == "current"
    assert w2["status"] == "current"
    assert w2["unlocked_by_placement"] is True
    assert w2["placement_passed"] is True
    assert w2["placement_best_score"] == 100
    assert w3["status"] == "locked"
    assert w4["status"] == "locked"

    ch1 = path_after_pass["chapters"][0]
    ch4 = path_after_pass["chapters"][3]
    ch5 = path_after_pass["chapters"][4]
    assert ch1["completed_lessons"] == 0
    assert ch1["lessons"][0]["completed"] is False
    assert ch4["status"] == "current"
    assert ch4["unlocked_by_placement"] is True
    assert ch4["lessons"][0]["status"] == "current"
    assert ch4["lessons"][1]["status"] == "locked"
    assert ch5["status"] == "locked"

    # Lesson detail endpoint agrees with path unlock state
    ch4_first_slug = ch4["lessons"][0]["slug"]
    lesson_res = client.get(f"/api/v1/path/lessons/{ch4_first_slug}", headers=headers)
    assert lesson_res.status_code == 200
    assert lesson_res.json()["lesson"]["status"] == "current"

    # 4. Duplicate passing submit awards 0 extra XP (idempotent)
    dup_res = client.post(
        "/api/v1/path/worlds/2/placement/submit",
        json={"answers": truth},
        headers=headers,
    ).json()
    assert dup_res["passed"] is True
    assert dup_res["xp_gained"] == 0


def test_world_3_and_4_placement_unlock_independently(
    client: TestClient,  # noqa: F811
) -> None:
    headers = _register_headers(client, "placement_w34@example.com")

    for w_num, entry_ch in ((3, 7), (4, 9)):
        qs = build_world_placement_questions(w_num)
        truth = {q["id"]: q["correct_answer"] for q in qs}
        res = client.post(
            f"/api/v1/path/worlds/{w_num}/placement/submit",
            json={"answers": truth},
            headers=headers,
        )
        assert res.status_code == 200
        assert res.json()["passed"] is True
        assert res.json()["entry_chapter_number"] == entry_ch

    path = client.get("/api/v1/path", headers=headers).json()
    assert path["chapters"][6]["status"] == "current"
    assert path["chapters"][6]["unlocked_by_placement"] is True
    assert path["chapters"][8]["status"] == "current"
    assert path["chapters"][8]["unlocked_by_placement"] is True
    # Skipped intermediate chapters stay uncompleted
    assert path["chapters"][0]["completed_lessons"] == 0
    assert path["chapters"][5]["completed_lessons"] == 0
    assert path["chapters"][7]["completed_lessons"] == 0
