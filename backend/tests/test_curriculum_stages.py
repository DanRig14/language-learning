"""Validation tests for Tulumi's 10-Stage Curriculum Blueprint & N5 grammar quality."""

from fastapi.testclient import TestClient

from app.data.curriculum_stages import CURRICULUM_STAGES, PROGRESSION_PHASES
from app.data.grammar_kb_seed import GRAMMAR_POINTS_SEED
from app.data.immersion_scenarios import IMMERSION_SCENARIOS
from app.data.learning_path_seed import GUIDED_CHAPTERS
from tests.test_auth import client  # noqa: F401


def _register_headers(test_client: TestClient, email: str) -> dict[str, str]:
    res = test_client.post(
        "/api/v1/auth/register",
        json={"email": email, "username": "Kenji", "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_ten_stage_curriculum_blueprint_dependencies_and_slugs() -> None:
    assert len(CURRICULUM_STAGES) == 10
    valid_chapters = {c["chapter_number"] for c in GUIDED_CHAPTERS}
    valid_lessons = {l["slug"] for c in GUIDED_CHAPTERS for l in c["lessons"]}
    valid_missions = {s["slug"] for s in IMMERSION_SCENARIOS}

    covered_chapters: set[int] = set()
    stage_nums = [s["stage_number"] for s in CURRICULUM_STAGES]
    assert stage_nums == list(range(1, 11))

    for st in CURRICULUM_STAGES:
        assert st["progression_phase"] in PROGRESSION_PHASES
        assert st["goal"].strip() != ""
        assert st["milestone_statement"].strip() != ""
        # Prerequisites must reference strictly earlier valid stages
        for prereq in st["prerequisite_stages"]:
            assert 1 <= prereq < st["stage_number"]
        for ch_num in st["chapter_numbers"]:
            assert ch_num in valid_chapters
            covered_chapters.add(ch_num)
        for slug in st["lesson_slugs"]:
            assert slug in valid_lessons, f"Missing lesson slug in Stage {st['stage_number']}: {slug}"
        for m_slug in st["linked_missions"]:
            assert m_slug in valid_missions, f"Missing mission slug in Stage {st['stage_number']}: {m_slug}"

    # Every existing chapter 1..12 must belong to at least one stage
    assert covered_chapters == valid_chapters


def test_all_134_lessons_enforce_teaching_before_testing() -> None:
    total = 0
    for ch in GUIDED_CHAPTERS:
        for les in ch["lessons"]:
            total += 1
            assert len(les.get("objectives", [])) >= 1, f"No objectives in {les['slug']}"
            has_teaching = bool(les.get("introduction")) or len(les.get("explanation_sections", [])) > 0
            assert has_teaching, f"No teaching content in {les['slug']}"
            assert len(les.get("examples", [])) >= 1, f"No examples in {les['slug']}"
            assert len(les.get("quiz", [])) >= 1, f"No quiz in {les['slug']}"
    assert total == 134


def test_all_grammar_points_have_common_mistakes() -> None:
    assert len(GRAMMAR_POINTS_SEED) == 53
    for g in GRAMMAR_POINTS_SEED:
        cms = g.get("common_mistakes", [])
        assert len(cms) >= 1, f"Grammar point missing common_mistakes: {g['slug']}"
        for cm in cms:
            assert cm.get("wrong", "").strip() != ""
            assert cm.get("right", "").strip() != ""
            assert cm.get("why", "").strip() != ""


def test_lesson_mistake_log_feeds_mistake_notebook(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "mistake_log@example.com")

    res = client.post(
        "/api/v1/mistakes/log",
        json={
            "item_type": "grammar",
            "item_key": "lesson:ch4-word-order-dropping:p0",
            "source_item_id": "ch4-word-order-dropping:p0",
            "prompt": "Pick the correct particle",
            "japanese": "わたし＿＿がくせいです",
            "reading": "わたし がくせいです",
            "expected_answer": "は",
            "user_answer": "を",
            "explanation": "Use は to mark the topic of a state sentence.",
            "jlpt_level": 5,
            "category": "ch4-word-order-dropping",
        },
        headers=headers,
    )
    assert res.status_code == 200
    assert res.json()["recorded"] is True

    nb = client.get("/api/v1/mistakes", headers=headers).json()
    assert nb["summary"]["total"] == 1
    assert nb["items"][0]["item_key"] == "lesson:ch4-word-order-dropping:p0"
    assert nb["items"][0]["status"] == "needs_review"


def test_daily_routine_prioritizes_reading_and_listening_over_speaking(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "routine_priority@example.com")

    plan = client.patch(
        "/api/v1/engagement/routine/goal",
        json={"minutes": 30},
        headers=headers,
    ).json()
    categories = [a["category"] for a in plan["activities"]]
    assert "learn" in categories
    assert "review" in categories
    assert "reading" in categories
    assert "listen" in categories
    assert "speak" not in categories


def test_path_api_returns_live_stage_progress_and_preserves_milestones(client: TestClient) -> None:  # noqa: F811
    headers = _register_headers(client, "stages_progress@example.com")

    res = client.get("/api/v1/path", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert len(data["stages"]) == 10
    assert data["stages"][0]["status"] == "current"
    assert data["stages"][0]["milestone_unlocked"] is False
    assert data["stages"][0]["completed_lessons"] == 0

    # Complete both Stage 1 lessons — Stage 1 unlocks honestly, Stage 2 stays in progress
    for slug in ("ch1-hiragana-vowels", "ch1-hiragana-sokuon-long"):
        c = client.post(
            f"/api/v1/path/lessons/{slug}/complete",
            json={"score": 100},
            headers=headers,
        )
        assert c.status_code == 200

    after = client.get("/api/v1/path", headers=headers).json()
    st1 = after["stages"][0]
    st2 = after["stages"][1]
    assert st1["status"] == "completed"
    assert st1["milestone_unlocked"] is True
    assert st1["progress_pct"] == 100
    assert st2["status"] == "current"
    assert st2["completed_lessons"] == 2
    assert st2["milestone_unlocked"] is False
