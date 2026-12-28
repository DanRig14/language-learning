import { computeGardenUnlocks, computeGrowthStage } from "../../utils/tulumiGrowth";
import { Badge, ProgressBar } from "../ui/Primitives";

interface TulumiGardenCardProps {
  totalXp: number;
  lessonsCompleted: number;
  kanaLearned: number;
  vocabLearned: number;
  kanjiLearned: number;
  streakDays: number;
  conversationsCompleted?: number;
  compact?: boolean;
}

/**
 * Lightweight living Tulumi garden SVG that visibly evolves based strictly on
 * genuine persisted learning progress (zero fake decorations, dark/light aware).
 */
export function TulumiGardenCard({
  totalXp,
  lessonsCompleted,
  kanaLearned,
  vocabLearned,
  kanjiLearned,
  streakDays,
  conversationsCompleted = 0,
  compact = false,
}: TulumiGardenCardProps) {
  const stage = computeGrowthStage({
    totalXp,
    lessonsCompleted,
    vocabLearned,
    kanjiLearned,
    kanaLearned,
  });

  const unlocks = computeGardenUnlocks({
    lessonsCompleted,
    kanaLearned,
    vocabLearned,
    kanjiLearned,
    streakDays,
    conversationsCompleted,
  });

  const has = (id: string) => Boolean(unlocks.find((u) => u.id === id)?.unlocked);
  const unlockedCount = unlocks.filter((u) => u.unlocked).length;

  return (
    <div className="rounded-3xl border border-sage-border bg-ivory p-5 shadow-layered">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-sage-deep">
            Living Tulumi Garden · 庭の成長
          </span>
          <h3 className="mt-0.5 text-base font-extrabold text-ink-heading">
            Stage {stage.stageNumber}: {stage.label}{" "}
            <span className="font-jp text-xs font-bold text-ink-secondary">
              ({stage.jpLabel})
            </span>
          </h3>
        </div>
        <Badge tone="sage">
          {unlockedCount} / {unlocks.length} unlocked
        </Badge>
      </div>

      {/* Illustrated SVG Garden Scene */}
      <div
        className={`mt-3 overflow-hidden rounded-2xl border border-warmgray bg-bluejp-mist/45 ${
          compact ? "h-40" : "h-48 sm:h-52"
        }`}
      >
        <svg
          viewBox="0 0 420 180"
          className="h-full w-full"
          role="img"
          aria-label={`Your Tulumi garden at stage ${stage.label} with ${unlockedCount} of ${unlocks.length} landmarks unlocked`}
        >
          {/* Soft Sky Hills */}
          <path d="M0 118 Q105 88 210 112 T420 108 L420 180 L0 180 Z" fill="#DCE5ED" opacity="0.55" />
          <path d="M0 132 Q120 114 250 132 T420 124 L420 180 L0 180 Z" fill="#B6CBB5" opacity="0.72" />
          <path d="M0 148 Q160 136 300 148 T420 142 L420 180 L0 180 Z" fill="#90B18F" />

          {/* Koi Pond (3+ day streak) */}
          {has("pond") ? (
            <g>
              <ellipse cx="322" cy="158" rx="56" ry="15" fill="#7DA8C4" stroke="#E9EDF0" strokeWidth="2" />
              <ellipse cx="315" cy="156" rx="18" ry="4" fill="none" stroke="#DCE5ED" strokeWidth="1.5" opacity="0.8" />
              <path d="M332 158 Q340 154 345 159 Q338 162 332 158 Z" fill="#E08B79" />
            </g>
          ) : (
            <ellipse cx="322" cy="158" rx="48" ry="12" fill="#8BA48C" opacity="0.45" stroke="#B7C8D8" strokeDasharray="4 4" strokeWidth="1.5" />
          )}

          {/* Sakura Tree (1+ completed lesson) */}
          {has("sakura") ? (
            <g>
              <path d="M76 146 Q74 114 82 90" stroke="#6E5748" strokeWidth="9" strokeLinecap="round" fill="none" />
              <path d="M78 112 Q60 100 48 92" stroke="#6E5748" strokeWidth="4" strokeLinecap="round" fill="none" />
              <circle cx="52" cy="84" r="22" fill="#E9B8C0" />
              <circle cx="84" cy="70" r="28" fill="#F0CAD1" />
              <circle cx="110" cy="84" r="20" fill="#E3AEB7" />
              <circle cx="72" cy="62" r="14" fill="#F7DCE1" opacity="0.85" />
            </g>
          ) : (
            <g opacity="0.45">
              <circle cx="82" cy="138" r="10" fill="#7A9678" />
              <line x1="82" y1="146" x2="82" y2="128" stroke="#6E5748" strokeWidth="3" strokeLinecap="round" />
            </g>
          )}

          {/* Wooden Torii Gate (20+ kana or 5+ lessons) */}
          {has("torii") && (
            <g transform="translate(132, 66)">
              <rect x="6" y="14" width="6" height="58" rx="2" fill="#C46B5C" />
              <rect x="44" y="14" width="6" height="58" rx="2" fill="#C46B5C" />
              <rect x="2" y="24" width="52" height="5" rx="2" fill="#B2594B" />
              <path d="M-2 10 Q28 16 58 10 L55 18 Q28 22 1 18 Z" fill="#C46B5C" />
              <rect x="24" y="15" width="8" height="10" rx="1" fill="#34495E" />
            </g>
          )}

          {/* Garden Bridge (1+ real-world conversation) */}
          {has("bridge") && (
            <g transform="translate(274, 130)">
              <path d="M0 24 Q42 -2 84 24" stroke="#C48F6D" strokeWidth="6" fill="none" strokeLinecap="round" />
              <path d="M6 17 Q42 -8 78 17" stroke="#A77355" strokeWidth="2.5" fill="none" />
              <line x1="18" y1="10" x2="18" y2="20" stroke="#A77355" strokeWidth="2" />
              <line x1="42" y1="4" x2="42" y2="14" stroke="#A77355" strokeWidth="2" />
              <line x1="66" y1="10" x2="66" y2="20" stroke="#A77355" strokeWidth="2" />
            </g>
          )}

          {/* Stone Lantern (5+ kanji/radicals) */}
          {has("lantern") && (
            <g transform="translate(258, 96)">
              <rect x="11" y="28" width="12" height="24" rx="2" fill="#9AA5B0" />
              <rect x="6" y="48" width="22" height="6" rx="2" fill="#7D8996" />
              <rect x="8" y="16" width="18" height="14" rx="2" fill="#F4DC9A" stroke="#7D8996" strokeWidth="2" />
              <polygon points="17,4 32,16 2,16" fill="#7D8996" />
            </g>
          )}

          {/* Tulip Border (10+ vocab words) */}
          {has("tulip_row") && (
            <g>
              {[142, 162, 240, 260].map((tx, idx) => (
                <g key={tx}>
                  <line x1={tx} y1="158" x2={tx} y2="140" stroke="#4C7C53" strokeWidth="2.5" />
                  <path
                    d={`M${tx - 6} 140 Q${tx} 129 ${tx + 6} 140 Q${tx} 146 ${tx - 6} 140 Z`}
                    fill={idx % 2 === 0 ? "#D98A7C" : "#D9B96F"}
                  />
                </g>
              ))}
            </g>
          )}

          {/* Centerpiece Tulumi Tulip (scales by genuine growth stage) */}
          <g transform="translate(208, 156)">
            <ellipse cx="0" cy="4" rx="24" ry="6" fill="#5D7D5B" opacity="0.55" />
            {stage.stageNumber === 1 && (
              <ellipse cx="0" cy="-2" rx="7" ry="5" fill="#9E7356" />
            )}
            {stage.stageNumber === 2 && (
              <g>
                <path d="M0 0 Q0 -18 0 -28" stroke="#4E8354" strokeWidth="4" strokeLinecap="round" fill="none" />
                <ellipse cx="-8" cy="-18" rx="9" ry="4" transform="rotate(-24 -8 -18)" fill="#6FA374" />
                <ellipse cx="8" cy="-22" rx="8" ry="3.5" transform="rotate(24 8 -22)" fill="#7EB483" />
              </g>
            )}
            {stage.stageNumber >= 3 && (
              <g>
                <path
                  d={`M0 0 Q2 -26 0 -${stage.stageNumber === 3 ? 42 : 56}`}
                  stroke="#46794C"
                  strokeWidth="5"
                  strokeLinecap="round"
                  fill="none"
                />
                <path d="M0 -18 Q-20 -26 -24 -42 Q-6 -38 0 -18 Z" fill="#639868" />
                <path d="M0 -24 Q20 -32 24 -48 Q6 -42 0 -24 Z" fill="#77AA7C" />
                {/* Tulip Head */}
                <g transform={`translate(0, -${stage.stageNumber === 3 ? 46 : 60})`}>
                  <path
                    d={
                      stage.stageNumber === 3
                        ? "M-10 4 Q-12 -14 0 -22 Q12 -14 10 4 Q0 10 -10 4 Z"
                        : "M-16 6 Q-18 -16 -6 -24 L0 -12 L6 -24 Q18 -16 16 6 Q0 14 -16 6 Z"
                    }
                    fill={stage.stageNumber === 5 ? "#D97F8C" : "#D69484"}
                  />
                  {stage.stageNumber >= 4 && (
                    <path
                      d="M-8 6 Q0 -26 8 6 Q0 12 -8 6 Z"
                      fill="#EBB4A8"
                      opacity="0.9"
                    />
                  )}
                </g>
                {stage.stageNumber === 5 && (
                  <>
                    <circle cx="-26" cy="-70" r="3" fill="#E8CF84" />
                    <circle cx="28" cy="-62" r="2.5" fill="#E8CF84" />
                    <circle cx="0" cy="-94" r="2.5" fill="#F0CAD1" />
                  </>
                )}
              </g>
            )}
          </g>
        </svg>
      </div>

      {/* Stage Progress */}
      <div className="mt-3 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-ink-secondary">
          <span>
            {stage.nextLabel ? `Progress to ${stage.nextLabel}` : "Maximum bloom reached"}
          </span>
          <span>{stage.progressPct}%</span>
        </div>
        <ProgressBar value={stage.progressPct} max={100} tone="sage" height="h-2" />
      </div>

      {/* Garden Unlock Chips */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {unlocks.map((u) => (
          <span
            key={u.id}
            title={u.unlocked ? `${u.label} unlocked!` : `Unlock: ${u.requirement}`}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
              u.unlocked
                ? "border-sage-border bg-sage/65 text-ink-heading"
                : "border-warmgray bg-cream text-ink-muted"
            }`}
          >
            <span>{u.unlocked ? "✓" : "○"}</span>
            <span>{u.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
