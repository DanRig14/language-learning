"""Integration tests for the Tulumi 2.0 Reading Library & Comprehension Engine."""

from sqlalchemy import select

from tests.test_auth import TestingSessionLocal, client  # noqa: F401


def _register_and_login(client, username: str, email: str) -> dict[str, str]:
    client.post(
        "/api/v1/auth/register",
        json={"username": username, "email": email, "password": "password123"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "password123"},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_beginner_passages_seeded_and_readable(client):
    headers = _register_and_login(client, "begreader", "begreader@example.com")

    res = client.get("/api/v1/reading/books", headers=headers)
    assert res.status_code == 200
    books = res.json()["all_books"]
    assert len(books) >= 50

    beg_res = client.get("/api/v1/reading/books?difficulties=beginner", headers=headers)
    assert beg_res.status_code == 200
    beg_books = beg_res.json()["all_books"]
    assert len(beg_books) == 5

    readable_beg = [b for b in beg_books if not b["is_external_only"]]
    assert len(readable_beg) == 3
    expected_slugs = {
        "tulumi-beg-01-morning-greetings",
        "tulumi-beg-02-cafe-menu",
        "tulumi-beg-03-station-signs",
    }
    assert {b["slug"] for b in readable_beg} == expected_slugs

    for slug in expected_slugs:
        detail_res = client.get(f"/api/v1/reading/books/{slug}", headers=headers)
        assert detail_res.status_code == 200
        detail = detail_res.json()
        assert detail["book"]["is_external_only"] is False
        assert detail["book"]["has_furigana"] is True
        assert detail["book"]["has_translation"] is True
        assert len(detail["chapters"]) >= 1
        assert len(detail["chapters"][0]["pages"][0]["paragraphs"]) >= 3
        assert len(detail["quiz"]) == 3

    station = client.get(
        "/api/v1/reading/books/tulumi-beg-03-station-signs", headers=headers
    ).json()
    first_jp = station["chapters"][0]["pages"][0]["paragraphs"][0]["japanese"]
    assert "ここは " in first_jp
    assert "ここ は" not in first_jp


def test_reading_filters_search_and_user_isolation(client):
    headers_a = _register_and_login(client, "reader_a", "reader_a@example.com")
    headers_b = _register_and_login(client, "reader_b", "reader_b@example.com")

    # Search filter matches beginner café passage
    search_res = client.get("/api/v1/reading/books?q=カフェ", headers=headers_a)
    assert search_res.status_code == 200
    assert any(
        b["slug"] == "tulumi-beg-02-cafe-menu"
        for b in search_res.json()["all_books"]
    )

    # Combined difficulty + genre filter
    combo = client.get(
        "/api/v1/reading/books?difficulties=beginner&genres=everyday_life",
        headers=headers_a,
    )
    assert combo.status_code == 200
    assert len(combo.json()["all_books"]) >= 3
    assert all(b["difficulty"] == "beginner" for b in combo.json()["all_books"])

    slug = "tulumi-beg-01-morning-greetings"
    # User A saves progress and creates a bookmark
    prog_a = client.post(
        f"/api/v1/reading/books/{slug}/progress",
        headers=headers_a,
        json={
            "current_chapter": 0,
            "current_page": 0,
            "pages_completed": 1,
            "elapsed_seconds": 30,
            "mark_completed": False,
        },
    )
    assert prog_a.status_code == 200
    assert prog_a.json()["percent_completed"] >= 1

    bm_a = client.post(
        f"/api/v1/reading/books/{slug}/bookmarks",
        headers=headers_a,
        json={
            "chapter_index": 0,
            "page_index": 0,
            "paragraph_index": 0,
            "note": "Sakura's greeting",
            "excerpt": "おはようございます。",
        },
    )
    assert bm_a.status_code == 200
    bm_id = bm_a.json()["id"]

    # User B must NOT see User A's progress or bookmarks, nor delete User A's bookmark
    detail_b = client.get(f"/api/v1/reading/books/{slug}", headers=headers_b)
    assert detail_b.status_code == 200
    assert detail_b.json()["book"]["progress"] is None
    assert detail_b.json()["bookmarks"] == []

    del_b = client.delete(
        f"/api/v1/reading/books/{slug}/bookmarks/{bm_id}", headers=headers_b
    )
    assert del_b.status_code in (403, 404)

    # User A's bookmark still exists
    detail_a = client.get(f"/api/v1/reading/books/{slug}", headers=headers_a)
    assert any(b["id"] == bm_id for b in detail_a.json()["bookmarks"])


def test_reading_quiz_captures_mistake_entry(client):
    headers = _register_and_login(client, "quizmistake", "quizmistake@example.com")
    slug = "tulumi-beg-02-cafe-menu"
    detail = client.get(f"/api/v1/reading/books/{slug}", headers=headers).json()
    quiz = detail["quiz"]
    assert len(quiz) == 3

    # Answer q0 wrong, q1 and q2 right
    answers = {
        0: "WRONG ANSWER",
        1: quiz[1]["correct_answer"],
        2: quiz[2]["correct_answer"],
    }
    submit = client.post(
        f"/api/v1/reading/books/{slug}/quiz",
        headers=headers,
        json={"answers": answers},
    )
    assert submit.status_code == 200
    body = submit.json()
    assert body["correct_count"] == 2
    assert body["total_questions"] == 3
    assert body["results"][0]["is_correct"] is False

    # Verify MistakeEntry recorded with stable key reading:{slug}:q0
    from app.models.srs_mistakes import MistakeEntry

    db = TestingSessionLocal()
    try:
        entry = db.scalar(
            select(MistakeEntry).where(MistakeEntry.item_key == f"reading:{slug}:q0")
        )
        assert entry is not None
        assert entry.item_type == "sentence"
        assert entry.expected_answer == quiz[0]["correct_answer"]
    finally:
        db.close()


def test_daily_routine_smart_reading_recommendation_and_resume(client):
    headers = _register_and_login(client, "routineread", "routineread@example.com")

    # Set 20m goal so the 4th activity (read_passage) is always included
    goal_res = client.patch(
        "/api/v1/engagement/routine/goal",
        headers=headers,
        json={"minutes": 20},
    )
    assert goal_res.status_code == 200

    # Initially recommends an unread readable beginner/n5 book with direct /reading/{slug} link
    routine1 = client.get("/api/v1/engagement/routine", headers=headers)
    assert routine1.status_code == 200
    acts1 = routine1.json()["activities"]
    read_act1 = next(a for a in acts1 if a["key"] == "read_passage")
    assert read_act1["route"].startswith("/reading/")
    assert read_act1["route"] != "/reading/"
    assert read_act1["title"].startswith("Read: ")

    # Start reading a specific book without finishing it
    target_slug = "tulumi-beg-03-station-signs"
    prog = client.post(
        f"/api/v1/reading/books/{target_slug}/progress",
        headers=headers,
        json={
            "current_chapter": 0,
            "current_page": 0,
            "pages_completed": 1,
            "elapsed_seconds": 25,
            "mark_completed": False,
        },
    )
    assert prog.status_code == 200

    # Routine now smartly resumes that exact in-progress book
    routine2 = client.get("/api/v1/engagement/routine", headers=headers)
    assert routine2.status_code == 200
    read_act2 = next(a for a in routine2.json()["activities"] if a["key"] == "read_passage")
    assert read_act2["route"] == f"/reading/{target_slug}"
    assert "Resume where you left off" in read_act2["description"]


def test_word_lookup_and_save_from_beginner_passage(client):
    headers = _register_and_login(client, "begsave", "begsave@example.com")
    slug = "tulumi-beg-03-station-signs"
    book_id = client.get(f"/api/v1/reading/books/{slug}", headers=headers).json()["book"]["id"]

    lookup = client.get(
        "/api/v1/reading/lookup",
        params={"word": "えき", "sentence": "ここは 大きな えきです。"},
        headers=headers,
    )
    assert lookup.status_code == 200
    assert "matches" in lookup.json()

    saved = client.post(
        "/api/v1/reading/vocab/save",
        headers=headers,
        json={
            "book_id": book_id,
            "word": "きっぷ",
            "reading": "きっぷ",
            "meaning": "ticket",
            "part_of_speech": "noun",
            "context_sentence": "きっぷを かって、でんしゃに のります。",
        },
    )
    assert saved.status_code == 200
    assert saved.json()["already_saved"] is False
    assert saved.json()["vocab_id"] > 0
