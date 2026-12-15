"""Fetch & assemble verified Japanese reading library from Hanabira.org (CC BY 4.0), Aozora Bunko (Public Domain), and Yomimaru catalog references."""

import json
import re
import sys
import urllib.request
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.data.reading_importer import (
    DIFFICULTY_TO_JLPT,
    READING_BOOKS_JSON,
    extract_ruby_segments,
    fetch_aozora_book,
    split_japanese_sentences,
    strip_html_tags,
)

HANABIRA_BASE = "https://hanabira.org"

HANABIRA_S_TAG_GENRE: dict[str, tuple[str, list[str]]] = {
    "daily_life": ("everyday_life", ["everyday_life", "culture"]),
    "family": ("everyday_life", ["everyday_life"]),
    "school": ("everyday_life", ["everyday_life"]),
    "food": ("culture", ["culture", "everyday_life"]),
    "nature": ("culture", ["culture", "fantasy"]),
    "hobbies": ("everyday_life", ["everyday_life"]),
    "travel": ("culture", ["culture", "everyday_life"]),
    "work": ("everyday_life", ["everyday_life"]),
    "culture": ("culture", ["culture", "history"]),
    "history": ("history", ["history", "culture"]),
    "health": ("everyday_life", ["everyday_life"]),
    "technology": ("everyday_life", ["everyday_life"]),
    "society": ("culture", ["culture"]),
    "environment": ("culture", ["culture"]),
    "business": ("everyday_life", ["everyday_life"]),
    "art": ("culture", ["culture"]),
    "festival": ("culture", ["culture", "history"]),
}

COVER_THEMES = ["dusty", "slate", "champagne", "mint", "peach", "lavender"]


def fetch_text(url: str) -> str:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0 (Tulumi-Importer/1.0)"},
    )
    return urllib.request.urlopen(req, timeout=20).read().decode("utf-8", errors="ignore")


def build_hanabira_quiz(data: dict[str, Any]) -> list[dict[str, Any]]:
    """Create verified, text-grounded comprehension questions from Hanabira's exact sentence/vocab data."""
    sentences: list[dict[str, Any]] = data.get("sentencePayload") or []
    if len(sentences) < 2:
        return []

    questions: list[dict[str, Any]] = []
    # Q1: Sentence meaning comprehension on the opening or core sentence
    s0 = sentences[0]
    other_en = [s.get("translation", "") for s in sentences[1:] if s.get("translation") and s.get("translation") != s0.get("translation")]
    if s0.get("japanese") and s0.get("translation") and len(other_en) >= 2:
        opts = [s0["translation"], *other_en[:3]]
        questions.append(
            {
                "question_type": "sentence_meaning",
                "question": f"What does this sentence from the story mean?\n「{s0['japanese']}」",
                "options": opts,
                "correct_answer": s0["translation"],
                "explanation": f"Directly from the passage: 「{s0['japanese']}」 means \"{s0['translation']}\".",
            }
        )

    # Q2: True / False on an authentic statement in the story
    mid = sentences[len(sentences) // 2]
    if mid.get("translation"):
        questions.append(
            {
                "question_type": "true_false",
                "question": f"True or False: According to the story, \"{mid['translation']}\"",
                "options": ["True", "False"],
                "correct_answer": "True",
                "explanation": f"True — stated in the text: 「{mid.get('japanese', '')}」.",
            }
        )

    # Q3: Key vocabulary in context from readingVocabulary ("単語 (よみ) - Romaji - English")
    vocab_lines: list[str] = data.get("readingVocabulary") or []
    parsed_vocab: list[tuple[str, str, str]] = []
    for line in vocab_lines:
        m = re.match(r"^([^\s(（]+)\s*[（(]([^)）]+)[)）]\s*-\s*[^-]+\s*-\s*(.+)$", line.strip())
        if m:
            parsed_vocab.append((m.group(1).strip(), m.group(2).strip(), m.group(3).strip()))
    if len(parsed_vocab) >= 3:
        w, rd, eng = parsed_vocab[0]
        distractors = [v[2] for v in parsed_vocab[1:4]]
        questions.append(
            {
                "question_type": "multiple_choice",
                "question": f"In this story, what does the vocabulary word 「{w} ({rd})」 mean?",
                "options": [eng, *distractors],
                "correct_answer": eng,
                "explanation": f"「{w}」 ({rd}) means \"{eng}\".",
            }
        )

    # Q4: Fill-in-the-blank or second sentence detail if enough vocabulary words exist
    if len(parsed_vocab) >= 4:
        w2, rd2, eng2 = parsed_vocab[1]
        for s in sentences:
            if w2 in s.get("japanese", ""):
                blanked = s["japanese"].replace(w2, "（＿＿＿）", 1)
                d_words = [v[0] for v in parsed_vocab if v[0] != w2][:3]
                if len(d_words) >= 2:
                    questions.append(
                        {
                            "question_type": "fill_blank",
                            "question": f"Choose the word from the passage that completes this sentence:\n「{blanked}」 ({s.get('translation', '')})",
                            "options": [w2, *d_words],
                            "correct_answer": w2,
                            "explanation": f"「{w2}」 ({rd2}: {eng2}) completes the original sentence.",
                        }
                    )
                    break

    return questions[:4]


def fetch_hanabira_story(key: str, idx: int) -> dict[str, Any]:
    url = f"{HANABIRA_BASE}/japanese/reading/{key}"
    html = fetch_text(url)

    # 1. Extract initialData from __next_f payload
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)', html, re.S)
    data: dict[str, Any] | None = None
    for ch in chunks:
        decoded = json.loads(f'"{ch}"')
        if '"initialData":' in decoded:
            pos = decoded.find('"initialData":')
            start = decoded.find("{", pos)
            depth = 0
            for i in range(start, len(decoded)):
                if decoded[i] == "{":
                    depth += 1
                elif decoded[i] == "}":
                    depth -= 1
                    if depth == 0:
                        data = json.loads(decoded[start : i + 1])
                        break
            if data:
                break
    if not data:
        raise ValueError(f"Missing initialData in {url}")

    # 2. Extract rendered ruby-annotated sentences matching japaneseText
    # Find <ruby> blocks inside <p> or sentence spans in HTML
    ruby_para_map: dict[str, list[dict[str, str | None]]] = {}
    for p_m in re.finditer(r"<p\b[^>]*>(.*?)</p>", html, re.DOTALL | re.IGNORECASE):
        inner = p_m.group(1)
        if "<ruby>" in inner:
            plain, segs = extract_ruby_segments(inner)
            clean_plain = re.sub(r"\s+", "", plain)
            ruby_para_map[clean_plain] = segs

    jp_paras: list[str] = data.get("japaneseText") or []
    en_paras: list[str] = data.get("englishTranslation") or []
    ro_paras: list[str] = data.get("romanizedText") or []
    sent_payload: list[dict[str, Any]] = data.get("sentencePayload") or []

    # Map sentence audio by normalized japanese sentence
    sent_audio_map = {
        re.sub(r"\s+", "", s.get("japanese", "")): (
            f"{HANABIRA_BASE}{s['audioPath']}" if s.get("audioPath") else None
        )
        for s in sent_payload
    }

    structured_paras: list[dict[str, Any]] = []
    for p_idx, jp_text in enumerate(jp_paras):
        norm = re.sub(r"\s+", "", jp_text)
        segs = ruby_para_map.get(norm)
        if not segs:
            # Try reconstructing from matching sentence-level ruby blocks
            combined_segs: list[dict[str, str | None]] = []
            matched_any = False
            for sent in split_japanese_sentences(jp_text):
                s_norm = re.sub(r"\s+", "", sent)
                if s_norm in ruby_para_map:
                    combined_segs.extend(ruby_para_map[s_norm])
                    matched_any = True
                else:
                    combined_segs.append({"surface": sent, "reading": None})
            segs = combined_segs if matched_any else [{"surface": jp_text, "reading": None}]

        # Collect sentence audio links belonging to this paragraph
        sents_out: list[dict[str, Any]] = []
        for sent in split_japanese_sentences(jp_text):
            s_norm = re.sub(r"\s+", "", sent)
            sents_out.append(
                {
                    "japanese": sent,
                    "audio_url": sent_audio_map.get(s_norm),
                }
            )

        structured_paras.append(
            {
                "japanese": jp_text,
                "reading_segments": segs,
                "english": en_paras[p_idx] if p_idx < len(en_paras) else None,
                "romanization": ro_paras[p_idx] if p_idx < len(ro_paras) else None,
                "audio_url": next((s["audio_url"] for s in sents_out if s["audio_url"]), None),
                "sentences": sents_out,
            }
        )

    # Paginate into 2 paragraphs per page so short graded stories also support pagination smoothly
    pages: list[dict[str, Any]] = []
    for i in range(0, len(structured_paras), 2):
        pages.append(
            {
                "page_index": len(pages),
                "paragraphs": structured_paras[i : i + 2],
            }
        )
    if not pages:
        pages = [{"page_index": 0, "paragraphs": []}]

    vocab_notes = data.get("readingVocabulary") or []
    grammar_notes = data.get("readingGrammar") or []

    p_tag = (data.get("p_tag") or "").lower()
    diff = p_tag.replace("jlpt_", "") if p_tag.startswith("jlpt_") else "unclassified"
    s_tag = (data.get("s_tag") or "daily_life").lower()
    primary_genre, genre_list = HANABIRA_S_TAG_GENRE.get(s_tag, ("everyday_life", ["everyday_life"]))

    full_audio = f"{HANABIRA_BASE}{data['textAudio']}" if data.get("textAudio") else None
    char_count = sum(len(p["japanese"]) for p in structured_paras)

    vocab_keywords = []
    for line in vocab_notes:
        m = re.match(r"^([^\s(（]+)", line.strip())
        if m:
            vocab_keywords.append(m.group(1))

    return {
        "slug": f"hanabira-{key}",
        "title": data.get("titleJp") or data.get("title") or key,
        "english_title": data.get("title") or "",
        "romaji_title": data.get("titleRomaji") or "",
        "author": "Hanabira.org Contributors",
        "difficulty": diff,
        "jlpt_level": DIFFICULTY_TO_JLPT.get(diff),
        "genre": primary_genre,
        "genres": genre_list,
        "description": data.get("shortDescription") or "",
        "estimated_minutes": max(2, round(char_count / 240)),
        "word_count": char_count,
        "cover_theme": COVER_THEMES[idx % len(COVER_THEMES)],
        "cover_image_url": None,
        "source_name": "Hanabira.org Japanese Reading",
        "source_url": url,
        "source_id": key,
        "copyright_notice": "Content imported under Creative Commons Attribution 4.0 International (CC BY 4.0) from Hanabira.org.",
        "license": "CC BY 4.0",
        "is_featured": idx in (0, 8, 16, 24),
        "is_external_only": False,
        "external_url": None,
        "audio_url": full_audio,
        "has_audio": bool(full_audio),
        "has_furigana": any(
            seg.get("reading") for p in structured_paras for seg in p["reading_segments"]
        ),
        "has_translation": any(p.get("english") for p in structured_paras),
        "chapters": [
            {
                "chapter_index": 0,
                "title": data.get("titleJp") or data.get("title") or "Story",
                "vocab_notes": vocab_notes,
                "grammar_notes": grammar_notes,
                "pages": pages,
            }
        ],
        "quiz": build_hanabira_quiz(data),
        "vocab_keywords": vocab_keywords[:30],
    }


def main() -> None:
    books: list[dict[str, Any]] = []

    # 1. Fetch all Hanabira.org graded stories (N5–N2)
    index_html = fetch_text(f"{HANABIRA_BASE}/japanese/reading")
    keys = sorted(set(re.findall(r"jlpt_n[1-5]_reading_\d+", index_html)))
    print(f"Discovered {len(keys)} Hanabira stories...")
    for idx, key in enumerate(keys):
        try:
            book = fetch_hanabira_story(key, idx)
            books.append(book)
            print(f"  [OK] {book['slug']} ({book['difficulty']}) audio={book['has_audio']} ruby={book['has_furigana']} quiz={len(book['quiz'])}")
        except Exception as exc:
            print(f"  [SKIP] {key}: {exc}")

    # 2. Fetch Public Domain Aozora Bunko classics (cross-referenced from Yomimaru's Yomibunko library)
    aozora_specs = [
        {
            "slug": "aozora-amedama",
            "card_url": "https://www.aozora.gr.jp/cards/000121/card4723.html",
            "english_title": "The Candy Drop",
            "difficulty": "n4",
            "genres": ["everyday_life", "culture"],
            "description": "A gentle folktale by Nankichi Niimi about a mother traveling with two children on a ferry when a gruff traveler takes notice.",
            "cover_theme": "peach",
            "max_pages": 4,
            "is_featured": True,
            "quiz": [
                {
                    "question_type": "multiple_choice",
                    "question": "作品『飴だま』の中で、母親と二人の子どもはどこへ行くところでしたか。",
                    "options": ["はるの町へ", "山の向こうへ", "お寺へ", "海のおしろへ"],
                    "correct_answer": "はるの町へ",
                    "explanation": "物語の冒頭で、母親と二人の子どもは「はるの町」へ行くところだと書かれています。",
                },
                {
                    "question_type": "true_false",
                    "question": "True or False: 子どもたちとお母さんは小さな船に乗って川を渡りました。",
                    "options": ["True", "False"],
                    "correct_answer": "True",
                    "explanation": "旅の中で渡し船に乗る場面が描かれています。",
                },
                {
                    "question_type": "multiple_choice",
                    "question": "作者「新美南吉 (にいみ・なんきち)」の作風として正しいものはどれですか。",
                    "options": ["日本の子ども向け童話の名作", "SF宇宙小説", "江戸時代の法律書", "料理レシピ集"],
                    "correct_answer": "日本の子ども向け童話の名作",
                    "explanation": "新美南吉は『ごん狐』『手袋を買いに』『飴だま』などで知られる日本の代表的な童話作家です。",
                },
            ],
        },
        {
            "slug": "aozora-tebukuro-wo-kaini",
            "card_url": "https://www.aozora.gr.jp/cards/000121/card637.html",
            "english_title": "Buying Mittens",
            "difficulty": "n4",
            "genres": ["fantasy", "everyday_life"],
            "description": "A heartwarming winter classic by Nankichi Niimi where a young fox heads into town alone to buy mittens for his cold paws.",
            "cover_theme": "lavender",
            "max_pages": 6,
            "is_featured": True,
            "quiz": [
                {
                    "question_type": "multiple_choice",
                    "question": "子狐は町へ何を買いに行きましたか。",
                    "options": ["てぶくろ", "くつ", "あめだま", "ぼうし"],
                    "correct_answer": "てぶくろ",
                    "explanation": "寒い冬、子狐は手がかじかんだため町へ手袋（てぶくろ）を買いに行きました。",
                },
                {
                    "question_type": "true_false",
                    "question": "True or False: お母さん狐は人間の手が怖くて、町の中には入れませんでした。",
                    "options": ["True", "False"],
                    "correct_answer": "True",
                    "explanation": "お母さん狐は人間との昔の出来事を恐れ、子狐の片手だけを人間の手に変えて町へ送り出しました。",
                },
                {
                    "question_type": "multiple_choice",
                    "question": "『手袋を買いに』の季節はいつですか。",
                    "options": ["雪の降る冬", "真夏", "梅雨", "春のお花見"],
                    "correct_answer": "雪の降る冬",
                    "explanation": "冒頭から寒い冬と雪の朝が描かれています。",
                },
            ],
        },
        {
            "slug": "aozora-gongitsune",
            "card_url": "https://www.aozora.gr.jp/cards/000121/card628.html",
            "english_title": "Gon, the Little Fox",
            "difficulty": "n3",
            "genres": ["culture", "everyday_life"],
            "description": "One of Japan's most beloved classic stories about Gon, a mischievous fox who tries quietly to make amends with Hyōjū.",
            "cover_theme": "champagne",
            "max_pages": 7,
            "is_featured": False,
            "quiz": [
                {
                    "question_type": "multiple_choice",
                    "question": "ごん狐の物語で、ごんが最初にしてしまったいたずらは何ですか。",
                    "options": ["兵十のうなぎを逃がしてしまった", "兵十の家をこわした", "村の橋を壊した", "帽子をかくした"],
                    "correct_answer": "兵十のうなぎを逃がしてしまった",
                    "explanation": "ごんは兵十がとった魚やうなぎにいたずらをして逃がしてしまいました。",
                },
                {
                    "question_type": "true_false",
                    "question": "True or False: ごんは兵十におわびをするため、毎日栗（くり）やまつたけを届けました。",
                    "options": ["True", "False"],
                    "correct_answer": "True",
                    "explanation": "ごんは反省して、こっそり栗やまつたけを兵十の家へ届け続けました。",
                },
                {
                    "question_type": "multiple_choice",
                    "question": "『ごん狐』に出てくる季節の食べ物はどれですか。",
                    "options": ["くり・まつたけ", "すいか・かき氷", "さくらもち", "クリスマスケーキ"],
                    "correct_answer": "くり・まつたけ",
                    "explanation": "秋の山でとれる栗やまつたけが登場します。",
                },
            ],
        },
        {
            "slug": "aozora-nobara",
            "card_url": "https://www.aozora.gr.jp/cards/001475/card51034.html",
            "english_title": "The Wild Rose",
            "difficulty": "n3",
            "genres": ["history", "culture"],
            "description": "Mimei Ogawa's moving anti-war story of an elderly veteran and a young soldier guarding opposite sides of a quiet border.",
            "cover_theme": "mint",
            "max_pages": 5,
            "is_featured": False,
            "quiz": [
                {
                    "question_type": "multiple_choice",
                    "question": "国境を守っていた二人の兵士は、最初どのような関係でしたか。",
                    "options": ["お互いに仲よくチェスなどをする友人", "一度も話さない無口な相手", "同じ家族の兄弟", "学校の先生と生徒"],
                    "correct_answer": "お互いに仲よくチェスなどをする友人",
                    "explanation": "戦争が始まる前、老人と青年は国境で仲よく語り合い、将棋（チェス）をして過ごしていました。",
                },
                {
                    "question_type": "true_false",
                    "question": "True or False: 二人の国の間で戦争が始まり、やがて敵同士になってしまいました。",
                    "options": ["True", "False"],
                    "correct_answer": "True",
                    "explanation": "平和だった国境は戦争によって引き裂かれてしまいます。",
                },
                {
                    "question_type": "multiple_choice",
                    "question": "物語の題名にもなっている国境のそばの花は何ですか。",
                    "options": ["野ばら", "さくら", "ひまわり", "あじさい"],
                    "correct_answer": "野ばら",
                    "explanation": "白い野ばらの花が二人の思い出と結びついて描かれています。",
                },
            ],
        },
        {
            "slug": "aozora-kumo-no-ito",
            "card_url": "https://www.aozora.gr.jp/cards/000879/card92.html",
            "english_title": "The Spider's Thread",
            "difficulty": "n2",
            "genres": ["fantasy", "culture"],
            "description": "Ryūnosuke Akutagawa's iconic moral parable of Buddha lowering a single silver spider's thread down into hell for the bandit Kandata.",
            "cover_theme": "slate",
            "max_pages": 5,
            "is_featured": True,
            "quiz": [
                {
                    "question_type": "multiple_choice",
                    "question": "お釈迦様はなぜカンダタに一本の蜘蛛の糸を垂らしましたか。",
                    "options": ["生前、一匹の小さな蜘蛛を踏み殺さずに助けたから", "カンダタが毎日お祈りをしていたから", "カンダタが王様だったから", "蓮の池の番人だったから"],
                    "correct_answer": "生前、一匹の小さな蜘蛛を踏み殺さずに助けたから",
                    "explanation": "カンダタが昔、小さな蜘蛛の命を助けたただ一つの善行にお釈迦様が目を留めたためです。",
                },
                {
                    "question_type": "true_false",
                    "question": "True or False: 蜘蛛の糸は、下の罪人たちが上ってきた重さだけで切れました。",
                    "options": ["True", "False"],
                    "correct_answer": "False",
                    "explanation": "カンダタが「この糸は俺のものだぞ」と自分勝手な言葉を出した途端、蜘蛛の糸はぷつりと切れました。",
                },
                {
                    "question_type": "multiple_choice",
                    "question": "お釈迦様が散歩していた場所はどこですか。",
                    "options": ["極楽の蓮池（はすいけ）のふち", "東京の駅", "嵐山の山道", "夜の海辺"],
                    "correct_answer": "極楽の蓮池（はすいけ）のふち",
                    "explanation": "冒頭で極楽の蓮池のふちを歩いていた場面から始まります。",
                },
            ],
        },
        {
            "slug": "aozora-chumon-no-oi-ryoriten",
            "card_url": "https://www.aozora.gr.jp/cards/000081/card43754.html",
            "english_title": "The Restaurant of Many Orders",
            "difficulty": "n2",
            "genres": ["mystery", "fantasy"],
            "description": "Kenji Miyazawa's famously eerie tale of two proud city hunters who stumble upon a mysterious Western restaurant deep in the mountains.",
            "cover_theme": "dusty",
            "max_pages": 6,
            "is_featured": True,
            "quiz": [
                {
                    "question_type": "multiple_choice",
                    "question": "二人の若い紳士は山の中で何を見つけて中に入りましたか。",
                    "options": ["立派な西洋料理店『山猫軒』", "古いお寺", "小さな温泉宿", "駅の売店"],
                    "correct_answer": "立派な西洋料理店『山猫軒』",
                    "explanation": "森の奥で突然見つけた西洋料理店「RESTAURANT 山猫軒」に入っていきます。",
                },
                {
                    "question_type": "true_false",
                    "question": "True or False: 店の扉には、中へ進むごとにいろいろな「注文（注意書き）」が書いてありました。",
                    "options": ["True", "False"],
                    "correct_answer": "True",
                    "explanation": "髪をとかすこと、靴の泥を落とすこと、塩やクリームを塗ることなど次々と注文が現れます。",
                },
                {
                    "question_type": "multiple_choice",
                    "question": "このレストランの「注文が多い」本当の意味に、二人は最後どう気づきましたか。",
                    "options": ["自分たちが食べるのではなく、自分たちが料理される側だった", "値段がとても高かった", "メニューが全部売り切れだった", "店主が寝坊していた"],
                    "correct_answer": "自分たちが食べるのではなく、自分たちが料理される側だった",
                    "explanation": "すべての注文が「山猫が二人を食べるための下ごしらえ」だったと気づきます。",
                },
            ],
        },
        {
            "slug": "aozora-hazakura-to-mateki",
            "card_url": "https://www.aozora.gr.jp/cards/000035/card42376.html",
            "english_title": "Cherry Leaves and the Magic Flute",
            "difficulty": "n1",
            "genres": ["romance", "everyday_life"],
            "description": "Osamu Dazai's tender story told by an older woman recalling a quiet wartime spring, sisterly devotion, and mysterious love letters.",
            "cover_theme": "peach",
            "max_pages": 6,
            "is_featured": False,
            "quiz": [
                {
                    "question_type": "multiple_choice",
                    "question": "物語の語り手である「私」は、この思い出をいつごろの出来事として語っていますか。",
                    "options": ["三十五年ほど前の葉桜のころ", "昨日の朝の出来事", "百年後の未来", "小学生の夏休み"],
                    "correct_answer": "三十五年ほど前の葉桜のころ",
                    "explanation": "老婦人が三十五年ほど前の若い頃を振り返って語る構成です。",
                },
                {
                    "question_type": "true_false",
                    "question": "True or False: 語り手は、妹を元気づけるために内緒で手紙を書いていました。",
                    "options": ["True", "False"],
                    "correct_answer": "True",
                    "explanation": "病気の妹を思いやる姉のやさしい嘘と愛が描かれています。",
                },
            ],
        },
        {
            "slug": "aozora-hashire-melos",
            "card_url": "https://www.aozora.gr.jp/cards/000035/card1567.html",
            "english_title": "Run, Melos!",
            "difficulty": "n1",
            "genres": ["history", "culture"],
            "description": "Osamu Dazai's classic tale of friendship, trust, and determination set in ancient Syracuse as Melos races sunset to save his friend Selinuntius.",
            "cover_theme": "slate",
            "max_pages": 7,
            "is_featured": True,
            "quiz": [
                {
                    "question_type": "multiple_choice",
                    "question": "メロスは王様に処刑を待ってもらう間、誰を人質（身代わり）として残しましたか。",
                    "options": ["親友のセリヌンティウス", "メロスの妹", "村の羊飼い", "王様の家来"],
                    "correct_answer": "親友のセリヌンティウス",
                    "explanation": "メロスは竹馬の友・石工のセリヌンティウスを人質に預けて三日間の約束をしました。",
                },
                {
                    "question_type": "true_false",
                    "question": "True or False: メロスは妹の結婚式を済ませたあと、約束通り日の暮れ前に戻ろうと走り続けました。",
                    "options": ["True", "False"],
                    "correct_answer": "True",
                    "explanation": "嵐で増水した川や山賊などの困難を乗り越え、信頼を守るために走り抜きます。",
                },
                {
                    "question_type": "multiple_choice",
                    "question": "物語の冒頭でメロスが「激怒した」相手は誰ですか。",
                    "options": ["邪智暴虐の王ディオニス", "セリヌンティウス", "シラクスの市民", "旅の商人"],
                    "correct_answer": "邪智暴虐の王ディオニス",
                    "explanation": "有名な書き出し「メロスは激怒した。必ず、かの邪智暴虐の王を除かなければならぬと決意した。」から始まります。",
                },
            ],
        },
        {
            "slug": "aozora-yume-juya",
            "card_url": "https://www.aozora.gr.jp/cards/000148/card799.html",
            "english_title": "Ten Nights of Dreams",
            "difficulty": "n1",
            "genres": ["romance", "fantasy"],
            "description": "Natsume Sōseki's haunting sequence of ten surreal dreams—opening with a man keeping a century-long vigil for his beloved beneath a white lily.",
            "cover_theme": "lavender",
            "max_pages": 6,
            "is_featured": False,
            "quiz": [
                {
                    "question_type": "multiple_choice",
                    "question": "「第一夜」で、女は死ぬ前に男に何を約束して待っていてほしいと言いましたか。",
                    "options": ["百年待っていてほしい", "三日だけ待ってほしい", "船で迎えに来てほしい", "手紙を書いてほしい"],
                    "correct_answer": "百年待っていてほしい",
                    "explanation": "「百年待っていて下さい」という言葉を信じて男は待ち続けます。",
                },
                {
                    "question_type": "true_false",
                    "question": "True or False: 第一夜の最後、真っ白な百合の花びらが男の額に触れたとき、「百年はもう来ていた」と気づきます。",
                    "options": ["True", "False"],
                    "correct_answer": "True",
                    "explanation": "真珠貝で穴を掘り、墓のそばで赤い日が東から出て西へ落ちるのを数え続け、百合の開花とともに再会します。",
                },
            ],
        },
        {
            "slug": "aozora-takasebune",
            "card_url": "https://www.aozora.gr.jp/cards/000129/card45245.html",
            "english_title": "Takasebune (The Boat on the Takase River)",
            "difficulty": "n1",
            "genres": ["history", "culture"],
            "description": "Mori Ōgai's historical masterpiece following a Kyoto river boat transporting a remarkably serene prisoner named Kisuke down the Takase River.",
            "cover_theme": "champagne",
            "max_pages": 7,
            "is_featured": False,
            "quiz": [
                {
                    "question_type": "multiple_choice",
                    "question": "高瀬舟に乗せられた罪人「喜助」の態度を見て、同心の羽田庄兵衛は何に不思議を感じましたか。",
                    "options": ["島流しになるのに、悲しそうな様子がなく穏やかで満足そうだったこと", "ずっと船から飛び降りようとしていたこと", "一晩中大声で歌っていたこと", "何も持っていないのに金持ちだったこと"],
                    "correct_answer": "島流しになるのに、悲しそうな様子がなく穏やかで満足そうだったこと",
                    "explanation": "過去の罪人とは全く違う喜助の晴れやかな表情に庄兵衛は強い関心を抱きます。",
                },
                {
                    "question_type": "true_false",
                    "question": "True or False: 舞台は江戸時代の京都の高瀬川を下る夜の舟の上です。",
                    "options": ["True", "False"],
                    "correct_answer": "True",
                    "explanation": "京都の町奉行所から遠島（流刑）に処された罪人を運ぶ夜の川舟が舞台です。",
                },
            ],
        },
        {
            "slug": "aozora-nisen-doka",
            "card_url": "https://www.aozora.gr.jp/cards/001779/card56647.html",
            "english_title": "The Two-Sen Copper Coin",
            "difficulty": "n1",
            "genres": ["mystery"],
            "description": "Edogawa Ranpo's debut Japanese detective mystery introducing code-breaking, cipher deduction, and an ingenious crime puzzle centered on a copper coin.",
            "cover_theme": "slate",
            "max_pages": 6,
            "is_featured": False,
            "quiz": [
                {
                    "question_type": "multiple_choice",
                    "question": "『二銭銅貨』の作者「江戸川乱歩」は日本のどのジャンルの先駆者ですか。",
                    "options": ["推理・探偵小説", "俳句集", "平安時代の和歌", "現代料理本"],
                    "correct_answer": "推理・探偵小説",
                    "explanation": "『二銭銅貨』は江戸川乱歩のデビュー作であり、日本近代探偵小説の記念碑的作品です。",
                },
                {
                    "question_type": "true_false",
                    "question": "True or False: この物語には暗号や論理的な謎解きが含まれています。",
                    "options": ["True", "False"],
                    "correct_answer": "True",
                    "explanation": "点字や暗号文を使った巧妙な謎解きが展開されます。",
                },
            ],
        },
    ]

    for spec in aozora_specs:
        try:
            book = fetch_aozora_book(**spec)
            books.append(book)
            print(f"  [OK Aozora] {book['slug']} ({book['difficulty']}) words={book['word_count']} pages={len(book['chapters'][0]['pages'])}")
        except Exception as exc:
            print(f"  [ERR Aozora] {spec['slug']}: {exc}")

    # 3. External Yomimaru Library Catalog References (for copyrighted Yomimaru Originals — link out cleanly, never copy body!)
    yomimaru_refs = [
        {
            "slug": "yomimaru-ref-summer-festival",
            "title": "なつまつり",
            "english_title": "Summer Festival",
            "romaji_title": "Natsumatsuri",
            "author": "Yomimaru Originals",
            "difficulty": "beginner",
            "jlpt_level": 6,
            "genre": "culture",
            "genres": ["culture", "everyday_life"],
            "description": "A kana-only starter story following a lively summer festival with takoyaki, goldfish scooping, and fireworks. Read directly on Yomimaru.",
            "estimated_minutes": 2,
            "word_count": 38,
            "cover_theme": "peach",
            "cover_image_url": "https://yomimaru.app/library/covers/kana-starter-festival.webp",
            "source_name": "Yomimaru Library",
            "source_url": "https://yomimaru.app/library",
            "source_id": "kana-starter-festival",
            "copyright_notice": "Original graded story copyrighted by Yomimaru (Redmoon Systems OÜ). Linked externally without republishing protected text.",
            "license": "Proprietary · External Reading Link",
            "is_featured": True,
            "is_external_only": True,
            "external_url": "https://yomimaru.app/library",
            "audio_url": None,
            "has_audio": False,
            "has_furigana": True,
            "has_translation": True,
            "chapters": [],
            "quiz": [],
            "vocab_keywords": ["なつまつり", "はなび", "たこやき"],
        },
        {
            "slug": "yomimaru-ref-morning-konbini",
            "title": "あさの コンビニ",
            "english_title": "Morning at the Convenience Store",
            "romaji_title": "Asa no Konbini",
            "author": "Yomimaru Originals",
            "difficulty": "beginner",
            "jlpt_level": 6,
            "genre": "everyday_life",
            "genres": ["everyday_life"],
            "description": "A gentle kana-starter episode visiting a neighborhood konbini for breakfast. Hosted externally on Yomimaru.",
            "estimated_minutes": 2,
            "word_count": 45,
            "cover_theme": "mint",
            "cover_image_url": None,
            "source_name": "Yomimaru Library",
            "source_url": "https://yomimaru.app/library",
            "source_id": "yomimaru-beginner-konbini",
            "copyright_notice": "Original graded reader copyrighted by Yomimaru (Redmoon Systems OÜ). Open on Yomimaru to read.",
            "license": "Proprietary · External Reading Link",
            "is_featured": False,
            "is_external_only": True,
            "external_url": "https://yomimaru.app/library",
            "audio_url": None,
            "has_audio": False,
            "has_furigana": True,
            "has_translation": True,
            "chapters": [],
            "quiz": [],
            "vocab_keywords": ["コンビニ", "あさ"],
        },
    ]
    books.extend(yomimaru_refs)

    READING_BOOKS_JSON.parent.mkdir(parents=True, exist_ok=True)
    READING_BOOKS_JSON.write_text(json.dumps(books, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {len(books)} total reading books to {READING_BOOKS_JSON}")


if __name__ == "__main__":
    main()
