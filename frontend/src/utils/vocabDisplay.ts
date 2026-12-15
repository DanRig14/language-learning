export type VocabDisplayMode = "kana_first" | "standard" | "furigana";

export interface FormattedVocab {
  primary: string;
  secondary: string | null;
  secondaryLabel: string | null;
}

const HAS_KANJI = /[\u4e00-\u9faf]/;

/**
 * Format Japanese vocabulary according to the learner's display preference
 * and gradual JLPT progression (N5 kana-first -> N4 mixed -> N3+ standard kanji).
 */
export function formatVocabDisplay(
  word: string,
  reading: string,
  jlptLevel: number,
  mode: VocabDisplayMode
): FormattedVocab {
  const cleanWord = word.trim();
  const cleanReading = reading.trim();
  const containsKanji = HAS_KANJI.test(cleanWord);

  // Words normally written in kana (or identical to reading) never force unnatural kanji.
  if (!containsKanji || !cleanReading || cleanWord === cleanReading) {
    return {
      primary: cleanWord,
      secondary: null,
      secondaryLabel: null,
    };
  }

  if (mode === "standard") {
    return {
      primary: cleanWord,
      secondary: null,
      secondaryLabel: null,
    };
  }

  if (mode === "furigana") {
    return {
      primary: cleanWord,
      secondary: cleanReading,
      secondaryLabel: "Furigana",
    };
  }

  // mode === "kana_first":
  // N5 & N4 prioritize kana-first with kanji as secondary reference;
  // N3–N1 transition toward standard kanji with furigana available.
  if (jlptLevel >= 4) {
    return {
      primary: cleanReading,
      secondary: cleanWord,
      secondaryLabel: "Kanji",
    };
  }

  return {
    primary: cleanWord,
    secondary: cleanReading,
    secondaryLabel: "Furigana",
  };
}
