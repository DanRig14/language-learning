"""Book import pipeline (Hanabira CC BY 4.0, Aozora Bunko Public Domain, HTML, Plain Text, EPUB, PDF) and DB seeder."""

from __future__ import annotations

import html as html_lib
import io
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.reading import ReadingBook

SEEDS_DIR = Path(__file__).resolve().parents[2] / "seeds"
READING_BOOKS_JSON = SEEDS_DIR / "reading_books.json"

ALLOWED_DIFFICULTIES = {"beginner", "n5", "n4", "n3", "n2", "n1", "unclassified"}
DIFFICULTY_TO_JLPT = {
    "beginner": 6,
    "n5": 5,
    "n4": 4,
    "n3": 3,
    "n2": 2,
    "n1": 1,
    "unclassified": None,
}
ALLOWED_GENRES = {"mystery", "romance", "fantasy", "history", "everyday_life", "culture"}

TAG_RE = re.compile(r"<[^>]+>")
RUBY_TAG_RE = re.compile(
    r"<ruby\b[^>]*>(.*?)</ruby>",
    re.DOTALL | re.IGNORECASE,
)


def strip_html_tags(raw: str) -> str:
    """Strip HTML tags cleanly and decode HTML entities."""
    return html_lib.unescape(TAG_RE.sub("", raw)).strip()


def extract_ruby_segments(fragment_html: str) -> tuple[str, list[dict[str, str | None]]]:
    """Parse HTML containing <ruby> annotations into clean plain text and ordered ruby segments."""
    segments: list[dict[str, str | None]] = []
    pos = 0
    plain_parts: list[str] = []

    for match in RUBY_TAG_RE.finditer(fragment_html):
        if match.start() > pos:
            before = strip_html_tags(fragment_html[pos : match.start()])
            if before:
                plain_parts.append(before)
                segments.append({"surface": before, "reading": None})

        inner = match.group(1)
        rt_matches = list(
            re.finditer(r"<rt\b[^>]*>(.*?)</rt>", inner, re.DOTALL | re.IGNORECASE)
        )
        if rt_matches:
            # Handle either single <rb>...</rb><rt>...</rt> or interleaved pairs
            rb_matches = list(
                re.finditer(r"<rb\b[^>]*>(.*?)</rb>", inner, re.DOTALL | re.IGNORECASE)
            )
            if rb_matches and len(rb_matches) == len(rt_matches):
                for rb_m, rt_m in zip(rb_matches, rt_matches):
                    base = strip_html_tags(rb_m.group(1))
                    rt = strip_html_tags(rt_m.group(1))
                    if base:
                        plain_parts.append(base)
                        segments.append({"surface": base, "reading": rt or None})
            else:
                no_rp = re.sub(
                    r"<rp\b[^>]*>.*?</rp>", "", inner, flags=re.DOTALL | re.IGNORECASE
                )
                no_rt = re.sub(
                    r"<rt\b[^>]*>.*?</rt>", "", no_rp, flags=re.DOTALL | re.IGNORECASE
                )
                base = strip_html_tags(no_rt)
                rt = "".join(strip_html_tags(m.group(1)) for m in rt_matches)
                if base:
                    plain_parts.append(base)
                    segments.append({"surface": base, "reading": rt or None})
        else:
            txt = strip_html_tags(inner)
            if txt:
                plain_parts.append(txt)
                segments.append({"surface": txt, "reading": None})
        pos = match.end()

    if pos < len(fragment_html):
        tail = strip_html_tags(fragment_html[pos:])
        if tail:
            plain_parts.append(tail)
            segments.append({"surface": tail, "reading": None})

    return "".join(plain_parts), segments


def split_japanese_sentences(text: str) -> list[str]:
    """Split Japanese paragraph into natural sentences keeping delimiters."""
    parts = re.split(r"(?<=[。！？\?!])", text.strip())
    return [p.strip() for p in parts if p.strip()]


def paginate_paragraphs(
    paragraphs: list[dict[str, Any]],
    *,
    chapter_title: str = "Chapter 1",
    chapter_index: int = 0,
    paragraphs_per_page: int = 4,
) -> list[dict[str, Any]]:
    """Group paragraphs cleanly into paginated pages inside one chapter."""
    if not paragraphs:
        return []
    pages: list[dict[str, Any]] = []
    for p_idx in range(0, len(paragraphs), paragraphs_per_page):
        chunk = paragraphs[p_idx : p_idx + paragraphs_per_page]
        pages.append(
            {
                "page_index": len(pages),
                "paragraphs": chunk,
            }
        )
    return [
        {
            "chapter_index": chapter_index,
            "title": chapter_title,
            "pages": pages,
        }
    ]


def parse_plain_text(
    text: str,
    *,
    paragraphs_per_page: int = 5,
    chapter_title: str = "Full Text",
) -> list[dict[str, Any]]:
    """Parse plain Japanese text (supporting optional Aozora ruby ｜漢字《かんじ》) into chapters/pages."""
    raw_paras = [p.strip() for p in re.split(r"\n\s*\n+|\r?\n", text) if p.strip()]
    paragraphs: list[dict[str, Any]] = []
    aozora_ruby = re.compile(r"｜([^｜《》\n]+)《([^《》\n]+)》|([一-龯々ヶ]+)《([^《》\n]+)》")
    for p in raw_paras:
        segments: list[dict[str, str | None]] = []
        plain_parts: list[str] = []
        pos = 0
        for m in aozora_ruby.finditer(p):
            if m.start() > pos:
                before = p[pos : m.start()]
                plain_parts.append(before)
                segments.append({"surface": before, "reading": None})
            base = m.group(1) or m.group(3) or ""
            rt = m.group(2) or m.group(4) or ""
            plain_parts.append(base)
            segments.append({"surface": base, "reading": rt or None})
            pos = m.end()
        if pos < len(p):
            tail = p[pos:]
            plain_parts.append(tail)
            segments.append({"surface": tail, "reading": None})
        jp_text = "".join(plain_parts)
        paragraphs.append(
            {
                "japanese": jp_text,
                "reading_segments": segments,
                "english": None,
                "romanization": None,
                "audio_url": None,
            }
        )
    return paginate_paragraphs(
        paragraphs, chapter_title=chapter_title, paragraphs_per_page=paragraphs_per_page
    )


def parse_html_content(
    raw_html: str,
    *,
    paragraphs_per_page: int = 5,
    chapter_title: str = "Chapter 1",
) -> list[dict[str, Any]]:
    """Parse HTML containing <p> or <br> blocks and <ruby> furigana into structured chapters."""
    body_m = re.search(r"<body\b[^>]*>(.*?)</body>", raw_html, re.DOTALL | re.IGNORECASE)
    body = body_m.group(1) if body_m else raw_html
    body = re.sub(
        r"<(script|style)\b[^>]*>.*?</\1>", "", body, flags=re.DOTALL | re.IGNORECASE
    )
    p_blocks = re.findall(r"<p\b[^>]*>(.*?)</p>", body, re.DOTALL | re.IGNORECASE)
    if not p_blocks:
        p_blocks = [
            chunk.strip()
            for chunk in re.split(r"<br\s*/?>|\n\n+", body, flags=re.IGNORECASE)
            if strip_html_tags(chunk)
        ]

    paragraphs: list[dict[str, Any]] = []
    for blk in p_blocks:
        plain, segments = extract_ruby_segments(blk)
        if not plain or len(plain) < 2:
            continue
        paragraphs.append(
            {
                "japanese": plain,
                "reading_segments": segments,
                "english": None,
                "romanization": None,
                "audio_url": None,
            }
        )
    return paginate_paragraphs(
        paragraphs, chapter_title=chapter_title, paragraphs_per_page=paragraphs_per_page
    )


def parse_epub_bytes(epub_bytes: bytes) -> list[dict[str, Any]]:
    """Extract ordered chapters and ruby-annotated Japanese paragraphs from a valid EPUB archive."""
    chapters: list[dict[str, Any]] = []
    with zipfile.ZipFile(io.BytesIO(epub_bytes)) as zf:
        names = zf.namelist()
        opf_path = next((n for n in names if n.lower().endswith(".opf")), None)
        ordered_files: list[str] = []
        if opf_path:
            opf_dir = str(Path(opf_path).parent)
            if opf_dir == ".":
                opf_dir = ""
            root = ET.fromstring(zf.read(opf_path))
            manifest_map: dict[str, str] = {}
            for item in root.iter():
                if item.tag.endswith("item") and item.attrib.get("id") and item.attrib.get("href"):
                    href = item.attrib["href"]
                    manifest_map[item.attrib["id"]] = (
                        f"{opf_dir}/{href}" if opf_dir else href
                    )
            for ref in root.iter():
                if ref.tag.endswith("itemref") and ref.attrib.get("idref") in manifest_map:
                    ordered_files.append(manifest_map[ref.attrib["idref"]])
        if not ordered_files:
            ordered_files = sorted(
                n for n in names if n.lower().endswith((".xhtml", ".html", ".htm"))
            )

        for idx, fpath in enumerate(ordered_files):
            if fpath not in names:
                continue
            raw = zf.read(fpath).decode("utf-8", errors="ignore")
            title_m = re.search(r"<h[12][^>]*>(.*?)</h[12]>", raw, re.DOTALL | re.IGNORECASE)
            ch_title = strip_html_tags(title_m.group(1)) if title_m else f"Chapter {len(chapters) + 1}"
            parsed = parse_html_content(raw, paragraphs_per_page=5, chapter_title=ch_title)
            if parsed and parsed[0]["pages"]:
                parsed[0]["chapter_index"] = len(chapters)
                chapters.extend(parsed)
    return chapters


def parse_pdf_bytes(pdf_bytes: bytes) -> list[dict[str, Any]]:
    """Extract text pages from an unencrypted PDF using pypdf when installed."""
    try:
        from pypdf import PdfReader  # type: ignore
    except ImportError as exc:
        raise ValueError("PDF import requires the optional 'pypdf' package.") from exc

    reader = PdfReader(io.BytesIO(pdf_bytes))
    pages: list[dict[str, Any]] = []
    for p_idx, page in enumerate(reader.pages):
        txt = (page.extract_text() or "").strip()
        if not txt:
            continue
        paras = [
            {
                "japanese": line.strip(),
                "reading_segments": [{"surface": line.strip(), "reading": None}],
                "english": None,
                "romanization": None,
                "audio_url": None,
            }
            for line in re.split(r"\n\s*\n", txt)
            if line.strip()
        ]
        if paras:
            pages.append({"page_index": p_idx, "paragraphs": paras})
    if not pages:
        return []
    return [{"chapter_index": 0, "title": "Imported PDF", "pages": pages}]


def _http_fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0 (Tulumi-Japanese-Reader/1.0)"},
    )
    return urllib.request.urlopen(req, timeout=20).read()


def fetch_aozora_book(
    *,
    slug: str,
    card_url: str,
    english_title: str,
    difficulty: str,
    genres: list[str],
    description: str,
    cover_theme: str = "dusty",
    max_pages: int = 8,
    quiz: list[dict[str, Any]] | None = None,
    is_featured: bool = False,
) -> dict[str, Any]:
    """Fetch an Aozora Bunko public-domain XHTML file from its official library card URL."""
    card_html = _http_fetch_bytes(card_url).decode("utf-8", errors="ignore")
    title_m = re.search(r"<font size=\"\+2\">(.*?)</font>", card_html, re.DOTALL)
    author_m = re.search(
        r"作家名：</td>\s*<td[^>]*><a[^>]*>(.*?)</a>", card_html, re.DOTALL
    )
    xhtml_m = re.search(r"href=\"(\./files/[^\"]+\.html)\"", card_html)
    if not xhtml_m:
        raise ValueError(f"Could not find Aozora XHTML link on {card_url}")

    base_dir = card_url.rsplit("/", 1)[0]
    file_url = f"{base_dir}/{xhtml_m.group(1).lstrip('./')}"
    raw_bytes = _http_fetch_bytes(file_url)
    encoding = "utf-8" if b"charset=utf-8" in raw_bytes[:1024].lower() else "shift_jis"
    xhtml = raw_bytes.decode(encoding, errors="replace")

    main_m = re.search(
        r'<div class="main_text">(.*?)</div>\s*<div class="bibliographical_information">',
        xhtml,
        re.DOTALL | re.IGNORECASE,
    )
    if not main_m:
        main_m = re.search(r'<div class="main_text">(.*?)</div>', xhtml, re.DOTALL | re.IGNORECASE)
    body = main_m.group(1) if main_m else xhtml
    body = re.sub(r"<span class=\"notes\">.*?</span>", "", body, flags=re.DOTALL)
    raw_lines = [line.strip() for line in re.split(r"<br\s*/?>|</p>", body) if strip_html_tags(line)]

    paragraphs: list[dict[str, Any]] = []
    for line in raw_lines:
        # Clean stray Aozora structural tags
        cleaned = re.sub(r"<div[^>]*>|</div>|<h[1-6][^>]*>|</h[1-6]>", "", line)
        plain, segments = extract_ruby_segments(cleaned)
        if not plain or len(plain) < 2:
            continue
        paragraphs.append(
            {
                "japanese": plain,
                "reading_segments": segments,
                "english": None,
                "romanization": None,
                "audio_url": None,
            }
        )

    all_chapters = paginate_paragraphs(
        paragraphs, chapter_title=strip_html_tags(title_m.group(1)) if title_m else slug, paragraphs_per_page=6
    )
    if all_chapters and max_pages > 0:
        all_chapters[0]["pages"] = all_chapters[0]["pages"][:max_pages]

    flat_text = "".join(
        p["japanese"] for ch in all_chapters for pg in ch["pages"] for p in pg["paragraphs"]
    )
    title_jp = strip_html_tags(title_m.group(1)) if title_m else slug
    author = strip_html_tags(author_m.group(1)) if author_m else "Public Domain Author"
    char_count = len(flat_text)

    return {
        "slug": slug,
        "title": title_jp,
        "english_title": english_title,
        "romaji_title": "",
        "author": author,
        "difficulty": difficulty if difficulty in ALLOWED_DIFFICULTIES else "unclassified",
        "jlpt_level": DIFFICULTY_TO_JLPT.get(difficulty),
        "genre": genres[0] if genres else "culture",
        "genres": genres,
        "description": description,
        "estimated_minutes": max(2, round(char_count / 320)),
        "word_count": char_count,
        "cover_theme": cover_theme,
        "cover_image_url": None,
        "source_name": "Aozora Bunko (青空文庫)",
        "source_url": card_url,
        "source_id": card_url.rsplit("/", 1)[-1].replace(".html", ""),
        "copyright_notice": f"Public domain work in Japan via Aozora Bunko ({author}).",
        "license": "Public Domain (著作権消滅)",
        "is_featured": is_featured,
        "is_external_only": False,
        "external_url": None,
        "audio_url": None,
        "has_audio": False,
        "has_furigana": True,
        "has_translation": False,
        "chapters": all_chapters,
        "quiz": quiz or [],
        "vocab_keywords": list(
            dict.fromkeys(
                s["surface"]
                for ch in all_chapters
                for pg in ch["pages"]
                for p in pg["paragraphs"]
                for s in p["reading_segments"]
                if s.get("reading")
            )
        )[:40],
    }


def seed_reading_books(db: Session) -> list[ReadingBook]:
    """Idempotently load verified reading books from backend/seeds/reading_books.json."""
    existing = {b.slug: b for b in db.scalars(select(ReadingBook)).all()}
    if not READING_BOOKS_JSON.exists():
        return list(existing.values())

    records: list[dict[str, Any]] = json.loads(READING_BOOKS_JSON.read_text(encoding="utf-8"))
    added: list[ReadingBook] = []
    now = datetime.now(timezone.utc)

    for item in records:
        slug = item["slug"]
        if slug in existing:
            continue
        book = ReadingBook(
            slug=slug,
            title=item["title"],
            english_title=item.get("english_title", ""),
            romaji_title=item.get("romaji_title", ""),
            author=item.get("author", "Unknown"),
            difficulty=item.get("difficulty", "unclassified"),
            jlpt_level=item.get("jlpt_level"),
            genre=item.get("genre", "everyday_life"),
            genres=item.get("genres", [item.get("genre", "everyday_life")]),
            description=item.get("description", ""),
            estimated_minutes=int(item.get("estimated_minutes", 5)),
            word_count=int(item.get("word_count", 0)),
            cover_theme=item.get("cover_theme", "dusty"),
            cover_image_url=item.get("cover_image_url"),
            source_name=item["source_name"],
            source_url=item["source_url"],
            source_id=item.get("source_id"),
            copyright_notice=item.get("copyright_notice", ""),
            license=item["license"],
            is_featured=bool(item.get("is_featured", False)),
            is_external_only=bool(item.get("is_external_only", False)),
            external_url=item.get("external_url"),
            audio_url=item.get("audio_url"),
            has_audio=bool(item.get("has_audio", False)),
            has_furigana=bool(item.get("has_furigana", False)),
            has_translation=bool(item.get("has_translation", False)),
            chapters=item.get("chapters", []),
            quiz=item.get("quiz", []),
            vocab_keywords=item.get("vocab_keywords", []),
            imported_at=now,
        )
        db.add(book)
        added.append(book)
        existing[slug] = book

    if added:
        db.commit()
    return list(existing.values())
