# Tulumi Phase 6 — Future Features Architecture Plan

> Status: **Architecture Planned** (Reading passages and variable-speed story audio playback are already implemented in `/reading`; external/paid AI speech & handwriting ML features remain intentionally unimplemented until approved).

---

## 1. Japanese Listening Exercises
- **Content Model (`listening_exercises`):** Links to existing `VocabItem`, `GrammarPoint`, or `ReadingBook` IDs, storing `audio_asset_url`, `transcript_jp`, `transcript_reading`, `english_translation`, `jlpt_level`, and comprehension question payloads (`dictation`, `meaning_choice`, `response_match`).
- **Session Engine (`POST /api/v1/listening/session`):** Samples exercises matching the learner's Phase 5 `LearnerKnowledgeSnapshot` (avoiding unknown kanji while targeting current JLPT readiness).
- **Mistake Integration:** Wrong listening answers flow directly into `mistake_entries` (`item_type="listening"`) via `record_mistake_outcome`.

## 2. Native & Slow Audio Playback (Pitch-Preserving)
- **Curated Native Audio:** Extend Reading Library's HTML5 player (which already supports `0.75x / 1.0x / 1.25x` playback on Hanabira recordings) to sentence-aligned word/vocab audio clips (e.g., licensed CC-BY datasets or local Kokoro/VOICEVOX offline batch pre-generation—no paid runtime API required).
- **Zero-Pitch-Distortion Slow Playback:**
  - Browser `HTMLAudioElement.preservesPitch = true` (standardized across Chrome/Safari/Firefox) at `0.6x` / `0.75x` / `0.85x`.
  - Fallback `Web Audio API` (`AudioContext` + `MediaElementAudioSourceNode`) waveform scrubbing with A-B loop points for shadowing practice.

## 3. Kanji Stroke-Order Practice
- **Dataset:** **KanjiVG** (Creative Commons BY-SA 3.0) SVG stroke paths keyed by Unicode codepoint mapped directly to `KanjiItem.character`.
- **Interactive SVG Trainer (`KanjiStrokePad`):**
  - Renders numbered stroke guides + step-by-step animated `stroke-dashoffset` replay.
  - Guides user pointer/touch strokes against expected start point, direction vector, and bounding box tolerances (100% client-side, zero network dependencies).

## 4. Handwriting Recognition
- **Stage A (Offline Free Engine):** Geometric stroke-count + normalized DTW / Rubine directional-feature matcher against KanjiVG reference vectors inside a Web Worker.
- **Stage B (Optional Self-Hosted / Opt-in):** Pluggable `HandwritingRecognizer` interface supporting local ONNX/TensorFlow.js Kanji classifier (`< 5 MB` quantized weights) so no user ink leaves the browser unless explicitly opted in.

## 5. Reading Passages (Implemented Foundation + Expansion)
- **Already Implemented:** Full Reading Library (`/reading`, 47 graded/classic books, `<ruby>` furigana toggle, EN translation modes, one-tap word lookup + SM-2 SRS save, bookmarks, explicit completion, 75% pass quizzes).
- **Next Expansion:** Sentence-level audio timestamp highlighting (`webvtt` cues), inline grammar-pattern cross-links into `/grammar/:slug`, and user highlight annotations.

## 6. AI Conversation Practice
- **Architecture:** Strict separation between curriculum grounding and generation:
  - Backend `/api/v1/conversation/session` injects the learner's known `VocabSrsCard`, `GrammarSrsCard`, and `UserGrammarProgress` allow-list into scenario prompts (e.g., ordering at a café, asking train directions).
  - Supports **Structured Offline Branching Roleplay** first (zero cost, curated natural dialogues) plus an optional opt-in LLM adapter behind explicit user API key configuration.
  - Every unrecognized word in dialogue can be tapped using the existing `reading_lookup` inspector and saved directly to `VocabSrsCard`.

## 7. Detailed Learning Analytics
- **Time-Series Warehouse (`analytics_daily_snapshots` + existing `*ReviewLog`):**
  - Retention decay curves by interval bucket (`1d`, `6d`, `14d`, `30d+`), Response-time percentiles, JLPT N5–N1 coverage radar (`vocab`, `kanji`, `grammar`, `reading`), and forecast of upcoming due reviews over the next 14 days.
