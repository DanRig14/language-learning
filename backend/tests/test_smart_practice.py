"""Tests for the Smart Learning Engine & Smart Practice sessions."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.main import app
from app.services.smart_practice import _priority_score_and_reason, map_card_mastery_status

client = TestClient(app)


def _register_and_auth() -> dict[str, str]:
    suffix = uuid.uuid4().hex[:10]
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": f"smart_{suffix}@example.com",
            "username": f"sm_{suffix}",
            "password": "TestPassword123!",
        },
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_mastery_status_never_marks_mastered_after_one_correct_answer():
    assert map_card_mastery_status(repetitions=0, interval_days=0, ease_factor=2.5, lapses=0) == "new"
    assert map_card_mastery_status(repetitions=1, interval_days=1, ease_factor=2.5, lapses=0) == "learning"
    assert map_card_mastery_status(repetitions=2, interval_days=6, ease_factor=2.5, lapses=0) == "developing"
    assert map_card_mastery_status(repetitions=3, interval_days=10, ease_factor=2.5, lapses=0) == "familiar"
    assert map_card_mastery_status(repetitions=5, interval_days=30, ease_factor=2.5, lapses=0) == "mastered"


def test_review_priority_ordering():
    overdue_s, _ = _priority_score_and_reason(
        is_overdue=True, overdue_days=2, miss_count=0, repetitions=1, interval_days=1, status="learning"
    )
    missed_s, _ = _priority_score_and_reason(
        is_overdue=False, overdue_days=0, miss_count=2, repetitions=2, interval_days=6, status="developing"
    )
    recent_s, _ = _priority_score_and_reason(
        is_overdue=False, overdue_days=0, miss_count=0, repetitions=1, interval_days=1, status="learning"
    )
    familiar_s, _ = _priority_score_and_reason(
        is_overdue=False, overdue_days=0, miss_count=0, repetitions=3, interval_days=12, status="familiar"
    )
    mastered_s, _ = _priority_score_and_reason(
        is_overdue=False, overdue_days=0, miss_count=0, repetitions=6, interval_days=40, status="mastered"
    )
    assert overdue_s > missed_s > recent_s > familiar_s > mastered_s


def test_smart_practice_all_presets_answer_comparison_and_recommendations():
    headers = _register_and_auth()

    for preset in ("quick_5", "balanced_10", "focused_15", "weakest_skills", "mixed_review", "listening"):
        res = client.post(
            "/api/v1/personalized/smart-practice",
            json={"preset": preset},
            headers=headers,
        )
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["preset"] == preset
        assert len(data["questions"]) >= 1
        assert data["purpose"]

    # Pick a kana question and submit a WRONG answer to verify comparative feedback + mistake tracking
    q = client.post(
        "/api/v1/personalized/smart-practice",
        json={"preset": "quick_5"},
        headers=headers,
    ).json()["questions"][0]
    wrong_opt = next(o for o in q["options"] if o != q["correct_answer"])

    ans = client.post(
        "/api/v1/personalized/smart-practice/answer",
        json={
            "domain": q["domain"],
            "item_id": q["item_id"],
            "question_format": q["question_format"],
            "prompt": q["prompt"],
            "japanese": q["japanese"],
            "reading": q["reading"],
            "expected_answer": q["correct_answer"],
            "user_answer": wrong_opt,
            "explanation": q["explanation"],
        },
        headers=headers,
    )
    assert ans.status_code == 200, ans.text
    ad = ans.json()
    assert ad["is_correct"] is False
    assert ad["should_retry"] is True
    assert ad["comparison_tip"]
    assert ad["updated_mastery_status"] != "mastered"

    # Recommendations should now reflect the active mistake and skill health
    rec = client.get("/api/v1/personalized/recommendations", headers=headers)
    assert rec.status_code == 200, rec.text
    rd = rec.json()
    assert rd["recommended_reason"]
    assert len(rd["skill_health"]) == 6
    assert rd["strongest_skill"] is not None
    assert rd["snapshot"]["active_mistakes_count"] >= 1
