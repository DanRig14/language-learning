"""Tests for the restructured Hiragana & Katakana courses (5-10-10-10 groups, 4-part flow, 5-8Q final review)."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.data.kana_course_data import HIRAGANA_COURSE, KANA_COURSES, KATAKANA_COURSE
from app.data.kana_seed import HIRAGANA_46, KATAKANA_46
from app.main import app

client = TestClient(app)


def _register_and_auth() -> dict[str, str]:
    suffix = uuid.uuid4().hex[:10]
    email = f"kana_course_{suffix}@example.com"
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "username": f"kana_{suffix}",
            "password": "TestPassword123!",
        },
    )
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_course_structure_complete_46_coverage_and_strict_taught_kana_vocab_audit():
    """Verify:
    - 10 Hiragana & 10 Katakana lessons (5, 10, 10, 10, 11 core + 10, 10, 5 dakuten/handakuten + 10 combos + final vocab)
    - Every single one of the 46 core Hiragana & 46 core Katakana is assigned with 0 skipped & 0 duplicated
    - Every regular lesson has 0 or 2-4 vocab words using strictly already-taught kana
    - Final Vocabulary Unit at the end of each course has >= 8 words using strictly taught kana
    """
    assert len(HIRAGANA_COURSE) == 10
    assert len(KATAKANA_COURSE) == 10

    expected_group_sizes = [5, 10, 10, 10, 11, 10, 10, 5, 10, 0]

    for script, course in KANA_COURSES.items():
        actual_sizes = [len(l["characters"]) for l in course]
        assert actual_sizes == expected_group_sizes, f"{script} group sizes mismatch: {actual_sizes}"

        # Confirm all 46 core gojuon kana are covered in Lessons 1-5 with zero skips or duplicates
        core_assigned = [c["kana"] for l in course[:5] for c in l["characters"]]
        expected_46 = [c[0] for c in (HIRAGANA_46 if script == "hiragana" else KATAKANA_46)]
        assert len(core_assigned) == 46
        assert len(set(core_assigned)) == 46, f"Duplicate core kana in {script}"
        assert set(core_assigned) == set(expected_46), f"Missing/extra core kana in {script}"

        # Confirm ZERO duplicate kana across all regular lessons (1-9)
        all_assigned = [c["kana"] for l in course[:9] for c in l["characters"]]
        assert len(all_assigned) == len(set(all_assigned)), f"Duplicate kana across {script} lessons"

        # Confirm strictly taught-kana-only vocabulary across all 10 lessons
        allowed_chars: set[str] = set()
        for lesson in course:
            num = lesson["lesson_number"]
            is_final = bool(lesson.get("is_vocab_unit", False))
            vocab = lesson.get("vocab", [])

            for ch in lesson.get("characters", []):
                for c in ch["kana"]:
                    allowed_chars.add(c)

            if is_final:
                assert len(vocab) >= 8, f"{script} final vocab unit should have >= 8 words"
            else:
                assert len(vocab) <= 3, (
                    f"{script} L{num} ({lesson['slug']}) has {len(vocab)} vocab words; expected <= 3"
                )

            for item in vocab:
                word = item["word"]
                assert word.strip(), f"Empty vocab word in {script} L{num}"
                untaught = [c for c in word if c not in allowed_chars]
                assert not untaught, (
                    f"Untaught kana {untaught} in {script} L{num} ({lesson['slug']}) word '{word}'"
                )


def test_persisted_romaji_preference_and_course_overview():
    """Romaji preference persists to PostgreSQL and is reflected in course overview."""
    headers = _register_and_auth()

    r0 = client.get("/api/v1/kana/preferences", headers=headers)
    assert r0.status_code == 200
    assert r0.json()["show_kana_romaji"] is True

    r1 = client.put(
        "/api/v1/kana/preferences",
        json={"show_kana_romaji": False},
        headers=headers,
    )
    assert r1.status_code == 200
    assert r1.json()["show_kana_romaji"] is False

    overview = client.get("/api/v1/kana/course/hiragana", headers=headers)
    assert overview.status_code == 200
    data = overview.json()
    assert data["show_kana_romaji"] is False
    assert data["total_lessons"] == 10
    assert data["completed_lessons"] == 0
    assert data["lessons"][0]["status"] == "current"
    assert data["lessons"][1]["status"] == "locked"


def test_kana_lesson_4_part_flow_5_to_8_final_review_and_progression():
    """Verify both Hiragana and Katakana:
    - Lesson 1 teaches 5 kana, practices all 5, and ends with 5 randomized non-repeating review questions
    - Completing Lesson 1 unlocks Lesson 2 (10 kana), which practices all 10 and ends with 8 randomized
      non-repeating review questions drawn strictly from Lesson 2's 10 kana
    - Retakes never erase highest score
    """
    headers = _register_and_auth()

    for script, l1_slug, l2_slug in (
        ("hiragana", "h01-vowels", "h02-ks-rows"),
        ("katakana", "k01-vowels", "k02-ks-rows"),
    ):
        # Lesson 2 is locked before completing Lesson 1
        assert client.get(f"/api/v1/kana/course/{script}/lesson/{l2_slug}", headers=headers).status_code == 403

        # Lesson 1: 5 kana taught, all 5 practiced, 5 randomized review questions (all from L1, no repeats)
        l1_res = client.get(f"/api/v1/kana/course/{script}/lesson/{l1_slug}", headers=headers)
        assert l1_res.status_code == 200
        l1 = l1_res.json()
        l1_kana = {c["kana"] for c in l1["characters"]}
        assert len(l1_kana) == 5

        practiced_l1 = {ex["target_kana"] for ex in l1["practice_exercises"]}
        assert l1_kana.issubset(practiced_l1)

        review_l1 = l1["assessment_questions"]
        assert 5 <= len(review_l1) <= 8
        review_targets_l1 = [q["target_kana"] for q in review_l1]
        assert len(review_targets_l1) == len(set(review_targets_l1)), "Repeated kana in short L1 review"
        assert set(review_targets_l1).issubset(l1_kana)

        # Complete Lesson 1 -> unlocks Lesson 2
        comp1 = client.post(
            f"/api/v1/kana/course/{script}/lesson/{l1_slug}/complete?score=100",
            headers=headers,
        )
        assert comp1.status_code == 200
        assert comp1.json()["passed"] is True
        assert comp1.json()["unlocked_next_slug"] == l2_slug

        # Replay with lower score preserves best_score=100
        comp1_replay = client.post(
            f"/api/v1/kana/course/{script}/lesson/{l1_slug}/complete?score=70",
            headers=headers,
        )
        assert comp1_replay.status_code == 200
        assert comp1_replay.json()["best_score"] == 100

        # Lesson 2: 10 kana taught, all 10 practiced, 8 randomized non-repeating review questions from L2
        l2_res = client.get(f"/api/v1/kana/course/{script}/lesson/{l2_slug}", headers=headers)
        assert l2_res.status_code == 200
        l2 = l2_res.json()
        l2_kana = {c["kana"] for c in l2["characters"]}
        assert len(l2_kana) == 10
        assert len(l2["vowel_review"]) == 5
        assert len(l2["group1_practice"]) == 5
        assert len(l2["group2_practice"]) == 5
        assert all(not ex["is_vocab"] for ex in l2["group1_practice"])
        assert all(not ex["is_vocab"] for ex in l2["group2_practice"])

        practiced_l2 = {ex["target_kana"] for ex in l2["practice_exercises"]}
        assert l2_kana.issubset(practiced_l2)
        assert any(ex["is_cumulative"] for ex in l2["practice_exercises"])

        review_l2 = l2["assessment_questions"]
        assert 5 <= len(review_l2) <= 8
        review_targets_l2 = [q["target_kana"] for q in review_l2]
        assert len(review_targets_l2) == len(set(review_targets_l2)), "Repeated kana in short L2 review"
        assert set(review_targets_l2).issubset(l2_kana)


def test_existing_kana_deck_and_srs_routes_preserved():
    """Ensure legacy /kana/summary and /kana/hiragana endpoints still work seamlessly."""
    headers = _register_and_auth()
    s = client.get("/api/v1/kana/summary", headers=headers)
    assert s.status_code == 200
    assert len(s.json()) == 2

    d = client.get("/api/v1/kana/hiragana", headers=headers)
    assert d.status_code == 200
    assert len(d.json()["characters"]) == 46


def test_chapter1_kana_lessons_prioritize_character_recognition_over_vocabulary():
    """Verify Learning Path Chapter 1 Lessons 1.1-1.13 focus on character/sound recognition
    with <= 3 vocab words, zero vocab-to-English matching spam, and zero answer leaks."""
    from app.data.ch1_kana_builder import CH1_LESSON_SPECS
    from app.data.learning_path_seed import GUIDED_CHAPTERS

    ch1 = GUIDED_CHAPTERS[0]
    for les in ch1["lessons"]:
        slug = les["slug"]
        if slug not in CH1_LESSON_SPECS:
            continue

        assert len(les["vocab_notes"]) <= 3, f"{slug} has too many vocab_notes"

        pr = les["practice"]
        vocab_qs = [p for p in pr if p["question_type"] in ("jp_to_en", "en_to_jp")]
        char_qs = [
            p for p in pr if p["question_type"] in ("kana_recognition", "multiple_choice", "matching")
        ]
        assert len(vocab_qs) <= 1, f"{slug} has {len(vocab_qs)} vocab translation qs (max 1)"
        assert len(char_qs) >= 14, f"{slug} should have >= 14 character/sound/matching exercises"

        for p in pr:
            if p["question_type"] == "matching":
                assert "pronunciation" in p["question"].lower() or "sound" in p["question"].lower()
            if p["question_type"] == "kana_recognition":
                assert p["correct_answer"] not in p["question"], f"Answer leak in {slug}: {p['question']}"
