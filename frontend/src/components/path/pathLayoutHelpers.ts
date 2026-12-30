/**
 * Pure geometry and grouping helpers for Tulumi's continuous circular island trail.
 * Designed around a 360-unit logical trail width so circles + labels never clip on 375px–402px iPhones.
 */

export const TRAIL_VIEWBOX_WIDTH = 360;
export const TRAIL_ROW_HEIGHT = 134;

/** Alternating left/right logical X centers within [96, 264] of a 360px trail */
export const TRAIL_X_PATTERN = [
  180, // center start
  252, // right
  264, // far right
  204, // mid-right
  112, // left
  96,  // far left
  156, // mid-left
  244, // right
  260, // far right
  176, // center
  108, // left
  98,  // far left
  164, // mid-left
  248, // right
  214, // mid-right
  122, // left
];

export type LabelSide = "left" | "right" | "bottom";

export interface TrailNodeCoord {
  x: number;
  y: number;
  xPct: number;
  labelSide: LabelSide;
}

export function computeTrailCoordinates(
  nodeCount: number,
  centerLastNode = true,
  rowHeight = TRAIL_ROW_HEIGHT
): TrailNodeCoord[] {
  const coords: TrailNodeCoord[] = [];
  for (let i = 0; i < nodeCount; i++) {
    const isLast = centerLastNode && i === nodeCount - 1;
    const x = isLast ? 180 : TRAIL_X_PATTERN[i % TRAIL_X_PATTERN.length];
    const y = i * rowHeight + Math.round(rowHeight * 0.46);
    const labelSide: LabelSide =
      isLast || Math.abs(x - 180) <= 26
        ? "bottom"
        : x > 180
        ? "left"
        : "right";
    coords.push({
      x,
      y,
      xPct: Number(((x / TRAIL_VIEWBOX_WIDTH) * 100).toFixed(2)),
      labelSide,
    });
  }
  return coords;
}

export function buildSmoothTrailPathD(coords: TrailNodeCoord[]): string {
  if (coords.length === 0) return "";
  return coords.reduce((acc, pt, idx) => {
    if (idx === 0) return `M ${pt.x} ${pt.y}`;
    const prev = coords[idx - 1];
    const midY = Math.round((prev.y + pt.y) / 2);
    return `${acc} C ${prev.x} ${midY}, ${pt.x} ${midY}, ${pt.x} ${pt.y}`;
  }, "");
}

export function getIslandGlyph(chapterNumber: number): string {
  const glyphs: Record<number, string> = {
    1: "あ",
    2: "語",
    3: "漢",
    4: "は",
    5: "動",
    6: "て",
    7: "話",
    8: "読",
    9: "能",
    10: "表",
    11: "結",
    12: "頂",
  };
  return glyphs[chapterNumber] ?? "道";
}

export function getWorldAccentClasses(accent: string): {
  bannerBg: string;
  pill: string;
  ring: string;
  bar: "pink" | "blue" | "teal" | "purple" | "green";
  dot: string;
  stroke: string;
} {
  switch (accent) {
    case "pink":
      return {
        bannerBg:
          "from-pinkjp-soft/90 via-cream to-greenjp-soft/75 dark:from-[#2C2026] dark:via-[#1B212D] dark:to-[#1B2B24]",
        pill: "border-pinkjp-border bg-pinkjp-soft text-pinkjp-text",
        ring: "border-pinkjp-border bg-pinkjp-soft text-pinkjp-text",
        bar: "pink",
        dot: "bg-pinkjp",
        stroke: "#D48A99",
      };
    case "teal":
      return {
        bannerBg:
          "from-tealjp-soft/90 via-cream to-bluejp-pale/80 dark:from-[#1B2C2C] dark:via-[#1B212D] dark:to-[#1B2635]",
        pill: "border-tealjp-border bg-tealjp-soft text-tealjp-text",
        ring: "border-tealjp-border bg-tealjp-soft text-tealjp-text",
        bar: "teal",
        dot: "bg-tealjp",
        stroke: "#5AA9A6",
      };
    case "purple":
      return {
        bannerBg:
          "from-purplejp-soft/90 via-cream to-bluejp-pale/80 dark:from-[#262036] dark:via-[#1B212D] dark:to-[#1B2636]",
        pill: "border-purplejp-border bg-purplejp-soft text-purplejp-text",
        ring: "border-purplejp-border bg-purplejp-soft text-purplejp-text",
        bar: "purple",
        dot: "bg-purplejp",
        stroke: "#9B86C9",
      };
    case "green":
      return {
        bannerBg:
          "from-greenjp-soft/90 via-cream to-bluejp-pale/60 dark:from-[#1B2F24] dark:via-[#1B212D] dark:to-[#1A2633]",
        pill: "border-greenjp-border bg-greenjp-soft text-greenjp-deep",
        ring: "border-greenjp-border bg-greenjp-soft text-greenjp-deep",
        bar: "green",
        dot: "bg-greenjp",
        stroke: "#66A876",
      };
    case "blue":
    default:
      return {
        bannerBg:
          "from-bluejp-pale/95 via-cream to-greenjp-soft/65 dark:from-[#1C2838] dark:via-[#1B212D] dark:to-[#1B2B25]",
        pill: "border-bluejp-border bg-bluejp-pale text-bluejp-deep",
        ring: "border-bluejp-border bg-bluejp-pale text-bluejp-deep",
        bar: "blue",
        dot: "bg-bluejp",
        stroke: "#668DBB",
      };
  }
}

export interface FallbackWorldInput {
  chapter_number: number;
  completed_lessons: number;
  total_lessons: number;
  status: "locked" | "current" | "completed";
}

export function buildDefaultWorldSummaries(chapters: FallbackWorldInput[]) {
  const defs = [
    {
      world_number: 1,
      slug: "world-1-foundations",
      title: "Foundations & First Script",
      jp_subtitle: "はじめの世界",
      description:
        "Master Hiragana & Katakana, build essential first words, and learn foundational kanji in peaceful beginner islands.",
      environment: "Cherry gardens, lantern village lanes, and cedar shrine forests",
      jlpt_label: "Foundations · N5 Prep",
      accent: "pink",
      chapter_numbers: [1, 2, 3],
      entry_chapter_number: 1,
      prerequisite_chapters: [],
      skip_prompt: "",
    },
    {
      world_number: 2,
      slug: "world-2-n5-core",
      title: "Core Sentences & N5 Grammar",
      jp_subtitle: "文法の世界",
      description:
        "Connect words with particles, conjugate verbs and adjectives, and unlock te-form across coastal harbors and meadows.",
      environment: "Dusty-blue lighthouse harbor, stone-arch valley, and study meadow",
      jlpt_label: "JLPT N5 Core",
      accent: "blue",
      chapter_numbers: [4, 5, 6],
      entry_chapter_number: 4,
      prerequisite_chapters: [1, 2, 3],
      skip_prompt: "Already comfortable reading kana, basic vocabulary, and starter kanji?",
    },
    {
      world_number: 3,
      slug: "world-3-everyday-n5",
      title: "Everyday Japanese & Reading",
      jp_subtitle: "日常の世界",
      description:
        "Apply core grammar in natural conversations, real-world scenarios, and complete JLPT N5 reading comprehension.",
      environment: "Tea-house town streets and cliffside reading coast",
      jlpt_label: "JLPT N5 Fluency",
      accent: "teal",
      chapter_numbers: [7, 8],
      entry_chapter_number: 7,
      prerequisite_chapters: [4, 5, 6],
      skip_prompt: "Already confident with N5 particles, verb tenses, and te-form?",
    },
    {
      world_number: 4,
      slug: "world-4-intro-n4",
      title: "Introductory N4 & Nuance",
      jp_subtitle: "発展の世界",
      description:
        "Climb toward independent Japanese with potential forms, conditionals, favors, nuanced clauses, and summit reading.",
      environment: "Misty mountain passes, alpine ridge, waterfall river, and golden summit",
      jlpt_label: "Intro JLPT N4",
      accent: "purple",
      chapter_numbers: [9, 10, 11, 12],
      entry_chapter_number: 9,
      prerequisite_chapters: [7, 8],
      skip_prompt: "Already read everyday N5 dialogues and short passages comfortably?",
    },
  ];

  const byNum = new Map(chapters.map((c) => [c.chapter_number, c]));
  return defs.map((d) => {
    const chs = d.chapter_numbers
      .map((n) => byNum.get(n))
      .filter((c): c is FallbackWorldInput => Boolean(c));
    const completed_lessons = chs.reduce((s, c) => s + c.completed_lessons, 0);
    const total_lessons = chs.reduce((s, c) => s + c.total_lessons, 0);
    const progress_pct =
      total_lessons > 0 ? Math.round((completed_lessons / total_lessons) * 100) : 0;
    const allDone = chs.length > 0 && chs.every((c) => c.status === "completed");
    const anyOpen = chs.some((c) => c.status !== "locked");
    return {
      ...d,
      completed_lessons,
      total_lessons,
      progress_pct,
      status: (allDone ? "completed" : anyOpen ? "current" : "locked") as
        | "locked"
        | "current"
        | "completed",
      unlocked_by_placement: false,
      placement_passed: false,
      placement_best_score: null,
      placement_attempts: 0,
      placement_passing_score: 80,
    };
  });
}
