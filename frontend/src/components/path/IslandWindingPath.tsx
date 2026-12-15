import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  type PathChapter,
  type PathChapterChallenge,
  type PathLesson,
} from "../../api/engagement";
import { TulumiMascot } from "../brand/TulumiBrand";
import { Badge, Button, Card, ProgressBar } from "../ui/Primitives";
import {
  ArcadeIcon,
  CardsIcon,
  CheckIcon,
  LockIcon,
  PlayIcon,
  ReviewIcon,
  StarIcon,
  TrophyIcon,
} from "../ui/TulumiIcons";
import { IslandArtwork, getIslandTheme } from "./islandThemes";

type TrailStop =
  | {
      id: string;
      kind: "lesson";
      lesson: PathLesson;
      lessonIndex: number;
      prevTitle: string | null;
    }
  | {
      id: string;
      kind: "practice" | "game" | "review";
      title: string;
      subtitle: string;
      route: string;
      unlocked: boolean;
      unlockHint: string;
    }
  | {
      id: string;
      kind: "boss";
      challenge: PathChapterChallenge;
    };

// Gentle S-curve horizontal wave offsets (in % from center, -26% to +26%)
const S_CURVE_X = [0, -18, -26, -15, 6, 22, 26, 14, -8, -23, -22, -6, 16, 24, 10, -12, 0];

interface IslandWindingPathProps {
  chapter: PathChapter;
  totalChapters: number;
  onSelectChapter: (chapterNumber: number) => void;
  onOpenBossChallenge: (chapter: PathChapter, challenge: PathChapterChallenge) => void;
}

export function IslandWindingPath({
  chapter,
  totalChapters,
  onSelectChapter,
  onOpenBossChallenge,
}: IslandWindingPathProps) {
  const navigate = useNavigate();
  const theme = getIslandTheme(chapter.chapter_number);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);

  const pct =
    chapter.total_lessons > 0
      ? Math.round((chapter.completed_lessons / chapter.total_lessons) * 100)
      : 0;

  const nextCurrentLesson = chapter.lessons.find((l) => l.status === "current") ?? null;
  const allLessonsDone = chapter.completed_lessons >= chapter.total_lessons;

  // Build winding stops: all real lessons in exact order + interleaved Practice, Arcade Game, Review, and Boss Checkpoint
  const stops: TrailStop[] = useMemo(() => {
    const list: TrailStop[] = [];
    const islandUnlocked = chapter.status !== "locked";

    chapter.lessons.forEach((lesson, idx) => {
      list.push({
        id: lesson.slug,
        kind: "lesson",
        lesson,
        lessonIndex: idx + 1,
        prevTitle: idx > 0 ? chapter.lessons[idx - 1].title : null,
      });

      // After lesson 4: contextual Practice stop
      if (idx === 3) {
        const unlocked = islandUnlocked && (chapter.completed_lessons >= 3 || chapter.status === "completed");
        list.push({
          id: `${chapter.slug}-practice`,
          kind: "practice",
          title: theme.practiceLabel,
          subtitle: "Interactive hands-on drills",
          route: theme.practiceRoute,
          unlocked: islandUnlocked,
          unlockHint: unlocked
            ? "Available anytime to strengthen this island's skills"
            : `Unlock Island ${chapter.chapter_number} first`,
        });
      }

      // After lesson 7: Practice Arcade Game stop
      if (idx === 6) {
        list.push({
          id: `${chapter.slug}-arcade`,
          kind: "game",
          title: theme.arcadeLabel,
          subtitle: "Practice Arcade mini-game",
          route: "/arcade",
          unlocked: islandUnlocked,
          unlockHint: `Unlock Island ${chapter.chapter_number} to play`,
        });
      }
    });

    // Review stop right before Boss Checkpoint
    list.push({
      id: `${chapter.slug}-review`,
      kind: "review",
      title: "Island Review Camp",
      subtitle: "Reinforce due cards & mistakes",
      route: "/review",
      unlocked: islandUnlocked,
      unlockHint: `Unlock Island ${chapter.chapter_number} first`,
    });

    // Boss Checkpoint at the end of the island
    if (chapter.challenge) {
      list.push({
        id: chapter.challenge.slug,
        kind: "boss",
        challenge: chapter.challenge,
      });
    }

    return list;
  }, [chapter, theme]);

  // Precompute SVG curve coordinates connecting consecutive nodes on desktop (viewBox width 600)
  const rowHeight = 122;
  const svgHeight = Math.max(240, stops.length * rowHeight);
  const trailCoords = stops.map((_, idx) => {
    const xPct = S_CURVE_X[idx % S_CURVE_X.length];
    return {
      xPct,
      xSvg: 300 + xPct * 6,
      ySvg: idx * rowHeight + rowHeight / 2,
    };
  });

  const trailPathD = trailCoords.reduce((acc, pt, idx) => {
    if (idx === 0) return `M ${pt.xSvg} ${pt.ySvg}`;
    const prev = trailCoords[idx - 1];
    const midY = (prev.ySvg + pt.ySvg) / 2;
    return `${acc} C ${prev.xSvg} ${midY}, ${pt.xSvg} ${midY}, ${pt.xSvg} ${pt.ySvg}`;
  }, "");

  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
      {/* LEFT / TOP: COMPACT ISLAND INFORMATION PANEL */}
      <aside className="lg:sticky lg:top-6 lg:col-span-4">
        <Card tone="ivory" className="overflow-hidden p-0">
          {/* Illustrated Island Banner */}
          <div
            className={`relative flex flex-col items-center border-b border-warmgray bg-gradient-to-br px-5 pb-5 pt-6 text-center ${theme.terrainBg}`}
          >
            <div className="flex w-full items-center justify-between text-[11px] font-extrabold text-ink-label">
              <span>Island {chapter.chapter_number} of {totalChapters}</span>
              <Badge
                tone={
                  chapter.status === "completed"
                    ? "sage"
                    : chapter.status === "current"
                    ? "dusty"
                    : "neutral"
                }
              >
                {chapter.status === "completed"
                  ? "Completed"
                  : chapter.status === "current"
                  ? "Active Island"
                  : "Locked"}
              </Badge>
            </div>

            <div className="my-2">
              <IslandArtwork
                chapterNumber={chapter.chapter_number}
                status={chapter.status}
                size={136}
              />
            </div>

            <div className="font-jp text-xs font-bold text-ink-label">
              {theme.jpRegion} · {theme.landmark}
            </div>
            <h2 className="mt-0.5 text-2xl font-extrabold text-ink-heading">
              {theme.islandName}
            </h2>
            <p className="mt-0.5 text-xs font-bold text-slatejp">
              {chapter.title}
            </p>
            {chapter.jlpt_band && (
              <div className="mt-2">
                <Badge tone="pale">{chapter.jlpt_band}</Badge>
              </div>
            )}
          </div>

          {/* Info Body */}
          <div className="space-y-4 p-5">
            <p className="text-xs leading-relaxed text-ink-secondary">
              {chapter.description}
            </p>

            {/* Progress */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-ink-heading">
                <span>Island Progress</span>
                <span>
                  {chapter.completed_lessons} / {chapter.total_lessons} lessons ({pct}%)
                </span>
              </div>
              <ProgressBar
                value={chapter.completed_lessons}
                max={chapter.total_lessons}
                tone={chapter.status === "completed" ? "sage" : "dusty"}
                height="h-2.5"
              />
            </div>

            {/* Learning Outcomes */}
            {chapter.objectives && chapter.objectives.length > 0 && (
              <div className="rounded-2xl border border-bluejp-soft bg-cream/80 p-3.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                  What You&apos;ll Master Here
                </div>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-ink-secondary">
                  {chapter.objectives.slice(0, 4).map((obj, idx) => (
                    <li key={idx}>{obj}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Checkpoint & Completion Reward */}
            {chapter.challenge && (
              <div className="rounded-2xl border border-champagne-border bg-champagne-soft/75 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-ink-heading">
                    Completion Reward
                  </span>
                  <Badge tone="champagne">+{chapter.challenge.xp_reward} XP</Badge>
                </div>
                <div className="mt-1 flex items-center gap-1.5 font-bold text-ink-secondary">
                  <TrophyIcon size={14} className="shrink-0 text-champagne-deep" />
                  <span>{theme.rewardBadge}</span>
                </div>
                <div className="mt-1 text-[11px] font-semibold text-ink-label">
                  Boss Checkpoint:{" "}
                  {chapter.challenge.completed
                    ? `Passed (${chapter.challenge.score ?? 75}%)`
                    : `Pass ≥ ${chapter.challenge.passing_score}% to unlock Island ${Math.min(
                        totalChapters,
                        chapter.chapter_number + 1
                      )}`}
                </div>
              </div>
            )}

            {/* Primary CTA */}
            <div className="space-y-2 pt-1">
              {nextCurrentLesson ? (
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full"
                  onClick={() =>
                    navigate(`/path/lesson/${encodeURIComponent(nextCurrentLesson.slug)}`)
                  }
                >
                  <PlayIcon size={14} />
                  <span>Continue: {nextCurrentLesson.title}</span>
                </Button>
              ) : allLessonsDone && chapter.challenge && chapter.challenge.status !== "locked" ? (
                <Button
                  variant="champagne"
                  size="lg"
                  className="w-full"
                  onClick={() => onOpenBossChallenge(chapter, chapter.challenge!)}
                >
                  <TrophyIcon size={15} />
                  <span>
                    {chapter.challenge.completed
                      ? "Replay Boss Checkpoint"
                      : "Take Island Boss Checkpoint →"}
                  </span>
                </Button>
              ) : chapter.status === "locked" ? (
                <div className="rounded-xl border border-warmgray bg-linen p-3 text-center text-xs font-bold text-ink-secondary">
                  Complete Island {chapter.chapter_number - 1}&apos;s Boss Checkpoint (75%+) to unlock {theme.islandName}.
                </div>
              ) : null}

              {/* Prev / Next Island Switcher */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={chapter.chapter_number <= 1}
                  onClick={() => onSelectChapter(chapter.chapter_number - 1)}
                >
                  ← Island {Math.max(1, chapter.chapter_number - 1)}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={chapter.chapter_number >= totalChapters}
                  onClick={() => onSelectChapter(chapter.chapter_number + 1)}
                >
                  Island {Math.min(totalChapters, chapter.chapter_number + 1)} →
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </aside>

      {/* RIGHT: ILLUSTRATED WINDING LESSON PATH */}
      <section
        aria-label={`${theme.islandName} winding lesson path`}
        className={`relative overflow-hidden rounded-3xl border border-bluejp-soft bg-gradient-to-b p-5 shadow-layered sm:p-7 lg:col-span-8 ${theme.terrainBg}`}
      >
        {/* Subtle decorative corner scenery */}
        <div className="relative z-10 mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-warmgray/75 pb-3.5">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
              Winding Trail · {theme.islandName}
            </div>
            <div className="text-sm font-bold text-ink-heading">
              Follow the path from Lesson 1 to the Boss Checkpoint
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px] font-bold text-ink-label">
            <span className="rounded-full border border-champagne-border bg-champagne-soft px-2 py-0.5">
              ★ Mastered (95%+)
            </span>
            <span className="rounded-full border border-sage-border bg-sage px-2 py-0.5">
              ✓ Completed (75%+)
            </span>
          </div>
        </div>

        {lockedNotice && (
          <div className="relative z-20 mb-4 flex items-center justify-between gap-2 rounded-2xl border border-champagne-border bg-champagne-soft px-4 py-2.5 text-xs font-bold text-ink-heading">
            <span>{lockedNotice}</span>
            <button
              type="button"
              onClick={() => setLockedNotice(null)}
              className="underline hover:text-slatejp"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Winding Trail Stage */}
        <div className="relative mx-auto max-w-[600px]" style={{ minHeight: `${svgHeight}px` }}>
          {/* Continuous S-Curve SVG Trail */}
          <svg
            viewBox={`0 0 600 ${svgHeight}`}
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {/* Outer soft stepping-stone road bed */}
            <path
              d={trailPathD}
              fill="none"
              className="stroke-ivory"
              strokeWidth="22"
              strokeLinecap="round"
              strokeOpacity="0.72"
            />
            {/* Inner dashed adventure path */}
            <path
              d={trailPathD}
              fill="none"
              stroke={theme.trailStroke}
              strokeWidth="5"
              strokeDasharray="10 10"
              strokeLinecap="round"
              strokeOpacity="0.85"
            />
          </svg>

          {/* Nodes positioned along the winding curve */}
          <div className="relative z-10">
            {stops.map((stop, idx) => {
              const xPct = S_CURVE_X[idx % S_CURVE_X.length];
              // On mobile keep offset gentler so labels never clip off-screen
              const shiftStyle = {
                transform: `translateX(${Math.round(xPct * 2.2)}px)`,
              };

              /* ===== STANDARD LESSON NODE ===== */
              if (stop.kind === "lesson") {
                const { lesson, lessonIndex, prevTitle } = stop;
                const isLocked = lesson.status === "locked";
                const isCurrent = lesson.status === "current";
                const isMastered = lesson.completed && (lesson.score ?? 0) >= 95;
                const isCompleted = lesson.completed && !isMastered;

                const nodeCls = isCurrent
                  ? "animate-node-beacon h-20 w-20 border-[3px] border-slatejp bg-dusty text-ink-heading shadow-layered-lg"
                  : isMastered
                  ? "h-16 w-16 border-[3px] border-champagne-border bg-champagne text-ink-heading shadow-layered"
                  : isCompleted
                  ? "h-16 w-16 border-2 border-sage-border bg-sage text-sage-deep shadow-sm"
                  : "h-14 w-14 border-2 border-warmgray bg-linen text-ink-muted opacity-85";

                return (
                  <div
                    key={stop.id}
                    className="flex h-[122px] items-center justify-center"
                  >
                    <div
                      style={shiftStyle}
                      className="relative flex items-center gap-3 transition-transform"
                    >
                      {/* Cheering Mascot beside the active lesson */}
                      {isCurrent && (
                        <div className="pointer-events-none hidden sm:block">
                          <TulumiMascot mood="welcoming" stage="growing" size={56} />
                        </div>
                      )}

                      <div className="flex flex-col items-center">
                        {isCurrent && (
                          <span className="mb-1 rounded-full border border-slatejp bg-ivory px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-ink-heading shadow-xs">
                            Next Lesson
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            if (isLocked) {
                              setLockedNotice(
                                prevTitle
                                  ? `Complete "${prevTitle}" with 75%+ first to unlock "${lesson.title}".`
                                  : `Complete Island ${chapter.chapter_number - 1}'s Boss Checkpoint first to unlock "${lesson.title}".`
                              );
                              return;
                            }
                            setLockedNotice(null);
                            navigate(`/path/lesson/${encodeURIComponent(lesson.slug)}`);
                          }}
                          className={`group relative flex flex-col items-center justify-center rounded-full transition duration-200 hover:scale-105 ${nodeCls}`}
                        >
                          {isMastered ? (
                            <StarIcon size={22} />
                          ) : isCompleted ? (
                            <CheckIcon size={22} />
                          ) : isCurrent ? (
                            <PlayIcon size={24} />
                          ) : (
                            <LockIcon size={18} />
                          )}
                          <span className="mt-0.5 text-[10px] font-extrabold">
                            {chapter.chapter_number}.{lessonIndex}
                          </span>
                        </button>
                      </div>

                      {/* Readable Node Label Card */}
                      <button
                        type="button"
                        onClick={() => {
                          if (isLocked) {
                            setLockedNotice(
                              prevTitle
                                ? `Complete "${prevTitle}" with 75%+ first to unlock "${lesson.title}".`
                                : `Complete Island ${chapter.chapter_number - 1}'s Boss Checkpoint first to unlock "${lesson.title}".`
                            );
                            return;
                          }
                          setLockedNotice(null);
                          navigate(`/path/lesson/${encodeURIComponent(lesson.slug)}`);
                        }}
                        className={`max-w-[205px] rounded-2xl border px-3 py-2 text-left shadow-subtle transition hover:-translate-y-0.5 sm:max-w-[235px] ${
                          isCurrent
                            ? "border-slatejp bg-ivory text-ink-heading ring-1 ring-slatejp/20"
                            : isMastered
                            ? "border-champagne-border bg-ivory text-ink-heading"
                            : isCompleted
                            ? "border-sage-border bg-ivory/95 text-ink-heading"
                            : "border-warmgray bg-ivory/80 text-ink-secondary"
                        }`}
                      >
                        <div className="line-clamp-2 text-xs font-extrabold leading-snug">
                          {lesson.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-ink-label">
                          {isMastered ? (
                            <span className="text-champagne-deep">
                              ★ Mastered · {lesson.score}%
                            </span>
                          ) : isCompleted ? (
                            <span className="text-sage-deep">
                              Completed · {lesson.score ?? 100}%
                            </span>
                          ) : isCurrent ? (
                            <span>+{lesson.xp_reward} XP · Tap to start</span>
                          ) : (
                            <span>Locked</span>
                          )}
                        </div>
                      </button>
                    </div>
                  </div>
                );
              }

              /* ===== PRACTICE / ARCADE GAME / REVIEW ACTIVITY NODES ===== */
              if (
                stop.kind === "practice" ||
                stop.kind === "game" ||
                stop.kind === "review"
              ) {
                const icon =
                  stop.kind === "game" ? (
                    <ArcadeIcon size={20} />
                  ) : stop.kind === "review" ? (
                    <ReviewIcon size={20} />
                  ) : (
                    <CardsIcon size={20} />
                  );

                const badgeText =
                  stop.kind === "game"
                    ? "Arcade Game"
                    : stop.kind === "review"
                    ? "Review"
                    : "Practice";

                const circleCls = !stop.unlocked
                  ? "border-warmgray bg-linen text-ink-muted opacity-80"
                  : stop.kind === "game"
                  ? "border-tulip-border bg-tulip text-tulip-deep shadow-sm"
                  : stop.kind === "review"
                  ? "border-dusty-border bg-bluejp-pale text-slatejp shadow-sm"
                  : "border-sage-border bg-sage text-sage-deep shadow-sm";

                return (
                  <div
                    key={stop.id}
                    className="flex h-[122px] items-center justify-center"
                  >
                    <div style={shiftStyle} className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (!stop.unlocked) {
                            setLockedNotice(stop.unlockHint);
                            return;
                          }
                          navigate(stop.route);
                        }}
                        className={`flex h-14 w-14 flex-col items-center justify-center rounded-2xl border-2 transition hover:scale-105 ${circleCls}`}
                      >
                        {stop.unlocked ? icon : <LockIcon size={16} />}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!stop.unlocked) {
                            setLockedNotice(stop.unlockHint);
                            return;
                          }
                          navigate(stop.route);
                        }}
                        className="max-w-[205px] rounded-2xl border border-bluejp-soft bg-ivory/95 px-3 py-2 text-left shadow-subtle transition hover:-translate-y-0.5 hover:border-dusty sm:max-w-[235px]"
                      >
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                          {badgeText}
                        </span>
                        <div className="text-xs font-extrabold text-ink-heading">
                          {stop.title}
                        </div>
                        <div className="text-[10px] font-semibold text-ink-secondary">
                          {stop.subtitle}
                        </div>
                      </button>
                    </div>
                  </div>
                );
              }

              /* ===== BOSS CHECKPOINT NODE ===== */
              if (stop.kind !== "boss") return null;
              const { challenge } = stop;
              const bossLocked = challenge.status === "locked";
              const bossDone = challenge.completed;

              return (
                <div
                  key={stop.id}
                  className="flex h-[122px] items-center justify-center pt-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (bossLocked) {
                        setLockedNotice(
                          `Finish all ${chapter.total_lessons} lessons on ${theme.islandName} to challenge the Island Boss Checkpoint!`
                        );
                        return;
                      }
                      setLockedNotice(null);
                      onOpenBossChallenge(chapter, challenge);
                    }}
                    className={`group flex items-center gap-4 rounded-3xl border-2 px-5 py-3.5 text-left shadow-layered transition hover:-translate-y-0.5 ${
                      bossDone
                        ? "border-champagne-border bg-champagne-soft text-ink-heading"
                        : bossLocked
                        ? "border-warmgray bg-linen/90 text-ink-secondary"
                        : "animate-node-beacon border-champagne-border bg-champagne text-ink-heading"
                    }`}
                  >
                    <span
                      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 ${
                        bossDone
                          ? "border-sage-border bg-sage text-sage-deep"
                          : bossLocked
                          ? "border-warmgray bg-ivory text-ink-muted"
                          : "border-slatejp bg-ivory text-ink-heading"
                      }`}
                    >
                      {bossLocked ? <LockIcon size={20} /> : <TrophyIcon size={24} />}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={bossDone ? "sage" : "champagne"}>
                          Island {chapter.chapter_number} Boss Checkpoint
                        </Badge>
                        <span className="text-[11px] font-extrabold text-ink-label">
                          Pass ≥ {challenge.passing_score}% · +{challenge.xp_reward} XP
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-extrabold text-ink-heading">
                        {challenge.title}
                      </div>
                      <div className="text-[11px] font-semibold text-ink-secondary">
                        {bossDone
                          ? `Cleared (${challenge.score ?? 75}%) · ${theme.rewardBadge} earned!`
                          : bossLocked
                          ? `Complete all ${chapter.total_lessons} lessons to unlock`
                          : "Ready to challenge — unlock the next island!"}
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
