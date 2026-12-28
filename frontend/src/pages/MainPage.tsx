import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  fetchEngagementSummary,
  fetchGuidedPath,
  recoverStreak,
  type EngagementSummary,
  type GuidedPathResponse,
} from "../api/engagement";
import { startImmersionScenario } from "../api/immersion";
import {
  fetchPersonalizedLearning,
  fetchSrsOverview,
  type AdvancedSrsOverview,
  type PersonalizedLearningResponse,
} from "../api/phases";
import { TulumiMascot, type MascotMood } from "../components/brand/TulumiBrand";
import { getWorldDestination } from "../components/path/adventureWorldData";
import { IslandArtwork } from "../components/path/islandThemes";
import { AppShell } from "../components/ui/AppShell";
import { Badge, Button, ProgressBar, ProgressRing } from "../components/ui/Primitives";
import {
  ArcadeIcon,
  BookOpenIcon,
  CheckIcon,
  FlameIcon,
  MicIcon,
  PathIcon,
  PlayIcon,
  ReviewIcon,
  StarIcon,
  VolumeIcon,
} from "../components/ui/TulumiIcons";
import { useAuth } from "../context/AuthContext";
import { computeGrowthStage, getLevelTitle } from "../utils/tulumiGrowth";

function getTimeGreeting(): { en: string; jp: string; line: string } {
  const hour = new Date().getHours();
  if (hour < 12) {
    return {
      en: "Good morning",
      jp: "おはようございます",
      line: "A few calm minutes today builds lasting fluency.",
    };
  }
  if (hour < 18) {
    return {
      en: "Good afternoon",
      jp: "こんにちは",
      line: "Ready to grow your Japanese a little more?",
    };
  }
  return {
    en: "Good evening",
    jp: "こんばんは",
    line: "Wind down with one short lesson or review.",
  };
}

const QUICK_ACCESS = [
  {
    to: "/review",
    label: "Review Studio",
    subtitle: "Smart spaced repetition",
    icon: ReviewIcon,
    cardCls: "border-bluejp-border bg-bluejp-pale hover:border-bluejp",
    iconCls: "bg-ivory text-bluejp border-bluejp-border",
    tagCls: "text-bluejp-deep",
  },
  {
    to: "/arcade",
    label: "Practice Arcade",
    subtitle: "9 interactive mini-games",
    icon: ArcadeIcon,
    cardCls: "border-yellowjp-border bg-yellowjp-soft hover:border-yellowjp",
    iconCls: "bg-ivory text-yellowjp-text border-yellowjp-border",
    tagCls: "text-yellowjp-text",
  },
  {
    to: "/listening",
    label: "Listening",
    subtitle: "Natural spoken audio",
    icon: VolumeIcon,
    cardCls: "border-tealjp-border bg-tealjp-soft hover:border-tealjp",
    iconCls: "bg-ivory text-tealjp-text border-tealjp-border",
    tagCls: "text-tealjp-text",
  },
  {
    to: "/reading",
    label: "Reading",
    subtitle: "Graded stories & books",
    icon: BookOpenIcon,
    cardCls: "border-pinkjp-border bg-pinkjp-soft hover:border-pinkjp",
    iconCls: "bg-ivory text-pinkjp-text border-pinkjp-border",
    tagCls: "text-pinkjp-text",
  },
];

export function MainPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [engagement, setEngagement] = useState<EngagementSummary | null>(null);
  const [pathData, setPathData] = useState<GuidedPathResponse | null>(null);
  const [personalized, setPersonalized] =
    useState<PersonalizedLearningResponse | null>(null);
  const [srsOverview, setSrsOverview] = useState<AdvancedSrsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [launchingConv, setLaunchingConv] = useState(false);
  const [convError, setConvError] = useState<string | null>(null);

  async function loadDashboard() {
    setLoading(true);
    setLoadError(null);
    try {
      const results = await Promise.allSettled([
        fetchEngagementSummary(),
        fetchGuidedPath(),
        fetchPersonalizedLearning(),
        fetchSrsOverview(),
      ]);
      if (results[0].status === "fulfilled") setEngagement(results[0].value);
      if (results[1].status === "fulfilled") setPathData(results[1].value);
      if (results[2].status === "fulfilled") setPersonalized(results[2].value);
      if (results[3].status === "fulfilled") setSrsOverview(results[3].value);

      if (results.every((r) => r.status === "rejected")) {
        setLoadError("Could not load your study progress right now. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, []);

  async function handleRecoverStreak() {
    setRecovering(true);
    try {
      const updated = await recoverStreak();
      setEngagement(updated);
    } finally {
      setRecovering(false);
    }
  }

  async function handleOpenDailyConversation(slug: string) {
    setLaunchingConv(true);
    setConvError(null);
    try {
      const attempt = await startImmersionScenario(slug, "guided");
      navigate(`/immersion/attempt/${attempt.id}`);
    } catch (err) {
      setConvError(
        err instanceof Error ? err.message : "Could not open conversation."
      );
    } finally {
      setLaunchingConv(false);
    }
  }

  const greeting = useMemo(() => getTimeGreeting(), []);

  const currentChapter =
    pathData?.chapters.find(
      (c) => c.chapter_number === pathData.current_chapter_number
    ) ??
    pathData?.chapters.find((c) => c.status === "current") ??
    pathData?.chapters[0] ??
    null;

  const currentChapterNum = currentChapter?.chapter_number ?? 1;
  const currentDest = getWorldDestination(currentChapterNum);

  const nextLesson =
    currentChapter?.lessons.find((l) => l.status === "current") ??
    currentChapter?.lessons[0] ??
    null;

  const chapterTotal = currentChapter?.total_lessons ?? 0;
  const chapterDone = currentChapter?.completed_lessons ?? 0;
  const chapterPct =
    chapterTotal > 0 ? Math.round((chapterDone / chapterTotal) * 100) : 0;

  const totalLessons = useMemo(
    () => pathData?.chapters.reduce((sum, ch) => sum + ch.total_lessons, 0) ?? 0,
    [pathData]
  );
  const completedLessons = useMemo(
    () => pathData?.chapters.reduce((sum, ch) => sum + ch.completed_lessons, 0) ?? 0,
    [pathData]
  );
  const overallJourneyPct =
    totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

  const levelNum = engagement?.level ?? 1;
  const levelTitle = engagement?.level_title ?? getLevelTitle(levelNum);
  const totalXp = engagement?.total_xp ?? 0;
  const xpIntoLevel = engagement?.xp_into_level ?? 0;
  const xpForNext = engagement?.xp_for_next_level ?? 100;
  const todayXp = engagement?.today_xp ?? 0;
  const dailyGoal = engagement?.daily_xp_goal ?? 20;
  const goalDone = todayXp >= dailyGoal;
  const currentStreak = engagement?.current_streak ?? 0;

  const dueCount = srsOverview?.overall_due ?? 0;
  const mistakesCount = personalized?.snapshot.active_mistakes_count ?? 0;
  const reviewWaiting = dueCount + mistakesCount;

  const dailyConv = engagement?.daily_conversation ?? null;
  const lessonChallengeDone =
    engagement?.daily_challenges.find((c) => c.code === "daily_lesson_or_sentence")
      ?.completed ?? false;

  const weeklyDays = engagement?.weekly_calendar ?? [];
  const maxDayXp = useMemo(
    () => Math.max(dailyGoal, ...weeklyDays.map((d) => d.xp_earned), 10),
    [weeklyDays, dailyGoal]
  );

  const growth = computeGrowthStage({
    totalXp,
    lessonsCompleted: completedLessons,
  });

  const mascotMood: MascotMood = goalDone
    ? "celebrating"
    : todayXp > 0
    ? "happy"
    : "welcoming";

  const isBrandNew =
    Boolean(engagement) && totalXp === 0 && completedLessons === 0;

  const destinations =
    pathData?.chapters ??
    Array.from({ length: 12 }, (_, i) => ({
      chapter_number: i + 1,
      title: getWorldDestination(i + 1).name,
      status: i === 0 ? ("current" as const) : ("locked" as const),
    }));

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-8">
        {loadError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-coraljp-border bg-coraljp-soft px-4 py-3 text-sm font-semibold text-coraljp-text">
            <span>{loadError}</span>
            <Button size="sm" variant="outline" onClick={() => void loadDashboard()}>
              Retry
            </Button>
          </div>
        )}

        {/* A. COMPACT COLORFUL HEADER */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="hidden shrink-0 sm:block">
              <TulumiMascot mood={mascotMood} stage={growth.id} size={46} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-extrabold tracking-tight text-ink-heading">
                  {greeting.en}, {user?.username ?? "Learner"}
                </h1>
                <span className="font-jp text-xs font-semibold text-ink-muted">
                  {greeting.jp}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-ink-secondary">{greeting.line}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-coraljp-border bg-coraljp-soft px-3 py-1.5 text-xs font-extrabold text-coraljp-text">
              <FlameIcon size={13} />
              <span>{currentStreak}d streak</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-yellowjp-border bg-yellowjp-soft px-3 py-1.5 text-xs font-extrabold text-yellowjp-text">
              <StarIcon size={13} />
              <span>
                Lv {levelNum} · {totalXp} XP
              </span>
            </span>
            {engagement?.can_recover_streak && (
              <Button
                variant="champagne"
                size="sm"
                disabled={recovering}
                onClick={() => void handleRecoverStreak()}
              >
                {recovering
                  ? "Recovering…"
                  : `Recover ${engagement.missed_streak_backup}d`}
              </Button>
            )}
            <Link
              to="/achievements"
              title="Profile & Settings"
              aria-label="Open profile and settings"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-pinkjp-border bg-pinkjp-soft text-xs font-extrabold uppercase text-pinkjp-text transition hover:border-pinkjp"
            >
              {(user?.username ?? "L").slice(0, 1)}
            </Link>
          </div>
        </header>

        {/* B. CONTINUE LEARNING — PRIMARY FOCAL SECTION */}
        <section className="overflow-hidden rounded-3xl border border-greenjp-border bg-gradient-to-br from-ivory via-ivory to-greenjp-soft p-6 shadow-layered sm:p-7">
          {loading && !pathData ? (
            <div className="space-y-3 py-4">
              <div className="h-4 w-32 animate-pulse rounded bg-grayblue" />
              <div className="h-8 w-64 animate-pulse rounded bg-grayblue" />
              <div className="h-4 w-full max-w-md animate-pulse rounded bg-grayblue" />
              <div className="h-11 w-48 animate-pulse rounded-2xl bg-grayblue" />
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-12 md:items-center">
              <div className="space-y-4 md:col-span-8">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="green">
                    <PathIcon size={11} />
                    <span>{currentDest.name}</span>
                  </Badge>
                  <span className="text-xs font-bold text-ink-secondary">
                    Chapter {currentChapterNum} · {chapterDone}/{chapterTotal || "—"} lessons
                  </span>
                </div>

                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-greenjp-deep">
                    Ready to grow your Japanese?
                  </p>
                  <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink-heading sm:text-[1.8rem]">
                    {nextLesson?.title ?? currentChapter?.title ?? "Hiragana Vowels"}
                  </h2>
                  <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-secondary">
                    {nextLesson?.summary ??
                      currentChapter?.description ??
                      "Continue right where you left off."}
                  </p>
                </div>

                <div className="max-w-md space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-ink-secondary">
                    <span>Chapter progress</span>
                    <span className="text-greenjp-deep">{chapterPct}%</span>
                  </div>
                  <ProgressBar
                    value={chapterDone}
                    max={Math.max(1, chapterTotal)}
                    tone="green"
                    height="h-2.5"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    to={
                      nextLesson
                        ? `/path/lesson/${encodeURIComponent(nextLesson.slug)}`
                        : "/path"
                    }
                    className="w-full sm:w-auto"
                  >
                    <Button variant="primary" size="lg" className="w-full sm:w-auto">
                      <PlayIcon size={14} />
                      <span>
                        {isBrandNew ? "Start First Lesson" : "Continue Learning"}
                      </span>
                    </Button>
                  </Link>
                  <Link
                    to="/path"
                    className="text-xs font-extrabold text-bluejp-deep hover:underline"
                  >
                    View all chapters →
                  </Link>
                </div>
              </div>

              <div className="hidden flex-col items-center justify-center rounded-2xl border border-greenjp-border/70 bg-ivory/80 p-4 text-center md:col-span-4 md:flex">
                <IslandArtwork
                  chapterNumber={currentChapterNum}
                  status="current"
                  size={128}
                />
                <span className="mt-1 font-jp text-xs font-bold text-ink-label">
                  {currentDest.jpRegion}
                </span>
                <span className="text-[11px] font-medium text-ink-secondary">
                  {currentDest.checkpointLandmark}
                </span>
              </div>
            </div>
          )}
        </section>

        {/* C & D. TODAY'S PLAN + PROGRESS SUMMARY (balanced two-column open flow) */}
        <div className="grid gap-8 lg:grid-cols-12">
          {/* C. Today's Learning Plan */}
          <section className="space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-extrabold tracking-tight text-ink-heading">
                Today&apos;s Learning Plan
              </h2>
              <span className="text-xs font-semibold text-ink-muted">
                3 focused steps
              </span>
            </div>

            <div className="divide-y divide-warmgray border-y border-warmgray bg-ivory/80 sm:rounded-2xl sm:border sm:shadow-subtle">
              {/* 1. Lesson — Green */}
              <Link
                to={
                  nextLesson
                    ? `/path/lesson/${encodeURIComponent(nextLesson.slug)}`
                    : "/path"
                }
                className="flex items-center justify-between gap-3.5 px-4 py-4 transition hover:bg-greenjp-soft/45 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                      lessonChallengeDone
                        ? "border-greenjp-border bg-greenjp-bright text-botanical-fg"
                        : "border-greenjp-border bg-greenjp-soft text-greenjp-deep"
                    }`}
                  >
                    {lessonChallengeDone ? <CheckIcon size={17} /> : <PathIcon size={17} />}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-extrabold text-ink-heading">
                        {nextLesson ? nextLesson.title : "Continue your lesson"}
                      </span>
                      {lessonChallengeDone && (
                        <span className="rounded-full bg-greenjp-soft px-2 py-0.5 text-[10px] font-bold text-greenjp-deep">
                          Done
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-ink-secondary">
                      Lesson · {currentDest.name} · ~{nextLesson?.estimated_minutes ?? 8} min
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-extrabold text-greenjp-deep">
                  Start →
                </span>
              </Link>

              {/* 2. Review — Blue */}
              <Link
                to={reviewWaiting > 0 ? "/review" : "/review?tab=smart"}
                className="flex items-center justify-between gap-3.5 px-4 py-4 transition hover:bg-bluejp-pale/55 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                      reviewWaiting === 0
                        ? "border-bluejp-border bg-bluejp text-ivory"
                        : "border-bluejp-border bg-bluejp-pale text-bluejp-deep"
                    }`}
                  >
                    {reviewWaiting === 0 ? <CheckIcon size={17} /> : <ReviewIcon size={17} />}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold text-ink-heading">
                      {reviewWaiting > 0
                        ? `Review ${reviewWaiting} due item${reviewWaiting === 1 ? "" : "s"}`
                        : "Smart Review Check-in"}
                    </div>
                    <div className="text-xs text-ink-secondary">
                      {reviewWaiting > 0
                        ? `${dueCount} SRS due${mistakesCount > 0 ? ` · ${mistakesCount} mistake${mistakesCount === 1 ? "" : "s"}` : ""} · ~${Math.max(3, Math.min(12, Math.ceil(reviewWaiting / 2)))} min`
                        : "All caught up · Optional ~5 min"}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-extrabold text-bluejp-deep">
                  Review →
                </span>
              </Link>

              {/* 3. Listening / Conversation — Pink */}
              {dailyConv ? (
                <button
                  type="button"
                  disabled={launchingConv}
                  onClick={() => void handleOpenDailyConversation(dailyConv.slug)}
                  className="flex w-full items-center justify-between gap-3.5 px-4 py-4 text-left transition hover:bg-pinkjp-soft/50 disabled:opacity-60 sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                        dailyConv.completed_before
                          ? "border-pinkjp-border bg-pinkjp text-ink-heading"
                          : "border-pinkjp-border bg-pinkjp-soft text-pinkjp-text"
                      }`}
                    >
                      {dailyConv.completed_before ? (
                        <CheckIcon size={17} />
                      ) : (
                        <MicIcon size={17} />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-extrabold text-ink-heading">
                        {dailyConv.title}
                      </div>
                      <div className="text-xs text-ink-secondary">
                        Speaking · {dailyConv.location_tag} · ~{dailyConv.estimated_minutes} min
                        {dailyConv.completed_before ? " · Completed" : ""}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-extrabold text-pinkjp-text">
                    {launchingConv ? "Opening…" : "Speak →"}
                  </span>
                </button>
              ) : (
                <Link
                  to="/listening"
                  className="flex items-center justify-between gap-3.5 px-4 py-4 transition hover:bg-pinkjp-soft/50 sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-pinkjp-border bg-pinkjp-soft text-pinkjp-text">
                      <VolumeIcon size={17} />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-extrabold text-ink-heading">
                        Listening Practice
                      </div>
                      <div className="text-xs text-ink-secondary">
                        Audio · Natural Japanese words & phrases · ~5 min
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-extrabold text-pinkjp-text">
                    Listen →
                  </span>
                </Link>
              )}
            </div>

            {convError && (
              <p className="text-xs font-semibold text-coraljp-text">{convError}</p>
            )}
          </section>

          {/* D. Progress Summary (clean ring + level XP bar + real 7-day chart) */}
          <section className="space-y-3 lg:col-span-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-lg font-extrabold tracking-tight text-ink-heading">
                Your Progress
              </h2>
              <Link
                to="/achievements"
                className="text-xs font-extrabold text-bluejp-deep hover:underline"
              >
                Full Stats →
              </Link>
            </div>

            <div className="space-y-5 rounded-2xl border border-warmgray bg-ivory p-5 shadow-subtle">
              <div className="flex items-center gap-4">
                <ProgressRing
                  value={todayXp}
                  max={dailyGoal}
                  size={74}
                  stroke={7}
                  label={`${todayXp}`}
                  sublabel={`/${dailyGoal} XP`}
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-extrabold text-ink-heading">
                      {levelTitle}
                    </span>
                    <span className="shrink-0 rounded-full bg-yellowjp-soft px-2 py-0.5 text-[10px] font-extrabold text-yellowjp-text">
                      Goal {goalDone ? "met ✓" : `${Math.max(0, dailyGoal - todayXp)} XP left`}
                    </span>
                  </div>
                  <ProgressBar
                    value={xpIntoLevel}
                    max={Math.max(1, xpForNext)}
                    tone="yellow"
                    height="h-2"
                  />
                  <div className="text-[11px] font-semibold text-ink-secondary">
                    {xpIntoLevel} / {xpForNext} XP to Level {levelNum + 1}
                  </div>
                </div>
              </div>

              {/* Compact 7-day activity chart */}
              <div className="border-t border-warmgray pt-4">
                <div className="mb-2.5 flex items-center justify-between text-[11px] font-bold text-ink-secondary">
                  <span>Weekly activity</span>
                  <span>Best streak: {engagement?.longest_streak ?? 0}d</span>
                </div>
                <div
                  className="grid grid-cols-7 items-end gap-2"
                  aria-label="Weekly XP activity chart"
                >
                  {(weeklyDays.length > 0
                    ? weeklyDays
                    : Array.from({ length: 7 }, (_, i) => ({
                        date: String(i),
                        day_label: ["M", "T", "W", "T", "F", "S", "S"][i],
                        xp_earned: 0,
                        meaningful_activity: false,
                        freeze_used: false,
                      }))
                  ).map((day) => {
                    const hPct =
                      day.xp_earned > 0
                        ? Math.max(18, Math.round((day.xp_earned / maxDayXp) * 100))
                        : 10;
                    const barColor = day.meaningful_activity
                      ? day.xp_earned >= dailyGoal
                        ? "bg-greenjp-bright"
                        : "bg-bluejp"
                      : day.freeze_used
                      ? "bg-tealjp"
                      : "bg-grayblue";
                    return (
                      <div
                        key={day.date}
                        title={`${day.day_label}: ${day.xp_earned} XP`}
                        className="flex flex-col items-center gap-1.5"
                      >
                        <div className="flex h-12 w-full items-end justify-center">
                          <span
                            style={{ height: `${hPct}%` }}
                            className={`w-full max-w-[20px] rounded-md transition-all ${barColor}`}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-ink-muted">
                          {day.day_label.slice(0, 3)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* E. LEARNING JOURNEY — 12-DESTINATION PREVIEW */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-ink-heading">
                Learning Journey
              </h2>
              <p className="text-xs text-ink-secondary">
                {pathData?.completed_chapters ?? 0} of {pathData?.total_chapters ?? 12} destinations completed · {overallJourneyPct}% overall
              </p>
            </div>
            <Link
              to="/path"
              className="text-xs font-extrabold text-greenjp-deep hover:underline"
            >
              Open Adventure Map →
            </Link>
          </div>

          <div
            aria-label="12-destination Japanese learning progress"
            className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-12"
          >
            {destinations.map((ch) => {
              const dest = getWorldDestination(ch.chapter_number);
              const isDone = ch.status === "completed";
              const isCurrent = ch.status === "current";
              return (
                <Link
                  key={ch.chapter_number}
                  to="/path"
                  title={`${dest.name} (${ch.status})`}
                  className={`flex flex-col items-center justify-center rounded-2xl border px-2 py-2.5 text-center transition ${
                    isDone
                      ? "border-greenjp-border bg-greenjp-soft text-greenjp-deep hover:border-greenjp"
                      : isCurrent
                      ? "border-greenjp bg-botanical text-botanical-fg shadow-subtle ring-2 ring-greenjp-border/70"
                      : "border-warmgray bg-ivory text-ink-muted hover:border-bluejp-border hover:text-ink-secondary"
                  }`}
                >
                  <span className="flex h-6 w-6 items-center justify-center text-xs font-extrabold">
                    {isDone ? <CheckIcon size={14} /> : ch.chapter_number}
                  </span>
                  <span className="mt-0.5 line-clamp-1 text-[10px] font-bold">
                    {dest.name.split(" ")[0]}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* F. QUICK ACCESS (4 distinct colorful destinations) */}
        <section className="space-y-3">
          <h2 className="text-lg font-extrabold tracking-tight text-ink-heading">
            Quick Access
          </h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {QUICK_ACCESS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`group flex flex-col justify-between rounded-2xl border p-4 shadow-subtle transition hover:-translate-y-0.5 hover:shadow-layered ${item.cardCls}`}
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border ${item.iconCls}`}
                  >
                    <Icon size={17} />
                  </span>
                  <div className="mt-3">
                    <div className={`text-sm font-extrabold ${item.tagCls}`}>
                      {item.label}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-secondary">
                      {item.subtitle}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
