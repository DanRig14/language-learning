import assert from "node:assert/strict";
import test from "node:test";
import { extractSpokenJapanese } from "./japaneseAudioText.ts";

test("extractSpokenJapanese never returns ASCII romaji when kana text is provided", () => {
  assert.equal(extractSpokenJapanese("ち", "chi"), "ち");
  assert.equal(extractSpokenJapanese("し", "shi"), "し");
  assert.equal(extractSpokenJapanese("つ", "tsu"), "つ");
  assert.equal(extractSpokenJapanese("ふ", "fu"), "ふ");
  assert.equal(extractSpokenJapanese("あ", "a"), "あ");
  assert.equal(extractSpokenJapanese("か", "ka"), "か");
  assert.equal(extractSpokenJapanese("きゃ", "kya"), "きゃ");
});

test("extractSpokenJapanese strips parenthetical romaji/English notes", () => {
  assert.equal(extractSpokenJapanese("ち (chi)"), "ち");
  assert.equal(extractSpokenJapanese("は (particle)"), "は");
});

test("extractSpokenJapanese prefers Japanese kana reading for kanji words", () => {
  assert.equal(extractSpokenJapanese("食べる", "たべる"), "たべる");
  assert.equal(extractSpokenJapanese("日本", "にっぽん"), "にっぽん");
});
