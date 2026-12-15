# Feature Spec: Hiragana & Katakana Decks, Learning, Testing, and SM-2 SRS

## Overview
Add Hiragana (46 characters) and Katakana (46 characters) decks with:
1. **Main Page Sections:** Two clickable deck sections (**Hiragana** and **Katakana**) with **Test** and **Learn** buttons below them.
2. **All-Characters Deck View:** Clicking a section opens all 46 characters rendered as cards with the large Japanese character centered and its romaji text below.
3. **Selection Modes for Learn:**
   - Predetermined groups of 5 characters (Batches 1–10, or "Next 5 unlearned")
   - Custom user-selected characters from the deck grid
   - Due SRS reviews
4. **Test Mode:** Practice all 46 characters of Hiragana or Katakana in randomized order.
5. **Quiz Format:** Multiple-choice questions with 4–6 options in two directions:
   - **Character → Romaji** (e.g., shows `て`, select from `te`, `do`, `a`, `me`)
   - **Romaji → Character** (e.g., shows `te`, select from `て`, `と`, `あ`, `め`)
6. **SM-2 Spaced Repetition:** Answering in **Learn** mode updates each character's SM-2 SRS state (`ease_factor`, `interval_days`, `repetitions`, `lapses`, `due_at`).

---

## Database Entities

### `kana_characters`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | Primary Key | Auto-increment |
| `script` | `VARCHAR(16)` | Not Null, Indexed | `"hiragana"` or `"katakana"` |
| `character` | `VARCHAR(8)` | Not Null | e.g., `"あ"`, `"ア"` |
| `romaji` | `VARCHAR(16)` | Not Null | e.g., `"a"`, `"shi"`, `"n"` |
| `batch_number` | `INTEGER` | Not Null | Predetermined group of 5 (`1..10`) |
| `sort_order` | `INTEGER` | Not Null | `1..46` per script |

Unique constraint on `(script, character)`.

### `kana_srs_cards`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Primary Key | |
| `user_id` | `UUID` | FK → `users.id` (`CASCADE`), Not Null | |
| `kana_id` | `INTEGER` | FK → `kana_characters.id` (`CASCADE`), Not Null | |
| `state` | `VARCHAR(16)` | Not Null, default `"new"` | `"new"`, `"learning"`, `"review"` |
| `ease_factor` | `FLOAT` | Not Null, default `2.5` | SM-2 ease factor (min `1.3`) |
| `interval_days` | `INTEGER` | Not Null, default `0` | Current interval in days |
| `repetitions` | `INTEGER` | Not Null, default `0` | Consecutive successful reviews |
| `lapses` | `INTEGER` | Not Null, default `0` | Total times missed |
| `due_at` | `TIMESTAMPTZ` | Not Null, default `now()` | Next scheduled review |
| `last_reviewed_at` | `TIMESTAMPTZ` | Nullable | |

Unique constraint on `(user_id, kana_id)`.

### `kana_review_logs`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Primary Key | |
| `user_id` | `UUID` | FK → `users.id` (`CASCADE`), Not Null | |
| `card_id` | `UUID` | FK → `kana_srs_cards.id` (`CASCADE`), Not Null | |
| `is_correct` | `BOOLEAN` | Not Null | |
| `rating` | `VARCHAR(16)` | Not Null | `"again"`, `"hard"`, `"good"`, `"easy"` |
| `reviewed_at` | `TIMESTAMPTZ` | Not Null, default `now()` | |

---

## SM-2 Algorithm Rules
- Quality mapping: `again` = 1, `hard` = 3, `good` = 4, `easy` = 5.
- If `is_correct == false` (or `rating == "again"`):
  - `repetitions = 0`, `interval_days = 1`, `lapses += 1`, `state = "learning"`
- If `is_correct == true`:
  - `repetitions == 0` → `interval_days = 1`
  - `repetitions == 1` → `interval_days = 6`
  - `repetitions >= 2` → `interval_days = round(interval_days * ease_factor)`
  - `repetitions += 1`, `state = "review"`
- Update `ease_factor`: `max(1.3, ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))`.
- `due_at = now + timedelta(days=interval_days)`.

---

## Backend API Endpoints

- `GET /api/v1/kana/{script}` — List all 46 characters for `hiragana` or `katakana` with user's SRS progress and summary counts (`total`, `learned`, `due`).
- `POST /api/v1/kana/learn/session` — Build a Learn session (either for user-selected `kana_ids`, a `batch_number`, or automatically picking due cards / next 5 unlearned). Returns questions with 4–6 options.
- `POST /api/v1/kana/test/session` — Build a full 46-character Test session for `hiragana` or `katakana`.
- `POST /api/v1/kana/review` — Record an answer in Learn mode, update `kana_srs_cards` via SM-2, and insert into `kana_review_logs`.
