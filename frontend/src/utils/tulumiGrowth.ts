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
    label: "Seed",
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
    label: "Growing Tulip",
    jpLabel: "つぼみ",
    minScore: 220,
    message:
      "Your tulip stem is rising steadily as grammar and vocabulary take shape.",
  },
  {
    id: "blooming",
    stageNumber: 4,
    label: "Blooming Tulip",
    jpLabel: "開花",
    minScore: 700,
    message:
      "Petals are unfolding—reading stories and sentences helps your Japanese bloom.",
  },
  {
    id: "full_bloom",
    stageNumber: 5,
    label: "Full Bloom",
    jpLabel: "満開",
    minScore: 1800,
    message:
      "In full bloom! Keep nurturing your fluency through daily reading and spaced review.",
  },
];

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
