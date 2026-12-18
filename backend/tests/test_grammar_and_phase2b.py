"""Tests for Phase 2b Educational Quality Upgrade, Grammar KB, and Vocab Display Preference."""

from fastapi.testclient import TestClient

from app.data.learning_path_seed import GUIDED_CHAPTERS
from tests.test_auth import client  # noqa: F401


def _auth_headers(client, email: str = "phase2b@example.com") -> dict[str, str]:
    client.post(
        "/api/v1/auth/register",
        json={"username": "phase2buser", "email": email, "password": "password123"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "password123"},
    )
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_all_12_chapters_full_teaching_mode_and_chapter_challenges():
    assert len(GUIDED_CHAPTERS) == 12
    total_lessons = 0
    seen_slugs: set[str] = set()
    for idx, ch in enumerate(GUIDED_CHAPTERS, start=1):
        assert ch["chapter_number"] == idx
        assert 10 <= len(ch["lessons"]) <= 15, f"Ch.{idx} lesson count out of 10-15 range"
        assert "challenge" in ch
        assert ch["challenge"]["passing_score"] == 75
        assert len(ch["challenge"]["questions"]) >= 6
        for les in ch["lessons"]:
            total_lessons += 1
            assert les["slug"] not in seen_slugs, f"Duplicate slug {les['slug']}"
            seen_slugs.add(les["slug"])
            assert len(les["examples"]) >= 10, f"{les['slug']} has < 10 examples"
            assert len(les["objectives"]) >= 2, f"{les['slug']} missing objectives"
            assert les.get("introduction"), f"{les['slug']} missing introduction"
            assert len(les.get("explanation_sections", [])) >= 1, f"{les['slug']} missing sections"
            assert les.get("lesson_summary"), f"{les['slug']} missing summary"
            assert len(les.get("concept_review", [])) >= 2, f"{les['slug']} missing concept_review"
            assert len(les.get("practice", [])) >= 1, f"{les['slug']} missing warm-up practice"
            assert len(les["quiz"]) >= 4, f"{les['slug']} has < 4 quiz items"
            assert les["passing_score"] == 75
    assert total_lessons == 134


def test_passing_threshold_node_locking_and_replay_preserves_high_score(client):
    headers = _auth_headers(client, "threshold@example.com")

    path = client.get("/api/v1/path", headers=headers).json()
    ch1 = path["chapters"][0]
    ch2 = path["chapters"][1]
    assert ch1["status"] == "current"
    assert ch2["status"] == "locked"
    assert ch1["lessons"][0]["status"] == "current"
    assert ch1["lessons"][1]["status"] == "locked"

    # Individual lesson completes without a per-lesson mastery test gate and unlocks 1.2
    pass_res = client.post(
        f"/api/v1/path/lessons/{ch1['lessons'][0]['slug']}/complete",
        json={"score": 100},
        headers=headers,
    ).json()
    assert pass_res["passed"] is True
    assert pass_res["xp_gained"] > 0

    path_after_pass = client.get("/api/v1/path", headers=headers).json()
    assert path_after_pass["chapters"][0]["lessons"][0]["completed"] is True
    assert path_after_pass["chapters"][0]["lessons"][1]["status"] == "current"
    assert path_after_pass["chapters"][1]["status"] == "locked"

    # Replay with lower score preserves highest score (100)
    replay_res = client.post(
        f"/api/v1/path/lessons/{ch1['lessons'][0]['slug']}/complete",
        json={"score": 75},
        headers=headers,
    ).json()
    assert replay_res["passed"] is True
    path_after_replay = client.get("/api/v1/path", headers=headers).json()
    assert path_after_replay["chapters"][0]["lessons"][0]["score"] == 100

    # Island final assessment enforces the 75% passing threshold
    chal_slug = ch1["challenge"]["slug"]
    chal_fail = client.post(
        f"/api/v1/path/lessons/{chal_slug}/complete",
        json={"score": 50},
        headers=headers,
    ).json()
    assert chal_fail["passed"] is False
    assert chal_fail["xp_gained"] == 0

    chal_pass = client.post(
        f"/api/v1/path/lessons/{chal_slug}/complete",
        json={"score": 85},
        headers=headers,
    ).json()
    assert chal_pass["passed"] is True
    assert chal_pass["xp_gained"] > 0


def test_grammar_kb_resources_and_vocab_display_preference(client):
    headers = _auth_headers(client, "grammar@example.com")

    # Resources Used endpoint
    sources = client.get("/api/v1/grammar/sources", headers=headers)
    assert sources.status_code == 200
    assert len(sources.json()) >= 5

    # Unified Grammar KB N5-N1
    points = client.get("/api/v1/grammar", headers=headers).json()
    assert len(points) >= 20
    slugs = [p["slug"] for p in points]
    assert len(slugs) == len(set(slugs))  # No duplicate entries

    detail = client.get("/api/v1/grammar/wa-topic-particle", headers=headers).json()
    assert len(detail["examples"]) >= 3
    assert len(detail["comparisons"]) >= 1

    study = client.post("/api/v1/grammar/wa-topic-particle/study", headers=headers).json()
    assert study["mastery_level"] == 1
    assert study["xp_gained"] >= 10

    # Vocab display preference
    summary = client.get("/api/v1/engagement/summary", headers=headers).json()
    assert summary["vocab_display_mode"] == "kana_first"

    updated = client.patch(
        "/api/v1/engagement/settings",
        json={"vocab_display_mode": "furigana"},
        headers=headers,
    ).json()
    assert updated["vocab_display_mode"] == "furigana"
