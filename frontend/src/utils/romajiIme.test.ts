import test from "node:test";
import assert from "node:assert/strict";

import {
  containsLatin,
  convertRomaji,
  isKanaOnly,
  romajiToKana,
  toHiragana,
  toKatakana,
} from "./romajiIme.ts";
import { checkJapaneseAnswer, normalizeJapanese } from "./answerCheck.ts";

test("basic vowels and standard rows", () => {
  assert.equal(romajiToKana("a"), "あ");
  assert.equal(romajiToKana("i"), "い");
  assert.equal(romajiToKana("u"), "う");
  assert.equal(romajiToKana("e"), "え");
  assert.equal(romajiToKana("o"), "お");
  assert.equal(romajiToKana("ka"), "か");
  assert.equal(romajiToKana("shi"), "し");
  assert.equal(romajiToKana("tsu"), "つ");
  assert.equal(romajiToKana("fu"), "ふ");
  assert.equal(romajiToKana("wo"), "を");
});

test("dakuten and handakuten", () => {
  assert.equal(romajiToKana("gagigugego"), "がぎぐげご");
  assert.equal(romajiToKana("zajizuzezo"), "ざじずぜぞ");
  assert.equal(romajiToKana("dadidudedo"), "だぢづでど");
  assert.equal(romajiToKana("babibubebo"), "ばびぶべぼ");
  assert.equal(romajiToKana("papipupepo"), "ぱぴぷぺぽ");
});

test("contracted sounds (yoon) and small kana", () => {
  assert.equal(romajiToKana("kya"), "きゃ");
  assert.equal(romajiToKana("sho"), "しょ");
  assert.equal(romajiToKana("cha"), "ちゃ");
  assert.equal(romajiToKana("chu"), "ちゅ");
  assert.equal(romajiToKana("cho"), "ちょ");
  assert.equal(romajiToKana("ja"), "じゃ");
  assert.equal(romajiToKana("ju"), "じゅ");
  assert.equal(romajiToKana("jo"), "じょ");
  assert.equal(romajiToKana("ryu"), "りゅ");
  assert.equal(romajiToKana("byo"), "びょ");
  assert.equal(romajiToKana("pya"), "ぴゃ");
  assert.equal(romajiToKana("xa"), "ぁ");
  assert.equal(romajiToKana("la"), "ぁ");
  assert.equal(romajiToKana("xtu"), "っ");
  assert.equal(romajiToKana("ltsu"), "っ");
  assert.equal(romajiToKana("xya"), "ゃ");
  assert.equal(romajiToKana("lyo"), "ょ");
});

test("double consonants and small tsu", () => {
  assert.equal(romajiToKana("gakkou"), "がっこう");
  assert.equal(romajiToKana("kippu"), "きっぷ");
  assert.equal(romajiToKana("zasshi"), "ざっし");
  assert.equal(romajiToKana("matcha"), "まっちゃ");
  assert.equal(romajiToKana("kitte"), "きって");
  assert.equal(romajiToKana("beddo"), "べっど");
  assert.equal(romajiToKana("issho"), "いっしょ");
});

test("ambiguous n handling (n, na, nn, n'ya, nnya, konnichiwa)", () => {
  assert.equal(romajiToKana("n"), "ん");
  assert.equal(romajiToKana("nn"), "ん");
  assert.equal(romajiToKana("na"), "な");
  assert.equal(romajiToKana("n'a"), "んあ");
  assert.equal(romajiToKana("n'ya"), "んや");
  assert.equal(romajiToKana("nnya"), "んにゃ");
  assert.equal(romajiToKana("konnichiha"), "こんにちは");
  assert.equal(romajiToKana("konnnichiha"), "こんにちは");
  assert.equal(romajiToKana("konnichiwa"), "こんにちわ");
  assert.equal(romajiToKana("annai"), "あんない");
  assert.equal(romajiToKana("kanji"), "かんじ");
  assert.equal(romajiToKana("sanpo"), "さんぽ");
  assert.equal(romajiToKana("kin'en"), "きんえん");
  assert.equal(romajiToKana("toukyou"), "とうきょう");
  assert.equal(romajiToKana("nihon"), "にほん");
  assert.equal(romajiToKana("nihonn"), "にほん");
});

test("common alternative romanization spellings", () => {
  assert.equal(romajiToKana("si"), "し");
  assert.equal(romajiToKana("shi"), "し");
  assert.equal(romajiToKana("ti"), "ち");
  assert.equal(romajiToKana("chi"), "ち");
  assert.equal(romajiToKana("tu"), "つ");
  assert.equal(romajiToKana("tsu"), "つ");
  assert.equal(romajiToKana("hu"), "ふ");
  assert.equal(romajiToKana("fu"), "ふ");
  assert.equal(romajiToKana("zi"), "じ");
  assert.equal(romajiToKana("ji"), "じ");
  assert.equal(romajiToKana("sya"), "しゃ");
  assert.equal(romajiToKana("tya"), "ちゃ");
  assert.equal(romajiToKana("zyo"), "じょ");
});

test("uppercase, mixed case, and katakana mode with extended sounds", () => {
  assert.equal(romajiToKana("GAKKOU"), "がっこう");
  assert.equal(romajiToKana("KoNnIcHiHa"), "こんにちは");
  assert.equal(romajiToKana("ko-hi-", "katakana"), "コーヒー");
  assert.equal(romajiToKana("takushi-", "katakana"), "タクシー");
  assert.equal(romajiToKana("fa", "katakana"), "ファ");
  assert.equal(romajiToKana("pa-thi-", "katakana"), "パーティー");
  assert.equal(romajiToKana("va", "katakana"), "ヴァ");
  assert.equal(romajiToKana("vu", "katakana"), "ヴ");
});

test("live typing keeps partial syllables pending without premature conversion", () => {
  assert.deepEqual(convertRomaji("k"), { committed: "", pending: "k" });
  assert.deepEqual(convertRomaji("sh"), { committed: "", pending: "sh" });
  assert.deepEqual(convertRomaji("ts"), { committed: "", pending: "ts" });
  assert.deepEqual(convertRomaji("n"), { committed: "", pending: "n" });
  assert.deepEqual(convertRomaji("ny"), { committed: "", pending: "ny" });
  assert.deepEqual(convertRomaji("gakk"), { committed: "がっ", pending: "k" });
  assert.deepEqual(convertRomaji("konn"), { committed: "こ", pending: "nn" });
  assert.deepEqual(convertRomaji("konni"), { committed: "こんに", pending: "" });
  assert.deepEqual(convertRomaji("konnn"), { committed: "こん", pending: "n" });
  assert.deepEqual(convertRomaji("がっk"), { committed: "がっ", pending: "k" });
  assert.deepEqual(convertRomaji("がっko"), { committed: "がっこ", pending: "" });
});

test("punctuation and script helper utilities", () => {
  assert.equal(romajiToKana("konnichiha."), "こんにちは。");
  assert.equal(romajiToKana("genki?"), "げんき？");
  assert.equal(romajiToKana("[nihongo]"), "「にほんご」");
  assert.equal(toHiragana("コーヒー"), "こーひー");
  assert.equal(toKatakana("こーひー"), "コーヒー");
  assert.equal(containsLatin("あa"), true);
  assert.equal(containsLatin("あいう"), false);
  assert.equal(isKanaOnly("こんにちは"), true);
  assert.equal(isKanaOnly("コーヒー"), true);
  assert.equal(isKanaOnly("日本語"), false);
});

test("answer validation is separate from conversion and rejects incomplete Latin", () => {
  assert.equal(normalizeJapanese("  こんにちは。 "), "こんにちは");

  // Correct romaji typed -> converted and matched
  const ok = checkJapaneseAnswer("gakkou", ["がっこう", "学校"], { mode: "hiragana" });
  assert.equal(ok.status, "correct");
  assert.equal(ok.given, "がっこう");

  // Direct kanji or kana input also accepted when in accepted list
  const okKanji = checkJapaneseAnswer("学校", ["がっこう", "学校"]);
  assert.equal(okKanji.status, "correct");

  // Leftover unconvertible Latin returns incomplete, never accepted
  const inc = checkJapaneseAnswer("kx", ["か"]);
  assert.equal(inc.status, "incomplete");

  // Empty input returns incomplete
  assert.equal(checkJapaneseAnswer("   ", ["あ"]).status, "incomplete");

  // Script-strict mode enforces hiragana vs katakana
  const wrongScript = checkJapaneseAnswer("a", ["ア"], {
    mode: "hiragana",
    scriptStrict: true,
  });
  assert.equal(wrongScript.status, "incorrect");

  const rightScript = checkJapaneseAnswer("a", ["ア"], {
    mode: "katakana",
    scriptStrict: true,
  });
  assert.equal(rightScript.status, "correct");

  // Non-strict mode accepts either kana script for vocabulary reading checks
  const flexible = checkJapaneseAnswer("ko-hi-", ["コーヒー"], {
    mode: "hiragana",
    scriptStrict: false,
  });
  assert.equal(flexible.status, "correct");

  // Wrong reading is rejected
  const wrong = checkJapaneseAnswer("sensei", ["がくせい"]);
  assert.equal(wrong.status, "incorrect");
});
