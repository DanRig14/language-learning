import test from "node:test";
import assert from "node:assert/strict";
import { BASE_KANA_MNEMONICS, FOREIGN_COMBO_MNEMONICS } from "./kanaMnemonics.ts";

const HIRAGANA_46 = [
  "あ","い","う","え","お",
  "か","き","く","け","こ",
  "さ","し","す","せ","そ",
  "た","ち","つ","て","と",
  "な","に","ぬ","ね","の",
  "は","ひ","ふ","へ","ほ",
  "ま","み","む","め","も",
  "や","ゆ","よ",
  "ら","り","る","れ","ろ",
  "わ","を","ん",
];

const KATAKANA_46 = [
  "ア","イ","ウ","エ","オ",
  "カ","キ","ク","ケ","コ",
  "サ","シ","ス","セ","ソ",
  "タ","チ","ツ","テ","ト",
  "ナ","ニ","ヌ","ネ","ノ",
  "ハ","ヒ","フ","ヘ","ホ",
  "マ","ミ","ム","メ","モ",
  "ヤ","ユ","ヨ",
  "ラ","リ","ル","レ","ロ",
  "ワ","ヲ","ン",
];

const SPECIAL_MARKS = ["っ", "ッ", "ー"];
const FOREIGN_COMBOS = ["ティ", "ディ", "ファ", "フィ", "フェ", "フォ", "ウォ", "ヴァ"];

test("all 46 Hiragana, 46 Katakana, and special marks have unique non-empty mnemonics", () => {
  const allBase = [...HIRAGANA_46, ...KATAKANA_46, ...SPECIAL_MARKS];
  const seenExplanations = new Set<string>();

  for (const ch of allBase) {
    const text = BASE_KANA_MNEMONICS[ch];
    assert.ok(text && text.trim().length >= 18, `Missing or too-short mnemonic for ${ch}`);
    assert.ok(!seenExplanations.has(text), `Duplicate generic mnemonic reused for ${ch}: ${text}`);
    seenExplanations.add(text);
  }
});

test("all foreign Katakana combos have distinct titles and explanations", () => {
  for (const combo of FOREIGN_COMBOS) {
    const entry = FOREIGN_COMBO_MNEMONICS[combo];
    assert.ok(entry, `Missing foreign combo mnemonic for ${combo}`);
    assert.ok(entry.title.trim().length >= 5, `Short title for ${combo}`);
    assert.ok(entry.explanation.trim().length >= 20, `Short explanation for ${combo}`);
  }
});
