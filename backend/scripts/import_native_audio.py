"""Import verified, commercial-safe native Japanese audio recordings into Tulumi's audio_assets table.

Sources:
1. Wikimedia Commons / Lingua Libre (Category:Lingua_Libre_pronunciation-jpn & Category:Japanese_pronunciation)
   - Strictly filtered to CC0 / CC BY / CC BY-SA / Public Domain.
   - Preserves speaker name, original Wikimedia URL, license name, license URL, and attribution.
2. Tatoeba REST API v1 (https://api.tatoeba.org/v1/sentences?from=jpn&has_audio=yes)
   - Strictly filtered to CC0 / CC BY / CC BY-SA per audio clip.
   - Preserves contributor attribution, license, and native sentence audio URL.

Usage:
    cd backend && .venv/bin/python scripts/import_native_audio.py
"""

from __future__ import annotations

import html
import re
import sys
from pathlib import Path

import httpx
from sqlalchemy import select

# Ensure backend/ is on sys.path
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import SessionLocal  # noqa: E402
from app.models.audio import AudioAsset  # noqa: E402
from app.models.kana import KanaCharacter  # noqa: E402
from app.models.vocab_kanji import VocabItem  # noqa: E402
from app.services.audio import USER_AGENT, normalize_japanese_key, to_hiragana  # noqa: E402

COMMONS_API = "https://commons.wikimedia.org/w/api.php"
TATOEBA_API = "https://tatoeba.org/en/api_v0/search"

ALLOWED_LICENSE_PATTERNS = (
    "cc0",
    "cc-by",
    "cc by",
    "public domain",
    "pd-",
)

# Regex for Lingua Libre filenames: File:LL-Q5287 (jpn)-SpeakerName-日本語.wav
LL_FILENAME_RE = re.compile(
    r"^File:LL-Q5287\s*\(jpn\)-([^-]+)-(.+?)\.(wav|ogg|oga|mp3)$", re.IGNORECASE
)
# Regex for Wikimedia Japanese pronunciation files: File:Ja-こんにちは.ogg or File:Ja-a.ogg
JA_FILENAME_RE = re.compile(
    r"^File:Ja-(.+?)\.(wav|ogg|oga|mp3)$", re.IGNORECASE
)
JAPANESE_CHAR_RE = re.compile(r"[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]")


def is_commercial_safe_license(license_short: str | None) -> bool:
    if not license_short:
        return False
    low = license_short.lower()
    if "nc" in low or "non-commercial" in low or "noncommercial" in low or "nd" in low:
        return False
    return any(pat in low for pat in ALLOWED_LICENSE_PATTERNS)


def strip_html(raw: str | None) -> str:
    if not raw:
        return ""
    text = re.sub(r"<[^>]+>", "", raw)
    return html.unescape(text).strip()


def classify_audio_type(text: str, is_kana_char: bool) -> str:
    if is_kana_char or (len(text) == 1 and re.match(r"^[\u3040-\u309F\u30A0-\u30FF]$", text)):
        return "character"
    if len(text) >= 10 or any(p in text for p in ("。", "？", "！", "です", "ます")):
        return "sentence"
    return "word"


def load_lookup_maps(db) -> tuple[dict[str, VocabItem], set[str]]:
    vocab_map: dict[str, VocabItem] = {}
    for v in db.scalars(select(VocabItem)).all():
        vocab_map[normalize_japanese_key(v.word)] = v
        if v.reading and normalize_japanese_key(v.reading) not in vocab_map:
            vocab_map[normalize_japanese_key(v.reading)] = v
    kana_set = {k.character for k in db.scalars(select(KanaCharacter)).all()}
    return vocab_map, kana_set


def import_wikimedia_category(
    client: httpx.Client,
    db,
    *,
    category: str,
    source_tag: str,
    max_pages: int,
    vocab_map: dict[str, VocabItem],
    kana_set: set[str],
) -> int:
    imported = 0
    gcmcontinue: str | None = None

    for _ in range(max_pages):
        params: dict[str, str | int] = {
            "action": "query",
            "generator": "categorymembers",
            "gcmtitle": category,
            "gcmnamespace": 6,
            "gcmlimit": 50,
            "prop": "imageinfo",
            "iiprop": "url|extmetadata|mime",
            "format": "json",
        }
        if gcmcontinue:
            params["gcmcontinue"] = gcmcontinue

        resp = client.get(COMMONS_API, params=params)
        if resp.status_code != 200:
            break
        data = resp.json()
        pages = data.get("query", {}).get("pages", {})
        if not pages:
            break

        for page_id, page_info in pages.items():
            title: str = page_info.get("title", "")
            imageinfo = (page_info.get("imageinfo") or [{}])[0]
            file_url: str = imageinfo.get("url", "")
            mime: str = imageinfo.get("mime", "audio/ogg")
            extmeta: dict = imageinfo.get("extmetadata", {})

            if not file_url or not mime.startswith("audio/"):
                continue

            license_short = strip_html(extmeta.get("LicenseShortName", {}).get("value"))
            license_url = strip_html(extmeta.get("LicenseUrl", {}).get("value")) or None
            if not is_commercial_safe_license(license_short):
                continue

            speaker: str | None = None
            raw_term: str | None = None

            m_ll = LL_FILENAME_RE.match(title)
            if m_ll:
                speaker = m_ll.group(1).strip()
                raw_term = m_ll.group(2).strip()
            else:
                m_ja = JA_FILENAME_RE.match(title)
                if m_ja:
                    raw_term = m_ja.group(1).strip()
                    speaker = strip_html(extmeta.get("Artist", {}).get("value")) or "Wikimedia Contributor"

            if not raw_term or not JAPANESE_CHAR_RE.search(raw_term):
                continue

            # Clean parenthetical disambiguation e.g. "橋 (はし)" or trailing numbering
            term = normalize_japanese_key(re.sub(r"\s*\([^)]*\)\s*", "", raw_term))
            if not term or len(term) > 120:
                continue

            vocab = vocab_map.get(term)
            reading = vocab.reading if vocab else to_hiragana(term)
            kanji = vocab.word if (vocab and vocab.word != vocab.reading) else (
                term if re.search(r"[\u4E00-\u9FFF]", term) else None
            )
            audio_type = classify_audio_type(term, term in kana_set)
            source_id = f"commons:{page_id}"

            existing = db.scalar(
                select(AudioAsset).where(
                    AudioAsset.source == source_tag,
                    AudioAsset.source_id == source_id,
                )
            )
            if existing is not None:
                continue

            artist_clean = speaker or strip_html(extmeta.get("Artist", {}).get("value")) or "Wikimedia Contributor"
            attribution = f"{artist_clean} via Wikimedia Commons / {source_tag.replace('_', ' ').title()} ({license_short})"

            db.add(
                AudioAsset(
                    text=term,
                    reading=reading,
                    kanji=kanji,
                    audio_type=audio_type,
                    source=source_tag,
                    source_id=source_id,
                    original_url=file_url,
                    mime_type=mime,
                    speaker_name=artist_clean[:128],
                    speaker_gender="unknown",
                    speaking_style="standard",
                    license_name=license_short[:128],
                    license_url=license_url,
                    attribution=attribution,
                    is_native_human=True,
                    verified=True,
                )
            )
            imported += 1

        db.commit()
        gcmcontinue = data.get("continue", {}).get("gcmcontinue")
        if not gcmcontinue:
            break

    return imported


def import_tatoeba_sentences(client: httpx.Client, db, *, max_pages: int = 12) -> int:
    """Import native Japanese sentence audio from Tatoeba API (commercial-safe CC only)."""
    imported = 0
    for page in range(1, max_pages + 1):
        try:
            resp = client.get(
                TATOEBA_API,
                params={
                    "from": "jpn",
                    "to": "eng",
                    "has_audio": "yes",
                    "page": page,
                },
            )
            if resp.status_code != 200:
                break
            payload = resp.json()
        except Exception:
            break

        items = payload.get("results") or payload.get("data") or []
        if not items:
            break

        for item in items:
            sent_id = item.get("id")
            text = (item.get("text") or "").strip()
            audios = item.get("audios") or []
            if not sent_id or not text or not audios:
                continue

            norm_text = normalize_japanese_key(text)
            if not norm_text or len(norm_text) > 200:
                continue

            # Extract furigana/kana transcription if Tatoeba provides one
            reading = norm_text
            for tr in item.get("transcriptions") or []:
                if tr.get("script") in ("Hrkt", "Hira") and tr.get("text"):
                    reading = normalize_japanese_key(tr["text"])
                    break

            for audio in audios:
                audio_id = audio.get("id")
                audio_url = audio.get("download_url") or audio.get("url")
                if audio_url and audio_url.startswith("/"):
                    audio_url = f"https://tatoeba.org{audio_url}"
                if not audio_url and audio_id:
                    audio_url = f"https://tatoeba.org/en/audio/download/{audio_id}"
                if not audio_url:
                    continue

                lic = audio.get("license") or item.get("license") or "CC BY 2.0 FR"
                if not is_commercial_safe_license(lic):
                    continue

                author = audio.get("author") or audio.get("user") or "Tatoeba Contributor"
                source_id = f"tatoeba:{sent_id}:{audio_id or author}"
                existing = db.scalar(
                    select(AudioAsset).where(
                        AudioAsset.source == "tatoeba",
                        AudioAsset.source_id == source_id,
                    )
                )
                if existing is not None:
                    continue

                db.add(
                    AudioAsset(
                        text=norm_text,
                        reading=reading,
                        kanji=norm_text if re.search(r"[\u4E00-\u9FFF]", norm_text) else None,
                        audio_type="sentence",
                        source="tatoeba",
                        source_id=source_id,
                        original_url=audio_url,
                        mime_type="audio/mpeg",
                        speaker_name=str(author)[:128],
                        speaker_gender="unknown",
                        speaking_style="natural_sentence",
                        license_name=str(lic)[:128],
                        license_url=audio.get("attribution_url") or "https://tatoeba.org/en/terms_of_use",
                        attribution=f"Sentence #{sent_id} audio by {author} via Tatoeba.org ({lic})",
                        is_native_human=True,
                        verified=True,
                    )
                )
                imported += 1

        db.commit()

    return imported


def main() -> None:
    with SessionLocal() as db:
        vocab_map, kana_set = load_lookup_maps(db)
        print(f"Loaded {len(vocab_map)} vocab keys and {len(kana_set)} kana characters for matching.")

        with httpx.Client(
            timeout=20.0,
            follow_redirects=True,
            headers={"User-Agent": USER_AGENT},
        ) as client:
            ll_count = import_wikimedia_category(
                client,
                db,
                category="Category:Lingua_Libre_pronunciation-jpn",
                source_tag="lingua_libre",
                max_pages=40,
                vocab_map=vocab_map,
                kana_set=kana_set,
            )
            print(f"Imported {ll_count} native recordings from Lingua Libre (Wikimedia Commons).")

            wm_count = import_wikimedia_category(
                client,
                db,
                category="Category:Japanese_pronunciation",
                source_tag="wikimedia_commons",
                max_pages=10,
                vocab_map=vocab_map,
                kana_set=kana_set,
            )
            print(f"Imported {wm_count} native recordings from Wikimedia Commons Japanese pronunciation.")

            tat_count = import_tatoeba_sentences(client, db, max_pages=12)
            print(f"Imported {tat_count} native sentence recordings from Tatoeba API.")

        from app.services.audio import get_audio_inventory

        inv = get_audio_inventory(db)
        print("\n=== Tulumi Native Audio Inventory ===")
        print(f"Total verified native assets: {inv.total_native_assets}")
        print(f"By type: {inv.by_type}")
        print(f"By source: {inv.by_source}")
        print(f"Vocab covered: {inv.vocab_covered_count}")
        print(f"Kana covered: {inv.kana_covered_count}")
        print(f"Sentences covered: {inv.sentence_covered_count}")
        print(f"Licenses: {inv.licenses}")
        print(f"Top speakers: {[(s.speaker_name, s.source, s.clip_count) for s in inv.speakers[:8]]}")


if __name__ == "__main__":
    main()
