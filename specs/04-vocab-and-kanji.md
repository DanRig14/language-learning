# Feature Spec: Vocabulary & Kanji (WaniKani-Style Radicals + Beginner Kanji)

## Overview
Extend the application with **Vocabulary** and **Kanji** modules accessible from the Main Page, each supporting:
- Thematic/level sections with a **whole card view** and a **Learn** button per section
- Predetermined frequency/difficulty tiers (**10**, **50**, **All 100** for Vocab; **10**, **30**, **All 50** for Kanji)
- **Test** mode (practice all or a predetermined tier)
- **SM-2 Spaced Repetition** tracking in PostgreSQL

---

## 1. Vocabulary Structure (100 Core Beginner Words)
Organized into 5 thematic sections (20 words each, ranked `1..100` by beginner usefulness):
1. `fruits_food` — **Fruits & Food** (e.g., りんご, みかん, ごはん, みず)
2. `nouns` — **Everyday Nouns** (e.g., ひと, ともだち, いえ, がっこう)
3. `adjectives` — **Adjectives** (e.g., おおきい, ちいさい, あたらしい, すき)
4. `verbs` — **Common Verbs** (e.g., たべる, のむ, いく, みる)
5. `time_numbers` — **Time & Numbers** (e.g., きょう, あした, いち, に)

Each `vocab_items` row stores:
- `word` (Japanese, e.g., `りんご` or `食べる`)
- `reading` (hiragana reading, e.g., `たべる`)
- `meaning` (English, e.g., `to eat`)
- `part_of_speech` (`noun`, `i-adjective`, `na-adjective`, `verb`, `number`, `time`)
- `category` (`fruits_food`, `nouns`, `adjectives`, `verbs`, `time_numbers`)
- `frequency_rank` (`1..100`)

---

## 2. Kanji Structure (WaniKani-Style)
Follows the WaniKani two-layer progression:
1. **Radicals (`radicals` — 20 Building Blocks):** Fundamental visual components that make up kanji (e.g., 一 Ground, 口 Mouth, 日 Sun, 月 Moon, 木 Tree, 水 Water, 火 Fire, 人 Person, 山 Mountain, 川 River, 田 Rice Field, 目 Eye, 手 Hand, 心 Heart, 言 Say, 女 Woman, 子 Child, 力 Power, 門 Gate, 土 Earth).
2. **Beginner Kanji (50 Essential Kanji across 3 Levels):**
   - `numbers_nature` — **Level 1: Numbers & Nature** (e.g., 一, 二, 三, 日, 月, 火, 水, 木, 金, 土, 山, 川, 田, 雨, 花)
   - `people_body` — **Level 2: People & Body** (e.g., 人, 男, 女, 子, 目, 口, 耳, 手, 足, 心, 力, 友, 父, 母, 先)
   - `actions_time` — **Level 3: Time & Everyday Actions** (e.g., 今, 時, 分, 年, 本, 学, 校, 休, 見, 聞, 食, 飲, 行, 来, 言, 話, 読, 書, 買, 出)

Each `kanji_items` row stores:
- `item_type`: `"radical"` or `"kanji"`
- `category`: `"radicals"`, `"numbers_nature"`, `"people_body"`, or `"actions_time"`
- `character`: e.g. `休`
- `meaning`: e.g. `Rest`
- `onyomi`: e.g. `キュウ` (empty for radicals)
- `kunyomi`: e.g. `やす.む` (empty for radicals)
- `radicals`: JSONB list of building-block names, e.g. `["Person (亻)", "Tree (木)"]`
- `mnemonic`: Short WaniKani-style memory story
- `stroke_count`: Integer
- `sort_order`: Integer (`1..20` for radicals, `1..50` for kanji)

---

## 3. SRS & Quiz Mechanics
- Reuses the pure-Python **SM-2** scheduler (`apply_sm2` in `app/core/srs.py`).
- Dedicated SRS tables: `vocab_srs_cards` + `vocab_review_logs`, and `kanji_srs_cards` + `kanji_review_logs`.
- **Quiz format:** 4-option multiple choice mixing:
  - **Vocab:** Word → Meaning and Meaning → Word (with reading shown in feedback).
  - **Kanji / Radicals:** Character → Meaning and Meaning → Character (with readings & mnemonic shown in feedback).
