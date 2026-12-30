import type { WorldSummary } from "../../api/engagement";
import { Badge, Button, ProgressBar } from "../ui/Primitives";
import {
  CheckIcon,
  LockIcon,
  PlayIcon,
  StarIcon,
  TrophyIcon,
} from "../ui/TulumiIcons";
import { getWorldAccentClasses } from "./pathLayoutHelpers";

/** Compact handcrafted SVG vignette representing each Tulumi World's environment. */
export function WorldEmblem({
  worldNumber,
  status = "current",
  size = 64,
}: {
  worldNumber: number;
  status?: "locked" | "current" | "completed";
  size?: number;
}) {
  const muted = status === "locked";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
      className="shrink-0 select-none"
    >
      <circle
        cx="40"
        cy="40"
        r="37"
        fill={
          muted
            ? "#ECECE8"
            : worldNumber === 1
            ? "#FBECEF"
            : worldNumber === 2
            ? "#E8EFF8"
            : worldNumber === 3
            ? "#E7F5F4"
            : "#F2EEF9"
        }
        stroke={
          muted
            ? "#C8CBCB"
            : worldNumber === 1
            ? "#EFC2CA"
            : worldNumber === 2
            ? "#ADC4E0"
            : worldNumber === 3
            ? "#AADAD7"
            : "#D0C4E8"
        }
        strokeWidth="2.5"
      />

      {worldNumber === 1 && (
        /* Tulip garden + stepping stone path */
        <>
          <ellipse cx="40" cy="58" rx="24" ry="8" fill={muted ? "#D0D2CE" : "#C5DEC9"} />
          <path d="M40 54V33" stroke={muted ? "#9EA39E" : "#4E7A5B"} strokeWidth="3" strokeLinecap="round" />
          <path d="M40 50C31 48 27 42 29 36C34 38 38 43 40 50Z" fill={muted ? "#C2C5C2" : "#9BC7A6"} />
          <path d="M40 50C49 48 53 42 51 36C46 38 42 43 40 50Z" fill={muted ? "#C2C5C2" : "#9BC7A6"} />
          <path d="M40 36C31 35 28 27 32 19C36 21 39 25 40 31C41 25 44 21 48 19C52 27 49 35 40 36Z" fill={muted ? "#C5C8CA" : "#E8A0AA"} />
          <path d="M40 36C34 31 34 22 40 16C46 22 46 31 40 36Z" fill={muted ? "#D6D8DA" : "#F4C2CA"} />
        </>
      )}

      {worldNumber === 2 && (
        /* Coastal lighthouse & gentle sea waves */
        <>
          <path d="M14 55 Q27 48 40 55 T66 55 L66 64 C58 70 22 70 14 64 Z" fill={muted ? "#C8CDD2" : "#A2C2E6"} opacity="0.8" />
          <rect x="33" y="29" width="14" height="27" rx="2" fill="#FAF8F3" stroke="#34495E" strokeWidth="1.6" />
          <rect x="33" y="38" width="14" height="6" fill={muted ? "#B8BCBE" : "#E99A78"} />
          <polygon points="30,30 40,19 50,30" fill={muted ? "#9EA3A8" : "#4A6B94"} />
          <circle cx="40" cy="25" r="3" fill={muted ? "#CFCBC0" : "#F0C66D"} />
        </>
      )}

      {worldNumber === 3 && (
        /* Seaside pagoda & lantern */
        <>
          <ellipse cx="40" cy="59" rx="24" ry="7" fill={muted ? "#CBD0CF" : "#A7D3D0"} opacity="0.7" />
          <rect x="28" y="45" width="24" height="13" rx="1.5" fill="#FAF8F3" stroke="#34495E" strokeWidth="1.5" />
          <path d="M22 46 L40 36 L58 46 Z" fill={muted ? "#9CA2A4" : "#5AA9A6"} />
          <rect x="32" y="31" width="16" height="8" rx="1" fill="#FAF8F3" stroke="#34495E" strokeWidth="1.4" />
          <path d="M26 32 L40 22 L54 32 Z" fill={muted ? "#ADB2B4" : "#E8A0AA"} />
          <line x1="40" y1="22" x2="40" y2="15" stroke={muted ? "#C2BEB4" : "#F0C66D"} strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}

      {worldNumber === 4 && (
        /* Twin peaks, sunrise halo & golden bell */
        <>
          <circle cx="40" cy="28" r="13" fill={muted ? "#D3D2CE" : "#F8DB94"} opacity="0.55" />
          <polygon points="16,58 40,22 64,58" fill={muted ? "#AEB2B8" : "#8676AD"} />
          <polygon points="31,36 40,22 49,36" fill="#FAF8F3" />
          <rect x="34" y="42" width="12" height="11" rx="2.5" fill={muted ? "#C8C6BE" : "#F0C66D"} stroke="#34495E" strokeWidth="1.3" />
        </>
      )}

      {status === "completed" && (
        <circle cx="62" cy="18" r="8" fill="#74C989" stroke="#FAF8F3" strokeWidth="2" />
      )}
    </svg>
  );
}

/** Compact Layer-A World Banner pinned nicely at the top of the Learning Path (fits comfortably on iPhone). */
export function CurrentWorldHeader({
  world,
  totalWorlds,
  overallCompletedLessons,
  overallTotalLessons,
  nextLessonTitle,
  onContinue,
  onJumpToCurrent,
  onOpenOverview,
  onOpenStages,
  onOpenWorldExam,
}: {
  world: WorldSummary;
  totalWorlds: number;
  overallCompletedLessons: number;
  overallTotalLessons: number;
  nextLessonTitle: string | null;
  onContinue: (() => void) | null;
  onJumpToCurrent: () => void;
  onOpenOverview: () => void;
  onOpenStages: () => void;
  onOpenWorldExam?: (worldNumber: number) => void;
}) {
  const accent = getWorldAccentClasses(world.accent);
  const overallPct =
    overallTotalLessons > 0
      ? Math.round((overallCompletedLessons / overallTotalLessons) * 100)
      : 0;

  return (
    <header
      className={`relative overflow-hidden rounded-2xl border border-warmgray bg-gradient-to-br p-3.5 shadow-layered sm:rounded-3xl sm:p-5 ${accent.bannerBg}`}
    >
      {/* Subtle decorative botanical circles */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-ivory/40 dark:bg-ivory/5"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-10 left-1/3 h-24 w-24 rounded-full bg-ivory/35 dark:bg-ivory/5"
      />

      <div className="relative z-10 flex items-center gap-3 sm:gap-4">
        <WorldEmblem worldNumber={world.world_number} status={world.status} size={58} />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${accent.pill}`}
            >
              World {world.world_number} of {totalWorlds}
            </span>
            <span className="text-[11px] font-bold text-ink-secondary">
              {world.jlpt_label}
            </span>
            <span className="ml-auto hidden text-[11px] font-extrabold text-ink-heading sm:inline">
              Journey {overallPct}% ({overallCompletedLessons}/{overallTotalLessons})
            </span>
          </div>

          <h1 className="mt-0.5 truncate text-lg font-extrabold tracking-tight text-ink-heading sm:text-2xl">
            {world.title}{" "}
            <span className="font-jp text-xs font-semibold text-ink-secondary sm:text-sm">
              {world.jp_subtitle}
            </span>
          </h1>

          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-secondary sm:text-xs">
            {world.description}
          </p>
        </div>
      </div>

      {/* Compact world progress bar */}
      <div className="relative z-10 mt-3 space-y-1">
        <div className="flex items-center justify-between text-[11px] font-bold text-ink-heading">
          <span>
            World {world.world_number} Progress · {world.completed_lessons}/{world.total_lessons} lessons
          </span>
          <span className="font-extrabold">{world.progress_pct}%</span>
        </div>
        <ProgressBar
          value={world.completed_lessons}
          max={Math.max(1, world.total_lessons)}
          tone={accent.bar}
          height="h-2"
        />
      </div>

      {/* Compact tactile action row */}
      <div className="relative z-10 mt-3 flex flex-wrap items-center gap-2">
        {onContinue && (
          <Button
            variant="primary"
            size="sm"
            onClick={onContinue}
            className="min-h-[40px] flex-1 sm:flex-none"
          >
            <PlayIcon size={13} />
            <span className="truncate">
              {nextLessonTitle ? `Continue: ${nextLessonTitle}` : "Continue"}
            </span>
          </Button>
        )}

        <button
          type="button"
          onClick={onJumpToCurrent}
          className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-warmgray bg-ivory/90 px-3 text-xs font-extrabold text-ink-heading shadow-subtle transition hover:border-bluejp-border hover:bg-ivory"
        >
          Find me
        </button>

        <button
          type="button"
          onClick={onOpenOverview}
          className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-warmgray bg-ivory/90 px-3 text-xs font-extrabold text-ink-heading shadow-subtle transition hover:border-bluejp-border hover:bg-ivory"
        >
          Worlds
        </button>

        <button
          type="button"
          onClick={onOpenStages}
          className="hidden min-h-[40px] items-center justify-center rounded-xl border border-warmgray bg-ivory/90 px-3 text-xs font-extrabold text-ink-heading shadow-subtle transition hover:border-bluejp-border hover:bg-ivory sm:inline-flex"
        >
          10-Stage Plan
        </button>

        {onOpenWorldExam && (
          <button
            type="button"
            onClick={() => onOpenWorldExam(world.world_number)}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-champagne-border bg-champagne-soft px-3 text-xs font-extrabold text-ink-heading shadow-subtle transition hover:bg-champagne"
          >
            <TrophyIcon size={13} />
            <span>
              {world.exam_passed
                ? `World ${world.world_number} Exam (${world.exam_best_score ?? 80}%)`
                : `World ${world.world_number} Exam (40 Qs)`}
            </span>
          </button>
        )}
      </div>
    </header>
  );
}

/**
 * Layer-C World Transition Banner dividing one world from the next along the continuous trail.
 * Includes the optional "Already know the basics?" Placement Challenge (Skip Test) for every World >= 2.
 */
export function WorldTransitionDivider({
  world,
  onStartPlacement,
  onJumpToWorld,
}: {
  world: WorldSummary;
  onStartPlacement: (world: WorldSummary) => void;
  onJumpToWorld: (worldNumber: number) => void;
}) {
  const accent = getWorldAccentClasses(world.accent);
  const isLocked = world.status === "locked";
  const isCompleted = world.status === "completed";
  const canTakePlacement = world.world_number > 1 && isLocked;
  const unlockedViaPlacement = world.unlocked_by_placement;

  return (
    <div
      id={`world-banner-${world.world_number}`}
      className="relative scroll-mt-4 py-2"
    >
      {/* Top dotted trail connector from previous world's last island */}
      <div className="flex justify-center" aria-hidden="true">
        <div
          className="h-9 border-l-[3.5px] border-dashed border-bluejp-border/80"
        />
      </div>

      {/* World Transition Chapter Card */}
      <div
        className={`relative mx-auto max-w-2xl overflow-hidden rounded-3xl border-2 bg-gradient-to-br p-4 shadow-layered sm:p-6 ${
          isCompleted
            ? "border-sage-border " + accent.bannerBg
            : isLocked
            ? "border-warmgray " + accent.bannerBg
            : "border-bluejp-border " + accent.bannerBg
        }`}
      >
        {/* Subtle decorative horizon wave lines */}
        <svg
          viewBox="0 0 400 80"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-16 w-full opacity-35"
        >
          <path
            d="M0 50 Q80 28 160 48 T320 42 T400 50 L400 80 L0 80 Z"
            fill="currentColor"
            className="text-ivory"
          />
        </svg>

        <div className="relative z-10 flex flex-col items-center text-center">
          {/* Decorative horizontal divider framing World number */}
          <div className="flex w-full max-w-xs items-center gap-3">
            <span className="h-px flex-1 bg-warmgray" />
            <span
              className={`rounded-full border px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-widest ${accent.pill}`}
            >
              World {world.world_number}
            </span>
            <span className="h-px flex-1 bg-warmgray" />
          </div>

          <div className="mt-3">
            <WorldEmblem worldNumber={world.world_number} status={world.status} size={76} />
          </div>

          <div className="mt-2 font-jp text-xs font-bold text-ink-label">
            {world.jp_subtitle} · {world.jlpt_label}
          </div>
          <h2 className="mt-0.5 text-xl font-extrabold tracking-tight text-ink-heading sm:text-2xl">
            {world.title}
          </h2>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-secondary sm:text-sm">
            {world.description}
          </p>

          {/* Status & Progress Chips */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {isCompleted ? (
              <Badge tone="sage">
                <span className="inline-flex items-center gap-1">
                  <CheckIcon size={11} /> World Completed
                </span>
              </Badge>
            ) : unlockedViaPlacement ? (
              <Badge tone="champagne">
                <span className="inline-flex items-center gap-1">
                  <StarIcon size={11} /> Unlocked via Placement Test
                  {world.placement_best_score !== null
                    ? ` (${world.placement_best_score}%)`
                    : ""}
                </span>
              </Badge>
            ) : isLocked ? (
              <Badge tone="neutral">
                <span className="inline-flex items-center gap-1">
                  <LockIcon size={11} /> Complete World {world.world_number - 1} to unlock
                </span>
              </Badge>
            ) : (
              <Badge tone="dusty">
                Open · {world.progress_pct}% complete
              </Badge>
            )}
            <span className="rounded-full border border-warmgray bg-ivory/85 px-2.5 py-0.5 text-[11px] font-bold text-ink-secondary">
              {world.chapter_numbers.length} islands · {world.total_lessons} lessons
            </span>
          </div>

          {/* World Progress Bar when unlocked or started */}
          {(world.completed_lessons > 0 || !isLocked) && (
            <div className="mt-3 w-full max-w-xs">
              <ProgressBar
                value={world.completed_lessons}
                max={Math.max(1, world.total_lessons)}
                tone={accent.bar}
                height="h-2"
              />
            </div>
          )}

          {/* Skip / Placement Challenge Option for every World >= 2 */}
          {canTakePlacement && (
            <div className="mt-4 w-full max-w-md rounded-2xl border border-champagne-border bg-ivory/95 p-3.5 text-center shadow-subtle">
              <div className="text-xs font-extrabold uppercase tracking-wider text-champagne-deep">
                Already know the basics?
              </div>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                {world.skip_prompt ||
                  `Take a short placement challenge covering World ${world.world_number - 1} to see whether you're ready to skip ahead.`}
              </p>

              <div className="mt-3 flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => onStartPlacement(world)}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border-2 border-champagne-border bg-champagne px-5 py-2.5 text-xs font-extrabold text-ink-heading shadow-[0_4px_0_rgba(168,132,54,0.35)] transition hover:brightness-[1.03] active:translate-y-[2px] active:shadow-none sm:text-sm"
                >
                  <TrophyIcon size={16} />
                  <span>Test to unlock World {world.world_number}</span>
                </button>
                <span className="text-[10px] font-semibold text-ink-muted">
                  {world.placement_question_count ?? 40} questions (10 Easy · 20 Medium · 10 Hard) · Pass ≥ {world.placement_passing_score}% · Earlier lessons stay unmarked
                  {world.placement_attempts > 0 && world.placement_best_score !== null
                    ? ` · Best so far: ${world.placement_best_score}%`
                    : ""}
                </span>
              </div>
            </div>
          )}

          {/* Option to jump/retake info when already unlocked via placement */}
          {!isLocked && world.world_number > 1 && world.placement_passed && (
            <button
              type="button"
              onClick={() => onJumpToWorld(world.world_number)}
              className="mt-3 text-[11px] font-bold text-slatejp underline underline-offset-2 hover:text-ink-heading"
            >
              Jump to Island {world.entry_chapter_number} ↓
            </button>
          )}
        </div>
      </div>

      {/* Bottom dotted trail connector into next world's first island */}
      <div className="flex justify-center" aria-hidden="true">
        <div
          className="h-9 border-l-[3.5px] border-dashed border-bluejp-border/80"
        />
      </div>
    </div>
  );
}
