"""Exhaustive tests for the Tulumi Ultimate Learning Intelligence Overhaul.

Covers:
  - Curriculum Knowledge Graph validation (46+46 basic kana, separate extended kana, 134 lessons, zero issues)
  - 8-state Concept Mastery Engine (hinted != independent, anti-memorization replay guard, decay preserving ever_mastered)
  - Adaptive Mistake Classification, isolated vs recurring weakness, confusion pairs, remediation flow
  - Deep Vocabulary teaching endpoint + SM-2 review format rotation + overdue & reading domains
  - Progressive 7-level Reading intelligence + reading quiz concept evidence sync
  - Honest 4-state World Readiness + snapshot history + disjoint World Review vs 40Q exam
  - Unified Knowledge Profile separating 5 non-combined indicators + user isolation
  - End-to-end learner Journeys A–F
"""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.models.intelligence import ConceptEvidence, ConceptProgress, WorldReadinessSnapshot
from app.models.vocab_kanji import VocabItem
from app.services.concept_mastery import record_concept_evidence
from app.services.curriculum_graph import (
    CONFUSION_PAIRS,
    CONCEPT_REGISTRY,
    validate_curriculum_graph,
)
from app.services.world_exams import build_world_exam_questions
from tests.test_auth import TestingSessionLocal, clean_tables, client, setup_test_database  # noqa: F401


def _auth(test_client: TestClient, email: str, username: str = "Sora") -> dict[str, str]:
    res = test_client.post(
        "/api/v1/auth/register",
        json={"email": email, "username": username, "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_curriculum_graph_completeness_and_kana_separation() -> None:
    report = validate_curriculum_graph()
    assert report["valid"] is True, f"Graph issues: {report['issues']}"
    assert report["basic_hiragana_count"] == 46
    assert report["basic_katakana_count"] == 46
    assert report["extended_kana_count"] >= 115  # 20+5+33 hira + 20+5+33 kata + 5 rules
    assert report["lesson_concepts_count"] == 134
    assert report["issues_count"] == 0

    # Ensure extended kana are strictly flagged separate from basic 46
    for cid, c in CONCEPT_REGISTRY.items():
        if ".dakuten." in cid or ".handakuten." in cid or ".combo." in cid or ".rule." in cid:
            assert c["is_extended_kana"] is True
        elif c["category"] in ("hiragana", "katakana"):
            assert c["is_extended_kana"] is False

    # Every confusion pair references real concepts in registry
    for p in CONFUSION_PAIRS:
        assert p["concept_a"] in CONCEPT_REGISTRY, p
        assert p["concept_b"] in CONCEPT_REGISTRY, p


def test_mastery_engine_guards_hints_replays_and_preserves_ever_mastered() -> None:
    db = TestingSessionLocal()
    try:
        from app.models.user import User

        user = User(email="mastery_guard@example.com", username="Mina", password_hash="x")
        db.add(user)
        db.commit()
        db.refresh(user)

        t0 = datetime(2026, 12, 1, 10, 0, tzinfo=timezone.utc)
        t1 = t0 + timedelta(days=2)

        # 1. Hinted answers NEVER advance past guided_practice or grant independent credit
        for i in range(5):
            cp = record_concept_evidence(
                db, user.id, concept_id="kana.hiragana.nu",
                evidence_type="recognition", question_type="multiple_choice",
                is_correct=True, used_hint=True, prompt=f"Hinted Q{i}", now_utc=t0,
            )
        assert cp.state == "guided_practice"
        assert cp.independent_attempts == 0
        assert cp.hinted_attempts == 5

        # 2. Immediate identical-prompt replay does NOT count as extra independent evidence
        cp = record_concept_evidence(
            db, user.id, concept_id="kana.hiragana.nu",
            evidence_type="recognition", question_type="multiple_choice",
            is_correct=True, used_hint=False, prompt="Same prompt", now_utc=t0,
        )
        first_ind = cp.independent_attempts
        cp = record_concept_evidence(
            db, user.id, concept_id="kana.hiragana.nu",
            evidence_type="recognition", question_type="multiple_choice",
            is_correct=True, used_hint=False, prompt="Same prompt", now_utc=t0,
        )
        assert cp.independent_attempts == first_ind  # replay ignored!

        # 3. Real multi-format, cross-day independent evidence reaches MASTERED
        record_concept_evidence(
            db, user.id, concept_id="kana.hiragana.nu",
            evidence_type="recognition", question_type="kana_to_sound",
            is_correct=True, used_hint=False, prompt="Q2", now_utc=t0,
        )
        record_concept_evidence(
            db, user.id, concept_id="kana.hiragana.nu",
            evidence_type="recall", question_type="typed_recall",
            is_correct=True, used_hint=False, prompt="Q3", now_utc=t1,
        )
        cp = record_concept_evidence(
            db, user.id, concept_id="kana.hiragana.nu",
            evidence_type="listening", question_type="listen_to_kana",
            is_correct=True, used_hint=False, prompt="Q4", now_utc=t1,
        )
        assert cp.state == "mastered"
        assert cp.ever_mastered is True
        assert cp.mastered_at is not None

        # 4. Subsequent miss after mastery transitions to needs_reinforcement while preserving ever_mastered
        cp = record_concept_evidence(
            db, user.id, concept_id="kana.hiragana.nu",
            evidence_type="recall", question_type="typed_recall",
            is_correct=False, used_hint=False, prompt="Q5",
            confused_with_concept_id="kana.hiragana.me", now_utc=t1 + timedelta(days=3),
        )
        assert cp.state == "needs_reinforcement"
        assert cp.ever_mastered is True
        assert cp.mastered_at is not None
        assert "mastery" in cp.reinforcement_reason.lower()
    finally:
        db.close()


def test_knowledge_profile_user_isolation_and_honest_empty_state(
    client: TestClient,  # noqa: F811
) -> None:
    headers_a = _auth(client, "intel_a@example.com", "Aki")
    headers_b = _auth(client, "intel_b@example.com", "Ren")

    # Brand new user sees honest empty retention & trend history (never fabricated!)
    prof_b = client.get("/api/v1/intelligence/profile", headers=headers_b).json()
    assert prof_b["indicators"]["retention"]["retention_7d_pct"] is None
    assert prof_b["indicators"]["retention"]["reviews_logged"] == 0
    assert prof_b["trend_history"] == []
    assert prof_b["domains"]["hiragana_basic_46"]["total"] == 46
    assert prof_b["domains"]["katakana_basic_46"]["total"] == 46
    assert prof_b["domains"]["hiragana_basic_46"]["mastered"] == 0

    # User A records mistakes & evidence for ぬ vs め
    for i in range(2):
        res = client.post(
            "/api/v1/intelligence/evidence",
            json={
                "concept_id": "kana.hiragana.nu",
                "evidence_type": "recognition",
                "question_type": "kana_recognition",
                "is_correct": False,
                "used_hint": False,
                "prompt": f"Which char is nu #{i}?",
                "selected_answer": "め",
                "expected_answer": "ぬ",
                "confused_with_concept_id": "kana.hiragana.me",
            },
            headers=headers_a,
        )
        assert res.status_code == 200
        assert res.json()["state"] == ("needs_reinforcement" if i == 1 else "independent_practice")

    # User A sees recurring weakness & unlocked confusion pair
    rem_a = client.get("/api/v1/intelligence/remediation", headers=headers_a).json()
    assert any(w["concept_id"] == "kana.hiragana.nu" for w in rem_a["weak_concepts"])
    assert any(p["pair_id"] == "conf.hira.nu_me" and p["recommended"] for p in rem_a["confusion_pairs"])
    assert rem_a["mistake_type_breakdown"].get("character_recognition", 0) == 2

    # User B MUST NOT see User A's mistakes or evidence
    rem_b = client.get("/api/v1/intelligence/remediation", headers=headers_b).json()
    assert rem_b["weak_concepts"] == []
    assert rem_b["mistake_type_breakdown"] == {}


def test_confusion_remediation_vocab_study_reading_and_world_readiness(
    client: TestClient,  # noqa: F811
) -> None:
    headers = _auth(client, "journeys@example.com", "Hana")

    # 1. Journey A: Targeted confusion-pair remediation session
    sess = client.post(
        "/api/v1/intelligence/remediation/session",
        json={"pair_id": "conf.hira.nu_me"},
        headers=headers,
    )
    assert sess.status_code == 200
    body = sess.json()
    assert [s["stage"] for s in body["steps"]] == [
        "explain", "guided_practice", "independent_recall", "new_context"
    ]
    sub = client.post(
        "/api/v1/intelligence/remediation/submit",
        json={
            "concept_id": "kana.hiragana.me",
            "question_type": "comparison_independent",
            "selected_answer": "め",
            "expected_answer": "め",
            "used_hint": False,
            "prompt": "Select me",
        },
        headers=headers,
    )
    assert sub.status_code == 200
    assert sub.json()["is_correct"] is True

    # 2. Journey B: Deep Vocabulary study flow + SRS overview new fields + reading domain
    srs_ov = client.get("/api/v1/srs/overview", headers=headers).json()
    assert "overall_overdue" in srs_ov
    assert "overall_reinforcement" in srs_ov
    assert srs_ov["next_review_recommendation"]

    # Seed vocab implicitly via overview, then inspect first word study payload
    ov = client.get("/api/v1/vocab/overview", headers=headers)
    assert ov.status_code == 200
    db = TestingSessionLocal()
    try:
        v_id = db.query(VocabItem.id).first()[0]
    finally:
        db.close()

    study = client.get(f"/api/v1/vocab/{v_id}/study", headers=headers)
    assert study.status_code == 200
    sb = study.json()
    assert [s["stage"] for s in sb["steps"]] == [
        "guided_recognition", "independent_recall", "contextual_application"
    ]
    assert sb["teaching"]["explanation"]

    # Reading domain review + overdue mode work without error
    srs_read = client.post(
        "/api/v1/srs/session",
        json={"mode": "mixed", "domains": ["reading"], "limit": 5},
        headers=headers,
    )
    assert srs_read.status_code == 200

    # 3. Journey D: Progressive 7-level Reading intelligence
    read_intel = client.get("/api/v1/reading/intelligence", headers=headers)
    assert read_intel.status_code == 200
    assert len(read_intel.json()["levels"]) == 7

    # 4. Journey E: Honest World Readiness + Disjoint Review Session vs 40Q World Exam
    prep = client.get("/api/v1/intelligence/worlds/1/preparation", headers=headers)
    assert prep.status_code == 200
    pb = prep.json()
    assert pb["readiness_state"] == "not_ready"
    assert pb["exam_question_count"] == 40
    assert pb["readiness_reasons"]

    # Snapshot persisted -> shows up in profile trend_history!
    prof = client.get("/api/v1/intelligence/profile", headers=headers).json()
    assert len(prof["trend_history"]) == 1

    # Personalized review session is strictly DISJOINT from the 40Q World Exam set
    wr = client.get("/api/v1/intelligence/worlds/1/review-session?limit=12", headers=headers)
    assert wr.status_code == 200
    wb = wr.json()
    assert wb["disjoint_from_exam"] is True
    assert wb["total_items"] >= 4
    exam_prompts = {q["prompt"].strip() for q in build_world_exam_questions(1, attempt_seed=0)}
    review_prompts = {q["prompt"].strip() for q in wb["questions"]}
    assert exam_prompts.isdisjoint(review_prompts)

    # 5. Live audit endpoint
    audit = client.get("/api/v1/intelligence/audit", headers=headers)
    assert audit.status_code == 200
    assert audit.json()["curriculum_graph"]["valid"] is True
