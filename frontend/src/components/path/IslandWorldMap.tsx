import { type PathChapter } from "../../api/engagement";
import { TulumiMascot } from "../brand/TulumiBrand";
import { Badge, ProgressBar } from "../ui/Primitives";
import { CheckIcon, LockIcon, TrophyIcon } from "../ui/TulumiIcons";
import { IslandArtwork, getIslandTheme } from "./islandThemes";

interface IslandWorldMapProps {
  chapters: PathChapter[];
  selectedChapterNumber: number;
  currentChapterNumber: number;
  onSelectChapter: (chapterNumber: number) => void;
}

/**
 * Illustrated 12-island Tulumi Archipelago World Map.
 * - Desktop: panoramic illustrated sea with winding dotted routes connecting all 12 floating islands.
 * - Mobile / Tablet: clean horizontal-scroll / grid archipelago cards so nodes and labels stay large and readable.
 */
export function IslandWorldMap({
  chapters,
  selectedChapterNumber,
  currentChapterNumber,
  onSelectChapter,
}: IslandWorldMapProps) {
  // Build SVG connecting path across all 12 islands in pedagogical order
  const pathPoints = chapters.map((ch) => {
    const t = getIslandTheme(ch.chapter_number);
    return { x: t.mapX * 10, y: t.mapY * 5.2, status: ch.status };
  });

  const routeD = pathPoints.reduce((acc, pt, idx) => {
    if (idx === 0) return `M ${pt.x} ${pt.y}`;
    const prev = pathPoints[idx - 1];
    const cx = (prev.x + pt.x) / 2;
    const cy = (prev.y + pt.y) / 2 - (idx % 2 === 0 ? 22 : -22);
    return `${acc} Q ${cx} ${cy} ${pt.x} ${pt.y}`;
  }, "");

  return (
    <section
      aria-label="Tulumi Adventure World Map"
      className="relative overflow-hidden rounded-3xl border border-bluejp-muted/80 bg-gradient-to-b from-[#DCE7F0] via-[#E8EFF4] to-[#DCE5ED] shadow-layered dark:from-[#1B2634] dark:via-[#212F40] dark:to-[#18222E]"
    >
      {/* Subtle drifting sky clouds & sea ripples (purely decorative, pointer-events-none) */}
      <svg
        viewBox="0 0 1000 520"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
      >
        {/* Soft clouds */}
        <g className="animate-cloud-drift fill-ivory opacity-65 dark:fill-bluejp-pale dark:opacity-25">
          <ellipse cx="160" cy="68" rx="52" ry="16" />
          <ellipse cx="188" cy="64" rx="34" ry="13" />
        </g>
        <g className="animate-cloud-drift fill-ivory opacity-55 dark:fill-bluejp-pale dark:opacity-20" style={{ animationDelay: "-6s" }}>
          <ellipse cx="560" cy="54" rx="58" ry="15" />
          <ellipse cx="592" cy="50" rx="32" ry="12" />
        </g>
        <g className="animate-cloud-drift fill-ivory opacity-50 dark:fill-bluejp-pale dark:opacity-20" style={{ animationDelay: "-11s" }}>
          <ellipse cx="890" cy="86" rx="46" ry="14" />
        </g>

        {/* Gentle water wave lines */}
        <g className="animate-water-drift stroke-bluejp-muted opacity-35" strokeWidth="1.5" strokeLinecap="round">
          <path d="M60 220 Q85 214 110 220" fill="none" />
          <path d="M340 420 Q365 414 390 420" fill="none" />
          <path d="M720 340 Q748 334 776 340" fill="none" />
          <path d="M840 160 Q868 154 896 160" fill="none" />
        </g>

        {/* Connected maritime route between islands */}
        <path
          d={routeD}
          fill="none"
          className="stroke-slatejp-mid dark:stroke-bluejp-muted"
          strokeOpacity="0.48"
          strokeWidth="3.5"
          strokeDasharray="8 9"
          strokeLinecap="round"
        />
      </svg>

      {/* Top Legend Strip */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-bluejp-muted/55 bg-ivory/80 px-4 py-2.5 backdrop-blur-xs sm:px-6">
        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-ink-heading">
          <span>Tulumi Archipelago</span>
          <span className="text-ink-muted">·</span>
          <span className="font-semibold text-ink-secondary">
            Click any island to explore its winding lesson path
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-ink-label">
          <span className="inline-flex items-center gap-1 rounded-full border border-sage-border bg-sage px-2.5 py-0.5">
            <CheckIcon size={11} /> Completed
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slatejp bg-dusty px-2.5 py-0.5 text-ink-heading">
            Current Island
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-warmgray bg-linen px-2.5 py-0.5">
            <LockIcon size={11} /> Locked
          </span>
        </div>
      </div>

      {/* DESKTOP PANORAMIC ARCHIPELAGO */}
      <div className="relative hidden h-[520px] w-full lg:block">
        {chapters.map((ch) => {
          const theme = getIslandTheme(ch.chapter_number);
          const isSelected = ch.chapter_number === selectedChapterNumber;
          const isCurrent = ch.chapter_number === currentChapterNumber;
          const pct =
            ch.total_lessons > 0
              ? Math.round((ch.completed_lessons / ch.total_lessons) * 100)
              : 0;

          return (
            <button
              key={ch.slug}
              type="button"
              onClick={() => onSelectChapter(ch.chapter_number)}
              style={{ left: `${theme.mapX}%`, top: `${theme.mapY}%` }}
              className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center rounded-2xl px-2 py-1.5 transition duration-200 focus:outline-none ${
                isSelected
                  ? "z-20 scale-105"
                  : isCurrent
                  ? "z-10 hover:scale-105"
                  : "z-10 hover:z-20 hover:scale-105"
              }`}
            >
              {/* Floating Mascot on the learner's current island */}
              {isCurrent && (
                <div className="pointer-events-none -mb-3 flex items-center gap-1 rounded-full border border-champagne-border bg-champagne-soft px-2 py-0.5 text-[10px] font-extrabold text-ink-heading shadow-sm">
                  <TulumiMascot mood="happy" stage="growing" size={22} />
                  <span>You are here</span>
                </div>
              )}

              <div
                className={`relative rounded-2xl p-1 transition ${
                  isSelected
                    ? "bg-ivory/90 ring-2 ring-slatejp shadow-layered-lg"
                    : isCurrent
                    ? "animate-node-beacon bg-ivory/75 ring-2 ring-dusty"
                    : "group-hover:bg-ivory/75"
                }`}
              >
                <IslandArtwork
                  chapterNumber={ch.chapter_number}
                  status={ch.status}
                  size={96}
                />

                {/* Status Medallion */}
                <span
                  className={`absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-extrabold shadow-xs ${
                    ch.status === "completed"
                      ? "border-sage-border bg-sage text-sage-deep"
                      : ch.status === "current"
                      ? "border-slatejp bg-dusty text-ink-heading"
                      : "border-warmgray bg-linen text-ink-muted"
                  }`}
                >
                  {ch.status === "completed" ? (
                    <TrophyIcon size={12} />
                  ) : ch.status === "locked" ? (
                    <LockIcon size={11} />
                  ) : (
                    ch.chapter_number
                  )}
                </span>
              </div>

              {/* Island Nameplate */}
              <div
                className={`mt-1 rounded-xl border px-2.5 py-1 text-center shadow-xs transition ${
                  isSelected
                    ? "border-slatejp bg-ivory text-ink-heading"
                    : "border-bluejp-soft bg-ivory/95 text-ink-heading"
                }`}
              >
                <div className="whitespace-nowrap text-[11px] font-extrabold leading-tight">
                  {ch.chapter_number}. {theme.islandName}
                </div>
                <div className="mt-0.5 text-[10px] font-bold text-ink-secondary">
                  {ch.completed_lessons}/{ch.total_lessons} · {pct}%
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* MOBILE / TABLET RESPONSIVE ARCHIPELAGO CARDS */}
      <div className="grid gap-3 p-4 sm:grid-cols-2 lg:hidden">
        {chapters.map((ch) => {
          const theme = getIslandTheme(ch.chapter_number);
          const isSelected = ch.chapter_number === selectedChapterNumber;
          const isCurrent = ch.chapter_number === currentChapterNumber;
          const pct =
            ch.total_lessons > 0
              ? Math.round((ch.completed_lessons / ch.total_lessons) * 100)
              : 0;

          return (
            <button
              key={ch.slug}
              type="button"
              onClick={() => onSelectChapter(ch.chapter_number)}
              className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition ${
                isSelected
                  ? "border-slatejp bg-ivory ring-2 ring-slatejp/30 shadow-layered"
                  : "border-bluejp-soft bg-ivory/90 hover:bg-ivory"
              }`}
            >
              <IslandArtwork
                chapterNumber={ch.chapter_number}
                status={ch.status}
                size={76}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-extrabold uppercase text-ink-label">
                    Island {ch.chapter_number}
                  </span>
                  {isCurrent && <Badge tone="dusty">You are here</Badge>}
                  {ch.status === "completed" && <Badge tone="sage">Complete</Badge>}
                  {ch.status === "locked" && <Badge tone="neutral">Locked</Badge>}
                </div>
                <div className="mt-0.5 truncate text-sm font-extrabold text-ink-heading">
                  {theme.islandName}
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="flex-1">
                    <ProgressBar value={pct} max={100} tone={ch.status === "completed" ? "sage" : "dusty"} height="h-1.5" />
                  </div>
                  <span className="text-[11px] font-bold text-ink-secondary">
                    {ch.completed_lessons}/{ch.total_lessons}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
