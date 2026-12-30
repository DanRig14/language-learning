import type { PathChapter, PathChapterChallenge, PathLesson } from "../../api/engagement";
import { TulumiMascot } from "../brand/TulumiBrand";
import { Badge, ProgressBar } from "../ui/Primitives";
import { CheckIcon, LockIcon, PlayIcon, StarIcon, TrophyIcon } from "../ui/TulumiIcons";
import { IslandArtwork, getIslandTheme } from "./islandThemes";
import {
  TRAIL_ROW_HEIGHT,
  TRAIL_VIEWBOX_WIDTH,
  buildSmoothTrailPathD,
  computeTrailCoordinates,
  getIslandGlyph,
} from "./pathLayoutHelpers";

interface CircularIslandTrailProps {
  chapter: PathChapter;
  isFirstInWorld: boolean;
  isLastInWorld: boolean;
  showBottomConnector: boolean;
  onSelectLesson: (lesson: PathLesson, chapter: PathChapter, prevLesson: PathLesson | null) => void;
  onSelectCheckpoint: (chapter: PathChapter, challenge: PathChapterChallenge) => void;
}

const NODE_RING_BY_CHAPTER: Record<number, { bg: string; lip: string; text: string }> = {
  1: { bg: "bg-pinkjp-soft border-pinkjp-border", lip: "shadow-[0_5px_0_rgba(212,138,153,0.42)]", text: "text-pinkjp-text" },
  2: { bg: "bg-yellowjp-soft border-yellowjp-border", lip: "shadow-[0_5px_0_rgba(202,164,74,0.42)]", text: "text-yellowjp-text" },
  3: { bg: "bg-greenjp-soft border-greenjp-border", lip: "shadow-[0_5px_0_rgba(94,158,108,0.42)]", text: "text-greenjp-deep" },
  4: { bg: "bg-bluejp-pale border-bluejp-border", lip: "shadow-[0_5px_0_rgba(102,141,187,0.45)]", text: "text-bluejp-deep" },
  5: { bg: "bg-coraljp-soft border-coraljp-border", lip: "shadow-[0_5px_0_rgba(196,122,92,0.42)]", text: "text-coraljp-text" },
  6: { bg: "bg-greenjp-soft border-greenjp-border", lip: "shadow-[0_5px_0_rgba(94,158,108,0.42)]", text: "text-greenjp-deep" },
  7: { bg: "bg-yellowjp-soft border-yellowjp-border", lip: "shadow-[0_5px_0_rgba(202,164,74,0.42)]", text: "text-yellowjp-text" },
  8: { bg: "bg-tealjp-soft border-tealjp-border", lip: "shadow-[0_5px_0_rgba(90,169,166,0.45)]", text: "text-tealjp-text" },
  9: { bg: "bg-purplejp-soft border-purplejp-border", lip: "shadow-[0_5px_0_rgba(134,112,184,0.42)]", text: "text-purplejp-text" },
  10: { bg: "bg-deepblue-soft border-deepblue-border", lip: "shadow-[0_5px_0_rgba(74,107,148,0.42)]", text: "text-deepblue-text" },
  11: { bg: "bg-pinkjp-soft border-pinkjp-border", lip: "shadow-[0_5px_0_rgba(212,138,153,0.42)]", text: "text-pinkjp-text" },
  12: { bg: "bg-champagne-soft border-champagne-border", lip: "shadow-[0_5px_0_rgba(180,145,62,0.45)]", text: "text-champagne-deep" },
};

/**
 * Renders one continuous vertical island section with circular lesson nodes
 * connected by a smooth responsive cubic-Bezier winding path.
 */
export function CircularIslandTrail({
  chapter,
  showBottomConnector,
  onSelectLesson,
  onSelectCheckpoint,
}: CircularIslandTrailProps) {
  const theme = getIslandTheme(chapter.chapter_number);
  const accentStyle = NODE_RING_BY_CHAPTER[chapter.chapter_number] ?? NODE_RING_BY_CHAPTER[4];
  const glyph = getIslandGlyph(chapter.chapter_number);

  const pct =
    chapter.total_lessons > 0
      ? Math.round((chapter.completed_lessons / chapter.total_lessons) * 100)
      : 0;

  const hasCheckpoint = Boolean(chapter.challenge);
  const totalNodes = chapter.lessons.length + (hasCheckpoint ? 1 : 0);
  const coords = computeTrailCoordinates(totalNodes, hasCheckpoint, TRAIL_ROW_HEIGHT);
  const svgHeight = Math.max(160, totalNodes * TRAIL_ROW_HEIGHT + 36);
  const trailD = buildSmoothTrailPathD(coords);

  return (
    <section
      id={`island-${chapter.chapter_number}`}
      aria-label={`Island ${chapter.chapter_number}: ${theme.islandName}`}
      className="relative scroll-mt-4"
    >
      {/* Island Destination Header Card */}
      <div
        className={`relative mx-auto max-w-xl overflow-hidden rounded-3xl border bg-gradient-to-br p-3.5 shadow-subtle sm:p-4 ${
          chapter.status === "completed"
            ? "border-sage-border"
            : chapter.status === "current"
            ? "border-bluejp-border"
            : "border-warmgray"
        } ${theme.terrainBg}`}
      >
        <div className="mb-1 flex items-center gap-3 sm:gap-4">
          <div className="shrink-0">
            <IslandArtwork
              chapterNumber={chapter.chapter_number}
              status={chapter.status}
              size={84}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-warmgray bg-ivory/90 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                Island {chapter.chapter_number}
              </span>
              {chapter.status === "completed" && (
                <Badge tone="sage">Complete</Badge>
              )}
              {chapter.unlocked_by_placement && (
                <Badge tone="champagne">Placement Unlock</Badge>
              )}
              {chapter.status === "current" && !chapter.unlocked_by_placement && (
                <Badge tone="dusty">In Progress</Badge>
              )}
              {chapter.status === "locked" && (
                <Badge tone="neutral">Locked</Badge>
              )}
            </div>

            <h3 className="mt-0.5 truncate text-base font-extrabold text-ink-heading sm:text-lg">
              {theme.islandName}{" "}
              <span className="font-jp text-xs font-semibold text-ink-secondary">
                {theme.jpRegion}
              </span>
            </h3>
            <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-secondary">
              {chapter.title} — {chapter.description}
            </p>

            <div className="mt-2 flex items-center gap-2">
              <div className="flex-1">
                <ProgressBar
                  value={chapter.completed_lessons}
                  max={Math.max(1, chapter.total_lessons)}
                  tone={chapter.status === "completed" ? "sage" : "dusty"}
                  height="h-1.5"
                />
              </div>
              <span className="shrink-0 text-[10px] font-extrabold text-ink-heading">
                {chapter.completed_lessons}/{chapter.total_lessons} · {pct}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Continuous Winding Circular Node Trail */}
      <div
        className={`relative mx-auto mt-2 w-full max-w-[540px] rounded-[32px] border border-warmgray/60 bg-gradient-to-b py-3 shadow-subtle ${theme.terrainBg}`}
      >
        {/* Subtle decorative botanical margin accents (non-interactive) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-8 h-3 w-3 rounded-full bg-ivory/60 dark:bg-ivory/10"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-5 top-1/4 h-2.5 w-2.5 rounded-full bg-pinkjp/35"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-20 left-6 h-4 w-4 rounded-full bg-greenjp/20"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1/3 right-4 h-3 w-3 rounded-full bg-bluejp/25"
        />

        <div className="relative mx-auto w-full max-w-[440px]" style={{ height: `${svgHeight}px` }}>
          {/* Responsive Winding SVG Connecting Path */}
          <svg
            viewBox={`0 0 ${TRAIL_VIEWBOX_WIDTH} ${svgHeight}`}
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {/* Soft stepping-stone outer halo */}
            <path
              d={trailD}
              fill="none"
              className="stroke-ivory"
              strokeOpacity="0.82"
              strokeWidth="16"
              strokeLinecap="round"
            />
            {/* Inner dashed adventure path */}
            <path
              d={trailD}
              fill="none"
              stroke={chapter.status === "locked" ? "#B8BDC2" : theme.trailStroke}
              strokeOpacity={chapter.status === "locked" ? "0.45" : "0.85"}
              strokeWidth="4.5"
              strokeDasharray="9 9"
              strokeLinecap="round"
            />
          </svg>

          {/* Circular Lesson Nodes */}
          {chapter.lessons.map((lesson, idx) => {
            const pt = coords[idx];
            const isCurrent = lesson.status === "current";
            const isLocked = lesson.status === "locked";
            const mState = lesson.mastery?.state;
            const isNeedsReview = mState === "needs_reinforcement";
            const isTrueMastered = mState
              ? mState === "mastered"
              : lesson.completed && (lesson.score ?? 0) >= 95;
            const isProvisional = mState === "provisional_mastery";
            const isCompleted = lesson.completed && !isTrueMastered && !isNeedsReview;
            const prevLesson = idx > 0 ? chapter.lessons[idx - 1] : null;

            const circleSize = isCurrent
              ? "h-[74px] w-[74px]"
              : isCompleted || isTrueMastered || isNeedsReview
              ? "h-[64px] w-[64px]"
              : "h-[60px] w-[60px]";

            const circleStyle = isNeedsReview
              ? "border-[3px] border-coraljp-border bg-coraljp-soft text-coraljp-text shadow-[0_5px_0_rgba(196,122,92,0.45)]"
              : isCurrent
              ? "animate-node-beacon border-[3px] border-greenjp-border bg-botanical text-botanical-fg shadow-[0_6px_0_rgba(56,128,74,0.45)]"
              : isTrueMastered
              ? "border-[3px] border-champagne-border bg-champagne text-ink-heading shadow-[0_5px_0_rgba(176,140,56,0.45)]"
              : isProvisional
              ? "border-[3px] border-bluejp-border bg-sage text-ink-heading shadow-[0_5px_0_rgba(102,141,187,0.42)]"
              : isCompleted
              ? "border-[2.5px] border-sage-border bg-sage text-sage-deep shadow-[0_5px_0_rgba(94,158,108,0.42)]"
              : isLocked
              ? "border-2 border-warmgray bg-linen text-ink-muted shadow-[0_4px_0_rgba(160,168,176,0.3)] opacity-90"
              : `border-[2.5px] ${accentStyle.bg} ${accentStyle.text} ${accentStyle.lip}`;

            const statusShortLabel = isNeedsReview
              ? "Needs review"
              : isTrueMastered
              ? `★ Mastered`
              : isProvisional
              ? `◐ Provisional`
              : isCompleted
              ? `✓ Practiced`
              : isCurrent
              ? `+${lesson.xp_reward} XP`
              : "Locked";

            return (
              <div
                key={lesson.slug}
                id={isCurrent ? `current-lesson-node-${chapter.chapter_number}` : `lesson-node-${lesson.slug}`}
                style={{
                  left: `${pt.xPct}%`,
                  top: `${pt.y}px`,
                }}
                className="absolute z-10 -translate-x-1/2 -translate-y-1/2 scroll-mt-32"
              >
                {/* Floating "NEXT" indicator above active node */}
                {isCurrent && (
                  <div className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-greenjp-border bg-ivory px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-greenjp-deep shadow-sm">
                    Start Next
                  </div>
                )}

                {/* Tiny mascot cheering beside the current node on sm+ screens */}
                {isCurrent && pt.labelSide === "left" && (
                  <div className="pointer-events-none absolute -right-14 top-1/2 hidden -translate-y-1/2 sm:block">
                    <TulumiMascot mood="happy" stage="growing" size={48} />
                  </div>
                )}
                {isCurrent && pt.labelSide === "right" && (
                  <div className="pointer-events-none absolute -left-14 top-1/2 hidden -translate-y-1/2 sm:block">
                    <TulumiMascot mood="happy" stage="growing" size={48} />
                  </div>
                )}

                {/* Tactile Circular Lesson Button */}
                <button
                  type="button"
                  onClick={() => onSelectLesson(lesson, chapter, prevLesson)}
                  aria-label={`Lesson ${chapter.chapter_number}.${idx + 1}: ${lesson.title} (${
                    isNeedsReview
                      ? "needs reinforcement"
                      : isTrueMastered
                      ? "mastered"
                      : isProvisional
                      ? "provisional mastery"
                      : isCompleted
                      ? "practiced"
                      : isCurrent
                      ? "current lesson"
                      : isLocked
                      ? "locked"
                      : "unlocked"
                  })`}
                  className={`relative flex flex-col items-center justify-center rounded-full transition-transform duration-150 hover:scale-105 active:translate-y-[3px] active:shadow-none ${circleSize} ${circleStyle}`}
                >
                  {isTrueMastered ? (
                    <StarIcon size={24} />
                  ) : isNeedsReview ? (
                    <span className="text-lg font-extrabold leading-none">!</span>
                  ) : isCompleted ? (
                    <CheckIcon size={24} />
                  ) : isCurrent ? (
                    <PlayIcon size={24} />
                  ) : isLocked ? (
                    <LockIcon size={19} />
                  ) : (
                    <span className="font-jp text-lg font-extrabold">{glyph}</span>
                  )}
                  <span className="mt-0.5 text-[10px] font-extrabold leading-none">
                    {chapter.chapter_number}.{idx + 1}
                  </span>
                </button>

                {/* Non-overlapping readable label chip */}
                {pt.labelSide === "left" && (
                  <button
                    type="button"
                    onClick={() => onSelectLesson(lesson, chapter, prevLesson)}
                    className={`absolute right-[calc(100%+10px)] top-1/2 w-[142px] -translate-y-1/2 rounded-2xl border px-2.5 py-1.5 text-right shadow-subtle transition hover:border-bluejp-border sm:w-[168px] ${
                      isCurrent
                        ? "border-greenjp-border bg-ivory text-ink-heading"
                        : "border-warmgray/90 bg-ivory/95 text-ink-heading"
                    }`}
                  >
                    <div className="line-clamp-2 text-[11px] font-extrabold leading-tight">
                      {lesson.title}
                    </div>
                    <div className="mt-0.5 text-[9.5px] font-bold text-ink-secondary">
                      {statusShortLabel}
                    </div>
                  </button>
                )}

                {pt.labelSide === "right" && (
                  <button
                    type="button"
                    onClick={() => onSelectLesson(lesson, chapter, prevLesson)}
                    className={`absolute left-[calc(100%+10px)] top-1/2 w-[142px] -translate-y-1/2 rounded-2xl border px-2.5 py-1.5 text-left shadow-subtle transition hover:border-bluejp-border sm:w-[168px] ${
                      isCurrent
                        ? "border-greenjp-border bg-ivory text-ink-heading"
                        : "border-warmgray/90 bg-ivory/95 text-ink-heading"
                    }`}
                  >
                    <div className="line-clamp-2 text-[11px] font-extrabold leading-tight">
                      {lesson.title}
                    </div>
                    <div className="mt-0.5 text-[9.5px] font-bold text-ink-secondary">
                      {statusShortLabel}
                    </div>
                  </button>
                )}

                {pt.labelSide === "bottom" && (
                  <button
                    type="button"
                    onClick={() => onSelectLesson(lesson, chapter, prevLesson)}
                    className={`absolute left-1/2 top-[calc(100%+6px)] w-[210px] -translate-x-1/2 rounded-xl border px-2.5 py-1 text-center shadow-subtle transition hover:border-bluejp-border ${
                      isCurrent
                        ? "border-greenjp-border bg-ivory text-ink-heading"
                        : "border-warmgray/90 bg-ivory/95 text-ink-heading"
                    }`}
                  >
                    <div className="line-clamp-1 text-[11px] font-extrabold leading-tight">
                      {lesson.title}
                    </div>
                  </button>
                )}
              </div>
            );
          })}

          {/* Larger Circular Checkpoint / Island Boss Test Node */}
          {chapter.challenge && (() => {
            const challenge = chapter.challenge;
            const pt = coords[chapter.lessons.length];
            const bossLocked = challenge.status === "locked";
            const bossDone = challenge.completed;
            return (
              <div
                key={challenge.slug}
                id={`checkpoint-node-${chapter.chapter_number}`}
                style={{ left: `${pt.xPct}%`, top: `${pt.y}px` }}
                className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
              >
                <button
                  type="button"
                  onClick={() => onSelectCheckpoint(chapter, challenge)}
                  aria-label={`Island ${chapter.chapter_number} Checkpoint: ${challenge.title}`}
                  className={`flex h-[82px] w-[82px] flex-col items-center justify-center rounded-full border-[3.5px] transition-transform duration-150 hover:scale-105 active:translate-y-[3px] active:shadow-none ${
                    bossDone
                      ? "border-sage-border bg-sage text-sage-deep shadow-[0_6px_0_rgba(94,158,108,0.45)]"
                      : bossLocked
                      ? "border-warmgray bg-linen text-ink-muted shadow-[0_5px_0_rgba(160,168,176,0.35)]"
                      : "animate-node-beacon border-champagne-border bg-champagne text-ink-heading shadow-[0_6px_0_rgba(176,140,56,0.48)]"
                  }`}
                >
                  {bossLocked ? <LockIcon size={22} /> : <TrophyIcon size={28} />}
                  <span className="mt-0.5 text-[9px] font-extrabold uppercase tracking-wider">
                    Test
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectCheckpoint(chapter, challenge)}
                  className="absolute left-1/2 top-[calc(100%+7px)] w-[210px] -translate-x-1/2 rounded-xl border border-champagne-border/80 bg-ivory px-3 py-1 text-center shadow-subtle transition hover:bg-champagne-soft"
                >
                  <div className="truncate text-[11px] font-extrabold text-ink-heading">
                    {theme.islandName} Checkpoint
                  </div>
                  <div className="text-[9.5px] font-bold text-ink-secondary">
                    {bossDone
                      ? `Passed (${challenge.score ?? 75}%) · +${challenge.xp_reward} XP`
                      : `Pass ≥ ${challenge.passing_score}% · +${challenge.xp_reward} XP`}
                  </div>
                </button>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Continuous vertical dotted connector into the next island */}
      {showBottomConnector && (
        <div className="flex justify-center" aria-hidden="true">
          <div className="h-10 border-l-[3.5px] border-dashed border-bluejp-border/75" />
        </div>
      )}
    </section>
  );
}
