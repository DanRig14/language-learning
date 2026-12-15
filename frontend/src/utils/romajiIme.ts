/**
 * Tulumi romaji → kana input engine.
 *
 * A longest-match, state-aware converter (not a naive character replacer):
 * - Incomplete syllables stay "pending" as romaji while typing ("k", "sh", "ts", "ny").
 * - Ambiguous "n" is resolved only when the next keystroke makes it unambiguous
 *   (n + consonant → ん, nn → ん, n' → ん, trailing n → ん only on final conversion).
 * - Doubled consonants produce small っ ("gakkou" → がっこう, "matcha" → まっちゃ).
 * - Common alternative romanizations (si/shi, ti/chi, tu/tsu, hu/fu, zi/ji, sya/sha, tya/cha).
 * - Small kana (x/l prefixes), extended katakana sounds (fa, ti→てぃ via "thi", vu), "-" → ー.
 * - Existing kana / kanji pass through unchanged so a field can mix committed kana + pending romaji.
 *
 * Kept free of TypeScript-only runtime syntax (no enums/namespaces) so it can be unit tested
 * directly with `node --test`.
 */

export type KanaOutputMode = "hiragana" | "katakana";

const VOWELS = "aiueo";

function buildTable(): Map<string, string> {
  const t = new Map<string, string>();
  const add = (keys: string[], kana: string) => {
    for (const k of keys) t.set(k, kana);
  };

  // Vowels
  add(["a"], "あ");
  add(["i"], "い");
  add(["u"], "う");
  add(["e"], "え");
  add(["o"], "お");

  // Basic rows: [consonant, あ-column, い, う, え, お]
  const rows: Array<[string, string]> = [
    ["k", "かきくけこ"],
    ["g", "がぎぐげご"],
    ["s", "さしすせそ"],
    ["z", "ざじずぜぞ"],
    ["t", "たちつてと"],
    ["d", "だぢづでど"],
    ["n", "なにぬねの"],
    ["h", "はひふへほ"],
    ["b", "ばびぶべぼ"],
    ["p", "ぱぴぷぺぽ"],
    ["m", "まみむめも"],
    ["r", "らりるれろ"],
  ];
  for (const [c, kana] of rows) {
    for (let v = 0; v < 5; v += 1) {
      t.set(c + VOWELS[v], kana[v]);
    }
  }

  // Hepburn & common alternatives
  add(["shi"], "し");
  add(["ji"], "じ");
  add(["chi"], "ち");
  add(["tsu"], "つ");
  add(["fu"], "ふ");
  add(["ya"], "や");
  add(["yu"], "ゆ");
  add(["yo"], "よ");
  add(["yi"], "い");
  add(["ye"], "いぇ");
  add(["wa"], "わ");
  add(["wo"], "を");
  add(["wu"], "う");
  add(["wi"], "うぃ");
  add(["we"], "うぇ");
  add(["la", "xa"], "ぁ");
  add(["li", "xi"], "ぃ");
  add(["lu", "xu"], "ぅ");
  add(["le", "xe"], "ぇ");
  add(["lo", "xo"], "ぉ");
  add(["lya", "xya"], "ゃ");
  add(["lyu", "xyu"], "ゅ");
  add(["lyo", "xyo"], "ょ");
  add(["ltu", "xtu", "ltsu", "xtsu"], "っ");
  add(["lwa", "xwa"], "ゎ");
  add(["xka", "lka"], "ゕ");
  add(["xke", "lke"], "ゖ");

  // Contracted sounds (yōon): consonant + y + a/u/o (and less common i/e)
  const yoonBases: Array<[string, string]> = [
    ["k", "き"],
    ["g", "ぎ"],
    ["n", "に"],
    ["h", "ひ"],
    ["b", "び"],
    ["p", "ぴ"],
    ["m", "み"],
    ["r", "り"],
    ["s", "し"],
    ["z", "じ"],
    ["t", "ち"],
    ["c", "ち"],
    ["d", "ぢ"],
    ["j", "じ"],
    ["f", "ふ"],
  ];
  const ySmall: Record<string, string> = { a: "ゃ", u: "ゅ", o: "ょ", i: "ぃ", e: "ぇ" };
  for (const [c, base] of yoonBases) {
    for (const v of Object.keys(ySmall)) {
      t.set(`${c}y${v}`, base + ySmall[v]);
    }
  }

  // sh / ch / j digraphs
  add(["sha"], "しゃ");
  add(["shu"], "しゅ");
  add(["sho"], "しょ");
  add(["she"], "しぇ");
  add(["cha"], "ちゃ");
  add(["chu"], "ちゅ");
  add(["cho"], "ちょ");
  add(["che"], "ちぇ");
  add(["ja"], "じゃ");
  add(["ju"], "じゅ");
  add(["jo"], "じょ");
  add(["je"], "じぇ");

  // Extended sounds (mostly used in katakana loanwords)
  add(["fa"], "ふぁ");
  add(["fi"], "ふぃ");
  add(["fe"], "ふぇ");
  add(["fo"], "ふぉ");
  add(["va"], "ゔぁ");
  add(["vi"], "ゔぃ");
  add(["vu"], "ゔ");
  add(["ve"], "ゔぇ");
  add(["vo"], "ゔぉ");
  add(["thi"], "てぃ");
  add(["thu"], "てゅ");
  add(["dhi"], "でぃ");
  add(["dhu"], "でゅ");
  add(["twu"], "とぅ");
  add(["dwu"], "どぅ");
  add(["tsa"], "つぁ");
  add(["tsi"], "つぃ");
  add(["tse"], "つぇ");
  add(["tso"], "つぉ");
  add(["kwa"], "くぁ");
  add(["gwa"], "ぐぁ");
  add(["qa"], "くぁ");

  return t;
}

const TABLE = buildTable();
const MAX_KEY_LENGTH = 4;

const PREFIXES: Set<string> = (() => {
  const s = new Set<string>();
  for (const key of TABLE.keys()) {
    for (let i = 1; i < key.length; i += 1) s.add(key.slice(0, i));
  }
  return s;
})();

const PUNCTUATION: Record<string, string> = {
  "-": "ー",
  ",": "、",
  ".": "。",
  "?": "？",
  "!": "！",
  "~": "〜",
  "[": "「",
  "]": "」",
};

function isAsciiLetter(ch: string): boolean {
  return /^[a-z]$/i.test(ch);
}

function isDoublingConsonant(ch: string): boolean {
  return isAsciiLetter(ch) && !VOWELS.includes(ch) && ch !== "n";
}

export interface LiveConversion {
  /** Converted text (may contain kana, kanji, punctuation, and unconvertible letters). */
  committed: string;
  /** Trailing romaji that is still a valid partial syllable (e.g. "k", "sh", "n"). */
  pending: string;
}

/**
 * Convert a mixed string of romaji (and already-converted kana) into kana.
 * When `final` is false, a trailing partial syllable is kept as `pending` romaji.
 */
export function convertRomaji(
  input: string,
  options: { mode?: KanaOutputMode; final?: boolean; punctuation?: boolean } = {}
): LiveConversion {
  const mode = options.mode ?? "hiragana";
  const final = options.final ?? false;
  const punctuation = options.punctuation ?? true;

  const src = input;
  const lower = input.toLowerCase();
  let out = "";
  let pending = "";
  let i = 0;

  while (i < lower.length) {
    const c = lower[i];

    if (!isAsciiLetter(c)) {
      if (c === "'") {
        // Stray apostrophe (not after n) — drop it silently.
        i += 1;
        continue;
      }
      if (c === "-") {
        // Chōonpu (long vowel mark ー) is a core kana character, always converted.
        out += "ー";
        i += 1;
        continue;
      }
      out += punctuation && PUNCTUATION[c] ? PUNCTUATION[c] : src[i];
      i += 1;
      continue;
    }

    const next = lower[i + 1];

    // Small っ: "tch" (matcha) and doubled consonants (kk, ss, tt, pp, cc...)
    if (c === "t" && next === "c" && lower[i + 2] === "h") {
      out += "っ";
      i += 1;
      continue;
    }
    if (next !== undefined && c === next && isDoublingConsonant(c)) {
      out += "っ";
      i += 1;
      continue;
    }

    // Longest table match
    let matched = false;
    for (let len = Math.min(MAX_KEY_LENGTH, lower.length - i); len >= 1; len -= 1) {
      const key = lower.slice(i, i + len);
      const kana = TABLE.get(key);
      if (kana !== undefined) {
        out += kana;
        i += len;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    const rest = lower.slice(i);

    // Still typing a valid syllable at the end of the input
    // Hold trailing "n" and "nn" in live mode so both "konnichiha" and "konnnichiha" work cleanly.
    if (!final && (PREFIXES.has(rest) || rest === "n" || rest === "nn")) {
      pending = src.slice(i);
      break;
    }

    if (c === "n") {
      if (next === undefined) {
        out += "ん";
        i += 1;
        continue;
      }
      if (next === "'") {
        out += "ん";
        i += 2;
        continue;
      }
      if (next === "n") {
        const after = lower[i + 2];
        out += "ん";
        // "nna"/"nnya": the second n starts the next syllable (こんにちは, あんない)
        i += after !== undefined && (VOWELS.includes(after) || after === "y") ? 1 : 2;
        continue;
      }
      // n + consonant (kanji, sanpo) or final "ny" → ん
      out += "ん";
      i += 1;
      continue;
    }

    // Unconvertible letter — keep it visible so the learner can fix it.
    out += src[i];
    i += 1;
  }

  const committed = mode === "katakana" ? toKatakana(out) : out;
  return { committed, pending };
}

/** Convert romaji to kana, resolving any trailing partial input (e.g. trailing "n" → ん). */
export function romajiToKana(
  input: string,
  mode: KanaOutputMode = "hiragana",
  punctuation = true
): string {
  const { committed, pending } = convertRomaji(input, { mode, final: true, punctuation });
  return committed + pending;
}

/** Convert katakana characters to hiragana (ー and other characters are preserved). */
export function toHiragana(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    out += code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 0x60) : ch;
  }
  return out;
}

/** Convert hiragana characters to katakana (ー and other characters are preserved). */
export function toKatakana(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    out += code >= 0x3041 && code <= 0x3096 ? String.fromCodePoint(code + 0x60) : ch;
  }
  return out;
}

export function containsLatin(text: string): boolean {
  return /[a-z]/i.test(text);
}

export function isKanaOnly(text: string): boolean {
  return /^[\u3041-\u3096\u30a1-\u30fa\u30fcー]+$/.test(text);
}
