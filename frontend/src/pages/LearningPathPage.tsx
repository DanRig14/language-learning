import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchGuidedPath,
  type GuidedPathResponse,
  type PathChapter,
  type PathChapterChallenge,
  type PathLesson,
  type WorldSummary,
} from "../api/engagement";
import { CircularIslandTrail } from "../components/path/CircularIslandTrail";
import { CurriculumStagesBanner } from "../components/path/CurriculumStagesBanner";
import {
  LessonPreviewSheet,
  type SelectedTrailItem,
} from "../components/path/LessonPreviewSheet";
import {
  CurrentWorldHeader,
  WorldEmblem,
  WorldTransitionDivider,
} from "../components/path/WorldEnvironmentBanner";
import { WorldPlacementModal } from "../components/path/WorldPlacementModal";
import { WorldPreparationModal } from "../components/path/WorldPreparationModal";
import { WorldExamModal } from "../components/path/WorldExamModal";
import { getIslandTheme } from "../components/path/islandThemes";
import { buildDefaultWorldSummaries } from "../components/path/pathLayoutHelpers";
import { AppShell } from "../components/ui/AppShell";
import { MobileSheet } from "../components/ui/MobileSheet";
import { Badge, Button, Card, LoadingState, ProgressBar } from "../components/ui/Primitives";
import { useToast } from "../components/ui/Toast";
import { CheckIcon, LockIcon, TrophyIcon } from "../components/ui/TulumiIcons";

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

function scrollElementIntoView(id: string, block: ScrollLogicalPosition = "center") {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({
    behavior: prefersReducedMotion() ? "auto" : "smooth",
    block,
  });
}

export function LearningPathPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [data, setData] = useState<GuidedPathResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedItem, setSelectedItem] = useState<SelectedTrailItem | null>(null);
  const [placementWorldNum, setPlacementWorldNum] = useState<number | null>(null);
  const [prepWorldNum, setPrepWorldNum] = useState<number | null>(null);
  const [examWorldNum, setExamWorldNum] = useState<number | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [stagesOpen, setStagesOpen] = useState(false);

  // Guard so initial auto-scroll runs exactly once on first load (never jumps on rerender)
  const hasAutoScrolledRef = useRef(false);

  async function loadPath(): Promise<GuidedPathResponse> {
    const res = await fetchGuidedPath();
    setData(res);
    return res;
  }

  useEffect(() => {
    let active = true;
    fetchGuidedPath()
      .then((res) => {
        if (!active) return;
        setData(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load learning path.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const worlds: WorldSummary[] = useMemo(() => {
    if (!data) return [];
    if (data.worlds && data.worlds.length > 0) return data.worlds;
    return buildDefaultWorldSummaries(data.chapters);
  }, [data]);

  const chaptersByNumber = useMemo(() => {
    const map = new Map<number, PathChapter>();
    for (const ch of data?.chapters ?? []) {
      map.set(ch.chapter_number, ch);
    }
    return map;
  }, [data]);

  const currentChapter = useMemo(() => {
    if (!data) return null;
    return (
      chaptersByNumber.get(data.current_chapter_number) ??
      data.chapters[0] ??
      null
    );
  }, [data, chaptersByNumber]);

  const currentWorld = useMemo(() => {
    if (worlds.length === 0) return null;
    if (!currentChapter) return worlds[0];
    return (
      worlds.find((w) => w.chapter_numbers.includes(currentChapter.chapter_number)) ??
      worlds[0]
    );
  }, [worlds, currentChapter]);

  const nextActiveLesson = useMemo(() => {
    return currentChapter?.lessons.find((l) => l.status === "current") ?? null;
  }, [currentChapter]);

  const overallTotalLessons =
    data?.chapters.reduce((acc, ch) => acc + ch.total_lessons, 0) ?? 0;
  const overallCompletedLessons =
    data?.chapters.reduce((acc, ch) => acc + ch.completed_lessons, 0) ?? 0;

  // One-time initial positioning near the learner's current lesson (skips Ch 1.1 top so hero stays visible)
  useEffect(() => {
    if (!data || hasAutoScrolledRef.current) return;
    hasAutoScrolledRef.current = true;
    const chNum = data.current_chapter_number;
    const ch = data.chapters.find((c) => c.chapter_number === chNum);
    const currentIdx = ch ? ch.lessons.findIndex((l) => l.status === "current") : -1;
    // If learner is still on the very first lesson (1.1), keep the top World Banner in view
    if (chNum === 1 && currentIdx <= 0) return;

    const timer = window.setTimeout(() => {
      if (currentIdx >= 0) {
        scrollElementIntoView(`current-lesson-node-${chNum}`, "center");
      } else {
        scrollElementIntoView(`island-${chNum}`, "start");
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [data]);

  function handleJumpToCurrent() {
    if (!currentChapter) return;
    const hasCurrent = currentChapter.lessons.some((l) => l.status === "current");
    if (hasCurrent) {
      scrollElementIntoView(`current-lesson-node-${currentChapter.chapter_number}`, "center");
    } else {
      scrollElementIntoView(`island-${currentChapter.chapter_number}`, "start");
    }
  }

  function handleSelectLesson(
    lesson: PathLesson,
    chapter: PathChapter,
    prevLesson: PathLesson | null
  ) {
    const lessonIndex =
      chapter.lessons.findIndex((l) => l.slug === lesson.slug) + 1;
    setSelectedItem({
      kind: "lesson",
      chapter,
      lesson,
      prevLesson,
      lessonIndex: Math.max(1, lessonIndex),
    });
  }

  function handleSelectCheckpoint(
    chapter: PathChapter,
    challenge: PathChapterChallenge
  ) {
    setSelectedItem({ kind: "checkpoint", chapter, challenge });
  }

  async function handleWorldUnlocked(worldNumber: number, entryChapter: number) {
    await loadPath();
    showToast(`World ${worldNumber} unlocked! Island ${entryChapter} is now open.`, "success");
  }

  const selectedItemWorld = useMemo(() => {
    if (!selectedItem) return null;
    return (
      worlds.find((w) =>
        w.chapter_numbers.includes(selectedItem.chapter.chapter_number)
      ) ?? null
    );
  }, [selectedItem, worlds]);

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-4 pb-8 sm:space-y-5">
        {loading && (
          <LoadingState message="Charting your islands and Japanese learning worlds..." />
        )}

        {error && (
          <Card tone="tulip" className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-bold text-tulip-deep">{error}</span>
              <Button size="sm" variant="outline" onClick={() => window.location.reload()}>
                Retry
              </Button>
            </div>
          </Card>
        )}

        {!loading && data && currentWorld && (
          <>
            {/* LAYER A: Compact Current World Header */}
            <CurrentWorldHeader
              world={currentWorld}
              totalWorlds={worlds.length}
              overallCompletedLessons={overallCompletedLessons}
              overallTotalLessons={overallTotalLessons}
              nextLessonTitle={nextActiveLesson?.title ?? null}
              onContinue={
                nextActiveLesson
                  ? () =>
                      navigate(
                        `/path/lesson/${encodeURIComponent(nextActiveLesson.slug)}`
                      )
                  : null
              }
              onJumpToCurrent={handleJumpToCurrent}
              onOpenOverview={() => setOverviewOpen(true)}
              onOpenStages={() => setStagesOpen(true)}
              onOpenWorldExam={(wNum) => setPrepWorldNum(wNum)}
            />

            {/* Subtle status legend (reflects 6-state mastery separately from completion) */}
            <div
              aria-label="Lesson mastery legend"
              className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 px-1 text-[10px] font-bold text-ink-secondary sm:text-[11px]"
            >
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full border border-greenjp-border bg-botanical" />
                Current
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full border border-sage-border bg-sage" />
                Practiced ({data.mastery_counts?.practiced ?? 0})
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full border border-bluejp-border bg-sage" />
                Provisional ({data.mastery_counts?.provisional_mastery ?? 0})
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full border border-champagne-border bg-champagne" />
                Mastered ({data.mastery_counts?.mastered ?? 0})
              </span>
              {(data.mastery_counts?.needs_reinforcement ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1 text-coraljp-text">
                  <span className="h-2.5 w-2.5 rounded-full border border-coraljp-border bg-coraljp-soft" />
                  Needs Review ({data.mastery_counts?.needs_reinforcement})
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full border border-warmgray bg-linen" />
                Locked
              </span>
            </div>

            {/* LAYERS B & C: Endless Continuous Vertically Connected Islands & World Transitions */}
            <div className="space-y-0">
              {worlds.map((world, worldIdx) => {
                const worldChapters = world.chapter_numbers
                  .map((cn) => chaptersByNumber.get(cn))
                  .filter((c): c is PathChapter => Boolean(c));
                const hasNextWorld = worldIdx < worlds.length - 1;

                return (
                  <div key={world.slug} id={`world-${world.world_number}`}>
                    {/* World Transition Divider before Worlds 2, 3, 4 */}
                    {world.world_number > 1 && (
                      <WorldTransitionDivider
                        world={world}
                        onStartPlacement={(w) => setPlacementWorldNum(w.world_number)}
                        onJumpToWorld={(wNum) => {
                          const target = worlds.find((w) => w.world_number === wNum);
                          if (target) {
                            scrollElementIntoView(
                              `island-${target.entry_chapter_number}`,
                              "start"
                            );
                          }
                        }}
                      />
                    )}

                    {/* All Islands inside this World, connected continuously vertically */}
                    <div className="space-y-0">
                      {worldChapters.map((chapter, chIdx) => {
                        const isLastInWorld = chIdx === worldChapters.length - 1;
                        return (
                          <CircularIslandTrail
                            key={chapter.slug}
                            chapter={chapter}
                            isFirstInWorld={chIdx === 0}
                            isLastInWorld={isLastInWorld}
                            showBottomConnector={!isLastInWorld}
                            onSelectLesson={handleSelectLesson}
                            onSelectCheckpoint={handleSelectCheckpoint}
                          />
                        );
                      })}
                    </div>

                    {/* Journey Horizon Cap after final world */}
                    {!hasNextWorld && (
                      <div className="mt-6 rounded-3xl border border-dashed border-bluejp-border bg-bluejp-mist/70 p-5 text-center">
                        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-champagne-border bg-champagne-soft text-champagne-deep">
                          <TrophyIcon size={20} />
                        </div>
                        <h3 className="mt-2.5 text-sm font-extrabold text-ink-heading">
                          More Worlds Ahead
                        </h3>
                        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-secondary">
                          {data.phase_3_stop_note}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Tap-to-Preview Lesson & Checkpoint Bottom Sheet */}
      <LessonPreviewSheet
        item={selectedItem}
        world={selectedItemWorld}
        onClose={() => setSelectedItem(null)}
        onOpenWorldPlacement={(w) => setPlacementWorldNum(w.world_number)}
        onJumpToLesson={(slug) => scrollElementIntoView(`lesson-node-${slug}`, "center")}
      />

      {/* World Placement Challenge (Skip Test) Modal */}
      {placementWorldNum !== null && (
        <WorldPlacementModal
          worldNumber={placementWorldNum}
          onClose={() => setPlacementWorldNum(null)}
          onUnlocked={handleWorldUnlocked}
        />
      )}

      {/* Honest World Preparation & Readiness Modal (before 40Q Exam) */}
      {prepWorldNum !== null && (
        <WorldPreparationModal
          worldNumber={prepWorldNum}
          onClose={() => setPrepWorldNum(null)}
          onStartExam={() => {
            const target = prepWorldNum;
            setPrepWorldNum(null);
            setExamWorldNum(target);
          }}
        />
      )}

      {/* Comprehensive 40-Question World Examination Modal */}
      {examWorldNum !== null && (
        <WorldExamModal
          worldNumber={examWorldNum}
          onClose={() => setExamWorldNum(null)}
          onCompleted={async () => {
            await loadPath();
          }}
        />
      )}

      {/* Quick Worlds & Islands Jumper Sheet */}
      <MobileSheet
        open={overviewOpen}
        title="Worlds & Islands"
        subtitle="Jump directly to any destination along your journey"
        onClose={() => setOverviewOpen(false)}
      >
        <div className="space-y-4">
          {worlds.map((w) => (
            <div
              key={w.slug}
              className="space-y-2 rounded-2xl border border-warmgray bg-cream/70 p-3"
            >
              <button
                type="button"
                onClick={() => {
                  setOverviewOpen(false);
                  scrollElementIntoView(
                    w.world_number === 1
                      ? "island-1"
                      : `world-banner-${w.world_number}`,
                    "start"
                  );
                }}
                className="flex w-full items-center gap-3 text-left"
              >
                <WorldEmblem worldNumber={w.world_number} status={w.status} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                      World {w.world_number}
                    </span>
                    {w.status === "completed" && <Badge tone="sage">Done</Badge>}
                    {w.unlocked_by_placement && <Badge tone="champagne">Placed</Badge>}
                    {w.status === "locked" && (
                      <Badge tone="neutral">
                        <LockIcon size={10} /> Locked
                      </Badge>
                    )}
                  </div>
                  <div className="truncate text-sm font-extrabold text-ink-heading">
                    {w.title}
                  </div>
                  <div className="mt-1">
                    <ProgressBar
                      value={w.completed_lessons}
                      max={Math.max(1, w.total_lessons)}
                      height="h-1.5"
                      tone={w.status === "completed" ? "sage" : "blue"}
                    />
                  </div>
                </div>
                <span className="text-xs font-extrabold text-ink-heading">
                  {w.progress_pct}%
                </span>
              </button>

              <div className="grid grid-cols-1 gap-1.5 pl-1">
                {w.chapter_numbers.map((cn) => {
                  const ch = chaptersByNumber.get(cn);
                  if (!ch) return null;
                  const t = getIslandTheme(cn);
                  return (
                    <button
                      key={ch.slug}
                      type="button"
                      onClick={() => {
                        setOverviewOpen(false);
                        scrollElementIntoView(`island-${cn}`, "start");
                      }}
                      className="flex items-center justify-between gap-2 rounded-xl border border-warmgray bg-ivory px-3 py-2 text-left text-xs font-bold text-ink-heading hover:border-bluejp-border"
                    >
                      <span className="truncate">
                        {ch.status === "completed" ? (
                          <CheckIcon size={12} className="mr-1 inline text-sage-deep" />
                        ) : ch.status === "locked" ? (
                          <LockIcon size={11} className="mr-1 inline text-ink-muted" />
                        ) : null}
                        Island {cn}: {t.islandName}
                      </span>
                      <span className="shrink-0 text-[10px] text-ink-secondary">
                        {ch.completed_lessons}/{ch.total_lessons}
                      </span>
                    </button>
                  );
                })}
              </div>

              {w.world_number > 1 && w.status === "locked" && (
                <button
                  type="button"
                  onClick={() => {
                    setOverviewOpen(false);
                    setPlacementWorldNum(w.world_number);
                  }}
                  className="mt-1 w-full rounded-xl border border-champagne-border bg-champagne-soft px-3 py-2 text-xs font-extrabold text-ink-heading hover:bg-champagne"
                >
                  Test to unlock World {w.world_number} →
                </button>
              )}
            </div>
          ))}

          {data?.stages && data.stages.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => {
                setOverviewOpen(false);
                setStagesOpen(true);
              }}
            >
              Open 10-Stage Curriculum Blueprint
            </Button>
          )}
        </div>
      </MobileSheet>

      {/* Optional 10-Stage Blueprint Sheet (preserves existing CurriculumStagesBanner feature) */}
      <MobileSheet
        open={stagesOpen}
        title="10-Stage Curriculum Plan"
        subtitle="How the 4 worlds & 12 islands build toward independent Japanese"
        maxWidthClass="sm:max-w-3xl"
        onClose={() => setStagesOpen(false)}
      >
        {data?.stages && (
          <CurriculumStagesBanner
            stages={data.stages}
            onJumpToChapter={(chNum) => {
              setStagesOpen(false);
              scrollElementIntoView(`island-${chNum}`, "start");
            }}
          />
        )}
      </MobileSheet>
    </AppShell>
  );
}
