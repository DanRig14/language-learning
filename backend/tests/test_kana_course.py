"""Tests for the revamped Hiragana & Katakana structured course, 85% gate, and vocab rules."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.data.kana_course_data import HIRAGANA_COURSE, KANA_COURSES, KATAKANA_COURSE
from app.main import app

client = TestClient(app)

# Dakuten / handakuten expansions unlocked by Lesson 11
HIRAGANA_DAKUTEN_SET = set("がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ")
KATAKANA_DAKUTEN_SET = set("ガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポ")
HIRAGANA_YOON_SMALL = set("ゃゅょ")
KATAKANA_YOON_SMALL = set("ャュョァィゥェォ")
HIRAGANA_SOKUON_LONG = set("っー")
KATAKANA_SOKUON_LONG = set("ッー")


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


def test_course_structure_and_strict_taught_kana_vocab_audit():
    """Verify all 28 units: 0 or 2-3 vocab per regular lesson, final vocab units, and ZERO untaught kana."""
    assert len(HIRAGANA_COURSE) == 14
    assert len(KATAKANA_COURSE) == 14

    for script, course in KANA_COURSES.items():
        allowed_chars: set[str] = set()
        dakuten_set = HIRAGANA_DAKUTEN_SET if script == "hiragana" else KATAKANA_DAKUTEN_SET
        yoon_small = HIRAGANA_YOON_SMALL if script == "hiragana" else KATAKANA_YOON_SMALL
        sokuon_long = HIRAGANA_SOKUON_LONG if script == "hiragana" else KATAKANA_SOKUON_LONG

        for lesson in course:
            num = lesson["lesson_number"]
            is_final = bool(lesson.get("is_vocab_unit", False))
            vocab = lesson.get("vocab", [])

            for ch in lesson.get("characters", []):
                for c in ch["kana"]:
                    allowed_chars.add(c)

            if num >= 11:
                allowed_chars |= dakuten_set
            if num >= 12:
                allowed_chars |= yoon_small
            if num >= 13:
                allowed_chars |= sokuon_long

            if is_final:
                assert len(vocab) >= 8, f"{script} final unit should have >= 8 words"
            else:
                assert len(vocab) == 0 or (2 <= len(vocab) <= 3), (
                    f"{script} L{num} ({lesson['slug']}) has {len(vocab)} vocab words; expected 0 or 2-3"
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
    assert data["total_lessons"] == 14
    assert data["completed_lessons"] == 0
    assert data["lessons"][0]["status"] == "current"
    assert data["lessons"][1]["status"] == "locked"


def test_kana_lesson_flow_85_gate_retakes_and_cumulative_review():
    """End-to-end: locked L2 -> L1 practice -> fail <85% -> pass >=85% -> L2 unlocked + cumulative."""
    headers = _register_and_auth()

    # Lesson 2 is initially locked
    locked_res = client.get(
        "/api/v1/kana/course/hiragana/lesson/h02-k-row", headers=headers
    )
    assert locked_res.status_code == 403

    # Lesson 1 loads Teach, Practice, Assessment (without correct_answer), and 3 Vocab words
    l1_res = client.get(
        "/api/v1/kana/course/hiragana/lesson/h01-vowels", headers=headers
    )
    assert l1_res.status_code == 200
    l1 = l1_res.json()
    assert len(l1["characters"]) == 5
    assert len(l1["practice_exercises"]) >= 5
    assert len(l1["assessment_questions"]) >= 5
    assert 2 <= len(l1["vocab"]) <= 3
    for q in l1["assessment_questions"]:
        assert "correct_answer" not in q

    # Check one practice answer server-side
    first_ex = l1["practice_exercises"][0]
    romaji_map = {c["kana"]: c["romaji"] for c in l1["characters"]}
    expected_ans = (
        first_ex["target_kana"]
        if first_ex["kind"] in ("audio_to_kana", "sound_to_kana", "lookalike_pick")
        else romaji_map[first_ex["target_kana"]]
    )
    chk = client.post(
        "/api/v1/kana/course/hiragana/lesson/h01-vowels/check-practice",
        json={
            "exercise_id": first_ex["id"],
            "kind": first_ex["kind"],
            "target_kana": first_ex["target_kana"],
            "user_answer": expected_ans,
        },
        headers=headers,
    )
    assert chk.status_code == 200
    assert chk.json()["is_correct"] is True

    # Failing assessment (< 85%) returns weak_characters and keeps L2 locked
    wrong_answers = [
        {
            "exercise_id": q["id"],
            "kind": q["kind"],
            "target_kana": q["target_kana"],
            "user_answer": "wrong",
        }
        for q in l1["assessment_questions"]
    ]
    fail_res = client.post(
        "/api/v1/kana/course/hiragana/lesson/h01-vowels/submit-assessment",
        json={"answers": wrong_answers},
        headers=headers,
    )
    assert fail_res.status_code == 200
    fail_data = fail_res.json()
    assert fail_data["passed"] is False
    assert fail_data["score"] < 85
    assert fail_data["unlocked_next_slug"] is None
    assert len(fail_data["weak_characters"]) >= 1

    still_locked = client.get(
        "/api/v1/kana/course/hiragana/lesson/h02-k-row", headers=headers
    )
    assert still_locked.status_code == 403

    # Passing assessment (100% >= 85%) unlocks Lesson 2 and records best_score=100
    right_answers = []
    for q in l1["assessment_questions"]:
        ans = (
            q["target_kana"]
            if q["kind"] in ("audio_to_kana", "sound_to_kana", "lookalike_pick")
            else romaji_map[q["target_kana"]]
        )
        right_answers.append(
            {
                "exercise_id": q["id"],
                "kind": q["kind"],
                "target_kana": q["target_kana"],
                "user_answer": ans,
            }
        )
    pass_res = client.post(
        "/api/v1/kana/course/hiragana/lesson/h01-vowels/submit-assessment",
        json={"answers": right_answers},
        headers=headers,
    )
    assert pass_res.status_code == 200
    pass_data = pass_res.json()
    assert pass_data["passed"] is True
    assert pass_data["score"] == 100
    assert pass_data["best_score"] == 100
    assert pass_data["unlocked_next_slug"] == "h02-k-row"
    assert pass_data["xp_gained"] > 0

    # Retaking with a lower score never erases best_score=100
    lower_answers = list(right_answers)
    lower_answers[0] = {**lower_answers[0], "user_answer": "wrong"}
    retake_res = client.post(
        "/api/v1/kana/course/hiragana/lesson/h01-vowels/submit-assessment",
        json={"answers": lower_answers},
        headers=headers,
    )
    assert retake_res.status_code == 200
    assert retake_res.json()["best_score"] == 100

    # Lesson 2 is now unlocked and contains cumulative exercises from Lesson 1!
    l2_res = client.get(
        "/api/v1/kana/course/hiragana/lesson/h02-k-row", headers=headers
    )
    assert l2_res.status_code == 200
    l2 = l2_res.json()
    assert any(ex["is_cumulative"] for ex in l2["practice_exercises"])
    assert any(q["is_cumulative"] for q in l2["assessment_questions"])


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
            continue  # L1.14 is the dedicated mixed kana fluency / vocabulary unit

        assert len(les["vocab_notes"]) <= 3, f"{slug} has too many vocab_notes"

        pr = les["practice"]
        vocab_qs = [p for p in pr if p["question_type"] in ("jp_to_en", "en_to_jp")]
        char_qs = [
            p for p in pr if p["question_type"] in ("kana_recognition", "multiple_choice", "matching")
        ]
        assert len(vocab_qs) <= 1, f"{slug} has {len(vocab_qs)} vocab translation qs (max 1)"
        assert len(char_qs) >= 14, f"{slug} should have >= 14 character/sound/matching exercises"

        # Matching exercises in ordinary kana lessons must pair kana -> pronunciation, NOT vocab -> English
        for p in pr:
            if p["question_type"] == "matching":
                assert "pronunciation" in p["question"].lower() or "sound" in p["question"].lower()
            if p["question_type"] == "kana_recognition":
                assert p["correct_answer"] not in p["question"], f"Answer leak in {slug}: {p['question']}"
