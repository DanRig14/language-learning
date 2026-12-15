/**
 * Japanese answer validation — deliberately separate from romaji conversion.
 *
 * The romaji engine turns keystrokes into kana; this module decides whether that kana is an
 * acceptable answer. Leftover romaji is never accepted, so typing Latin letters can't bypass a
 * question that tests Japanese script.
 */
import { containsLatin, romajiToKana, toHiragana, type KanaOutputMode } from "./romajiIme.ts";

export type AnswerStatus = "correct" | "incorrect" | "incomplete";

export interface AnswerResult {
  status: AnswerStatus;
  /** The learner's answer after final conversion and normalization. */
  given: string;
  /** The accepted form that matched (or the primary expected answer). */
  expected: string;
}

/** Trim, drop spaces / full-width spaces, and remove trailing Japanese sentence punctuation. */
export function normalizeJapanese(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\s\u3000]+/g, "")
    .replace(/[。．.、,！!？?]+$/g, "");
}

/**
 * Check a learner's typed answer.
 *
 * @param rawInput  Field contents (committed kana + possibly pending romaji)
 * @param accepted  Accepted Japanese answers supplied by the server
 * @param options.scriptStrict  When true, hiragana ≠ katakana (script recognition objectives).
 *                              When false, a word typed in either kana script is accepted.
 */
export function checkJapaneseAnswer(
  rawInput: string,
  accepted: string[],
  options: { scriptStrict?: boolean; mode?: KanaOutputMode } = {}
): AnswerResult {
  const scriptStrict = options.scriptStrict ?? false;
  const finalized = romajiToKana(rawInput, options.mode ?? "hiragana", false);
  const given = normalizeJapanese(finalized);
  const primary = accepted[0] ?? "";

  if (!given) {
    return { status: "incomplete", given, expected: primary };
  }
  if (containsLatin(given)) {
    // Unconverted romaji (e.g. "kx") is never treated as a Japanese answer.
    return { status: "incomplete", given, expected: primary };
  }

  const canon = (s: string) => (scriptStrict ? normalizeJapanese(s) : toHiragana(normalizeJapanese(s)));
  const givenCanon = canon(given);
  for (const option of accepted) {
    if (option && canon(option) === givenCanon) {
      return { status: "correct", given, expected: option };
    }
  }
  return { status: "incorrect", given, expected: primary };
}
