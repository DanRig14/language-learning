# Feature Spec: JLPT N5–N1 Scaling & Dynamic Sentence Page

## 1. JLPT N5–N1 Scaling (Vocab & Kanji)

### Vocabulary (~5,100+ words)
- Add `jlpt_level` (`INTEGER`, `5` = N5 .. `1` = N1, indexed) to `vocab_items`.
- Seed from `backend/seeds/vocab_n5.json` .. `vocab_n1.json`:
  - All N5 (662), N4 (632), N3 (1,797), N2 (1,831), and top 200 N1 words (~5,122 total).
  - Preserve thematic categories for the initial 100 core N5 words (`fruits_food`, `nouns`, `adjectives`, `verbs`, `time_numbers`), and tag remaining words by JLPT level (`n5`, `n4`, `n3`, `n2`, `n1`).
- **UI & API:**
  - `/vocab` shows **JLPT Levels (N5 → N1)** alongside the thematic N5 decks, with predetermined **Test 10 / 50 / 100** and **Learn Next 10 (SRS)** per level.
  - `/vocab/:category` supports pagination (`limit` / `offset` + search) so large N3/N2 decks load instantaneously.

### Kanji (~1,080 kanji + 20 radicals)
- Add `jlpt_level` (`INTEGER`, `0` for radicals, `5`..`1` for N5..N1, indexed) to `kanji_items`.
- Seed from `backend/seeds/kanji-jouyou.json`:
  - Keep the 20 WaniKani-style building-block radicals (`jlpt_level = 0`).
  - Seed all N5 (79), N4 (166), N3 (367), N2 (367), and top 120 N1 kanji (~1,099 total kanji), including `readings_on`, `readings_kun`, `meanings`, `strokes`, and `wk_radicals`.
- **UI & API:**
  - `/kanji` shows **Step 1: Radicals (20)** and **JLPT Kanji Levels (N5 → N1)** with predetermined **Test 10 / 30 / 50 / 100** and **Learn Next 10 (SRS)** per level.
  - `/kanji/:category` supports pagination + search.

---

## 2. Dynamic Sentence & Kana-Unlocked Vocab Page (`/sentences`)

### Part A: Kana-Unlocked Words
- Reads the user's learned Hiragana & Katakana characters from `kana_srs_cards` (`repetitions > 0`).
- Tracks progress toward the **20-kana milestone** (and beyond).
- Dynamically matches popular kana-only beginner words whose characters are **100% contained** in the user's learned kana set.
- Displays them as interactive **flip flashcards** (front: Japanese word, click to flip: English meaning + romaji/notes) so the learner immediately bridges from kana into real vocabulary.

### Part B: Basic Sentences with Highlighted Particles & Hover Breakdown
- Provides beginner sentences (e.g., `先生はやさしいです` — *"The teacher is nice"*, `私はりんごを食べます` — *"I eat an apple"*).
- Each sentence is structured as an ordered list of tokens:
  - `text`: Japanese surface form (e.g., `先生`, `は`, `やさしい`, `です`)
  - `reading`: Hiragana reading
  - `meaning`: English gloss
  - `pos`: Part of speech (`noun`, `particle`, `adjective`, `verb`, `copula`)
  - `is_particle`: Boolean
  - `particle_note`: Short explanation of why the particle is used (only for particles)
- **Visual & Interactive Behavior:**
  - Particles are visually highlighted (distinct badge/underline) to distinguish them from vocabulary words.
  - **Hovering any vocab token** shows a tooltip breaking down its reading, meaning, and part of speech.
  - **Hovering any particle** shows a brief tooltip explaining its grammatical role in the sentence.
