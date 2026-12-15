/**
 * Verified Japanese stroke-order polylines in normalized 0..100 coordinate space.
 * Covers progressive Hiragana, Katakana, and JLPT N5 Kanji with accurate stroke counts,
 * directions, meanings, and readings.
 */

export interface Point2D {
  x: number;
  y: number;
}

export interface CharacterStrokeSpec {
  character: string;
  scriptType: "hiragana" | "katakana" | "kanji";
  level: "beginner" | "n5" | "n4";
  reading: string;
  meaning: string;
  onyomi?: string;
  kunyomi?: string;
  tip: string;
  /** Ordered list of strokes; each stroke is a polyline of points in 0..100 space. */
  strokes: Point2D[][];
}

export const HIRAGANA_STROKES: CharacterStrokeSpec[] = [
  {
    character: "あ",
    scriptType: "hiragana",
    level: "beginner",
    reading: "a",
    meaning: "Hiragana vowel 'a'",
    tip: "1: Short horizontal bar left-to-right. 2: Vertical curved spine top-to-bottom. 3: Sweeping loop from right-center around the bottom.",
    strokes: [
      [{ x: 24, y: 28 }, { x: 50, y: 26 }, { x: 74, y: 24 }],
      [{ x: 48, y: 14 }, { x: 45, y: 48 }, { x: 48, y: 80 }],
      [{ x: 64, y: 40 }, { x: 48, y: 66 }, { x: 28, y: 74 }, { x: 26, y: 58 }, { x: 52, y: 48 }, { x: 76, y: 58 }, { x: 64, y: 84 }],
    ],
  },
  {
    character: "い",
    scriptType: "hiragana",
    level: "beginner",
    reading: "i",
    meaning: "Hiragana vowel 'i'",
    tip: "1: Left curved vertical stroke with a gentle hook upward. 2: Shorter right curved stroke top-to-bottom.",
    strokes: [
      [{ x: 28, y: 22 }, { x: 26, y: 56 }, { x: 32, y: 76 }, { x: 42, y: 66 }],
      [{ x: 66, y: 26 }, { x: 74, y: 50 }, { x: 72, y: 72 }],
    ],
  },
  {
    character: "う",
    scriptType: "hiragana",
    level: "beginner",
    reading: "u",
    meaning: "Hiragana vowel 'u'",
    tip: "1: Short angled tick at top. 2: Smooth arch up-right then curving down-left.",
    strokes: [
      [{ x: 38, y: 16 }, { x: 58, y: 24 }],
      [{ x: 32, y: 42 }, { x: 58, y: 36 }, { x: 70, y: 54 }, { x: 52, y: 78 }, { x: 38, y: 86 }],
    ],
  },
  {
    character: "え",
    scriptType: "hiragana",
    level: "beginner",
    reading: "e",
    meaning: "Hiragana vowel 'e'",
    tip: "1: Top diagonal dash. 2: Across right, diagonal down-left, bounce up-middle, then sweep right.",
    strokes: [
      [{ x: 38, y: 16 }, { x: 58, y: 24 }],
      [{ x: 26, y: 42 }, { x: 68, y: 38 }, { x: 26, y: 78 }, { x: 52, y: 60 }, { x: 64, y: 76 }, { x: 80, y: 76 }],
    ],
  },
  {
    character: "お",
    scriptType: "hiragana",
    level: "beginner",
    reading: "o",
    meaning: "Hiragana vowel 'o'",
    tip: "1: Short horizontal bar. 2: Vertical down, loop left and sweep right. 3: Small dash on the upper right.",
    strokes: [
      [{ x: 22, y: 30 }, { x: 56, y: 28 }],
      [{ x: 40, y: 14 }, { x: 40, y: 78 }, { x: 24, y: 74 }, { x: 32, y: 58 }, { x: 66, y: 52 }, { x: 74, y: 68 }, { x: 60, y: 84 }],
      [{ x: 68, y: 24 }, { x: 80, y: 34 }],
    ],
  },
  {
    character: "か",
    scriptType: "hiragana",
    level: "beginner",
    reading: "ka",
    meaning: "Hiragana 'ka'",
    tip: "1: Horizontal right, turn down-left with hook. 2: Diagonal sweep top-to-bottom-left. 3: Short dash on right.",
    strokes: [
      [{ x: 20, y: 40 }, { x: 56, y: 36 }, { x: 52, y: 76 }, { x: 42, y: 70 }],
      [{ x: 42, y: 18 }, { x: 32, y: 52 }, { x: 22, y: 80 }],
      [{ x: 68, y: 30 }, { x: 80, y: 48 }],
    ],
  },
  {
    character: "く",
    scriptType: "hiragana",
    level: "beginner",
    reading: "ku",
    meaning: "Hiragana 'ku'",
    tip: "Single crisp stroke: diagonal down-left to the middle, then sharp turn down-right.",
    strokes: [
      [{ x: 64, y: 18 }, { x: 34, y: 50 }, { x: 66, y: 84 }],
    ],
  },
  {
    character: "し",
    scriptType: "hiragana",
    level: "beginner",
    reading: "shi",
    meaning: "Hiragana 'shi'",
    tip: "Single smooth stroke: straight down, then curve gently up and to the right like a hook.",
    strokes: [
      [{ x: 36, y: 16 }, { x: 36, y: 64 }, { x: 48, y: 80 }, { x: 74, y: 68 }],
    ],
  },
  {
    character: "つ",
    scriptType: "hiragana",
    level: "beginner",
    reading: "tsu",
    meaning: "Hiragana 'tsu'",
    tip: "Single sweeping wave: start left, arch up-right, then curve back down-left.",
    strokes: [
      [{ x: 20, y: 38 }, { x: 54, y: 28 }, { x: 78, y: 48 }, { x: 66, y: 72 }, { x: 40, y: 80 }],
    ],
  },
  {
    character: "の",
    scriptType: "hiragana",
    level: "beginner",
    reading: "no",
    meaning: "Hiragana 'no'",
    tip: "Single circular stroke: start top-center, sweep down-left, loop up around top-right, and finish down-right.",
    strokes: [
      [{ x: 52, y: 24 }, { x: 42, y: 58 }, { x: 24, y: 68 }, { x: 24, y: 44 }, { x: 54, y: 24 }, { x: 78, y: 46 }, { x: 64, y: 80 }],
    ],
  },
];

export const KATAKANA_STROKES: CharacterStrokeSpec[] = [
  {
    character: "ア",
    scriptType: "katakana",
    level: "beginner",
    reading: "a",
    meaning: "Katakana vowel 'a'",
    tip: "1: Horizontal top bar turning sharply down-left. 2: Vertical-curved stroke from center down-left.",
    strokes: [
      [{ x: 20, y: 26 }, { x: 78, y: 26 }, { x: 56, y: 48 }],
      [{ x: 48, y: 42 }, { x: 44, y: 66 }, { x: 28, y: 84 }],
    ],
  },
  {
    character: "イ",
    scriptType: "katakana",
    level: "beginner",
    reading: "i",
    meaning: "Katakana vowel 'i'",
    tip: "1: Diagonal sweep from upper-right to middle-left. 2: Straight vertical stem down from the middle.",
    strokes: [
      [{ x: 70, y: 18 }, { x: 46, y: 40 }, { x: 22, y: 56 }],
      [{ x: 52, y: 40 }, { x: 52, y: 86 }],
    ],
  },
  {
    character: "ウ",
    scriptType: "katakana",
    level: "beginner",
    reading: "u",
    meaning: "Katakana vowel 'u'",
    tip: "1: Short top vertical tick. 2: Short left vertical side. 3: Horizontal top bar turning down-left.",
    strokes: [
      [{ x: 50, y: 14 }, { x: 50, y: 28 }],
      [{ x: 24, y: 30 }, { x: 24, y: 52 }],
      [{ x: 24, y: 30 }, { x: 76, y: 30 }, { x: 68, y: 62 }, { x: 44, y: 86 }],
    ],
  },
  {
    character: "エ",
    scriptType: "katakana",
    level: "beginner",
    reading: "e",
    meaning: "Katakana vowel 'e'",
    tip: "1: Top horizontal bar. 2: Center vertical pillar. 3: Wider bottom horizontal base.",
    strokes: [
      [{ x: 26, y: 26 }, { x: 74, y: 26 }],
      [{ x: 50, y: 26 }, { x: 50, y: 76 }],
      [{ x: 18, y: 76 }, { x: 82, y: 76 }],
    ],
  },
  {
    character: "カ",
    scriptType: "katakana",
    level: "beginner",
    reading: "ka",
    meaning: "Katakana 'ka'",
    tip: "1: Horizontal bar right then crisp turn down-left with hook. 2: Long diagonal sweep top-to-bottom-left.",
    strokes: [
      [{ x: 22, y: 36 }, { x: 74, y: 36 }, { x: 66, y: 80 }, { x: 54, y: 74 }],
      [{ x: 48, y: 16 }, { x: 38, y: 54 }, { x: 20, y: 82 }],
    ],
  },
  {
    character: "コ",
    scriptType: "katakana",
    level: "beginner",
    reading: "ko",
    meaning: "Katakana 'ko'",
    tip: "1: Top bar right then straight down the right side. 2: Bottom bar left-to-right.",
    strokes: [
      [{ x: 24, y: 26 }, { x: 74, y: 26 }, { x: 74, y: 76 }],
      [{ x: 24, y: 76 }, { x: 74, y: 76 }],
    ],
  },
];

export const KANJI_STROKES: CharacterStrokeSpec[] = [
  {
    character: "一",
    scriptType: "kanji",
    level: "n5",
    reading: "いち / ひと(つ)",
    meaning: "one",
    onyomi: "イチ",
    kunyomi: "ひと・つ",
    tip: "Single horizontal stroke drawn cleanly from left to right.",
    strokes: [[{ x: 16, y: 50 }, { x: 50, y: 50 }, { x: 84, y: 50 }]],
  },
  {
    character: "二",
    scriptType: "kanji",
    level: "n5",
    reading: "に / ふた(つ)",
    meaning: "two",
    onyomi: "ニ",
    kunyomi: "ふた・つ",
    tip: "1: Shorter upper horizontal stroke. 2: Longer lower horizontal stroke (both left-to-right).",
    strokes: [
      [{ x: 26, y: 34 }, { x: 74, y: 34 }],
      [{ x: 14, y: 68 }, { x: 86, y: 68 }],
    ],
  },
  {
    character: "三",
    scriptType: "kanji",
    level: "n5",
    reading: "さん / みっ(つ)",
    meaning: "three",
    onyomi: "サン",
    kunyomi: "み・つ",
    tip: "Top to bottom, left to right: medium top, shortest middle, longest base.",
    strokes: [
      [{ x: 24, y: 24 }, { x: 76, y: 24 }],
      [{ x: 30, y: 50 }, { x: 70, y: 50 }],
      [{ x: 14, y: 78 }, { x: 86, y: 78 }],
    ],
  },
  {
    character: "十",
    scriptType: "kanji",
    level: "n5",
    reading: "じゅう / とお",
    meaning: "ten",
    onyomi: "ジュウ",
    kunyomi: "とお",
    tip: "Horizontal ALWAYS precedes vertical: 1 left-to-right, then 2 top-to-bottom.",
    strokes: [
      [{ x: 16, y: 46 }, { x: 84, y: 46 }],
      [{ x: 50, y: 14 }, { x: 50, y: 86 }],
    ],
  },
  {
    character: "人",
    scriptType: "kanji",
    level: "n5",
    reading: "ひと / じん・にん",
    meaning: "person",
    onyomi: "ジン・ニン",
    kunyomi: "ひと",
    tip: "1: Sweeping left leg from top-center to bottom-left. 2: Right leg bracing from middle to bottom-right.",
    strokes: [
      [{ x: 52, y: 16 }, { x: 42, y: 52 }, { x: 18, y: 84 }],
      [{ x: 46, y: 46 }, { x: 64, y: 68 }, { x: 84, y: 84 }],
    ],
  },
  {
    character: "口",
    scriptType: "kanji",
    level: "n5",
    reading: "くち / こう",
    meaning: "mouth",
    onyomi: "コウ",
    kunyomi: "くち",
    tip: "Classic 3-stroke box: 1 left side down, 2 top-and-right corner in ONE stroke, 3 close bottom left-to-right.",
    strokes: [
      [{ x: 24, y: 26 }, { x: 26, y: 76 }],
      [{ x: 24, y: 26 }, { x: 76, y: 26 }, { x: 74, y: 76 }],
      [{ x: 26, y: 76 }, { x: 74, y: 76 }],
    ],
  },
  {
    character: "日",
    scriptType: "kanji",
    level: "n5",
    reading: "にち / ひ・か",
    meaning: "day / sun",
    onyomi: "ニチ・ジツ",
    kunyomi: "ひ・か",
    tip: "1: Left side down. 2: Top + right side in one stroke. 3: Middle bar. 4: Close bottom.",
    strokes: [
      [{ x: 28, y: 18 }, { x: 28, y: 82 }],
      [{ x: 28, y: 18 }, { x: 72, y: 18 }, { x: 72, y: 82 }],
      [{ x: 28, y: 50 }, { x: 72, y: 50 }],
      [{ x: 28, y: 82 }, { x: 72, y: 82 }],
    ],
  },
  {
    character: "山",
    scriptType: "kanji",
    level: "n5",
    reading: "やま / さん",
    meaning: "mountain",
    onyomi: "サン",
    kunyomi: "やま",
    tip: "1: Tall center peak top-to-bottom FIRST. 2: Left side down then across the bottom. 3: Right peak down.",
    strokes: [
      [{ x: 50, y: 16 }, { x: 50, y: 78 }],
      [{ x: 20, y: 42 }, { x: 20, y: 78 }, { x: 80, y: 78 }],
      [{ x: 80, y: 42 }, { x: 80, y: 82 }],
    ],
  },
  {
    character: "川",
    scriptType: "kanji",
    level: "n5",
    reading: "かわ / せん",
    meaning: "river",
    onyomi: "セン",
    kunyomi: "かわ",
    tip: "Left to right: 1 slightly curved left stream, 2 shorter middle stream, 3 longest right stream.",
    strokes: [
      [{ x: 26, y: 20 }, { x: 26, y: 56 }, { x: 18, y: 82 }],
      [{ x: 50, y: 22 }, { x: 50, y: 74 }],
      [{ x: 76, y: 16 }, { x: 76, y: 86 }],
    ],
  },
  {
    character: "木",
    scriptType: "kanji",
    level: "n5",
    reading: "き / もく",
    meaning: "tree / wood",
    onyomi: "モク・ボク",
    kunyomi: "き",
    tip: "1: Horizontal bar. 2: Center trunk top-to-bottom. 3: Left branch sweep. 4: Right branch sweep.",
    strokes: [
      [{ x: 18, y: 36 }, { x: 82, y: 36 }],
      [{ x: 50, y: 14 }, { x: 50, y: 86 }],
      [{ x: 50, y: 36 }, { x: 34, y: 60 }, { x: 16, y: 78 }],
      [{ x: 50, y: 36 }, { x: 66, y: 60 }, { x: 84, y: 78 }],
    ],
  },
  {
    character: "本",
    scriptType: "kanji",
    level: "n5",
    reading: "ほん / もと",
    meaning: "book / origin",
    onyomi: "ホン",
    kunyomi: "もと",
    tip: "Write 木 (4 strokes), then add stroke 5: short horizontal root mark near the bottom.",
    strokes: [
      [{ x: 18, y: 34 }, { x: 82, y: 34 }],
      [{ x: 50, y: 14 }, { x: 50, y: 88 }],
      [{ x: 50, y: 34 }, { x: 34, y: 58 }, { x: 16, y: 76 }],
      [{ x: 50, y: 34 }, { x: 66, y: 58 }, { x: 84, y: 76 }],
      [{ x: 32, y: 70 }, { x: 68, y: 70 }],
    ],
  },
  {
    character: "大",
    scriptType: "kanji",
    level: "n5",
    reading: "おお(きい) / だい",
    meaning: "big / large",
    onyomi: "ダイ・タイ",
    kunyomi: "おお・きい",
    tip: "1: Horizontal arms. 2: Center head sweeping to bottom-left. 3: Right leg sweeping to bottom-right.",
    strokes: [
      [{ x: 16, y: 40 }, { x: 84, y: 40 }],
      [{ x: 50, y: 14 }, { x: 44, y: 56 }, { x: 18, y: 84 }],
      [{ x: 50, y: 44 }, { x: 66, y: 68 }, { x: 84, y: 84 }],
    ],
  },
];
