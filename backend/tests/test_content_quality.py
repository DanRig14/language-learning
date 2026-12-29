"""Automated Learning Content Quality Control & Educational Overhaul Tests."""

from sqlalchemy import func, select

from app.data.immersion_scenarios import IMMERSION_SCENARIOS
from app.data.jlpt_question_bank import CURATED_JLPT_QUESTIONS
from app.data.kana_seed import HIRAGANA_46, KATAKANA_46
from app.data.learning_path_seed import GUIDED_CHAPTERS
from app.models.vocab_kanji import KanjiItem, VocabItem, VocabSrsCard
from app.routers.dictionary import romaji_to_hiragana_query
from app.services.personalized import classify_mastery_tier
from tests.test_auth import (  # noqa: F401
    TestingSessionLocal,
    clean_tables,
    client,
    setup_test_database,
)


def _auth_headers(client, email: str = "edu_overhaul@example.com", username: str = "eduuser") -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"username": username, "email": email, "password": "Password123!"},
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_content_quality_curriculum_kana_jlpt_and_immersion():
    """Audit all authored curriculum content for structural & pedagogical integrity."""
    # 1. Kana seed integrity: 46 unique Hiragana & 46 unique Katakana
    assert len(HIRAGANA_46) == 46
    assert len(KATAKANA_46) == 46
    assert len({row[0] for row in HIRAGANA_46}) == 46
    assert len({row[0] for row in KATAKANA_46}) == 46
    for ch, romaji in (*HIRAGANA_46, *KATAKANA_46):
        assert ch.strip() != ""
        assert romaji.strip() != ""

    # 2. 12 Guided Path chapters & 134 lessons: valid quizzes & >= 75% passing threshold
    assert len(GUIDED_CHAPTERS) == 12
    total_lessons = 0
    seen_slugs: set[str] = set()
    for ch in GUIDED_CHAPTERS:
        for les in ch["lessons"]:
            total_lessons += 1
            assert les["slug"] not in seen_slugs, f"Duplicate lesson slug: {les['slug']}"
            seen_slugs.add(les["slug"])
            assert les["title"].strip() != ""
            assert les.get("passing_score", 75) >= 75
            for q in les.get("quiz", []):
                if q.get("options"):
                    assert q["correct_answer"] in q["options"], (
                        f"Quiz answer missing from options in {les['slug']}: {q['question']}"
                    )
                expl = q.get("explanation", "")
                assert expl.strip() != ""
                assert "wait:" not in expl.lower(), (
                    f"Draft note leaked into quiz explanation in {les['slug']}: {expl}"
                )
                assert "wait:" not in q.get("question", "").lower(), (
                    f"Draft note leaked into quiz question in {les['slug']}: {q.get('question')}"
                )
            # Regression: Ch 2-12 examples must never swap English translations into reading
            if ch["chapter_number"] >= 2:
                for ex in les.get("examples", []):
                    assert "wait:" not in ex.get("japanese", "").lower(), (
                        f"Draft note leaked into example in {les['slug']}: {ex.get('japanese')}"
                    )
                    rd = ex.get("reading", "")
                    if rd:
                        assert any("\u3040" <= c <= "\u30ff" or "\u4e00" <= c <= "\u9faf" for c in rd), (
                            f"Non-Japanese reading field in {les['slug']}: jp={ex.get('japanese')!r} rd={rd!r}"
                        )
    assert total_lessons == 134

    # 3. 75 Curated JLPT questions: valid correct_index, unique options, valid N5..N1
    assert len(CURATED_JLPT_QUESTIONS) >= 75
    seen_codes: set[str] = set()
    for q in CURATED_JLPT_QUESTIONS:
        assert q["question_code"] not in seen_codes
        seen_codes.add(q["question_code"])
        assert q["jlpt_level"] in (1, 2, 3, 4, 5)
        assert len(q["options"]) == 4
        assert len(set(q["options"])) == 4, f"Duplicate options in {q['question_code']}"
        assert 0 <= q["correct_index"] < len(q["options"])
        assert q["explanation"].strip() != ""

    # 4. 14 Immersion World scenarios: >= 5 stages & valid objective links
    assert len(IMMERSION_SCENARIOS) == 15
    for sc in IMMERSION_SCENARIOS:
        obj_ids = {o["id"] for o in sc["objectives"]}
        assert len(sc["stages"]) >= 5
        for st in sc["stages"]:
            assert st["objective_id"] in obj_ids
            assert st["npc_jp"].strip() != ""
            assert st["model_answer"].strip() != ""


def test_five_tier_mastery_engine_and_romaji_dictionary_query():
    """Verify transparent 5-tier mastery classification and romaji search conversion."""
    assert classify_mastery_tier(repetitions=0, interval_days=0, ease_factor=2.5, lapses=0) == "new"
    assert classify_mastery_tier(repetitions=1, interval_days=1, ease_factor=2.5, lapses=0) == "learning"
    assert classify_mastery_tier(repetitions=2, interval_days=6, ease_factor=2.5, lapses=0) == "familiar"
    assert classify_mastery_tier(repetitions=4, interval_days=18, ease_factor=2.5, lapses=0) == "strong"
    assert classify_mastery_tier(repetitions=6, interval_days=35, ease_factor=2.5, lapses=0) == "mastered"
    # Lapsed item with low ease cannot be marked mastered
    assert classify_mastery_tier(repetitions=6, interval_days=35, ease_factor=1.9, lapses=2) == "strong"

    # Romaji-to-hiragana conversion for dictionary search
    assert romaji_to_hiragana_query("taberu") == "たべる"
    assert romaji_to_hiragana_query("gakkou") == "がっこう"
    assert romaji_to_hiragana_query("mizu") == "みず"


def test_dictionary_search_srs_save_kana_srs_and_daily_plan(client):
    """End-to-end verification of Unified Dictionary, Kana SRS, and Today's Daily Plan."""
    headers = _auth_headers(client, "dict_plan@example.com", "dictplan")

    # Seed clean test vocab + kanji
    with TestingSessionLocal() as db:
        v = VocabItem(
            word="水",
            reading="みず",
            meaning="water",
            part_of_speech="noun",
            category="food",
            jlpt_level=5,
            frequency_rank=1,
            source_name="test",
        )
        k = KanjiItem(
            character="水",
            meaning="water",
            onyomi="スイ",
            kunyomi="みず",
            stroke_count=4,
            jlpt_level=5,
            category="nature",
            item_type="kanji",
            sort_order=1,
            source_name="test",
        )
        db.add_all([v, k])
        db.commit()
        vocab_id = v.id

    # 1. Dictionary search by ROMAJI ("mizu") finds Japanese word 水 & Kanji 水
    d_rom = client.get("/api/v1/dictionary/search?q=mizu", headers=headers)
    assert d_rom.status_code == 200, d_rom.text
    body = d_rom.json()
    assert body["hiragana_query"] == "みず"
    assert any(item["word"] == "水" for item in body["vocab"])
    assert any(item["character"] == "水" for item in body["kanji"])

    # 2. Dictionary save to SRS without duplicating records
    s1 = client.post("/api/v1/dictionary/save-vocab", headers=headers, json={"vocab_id": vocab_id})
    assert s1.status_code == 200, s1.text
    assert s1.json()["saved_to_srs"] is True
    assert s1.json()["already_existed"] is False

    s2 = client.post("/api/v1/dictionary/save-vocab", headers=headers, json={"vocab_id": vocab_id})
    assert s2.status_code == 200
    assert s2.json()["already_existed"] is True

    with TestingSessionLocal() as db:
        assert db.scalar(select(func.count(VocabSrsCard.id))) == 1

    # 3. Kana SRS domain in /api/v1/srs/overview and /api/v1/srs/session
    srs_ov = client.get("/api/v1/srs/overview", headers=headers)
    assert srs_ov.status_code == 200, srs_ov.text
    domain_names = {d["domain"] for d in srs_ov.json()["domains"]}
    assert {"vocab", "kanji", "grammar", "kana"}.issubset(domain_names)

    kana_sess = client.post(
        "/api/v1/srs/session",
        headers=headers,
        json={"mode": "mixed", "domains": ["kana"], "jlpt_levels": [], "limit": 5},
    )
    assert kana_sess.status_code == 200, kana_sess.text
    qs = kana_sess.json()["questions"]
    assert len(qs) == 5
    assert qs[0]["domain"] == "kana"
    assert qs[0]["mastery_tier"] in ("new", "learning", "familiar", "strong", "mastered")

    # 4. Personalized endpoint returns 5-tier mastery_breakdown & adaptive daily_plan
    pers = client.get("/api/v1/personalized/recommendations", headers=headers)
    assert pers.status_code == 200, pers.text
    pdata = pers.json()
    assert pdata["mastery_breakdown"]["total_tracked"] >= 1
    assert len(pdata["daily_plan"]) >= 3
