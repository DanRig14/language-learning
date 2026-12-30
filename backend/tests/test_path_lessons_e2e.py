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

    # Completing Lesson 1 (no per-lesson mastery test gate) unlocks Lesson 2
    pass_res = client.post(
        f"/api/v1/path/lessons/{first_slug}/complete",
        headers=headers,
        json={"score": 90},
    ).json()
    assert pass_res["passed"] is True
    assert pass_res["xp_gained"] > 0

    r2_open = client.get(f"/api/v1/path/lessons/{second_slug}", headers=headers)
    assert r2_open.status_code == 200
    assert r2_open.json()["lesson"]["status"] == "current"

    # Complete Lesson 2 and verify Lesson 3 loads cleanly with full teaching & practice content
    l2_pass = client.post(
        f"/api/v1/path/lessons/{second_slug}/complete",
        headers=headers,
        json={"score": 85},
    )
    assert l2_pass.status_code == 200
    assert l2_pass.json()["passed"] is True

    third_slug = GUIDED_CHAPTERS[0]["lessons"][2]["slug"]
    r3_open = client.get(f"/api/v1/path/lessons/{third_slug}", headers=headers)
    assert r3_open.status_code == 200, f"Lesson 3 failed: {r3_open.text}"
    d3 = r3_open.json()
    assert d3["lesson"]["status"] == "current"
    assert len(d3["lesson"]["explanation_sections"]) >= 2
    assert len(d3["lesson"]["examples"]) >= 10
    assert len(d3["lesson"]["practice"]) >= 15


def test_every_lesson_endpoint_resolves_directly(client):
    headers = _auth_headers(client, "all_routes@example.com")
    for ch in GUIDED_CHAPTERS:
        for les in ch["lessons"]:
            res = client.get(f"/api/v1/path/lessons/{les['slug']}", headers=headers)
            assert res.status_code == 200, f"Failed fetching {les['slug']}"


def test_all_12_island_final_assessments_cover_every_lesson_with_no_kana_leaks(client):
    """Every island (1-12) has a ~20-minute (30-36Q) assessment covering every lesson with zero kana answer leaks."""
    headers = _auth_headers(client, "island_assess@example.com")
    for ch in GUIDED_CHAPTERS:
        ch_num = ch["chapter_number"]
        res = client.get(f"/api/v1/path/chapters/{ch_num}/assessment", headers=headers)
        assert res.status_code == 200, f"Island {ch_num} assessment failed: {res.text}"
        data = res.json()
        chal = data["challenge"]
        qs = chal["questions"]
        assert chal["estimated_minutes"] == 20
        assert 30 <= len(qs) <= 40, f"Island {ch_num} has {len(qs)} questions (expected 30-40 including cumulative review)"

        # Every single lesson in the island must contribute at least 1 question
        covered_slugs = {q["lesson_slug"] for q in qs if q.get("lesson_slug")}
        for les in ch["lessons"]:
            assert les["slug"] in covered_slugs, (
                f"Island {ch_num} assessment missing questions from {les['slug']}"
            )

        # Verify zero kana_recognition answer leaks (e.g. 'Which character is う (u)?')
        for q in qs:
            if q["question_type"] == "kana_recognition":
                ans = q["correct_answer"].strip()
                if ans and not ans.isascii():
                    assert ans not in q["question"], (
                        f"Kana answer leak in Island {ch_num}: {q['question']} (answer={ans})"
                    )


def test_typography_dashboard_layout_and_assessment_history_persistence(client):
    """Verify font_size, jp_font_size, dashboard_layout, reset, and island assessment history persist."""
    headers = _auth_headers(client, "prefs_dash@example.com")

    # 1. All four font sizes + separate Japanese size persist
    for sz in ("small", "default", "large", "xlarge"):
        r = client.patch(
            "/api/v1/engagement/settings",
            json={"font_size": sz, "jp_font_size": "xlarge"},
            headers=headers,
        )
        assert r.status_code == 200
        body = r.json()
        assert body["font_size"] == sz
        assert body["jp_font_size"] == "xlarge"

    # 2. Custom dashboard layout persists and restores default cleanly
    custom_layout = [
        {"id": "streak_card", "size": "small"},
        {"id": "srs_reminders", "size": "medium"},
        {"id": "weekly_progress", "size": "large"},
        {"id": "welcome_continue", "size": "full"},
    ]
    r_lay = client.patch(
        "/api/v1/engagement/settings",
        json={"dashboard_layout": custom_layout},
        headers=headers,
    )
    assert r_lay.status_code == 200
    assert r_lay.json()["dashboard_layout"] == custom_layout

    r_get = client.get("/api/v1/engagement/summary", headers=headers)
    assert r_get.status_code == 200
    assert r_get.json()["dashboard_layout"] == custom_layout
    assert r_get.json()["font_size"] == "xlarge"
    assert r_get.json()["jp_font_size"] == "xlarge"

    r_reset = client.patch(
        "/api/v1/engagement/settings",
        json={"reset_dashboard_layout": True},
        headers=headers,
    )
    assert r_reset.status_code == 200
    assert r_reset.json()["dashboard_layout"] is None

    # 3. Island assessment history records both failed and passed attempts
    chal_slug = GUIDED_CHAPTERS[0]["challenge"]["slug"]
    client.post(f"/api/v1/path/lessons/{chal_slug}/complete", json={"score": 55}, headers=headers)
    client.post(f"/api/v1/path/lessons/{chal_slug}/complete", json={"score": 88}, headers=headers)

    assess = client.get("/api/v1/path/chapters/1/assessment", headers=headers)
    assert assess.status_code == 200
    hist = assess.json()["attempts_history"]
    assert len(hist) >= 2
    assert hist[0]["score"] == 88 and hist[0]["passed"] is True
    assert hist[1]["score"] == 55 and hist[1]["passed"] is False
