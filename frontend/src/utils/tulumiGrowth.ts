export type GrowthStageId =
  | "seed"
  | "sprout"
  | "growing"
  | "blooming"
  | "full_bloom";

export interface GrowthStageInfo {
  id: GrowthStageId;
  stageNumber: number;
  label: string;
  jpLabel: string;
  minScore: number;
  nextScore: number | null;
  nextLabel: string | null;
  message: string;
  progressPct: number;
}

export interface GardenUnlockItem {
  id: string;
  label: string;
  unlocked: boolean;
  requirement: string;
}

const STAGE_DEFS: Array<{
  id: GrowthStageId;
  stageNumber: number;
  label: string;
  jpLabel: string;
  minScore: number;
  message: string;
}> = [
  {
    id: "seed",
    stageNumber: 1,
    label: "Seedling",
    jpLabel: "種",
    minScore: 0,
    message:
      "Every journey begins with a quiet seed. Complete a lesson or review to sprout your first leaf.",
  },
  {
    id: "sprout",
    stageNumber: 2,
    label: "Sprout",
    jpLabel: "芽",
    minScore: 20,
    message:
      "Your first sprout is here! Consistent Kana and vocabulary practice helps your roots settle.",
  },
  {
    id: "growing",
    stageNumber: 3,
    label: "Young Tulip",
    jpLabel: "つぼみ",
    minScore: 220,
    message:
      "Your tulip stem is rising steadily as everyday words and grammar take shape.",
  },
  {
    id: "blooming",
    stageNumber: 4,
    label: "Blooming Tulip",
    jpLabel: "開花",
    minScore: 700,
    message:
      "Petals are unfolding—real conversations and reading stories help your Japanese bloom.",
  },
  {
    id: "full_bloom",
    stageNumber: 5,
    label: "Garden Explorer",
    jpLabel: "満開",
    minScore: 1800,
    message:
      "In full bloom! Keep nurturing your fluency through daily conversation and spaced review.",
  },
];

const LEVEL_TITLES: Array<[number, string]> = [
  [1, "Seedling"],
  [3, "Sprout"],
  [5, "Young Tulip"],
  [8, "Blooming Tulip"],
  [12, "Garden Explorer"],
  [16, "Japanese Adventurer"],
  [22, "Conversation Builder"],
  [28, "Fluent Path Explorer"],
  [35, "Cultural Navigator"],
];

export function getLevelTitle(level: number): string {
  let title = LEVEL_TITLES[0][1];
  for (const [minLvl, label] of LEVEL_TITLES) {
    if (level >= minLvl) title = label;
  }
  return title;
}

/**
 * Compute organic Tulumi growth stage strictly from meaningful earned progress
 * (XP earned + completed lessons/items) — never merely from opening the app.
 */
export function computeGrowthStage(input: {
  totalXp?: number;
  lessonsCompleted?: number;
  vocabLearned?: number;
  kanjiLearned?: number;
  kanaLearned?: number;
}): GrowthStageInfo {
  const meaningfulScore =
    (input.totalXp ?? 0) +
    (input.lessonsCompleted ?? 0) * 15 +
    (input.vocabLearned ?? 0) * 2 +
    (input.kanjiLearned ?? 0) * 3 +
    (input.kanaLearned ?? 0) * 2;

  let currentIdx = 0;
  for (let i = 0; i < STAGE_DEFS.length; i += 1) {
    if (meaningfulScore >= STAGE_DEFS[i].minScore) {
      currentIdx = i;
    }
  }

  const cur = STAGE_DEFS[currentIdx];
  const next = STAGE_DEFS[currentIdx + 1] ?? null;
  const progressPct = next
    ? Math.min(
        100,
        Math.round(
          ((meaningfulScore - cur.minScore) / (next.minScore - cur.minScore)) *
            100
        )
      )
    : 100;

  return {
    id: cur.id,
    stageNumber: cur.stageNumber,
    label: cur.label,
    jpLabel: cur.jpLabel,
    minScore: cur.minScore,
    nextScore: next ? next.minScore : null,
    nextLabel: next ? next.label : null,
    message: cur.message,
    progressPct,
  };
}

/**
 * Compute visible garden decorations unlocked by genuine learning milestones.
 */
export function computeGardenUnlocks(input: {
  lessonsCompleted?: number;
  kanaLearned?: number;
  vocabLearned?: number;
  kanjiLearned?: number;
  streakDays?: number;
  conversationsCompleted?: number;
}): GardenUnlockItem[] {
  return [
    {
      id: "sakura",
      label: "Sakura Tree",
      unlocked: (input.lessonsCompleted ?? 0) >= 1,
      requirement: "Complete 1 lesson",
    },
    {
      id: "tulip_row",
      label: "Tulip Border",
      unlocked: (input.vocabLearned ?? 0) >= 10,
      requirement: "Learn 10 vocab words",
    },
    {
      id: "torii",
      label: "Torii Gate",
      unlocked: (input.kanaLearned ?? 0) >= 20 || (input.lessonsCompleted ?? 0) >= 5,
      requirement: "Learn 20 kana or 5 lessons",
    },
    {
      id: "lantern",
      label: "Stone Lantern",
      unlocked: (input.kanjiLearned ?? 0) >= 5,
      requirement: "Learn 5 kanji or radicals",
    },
    {
      id: "pond",
      label: "Koi Pond",
      unlocked: (input.streakDays ?? 0) >= 3,
      requirement: "Reach a 3-day streak",
    },
    {
      id: "bridge",
      label: "Garden Bridge",
      unlocked: (input.conversationsCompleted ?? 0) >= 1,
      requirement: "Finish 1 real conversation",
    },
  ];
}
