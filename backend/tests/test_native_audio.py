"""Tests for Tulumi's centralized native Japanese audio library & voice preferences."""

import tempfile
from pathlib import Path

from app.models.audio import AudioAsset
from tests.test_auth import (  # noqa: F401
    TestingSessionLocal,
    clean_tables,
    client,
    setup_test_database,
)


def _auth_headers(client, email: str = "audio_user@example.com") -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "username": "audiouser",
            "email": email,
            "password": "Password123!",
        },
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_audio_resolution_reading_disambiguation_and_speaker_selection(client):
    with tempfile.NamedTemporaryFile(suffix=".ogg", delete=False) as tmp:
        tmp.write(b"OggS" + b"\x00" * 1024)
        sample_path = tmp.name

    try:
        with TestingSessionLocal() as db:
            db.add_all(
                [
                    AudioAsset(
                        text="日本",
                        reading="にほん",
                        kanji="日本",
                        audio_type="word",
                        source="lingua_libre",
                        source_id="test:nihon:female",
                        original_url="https://upload.wikimedia.org/test_nihon_f.ogg",
                        storage_path=sample_path,
                        mime_type="audio/ogg",
                        speaker_name="YukiNative",
                        speaker_gender="female",
                        license_name="CC BY-SA 4.0",
                        attribution="YukiNative via Lingua Libre (CC BY-SA 4.0)",
                        is_native_human=True,
                        verified=True,
                    ),
                    AudioAsset(
                        text="日本",
                        reading="にほん",
                        kanji="日本",
                        audio_type="word",
                        source="lingua_libre",
                        source_id="test:nihon:male",
                        original_url="https://upload.wikimedia.org/test_nihon_m.ogg",
                        storage_path=sample_path,
                        mime_type="audio/ogg",
                        speaker_name="KenNative",
                        speaker_gender="male",
                        license_name="CC0",
                        attribution="KenNative via Lingua Libre (CC0)",
                        is_native_human=True,
                        verified=True,
                    ),
                    AudioAsset(
                        text="日本",
                        reading="にっぽん",
                        kanji="日本",
                        audio_type="word",
                        source="lingua_libre",
                        source_id="test:nippon:female",
                        original_url="https://upload.wikimedia.org/test_nippon_f.ogg",
                        storage_path=sample_path,
                        mime_type="audio/ogg",
                        speaker_name="YukiNative",
                        speaker_gender="female",
                        license_name="CC BY-SA 4.0",
                        attribution="YukiNative via Lingua Libre (CC BY-SA 4.0)",
                        is_native_human=True,
                        verified=True,
                    ),
                ]
            )
            db.commit()

        # 1. Reading disambiguation: requesting 日本 with reading にっぽん returns ONLY にっぽん
        res_nippon = client.get("/api/v1/audio/resolve?text=日本&reading=にっぽん")
        assert res_nippon.status_code == 200
        body = res_nippon.json()
        assert body["found_native"] is True
        assert body["is_native_human"] is True
        assert body["selected"]["reading"] == "にっぽん"
        assert len(body["variants"]) == 1

        # 2. Multi-speaker gender preference: requesting 日本 (にほん) with male prefers KenNative
        res_male = client.get(
            "/api/v1/audio/resolve?text=日本&reading=にほん&preferred_gender=male"
        )
        assert res_male.status_code == 200
        male_body = res_male.json()
        assert len(male_body["variants"]) == 2
        assert male_body["selected"]["speaker_name"] == "KenNative"

        # 3. Streaming cached native audio returns real bytes with Cache-Control header
        stream_res = client.get(male_body["selected"]["stream_url"])
        assert stream_res.status_code == 200
        assert len(stream_res.content) > 500
        assert "max-age=" in stream_res.headers.get("cache-control", "")

        # 4. Missing expression returns honest neural_tts_fallback (never substitutes unrelated clip)
        res_missing = client.get("/api/v1/audio/resolve?text=存在しない特別な文テスト")
        assert res_missing.status_code == 200
        miss_body = res_missing.json()
        assert miss_body["found_native"] is False
        assert miss_body["is_native_human"] is False
        assert miss_body["quality_tier"] == "neural_tts_fallback"
        assert miss_body["selected"] is None
        assert miss_body["fallback_notice"]

        # 5. Inventory reflects native assets, speakers, and licenses
        inv_res = client.get("/api/v1/audio/inventory")
        assert inv_res.status_code == 200
        inv = inv_res.json()
        assert inv["total_native_assets"] == 3
        assert "CC0" in inv["licenses"]
        assert "CC BY-SA 4.0" in inv["licenses"]
    finally:
        Path(sample_path).unlink(missing_ok=True)


def test_user_audio_preferences_roundtrip(client):
    headers = _auth_headers(client, "voice_pref@example.com")
    get1 = client.get("/api/v1/audio/preferences", headers=headers)
    assert get1.status_code == 200
    assert get1.json()["preferred_gender"] == "any"
    assert get1.json()["playback_speed"] == 1.0

    put1 = client.put(
        "/api/v1/audio/preferences",
        headers=headers,
        json={
            "preferred_gender": "female",
            "preferred_speaker": "Fukujinzuke",
            "playback_speed": 0.75,
        },
    )
    assert put1.status_code == 200
    data = put1.json()
    assert data["preferred_gender"] == "female"
    assert data["preferred_speaker"] == "Fukujinzuke"
    assert data["playback_speed"] == 0.75


def test_direct_play_endpoint_for_kana_characters(client):
    """Verify single-request /api/v1/audio/play streams real bytes for ち, し, つ, ふ, あ, か
    and returns clean 404 for uncached combinations like きゃ so frontend falls back to ja-JP TTS."""
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp.write(b"RIFF" + b"\x00" * 1024)
        sample_path = tmp.name

    try:
        with TestingSessionLocal() as db:
            for ch in ("ち", "し", "つ", "ふ", "あ", "か"):
                db.add(
                    AudioAsset(
                        text=ch,
                        reading=ch,
                        kanji=None,
                        audio_type="character",
                        source="lingua_libre",
                        source_id=f"test:kana:{ch}",
                        original_url=f"https://upload.wikimedia.org/test_{ch}.wav",
                        storage_path=sample_path,
                        mime_type="audio/wav",
                        speaker_name="AoiNative",
                        speaker_gender="female",
                        license_name="CC BY-SA 4.0",
                        attribution="AoiNative via Lingua Libre",
                        is_native_human=True,
                        verified=True,
                    )
                )
            db.commit()

        for ch in ("ち", "し", "つ", "ふ", "あ", "か"):
            res = client.get(f"/api/v1/audio/play?text={ch}&audio_type=character")
            assert res.status_code == 200, f"Direct play failed for {ch}: {res.text}"
            assert len(res.content) > 500
            assert "audio/wav" in res.headers.get("content-type", "")

        # Uncached combination (きゃ) now synthesizes and caches real Japanese MP3 audio!
        combo_res = client.get("/api/v1/audio/play?text=きゃ&audio_type=character")
        assert combo_res.status_code == 200, f"Expected MP3 synthesis for きゃ: {combo_res.text}"
        assert "audio/mpeg" in combo_res.headers.get("content-type", "")
        assert len(combo_res.content) > 1000
    finally:
        Path(sample_path).unlink(missing_ok=True)
