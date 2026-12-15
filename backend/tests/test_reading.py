"""Tests for the Japanese Reading Library, Reader, Lookup, SRS Integration, Bookmarks, Quizzes & Import."""

from tests.test_auth import client  # noqa: F401


def _auth_headers(client, email: str = "reader@example.com") -> dict[str, str]:
    client.post(
        "/api/v1/auth/register",
        json={"username": "readeruser", "email": email, "password": "password123"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "password123"},
    )
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_reading_library_seed_and_filters(client):
    headers = _auth_headers(client, "library@example.com")

    res = client.get("/api/v1/reading/books", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert len(data["all_books"]) == 47
    assert len(data["featured"]) >= 4
    assert len(data["recommended"]) >= 1
    assert data["user_target_jlpt"] in (1, 2, 3, 4, 5, 6)

    # Multi-select difficulty filter: n5 + n4
    diff_res = client.get(
        "/api/v1/reading/books?difficulties=n5,n4", headers=headers
    )
    assert diff_res.status_code == 200
    filtered = diff_res.json()["all_books"]
    assert len(filtered) > 0
    assert all(b["difficulty"] in ("n5", "n4") for b in filtered)

    # Multi-select genre filter: fantasy + mystery
    genre_res = client.get(
        "/api/v1/reading/books?genres=fantasy,mystery", headers=headers
    )
    assert genre_res.status_code == 200
    g_books = genre_res.json()["all_books"]
    assert len(g_books) >= 4
    assert all(
        b["genre"] in ("fantasy", "mystery")
        or any(g in ("fantasy", "mystery") for g in b["genres"])
        for b in g_books
    )

    # External copyright-restricted reference check (Yomimaru originals stay external)
    yomimaru = [b for b in data["all_books"] if "Yomimaru" in b["source_name"]]
    assert len(yomimaru) == 2
    assert all(b["is_external_only"] and b["external_url"] for b in yomimaru)


def test_reader_detail_preferences_audio_and_no_fabricated_translations(client):
    headers = _auth_headers(client, "readerprefs@example.com")

    # 1. Hanabira N5 story: has furigana, translation, audio, and quiz
    n5_res = client.get(
        "/api/v1/reading/books/hanabira-jlpt_n5_reading_01", headers=headers
    )
    assert n5_res.status_code == 200
    n5_data = n5_res.json()
    assert n5_data["book"]["has_audio"] is True
    assert n5_data["audio_url"]
    assert n5_data["book"]["has_furigana"] is True
    assert n5_data["book"]["has_translation"] is True
    assert len(n5_data["chapters"]) >= 1
    assert len(n5_data["quiz"]) >= 3
    first_para = n5_data["chapters"][0]["pages"][0]["paragraphs"][0]
    assert first_para["japanese"]
    assert first_para["english"]
    assert len(first_para["tokens"]) >= 1

    # 2. Aozora Bunko public-domain story: authentic ruby furigana, no fabricated EN translation or audio
    aozora_res = client.get(
        "/api/v1/reading/books/aozora-amedama", headers=headers
    )
    assert aozora_res.status_code == 200
    aozora_data = aozora_res.json()
    assert aozora_data["book"]["has_audio"] is False
    assert aozora_data["audio_url"] is None
    assert aozora_data["book"]["has_translation"] is False
    assert aozora_data["book"]["has_furigana"] is True
    ao_para = aozora_data["chapters"][0]["pages"][0]["paragraphs"][0]
    assert ao_para["english"] is None

    # 3. Preferences update persists across reloads
    pref_res = client.patch(
        "/api/v1/reading/preferences",
        headers=headers,
        json={
            "furigana_enabled": False,
            "translation_mode": "side_by_side",
            "reader_mode": "scroll",
            "font_size": "lg",
            "show_romaji_in_lookup": True,
        },
    )
    assert pref_res.status_code == 200
    reloaded = client.get(
        "/api/v1/reading/books/hanabira-jlpt_n5_reading_01", headers=headers
    ).json()
    assert reloaded["preferences"]["furigana_enabled"] is False
    assert reloaded["preferences"]["translation_mode"] == "side_by_side"
    assert reloaded["preferences"]["reader_mode"] == "scroll"
    assert reloaded["preferences"]["font_size"] == "lg"
    assert reloaded["preferences"]["show_romaji_in_lookup"] is True


def test_word_lookup_and_srs_save_without_duplication(client):
    headers = _auth_headers(client, "lookup@example.com")

    # Enable romaji in lookup
    client.patch(
        "/api/v1/reading/preferences",
        headers=headers,
        json={"show_romaji_in_lookup": True},
    )

    book = client.get(
        "/api/v1/reading/books/hanabira-jlpt_n5_reading_01", headers=headers
    ).json()["book"]

    # Word lookup returns dictionary data, kanji breakdown, and romaji
    lookup = client.get(
        "/api/v1/reading/lookup",
        params={"word": "日本", "sentence": "日本の町です。"},
        headers=headers,
    )
    assert lookup.status_code == 200
    ldata = lookup.json()
    assert ldata["show_romaji"] is True
    assert ldata["romaji"]
    assert len(ldata["kanji_breakdown"]) >= 1

    # Save vocabulary twice -> second time prevents duplicate SRS card
    save1 = client.post(
        "/api/v1/reading/vocab/save",
        headers=headers,
        json={
            "book_id": book["id"],
            "word": "図書館",
            "reading": "としょかん",
            "meaning": "library",
            "part_of_speech": "noun",
            "context_sentence": "図書館で本を読みます。",
        },
    )
    assert save1.status_code == 200
    s1 = save1.json()
    assert s1["already_saved"] is False
    assert s1["vocab_id"] > 0

    save2 = client.post(
        "/api/v1/reading/vocab/save",
        headers=headers,
        json={
            "book_id": book["id"],
            "vocab_id": s1["vocab_id"],
            "word": "図書館",
            "reading": "としょかん",
            "meaning": "library",
            "part_of_speech": "noun",
            "context_sentence": "図書館で本を読みます。",
        },
    )
    assert save2.status_code == 200
    s2 = save2.json()
    assert s2["already_saved"] is True
    assert s2["vocab_id"] == s1["vocab_id"]

    # Lookup now reports already_saved=True
    lookup_after = client.get(
        "/api/v1/reading/lookup",
        params={"word": "図書館"},
        headers=headers,
    ).json()
    assert any(m["already_saved"] for m in lookup_after["matches"])

    # Stats reflect 1 saved vocab item
    stats = client.get("/api/v1/reading/stats", headers=headers).json()
    assert stats["vocab_saved_count"] == 1
    assert stats["recent_saved_vocab"][0]["word"] == "図書館"


def test_bookmarks_progress_explicit_completion_and_quiz(client):
    headers = _auth_headers(client, "progress@example.com")
    slug = "hanabira-jlpt_n5_reading_01"
    detail = client.get(f"/api/v1/reading/books/{slug}", headers=headers).json()
    total_pages = detail["book"]["total_pages"]

    # Turning to the last page does NOT auto-complete the book
    prog = client.post(
        f"/api/v1/reading/books/{slug}/progress",
        headers=headers,
        json={
            "current_chapter": 0,
            "current_page": max(0, total_pages - 1),
            "pages_completed": total_pages,
            "elapsed_seconds": 45,
            "mark_completed": False,
        },
    )
    assert prog.status_code == 200
    pdata = prog.json()
    assert pdata["completed"] is False
    assert pdata["total_reading_seconds"] >= 45

    lib_in_progress = client.get("/api/v1/reading/books", headers=headers).json()
    assert any(b["slug"] == slug for b in lib_in_progress["continue_reading"])
    assert not any(b["slug"] == slug for b in lib_in_progress["completed"])

    # Create & delete bookmark
    bm = client.post(
        f"/api/v1/reading/books/{slug}/bookmarks",
        headers=headers,
        json={
            "chapter_index": 0,
            "page_index": 0,
            "paragraph_index": 0,
            "note": "Opening scene",
            "excerpt": "田中さんは毎日",
        },
    )
    assert bm.status_code == 200
    bm_id = bm.json()["id"]

    del_bm = client.delete(
        f"/api/v1/reading/books/{slug}/bookmarks/{bm_id}", headers=headers
    )
    assert del_bm.status_code == 200

    # Quiz: failing attempt (< 75%)
    quiz = detail["quiz"]
    wrong_answers = {
        idx: "__definitely_wrong_choice__" for idx in range(len(quiz))
    }
    fail_res = client.post(
        f"/api/v1/reading/books/{slug}/quiz",
        headers=headers,
        json={"answers": wrong_answers},
    )
    assert fail_res.status_code == 200
    assert fail_res.json()["passed"] is False
    fail_xp = fail_res.json()["xp_gained"]

    # Quiz retry: passing attempt (>= 75%)
    correct_answers = {
        idx: q["correct_answer"] for idx, q in enumerate(quiz)
    }
    pass_res = client.post(
        f"/api/v1/reading/books/{slug}/quiz",
        headers=headers,
        json={"answers": correct_answers},
    )
    assert pass_res.status_code == 200
    pass_data = pass_res.json()
    assert pass_data["passed"] is True
    assert pass_data["score"] == 100
    assert pass_data["xp_gained"] > fail_xp

    # Explicit book completion moves book to completed shelf
    done = client.post(
        f"/api/v1/reading/books/{slug}/progress",
        headers=headers,
        json={
            "current_chapter": 0,
            "current_page": max(0, total_pages - 1),
            "pages_completed": total_pages,
            "elapsed_seconds": 15,
            "mark_completed": True,
        },
    ).json()
    assert done["completed"] is True

    lib_after = client.get("/api/v1/reading/books", headers=headers).json()
    assert any(b["slug"] == slug for b in lib_after["completed"])

    # Real reading statistics reflect completed book & quiz attempts
    stats = client.get("/api/v1/reading/stats", headers=headers).json()
    assert stats["books_started"] >= 1
    assert stats["books_completed"] >= 1
    assert stats["quiz_attempts_count"] == 2
    assert stats["best_quiz_score"] == 100


def test_import_plain_text_and_html_reading_book(client):
    headers = _auth_headers(client, "import@example.com")

    imp = client.post(
        "/api/v1/reading/import",
        headers=headers,
        json={
            "title": "春の朝",
            "english_title": "Spring Morning",
            "author": "Tester",
            "difficulty": "n5",
            "genre": "everyday_life",
            "format": "html",
            "content": "<p><ruby>朝<rt>あさ</rt></ruby>、コーヒーを<ruby>飲<rt>の</rt></ruby>みます。</p>",
        },
    )
    assert imp.status_code == 200
    created = imp.json()
    assert created["title"] == "春の朝"
    assert created["has_furigana"] is True

    opened = client.get(
        f"/api/v1/reading/books/{created['slug']}", headers=headers
    )
    assert opened.status_code == 200
    segs = opened.json()["chapters"][0]["pages"][0]["paragraphs"][0]["reading_segments"]
    assert any(s["surface"] == "朝" and s["reading"] == "あさ" for s in segs)
