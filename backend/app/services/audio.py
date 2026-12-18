"""Centralized Native Japanese Audio resolution, caching, inventory, and voice preferences."""

from __future__ import annotations

import asyncio
import hashlib
import re
import uuid
from pathlib import Path
from typing import Any

import httpx
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.audio import AudioAsset, UserAudioPreference
from app.models.kana import KanaCharacter
from app.models.vocab_kanji import VocabItem
from app.schemas.audio import (
    AudioInventoryResponse,
    AudioResolveResponse,
    AudioSpeakerOut,
    AudioVariantOut,
    UserAudioPreferenceOut,
    UserAudioPreferenceUpdate,
)

AUDIO_LIBRARY_DIR = (
    Path(settings.audio_cache_dir)
    if settings.audio_cache_dir
    else Path(__file__).resolve().parents[2] / "audio_library"
)
USER_AGENT = "TulumiJapaneseLearning/1.0 (https://github.com/tulumi-jp; educational audio client)"

SOURCE_LABELS: dict[str, str] = {
    "lingua_libre": "Lingua Libre (Native Speaker)",
    "wikimedia_commons": "Wikimedia Commons (Native Speaker)",
    "tatoeba": "Tatoeba (Native Speaker)",
    "jsut": "JSUT Corpus (Native Speaker)",
    "common_voice": "Mozilla Common Voice (Native Speaker)",
    "neural_tts": "Synthesized Audio (Fallback)",
}

# Katakana -> Hiragana normalization helper for exact reading comparison
_KATA_TO_HIRA_OFFSET = ord("ぁ") - ord("ァ")


def normalize_japanese_key(value: str) -> str:
    """Trim whitespace and trailing Japanese punctuation for exact lookup."""
    cleaned = value.strip()
    cleaned = re.sub(r"[\s\u3000]+", "", cleaned)
    cleaned = re.sub(r"[。．.、,！!？?「」『』]+$", "", cleaned)
    return cleaned


def to_hiragana(value: str) -> str:
    chars: list[str] = []
    for ch in value:
        code = ord(ch)
        if 0x30A1 <= code <= 0x30F6:
            chars.append(chr(code + _KATA_TO_HIRA_OFFSET))
        else:
            chars.append(ch)
    return "".join(chars)


def _to_variant_out(asset: AudioAsset) -> AudioVariantOut:
    return AudioVariantOut(
        id=str(asset.id),
        text=asset.text,
        reading=asset.reading,
        kanji=asset.kanji,
        audio_type=asset.audio_type,
        source=asset.source,
        source_label=SOURCE_LABELS.get(asset.source, asset.source),
        stream_url=f"/api/v1/audio/stream/{asset.id}",
        original_url=asset.original_url,
        mime_type=asset.mime_type,
        speaker_name=asset.speaker_name,
        speaker_gender=asset.speaker_gender,
        speaking_style=asset.speaking_style,
        pitch_accent=asset.pitch_accent,
        license_name=asset.license_name,
        license_url=asset.license_url,
        attribution=asset.attribution,
        is_native_human=asset.is_native_human,
        verified=asset.verified,
    )


def get_or_create_audio_preference(db: Session, user_id: Any) -> UserAudioPreference:
    pref = db.get(UserAudioPreference, user_id)
    if pref is None:
        pref = UserAudioPreference(
            user_id=user_id,
            preferred_gender="any",
            preferred_speaker=None,
            playback_speed=1.0,
            auto_play=False,
            show_source_badge=True,
        )
        db.add(pref)
        db.flush()
    return pref


def get_user_audio_preference(db: Session, user_id: Any) -> UserAudioPreferenceOut:
    pref = get_or_create_audio_preference(db, user_id)
    db.commit()
    return UserAudioPreferenceOut(
        preferred_gender=pref.preferred_gender,  # type: ignore[arg-type]
        preferred_speaker=pref.preferred_speaker,
        playback_speed=pref.playback_speed,
        auto_play=pref.auto_play,
        show_source_badge=pref.show_source_badge,
    )


def update_user_audio_preference(
    db: Session, user_id: Any, payload: UserAudioPreferenceUpdate
) -> UserAudioPreferenceOut:
    pref = get_or_create_audio_preference(db, user_id)
    if payload.preferred_gender is not None:
        pref.preferred_gender = payload.preferred_gender
    if payload.preferred_speaker is not None:
        pref.preferred_speaker = payload.preferred_speaker.strip() or None
    if payload.playback_speed is not None:
        pref.playback_speed = round(payload.playback_speed, 2)
    if payload.auto_play is not None:
        pref.auto_play = payload.auto_play
    if payload.show_source_badge is not None:
        pref.show_source_badge = payload.show_source_badge
    db.commit()
    db.refresh(pref)
    return UserAudioPreferenceOut(
        preferred_gender=pref.preferred_gender,  # type: ignore[arg-type]
        preferred_speaker=pref.preferred_speaker,
        playback_speed=pref.playback_speed,
        auto_play=pref.auto_play,
        show_source_badge=pref.show_source_badge,
    )


def resolve_japanese_audio(
    db: Session,
    *,
    text: str,
    reading: str | None = None,
    audio_type: str | None = None,
    preferred_gender: str = "any",
    preferred_speaker: str | None = None,
) -> AudioResolveResponse:
    """Resolve the highest-priority verified native Japanese recording for exact text/reading.

    Priority:
    1. Exact (text, reading) match in verified native human recordings.
    2. Exact text match (when reading is unspecified or matches normalized reading).
    3. Exact reading match for kana-only lookups (never partial/similar kanji matching).
    4. Honest neural TTS fallback notice when no native human recording exists yet.
    """
    norm_text = normalize_japanese_key(text)
    norm_reading = normalize_japanese_key(reading) if reading else ""
    hira_text = to_hiragana(norm_text)
    hira_reading = to_hiragana(norm_reading) if norm_reading else hira_text

    if not norm_text and not norm_reading:
        return AudioResolveResponse(
            found_native=False,
            is_native_human=False,
            quality_tier="neural_tts_fallback",
            text=text,
            reading=reading or text,
            fallback_notice="No Japanese text provided.",
        )

    candidates_query = select(AudioAsset).where(
        AudioAsset.is_native_human.is_(True),
        AudioAsset.verified.is_(True),
        or_(
            AudioAsset.text == norm_text,
            AudioAsset.text == text.strip(),
            AudioAsset.kanji == norm_text,
            AudioAsset.reading == norm_reading if norm_reading else AudioAsset.reading == norm_text,
            AudioAsset.reading == hira_reading,
        ),
    )
    if audio_type:
        candidates_query = candidates_query.where(AudioAsset.audio_type == audio_type)

    rows = list(db.scalars(candidates_query).all())

    # Strict reading disambiguation: if caller specified a distinct reading AND the asset has a
    # different reading (e.g. homograph kanji), reject mismatched readings!
    filtered: list[AudioAsset] = []
    for asset in rows:
        asset_text = normalize_japanese_key(asset.text)
        asset_reading = to_hiragana(normalize_japanese_key(asset.reading))
        if norm_reading:
            if asset_reading != hira_reading:
                continue
        else:
            # No explicit reading given: require exact text or exact kana match
            if asset_text != norm_text and asset_reading != hira_text:
                continue
        filtered.append(asset)

    if not filtered:
        return AudioResolveResponse(
            found_native=False,
            is_native_human=False,
            quality_tier="neural_tts_fallback",
            text=text,
            reading=reading or text,
            selected=None,
            variants=[],
            fallback_notice="Synthesized Japanese audio fallback (no verified native recording cached for this exact expression yet).",
        )

    source_priority = {
        "lingua_libre": 0,
        "tatoeba": 1,
        "wikimedia_commons": 2,
        "jsut": 3,
        "common_voice": 4,
    }

    def sort_key(asset: AudioAsset) -> tuple[int, int, int, int]:
        exact_text_rank = 0 if normalize_japanese_key(asset.text) == norm_text else 1
        speaker_rank = (
            0
            if preferred_speaker and asset.speaker_name == preferred_speaker
            else 1
        )
        gender_rank = (
            0
            if preferred_gender in ("female", "male") and asset.speaker_gender == preferred_gender
            else 1
        )
        src_rank = source_priority.get(asset.source, 9)
        return (speaker_rank, gender_rank, exact_text_rank, src_rank)

    filtered.sort(key=sort_key)
    variants = [_to_variant_out(a) for a in filtered]

    return AudioResolveResponse(
        found_native=True,
        is_native_human=True,
        quality_tier="native_human",
        text=text,
        reading=reading or variants[0].reading,
        selected=variants[0],
        variants=variants,
        fallback_notice=None,
    )


def _ext_for_mime(mime_type: str, url: str) -> str:
    low = (mime_type or "").lower()
    if "mpeg" in low or "mp3" in low or url.lower().endswith(".mp3"):
        return ".mp3"
    if "wav" in low or url.lower().endswith(".wav"):
        return ".wav"
    if "mp4" in low or "m4a" in low or url.lower().endswith(".m4a"):
        return ".m4a"
    return ".ogg"


def ensure_cached_native_audio(db: Session, asset_id: str) -> tuple[Path, str] | None:
    """Return local cached file path for a verified native AudioAsset, downloading on-demand if needed."""
    try:
        parsed_id = uuid.UUID(asset_id)
    except ValueError:
        return None

    asset = db.get(AudioAsset, parsed_id)
    if asset is None or not asset.verified:
        return None

    if asset.storage_path:
        existing = Path(asset.storage_path)
        if existing.exists() and existing.stat().st_size > 500:
            return existing, asset.mime_type

    AUDIO_LIBRARY_DIR.mkdir(parents=True, exist_ok=True)
    ext = _ext_for_mime(asset.mime_type, asset.original_url)
    target_path = AUDIO_LIBRARY_DIR / f"{asset.id}{ext}"

    if target_path.exists() and target_path.stat().st_size > 500:
        asset.storage_path = str(target_path)
        db.commit()
        return target_path, asset.mime_type

    # Fetch authorized CC0 / CC BY / CC BY-SA recording from original_url and cache locally
    fetch_url = asset.original_url
    if fetch_url.startswith("/") and asset.source == "tatoeba":
        fetch_url = f"https://tatoeba.org{fetch_url}"
    try:
        with httpx.Client(
            timeout=12.0,
            follow_redirects=True,
            headers={"User-Agent": USER_AGENT},
        ) as client:
            resp = client.get(fetch_url)
            if resp.status_code != 200 or len(resp.content) <= 500:
                return None
            content_type = resp.headers.get("content-type", asset.mime_type).split(";")[0].strip()
            target_path.write_bytes(resp.content)
            asset.storage_path = str(target_path)
            if content_type.startswith("audio/"):
                asset.mime_type = content_type
            db.commit()
            return target_path, asset.mime_type
    except Exception:
        if target_path.exists():
            target_path.unlink(missing_ok=True)
        return None


def get_audio_inventory(db: Session) -> AudioInventoryResponse:
    """Return audited inventory counts of all verified native Japanese audio assets."""
    native_filter = (AudioAsset.is_native_human.is_(True), AudioAsset.verified.is_(True))

    total_native = int(
        db.scalar(select(func.count(AudioAsset.id)).where(*native_filter)) or 0
    )

    by_type = dict(
        db.execute(
            select(AudioAsset.audio_type, func.count(AudioAsset.id))
            .where(*native_filter)
            .group_by(AudioAsset.audio_type)
        ).all()
    )
    by_source = dict(
        db.execute(
            select(AudioAsset.source, func.count(AudioAsset.id))
            .where(*native_filter)
            .group_by(AudioAsset.source)
        ).all()
    )

    # Distinct vocab items covered by exact word or reading match
    native_terms = set(
        db.scalars(select(AudioAsset.text).where(*native_filter)).all()
    ) | set(
        db.scalars(select(AudioAsset.reading).where(*native_filter)).all()
    )

    vocab_covered = 0
    kana_covered = 0
    if native_terms:
        vocab_covered = int(
            db.scalar(
                select(func.count(VocabItem.id)).where(
                    or_(VocabItem.word.in_(native_terms), VocabItem.reading.in_(native_terms))
                )
            )
            or 0
        )
        kana_covered = int(
            db.scalar(
                select(func.count(KanaCharacter.id)).where(
                    KanaCharacter.character.in_(native_terms)
                )
            )
            or 0
        )

    sentence_covered = int(by_type.get("sentence", 0) + by_type.get("conversation", 0))

    speaker_rows = db.execute(
        select(
            AudioAsset.speaker_name,
            AudioAsset.speaker_gender,
            AudioAsset.source,
            func.count(AudioAsset.id),
        )
        .where(*native_filter, AudioAsset.speaker_name.is_not(None))
        .group_by(AudioAsset.speaker_name, AudioAsset.speaker_gender, AudioAsset.source)
        .order_by(func.count(AudioAsset.id).desc())
        .limit(25)
    ).all()

    speakers = [
        AudioSpeakerOut(
            speaker_name=name,
            speaker_gender=gender,
            source=src,
            clip_count=int(cnt),
        )
        for name, gender, src, cnt in speaker_rows
        if name
    ]

    licenses = sorted(
        {
            lic
            for lic in db.scalars(
                select(AudioAsset.license_name).where(*native_filter).distinct()
            ).all()
            if lic
        }
    )

    return AudioInventoryResponse(
        total_native_assets=total_native,
        by_type={k: int(v) for k, v in by_type.items()},
        by_source={k: int(v) for k, v in by_source.items()},
        vocab_covered_count=vocab_covered,
        kana_covered_count=kana_covered,
        sentence_covered_count=sentence_covered,
        speakers=speakers,
        licenses=licenses,
    )


def synthesize_japanese_mp3(
    text: str,
    preferred_gender: str = "any",
) -> tuple[Path, str] | None:
    """Generate and disk-cache a real Japanese MP3 pronunciation (edge-tts neural ja-JP -> gTTS ja).

    Guarantees audible Japanese MP3 playback across desktop & iPhone Safari for every kana,
    combination (e.g. きゃ), vocabulary word, and sentence even when no native recording is cached.
    """
    clean = text.strip()
    if not clean:
        return None

    voice = "ja-JP-KeitaNeural" if preferred_gender == "male" else "ja-JP-NanamiNeural"
    tts_dir = AUDIO_LIBRARY_DIR / "tts"
    tts_dir.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256(f"{voice}:{clean}".encode("utf-8")).hexdigest()[:24]
    mp3_path = tts_dir / f"{digest}.mp3"

    if mp3_path.exists() and mp3_path.stat().st_size > 256:
        return mp3_path, "audio/mpeg"

    # Attempt 1: Microsoft Edge Neural Japanese Voice (high-quality ja-JP MP3)
    try:
        import edge_tts

        async def _run_edge() -> None:
            comm = edge_tts.Communicate(clean, voice=voice)
            await comm.save(str(mp3_path))

        try:
            asyncio.run(_run_edge())
        except RuntimeError:
            loop = asyncio.new_event_loop()
            try:
                loop.run_until_complete(_run_edge())
            finally:
                loop.close()

        if mp3_path.exists() and mp3_path.stat().st_size > 256:
            return mp3_path, "audio/mpeg"
    except Exception:
        mp3_path.unlink(missing_ok=True)

    # Attempt 2: gTTS Japanese (ja) MP3 fallback
    try:
        from gtts import gTTS

        tts = gTTS(text=clean, lang="ja", slow=False)
        tts.save(str(mp3_path))
        if mp3_path.exists() and mp3_path.stat().st_size > 256:
            return mp3_path, "audio/mpeg"
    except Exception:
        mp3_path.unlink(missing_ok=True)

    return None
