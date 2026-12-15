"""End-to-end tests for Step-by-Step Learning Path Lessons, 10/15/10 Depth, and Mid-Lesson Persistence."""

from app.data.learning_path_seed import GUIDED_CHAPTERS
from tests.test_auth import client  # noqa: F401


def _auth_headers(client, email: str = "lessons_e2e@example.com") -> dict[str, str]:
    client.post(
        "/api/v1/auth/register",
        json={"username": "lessonlearner", "email": email, "password": "password123"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "password123"},
    )
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_every_single_lesson_across_all_12_chapters_has_full_depth(client):
    headers = _auth_headers(client, "all_134@example.com")
    path_res = client.get("/api/v1/path", headers=headers)
    assert path_res.status_code == 200
    chapters = path_res.json()["chapters"]
    assert len(chapters) == 12

    total_checked = 0
    for ch in chapters:
        assert len(ch["lessons"]) >= 10
        for les in ch["lessons"]:
            total_checked += 1
            assert len(les["explanation_sections"]) >= 2, f"{les['slug']} missing sections"
            assert len(les["examples"]) >= 10, f"{les['slug']} has < 10 examples"
            assert len(les["practice"]) >= 15, f"{les['slug']} has < 15 practice items"
            assert len(les["quiz"]) >= 10, f"{les['slug']} has < 10 assessment questions"
            assert les["passing_score"] == 75
            practice_types = {p["question_type"] for p in les["practice"]}
            assert len(practice_types) >= 2, f"{les['slug']} practice lacks variety"

    assert total_checked == 134


def test_lesson_route_mid_lesson_persistence_non_duplicate_xp_and_unlocking(client):
    headers = _auth_headers(client, "resume_e2e@example.com")

    # Fetch first lesson via dedicated route (must be unlocked and contain full content)
    first_slug = GUIDED_CHAPTERS[0]["lessons"][0]["slug"]
    second_slug = GUIDED_CHAPTERS[0]["lessons"][1]["slug"]

    r1 = client.get(f"/api/v1/path/lessons/{first_slug}", headers=headers)
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["lesson"]["slug"] == first_slug
    assert d1["lesson"]["status"] == "current"
    assert d1["next_lesson_slug"] == second_slug
    assert len(d1["lesson"]["examples"]) >= 10
    assert len(d1["lesson"]["practice"]) >= 15
    assert len(d1["lesson"]["quiz"]) >= 10

    # Exit halfway through: save step 8, practice answers, and award step 0 XP once
    s1 = client.put(
        f"/api/v1/path/lessons/{first_slug}/state",
        headers=headers,
        json={
            "current_step": 8,
            "total_steps": 30,
            "practice_answers": {"0": d1["lesson"]["practice"][0]["correct_answer"]},
            "assessment_answers": {},
            "newly_awarded_practice_index": 0,
        },
    )
    assert s1.status_code == 200
    assert s1.json()["xp_gained"] == 2
    xp_after_first = s1.json()["total_xp"]

    # Repeat awarding same practice index -> NO duplicate XP!
    s_dup = client.put(
        f"/api/v1/path/lessons/{first_slug}/state",
        headers=headers,
        json={
            "current_step": 8,
            "total_steps": 30,
            "practice_answers": {"0": d1["lesson"]["practice"][0]["correct_answer"]},
            "assessment_answers": {},
            "newly_awarded_practice_index": 0,
        },
    )
    assert s_dup.status_code == 200
    assert s_dup.json()["xp_gained"] == 0
    assert s_dup.json()["total_xp"] == xp_after_first

    # Re-open Lesson 1: exact step & answers resume cleanly!
    resumed = client.get(f"/api/v1/path/lessons/{first_slug}", headers=headers).json()
    assert resumed["session_state"]["current_step"] == 8
    assert resumed["session_state"]["practice_answers"]["0"] == d1["lesson"]["practice"][0]["correct_answer"]

    # Second lesson must still be locked before passing Lesson 1 assessment
    r2_locked = client.get(f"/api/v1/path/lessons/{second_slug}", headers=headers).json()
    assert r2_locked["lesson"]["status"] == "locked"
    assert r2_locked["prerequisite_title"] == d1["lesson"]["title"]

    # Failing assessment (< 75%) keeps Lesson 2 locked
    fail_res = client.post(
        f"/api/v1/path/lessons/{first_slug}/complete",
        headers=headers,
        json={"score": 60},
    ).json()
    assert fail_res["passed"] is False

    # Passing assessment (>= 75%) completes Lesson 1, resets resume pointer, and unlocks Lesson 2
    pass_res = client.post(
        f"/api/v1/path/lessons/{first_slug}/complete",
        headers=headers,
        json={"score": 90},
    ).json()
    assert pass_res["passed"] is True
    assert pass_res["xp_gained"] > 0

    r2_open = client.get(f"/api/v1/path/lessons/{second_slug}", headers=headers).json()
    assert r2_open["lesson"]["status"] == "current"


def test_every_lesson_endpoint_resolves_directly(client):
    headers = _auth_headers(client, "all_routes@example.com")
    for ch in GUIDED_CHAPTERS:
        for les in ch["lessons"]:
            res = client.get(f"/api/v1/path/lessons/{les['slug']}", headers=headers)
            assert res.status_code == 200, f"Failed fetching {les['slug']}"
