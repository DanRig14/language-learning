import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchAssessmentsHistory,
  fetchDailyRoutine,
  fetchEngagementSummary,
  fetchGuidedPath,
  recoverStreak,
  type AssessmentHistoryResponse,
  type DailyRoutineResponse,
  type EngagementSummary,
  type GuidedPathResponse,
} from "../api/engagement";
import { fetchMistakes } from "../api/phases";
import { TulumiMascot, type MascotMood } from "../components/brand/TulumiBrand";
import { DailyRoutineCard } from "../components/dashboard/DailyRoutineCard";
import { getWorldDestination } from "../components/path/adventureWorldData";
import { IslandArtwork } from "../components/path/islandThemes";
import { AppShell } from "../components/ui/AppShell";
import { Badge, Button, ProgressBar, ProgressRing } from "../components/ui/Primitives";
import {
  ArcadeIcon,
  BookOpenIcon,
  CheckIcon,
  FlameIcon,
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

  const [engagement, setEngagement] = useState<EngagementSummary | null>(null);
  const [pathData, setPathData] = useState<GuidedPathResponse | null>(null);
  const [routine, setRoutine] = useState<DailyRoutineResponse | null>(null);
  const [weakAreaCount, setWeakAreaCount] = useState<number>(0);
  const [assessHistory, setAssessHistory] = useState<AssessmentHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);

  async function refreshEngagement() {
    try {
      const updated = await fetchEngagementSummary();
      setEngagement(updated);
    } catch {
      /* keep current values on transient refresh error */
    }
  }

  async function loadDashboard() {
    setLoading(true);
    setLoadError(null);
    try {
      const results = await Promise.allSettled([
        fetchEngagementSummary(),
        fetchGuidedPath(),
        fetchDailyRoutine(),
        fetchMistakes({ status: "needs_review" }),
        fetchAssessmentsHistory(),
      ]);
      if (results[0].status === "fulfilled") setEngagement(results[0].value);
      if (results[1].status === "fulfilled") setPathData(results[1].value);
      if (results[2].status === "fulfilled") setRoutine(results[2].value);
      if (results[3].status === "fulfilled") {
        setWeakAreaCount(results[3].value.summary.needs_review);
      }
      if (results[4].status === "fulfilled") {
        setAssessHistory(results[4].value);
      }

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
      const nextRoutine = await fetchDailyRoutine();
      setRoutine(nextRoutine);
    } finally {
      setRecovering(false);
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
      <div className="mx-auto max-w-5xl space-y-4 sm:space-y-7">
        {loadError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-coraljp-border bg-coraljp-soft px-3.5 py-2.5 text-xs font-semibold text-coraljp-text sm:px-4 sm:py-3 sm:text-sm">
            <span>{loadError}</span>
            <Button size="sm" variant="outline" onClick={() => void loadDashboard()}>
              Retry
            </Button>
          </div>
        )}

        {/* A. COMPACT HEADER — Greeting, Streak, XP & Profile (fits comfortably on 1–2 tight lines on iPhone) */}
        <header className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="hidden shrink-0 sm:block">
              <TulumiMascot mood={mascotMood} stage={growth.id} size={46} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h1 className="text-fluid-hero truncate font-extrabold tracking-tight text-ink-heading">
                  {greeting.en}, {user?.username ?? "Learner"}
                </h1>
                <span className="hidden font-jp text-xs font-semibold text-ink-muted sm:inline">
                  {greeting.jp}
                </span>
              </div>
              <p className="hidden text-sm text-ink-secondary sm:mt-0.5 sm:block">
                {greeting.line}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-coraljp-border bg-coraljp-soft px-2.5 py-1 text-[11px] font-extrabold text-coraljp-text sm:px-3 sm:py-1.5 sm:text-xs">
              <FlameIcon size={12} />
              <span>{currentStreak}d</span>
              <span className="hidden sm:inline">streak</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-yellowjp-border bg-yellowjp-soft px-2.5 py-1 text-[11px] font-extrabold text-yellowjp-text sm:px-3 sm:py-1.5 sm:text-xs">
              <StarIcon size={12} />
              <span>
                {todayXp}/{dailyGoal} XP
              </span>
            </span>
            <span className="hidden items-center gap-1 rounded-full border border-bluejp-border bg-bluejp-pale px-3 py-1.5 text-xs font-extrabold text-bluejp-deep sm:inline-flex">
              Lv {levelNum} · {totalXp} XP
            </span>
            {engagement?.can_recover_streak && (
              <Button
                variant="champagne"
                size="sm"
                disabled={recovering}
                onClick={() => void handleRecoverStreak()}
              >
                {recovering
                  ? "…"
                  : `Recover ${engagement.missed_streak_backup}d`}
              </Button>
            )}
            <Link
              to="/achievements"
              title="Profile & Settings"
              aria-label="Open profile and settings"
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-pinkjp-border bg-pinkjp-soft text-xs font-extrabold uppercase text-pinkjp-text transition hover:border-pinkjp lg:flex"
            >
              {(user?.username ?? "L").slice(0, 1)}
            </Link>
          </div>
        </header>

        {/* B. CONTINUE LEARNING — PRIMARY FOCAL CARD (immediately above the fold on iPhone) */}
        <section className="overflow-hidden rounded-2xl border border-greenjp-border bg-gradient-to-br from-ivory via-ivory to-greenjp-soft p-4 shadow-layered sm:rounded-3xl sm:p-7">
          {loading && !pathData ? (
            <div className="space-y-2.5 py-2">
              <div className="h-4 w-28 animate-pulse rounded bg-grayblue" />
              <div className="h-7 w-56 animate-pulse rounded bg-grayblue" />
              <div className="h-2.5 w-full animate-pulse rounded bg-grayblue" />
              <div className="h-11 w-full animate-pulse rounded-2xl bg-grayblue sm:w-48" />
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-12 md:items-center md:gap-6">
              <div className="space-y-3 md:col-span-8 md:space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="green">
                      <PathIcon size={11} />
                      <span>{currentDest.name}</span>
                    </Badge>
                    <span className="text-[11px] font-bold text-ink-secondary sm:text-xs">
                      Ch {currentChapterNum} · {chapterDone}/{chapterTotal || "—"} done
                    </span>
                  </div>
                  {nextLesson?.estimated_minutes && (
                    <span className="text-[11px] font-bold text-ink-muted">
                      ~{nextLesson.estimated_minutes} min
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="text-fluid-title font-extrabold tracking-tight text-ink-heading">
                    {nextLesson?.title ?? currentChapter?.title ?? "Hiragana Vowels"}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-secondary sm:line-clamp-none sm:text-sm">
                    {nextLesson?.summary ??
                      currentChapter?.description ??
                      "Continue right where you left off."}
                  </p>
                </div>

                <div className="max-w-md space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold text-ink-secondary sm:text-xs">
                    <span>Chapter progress</span>
                    <span className="text-greenjp-deep">{chapterPct}%</span>
                  </div>
                  <ProgressBar
                    value={chapterDone}
                    max={Math.max(1, chapterTotal)}
                    tone="green"
                    height="h-2"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-0.5 sm:gap-3 sm:pt-1">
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
                    className="hidden text-xs font-extrabold text-bluejp-deep hover:underline sm:inline"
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

        {/* B2. INLINE REVIEW / WEAK AREAS REMINDER (prominently visible above the fold when active) */}
        {weakAreaCount > 0 && (
          <Link
            to="/review"
            className="flex items-center justify-between gap-3 rounded-2xl border border-coraljp-border bg-coraljp-soft/80 px-4 py-2.5 transition hover:border-coraljp sm:px-5 sm:py-3.5"
          >
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-coraljp-text sm:text-sm">
                {weakAreaCount} item{weakAreaCount === 1 ? "" : "s"} ready to reinforce
              </div>
              <div className="hidden text-xs text-ink-secondary sm:block">
                Collected automatically from missed lessons, reading, listening, and reviews.
              </div>
            </div>
            <span className="shrink-0 rounded-xl bg-ivory/90 px-2.5 py-1 text-[11px] font-extrabold text-coraljp-text sm:bg-transparent sm:p-0 sm:text-xs">
              Review →
            </span>
          </Link>
        )}

        {/* B3. QUICK ACCESS (2x2 compact grid directly reachable on mobile above the fold) */}
        <section className="space-y-2 sm:hidden" aria-label="Quick study access">
          <div className="grid grid-cols-2 gap-2">
            {QUICK_ACCESS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex min-h-[56px] items-center gap-2.5 rounded-2xl border px-3 py-2.5 shadow-subtle transition active:scale-[0.98] ${item.cardCls}`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${item.iconCls}`}
                  >
                    <Icon size={17} />
                  </span>
                  <div className="min-w-0">
                    <div className={`truncate text-xs font-extrabold ${item.tagCls}`}>
                      {item.label}
                    </div>
                    <div className="truncate text-[10px] font-medium text-ink-secondary">
                      {item.subtitle}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* C & D. DAILY ROUTINE CHECKLIST + PROGRESS SUMMARY */}
        <div className="grid gap-5 sm:gap-8 lg:grid-cols-12">
          {/* C. Adaptive Daily Routine & Interactive Checklist */}
          <div className="lg:col-span-7">
            <DailyRoutineCard
              routine={routine}
              loading={loading}
              onRoutineChange={setRoutine}
              onActivityCompleted={() => void refreshEngagement()}
            />
          </div>

          {/* D. Progress Summary (clean ring + level XP bar + real 7-day chart) */}
          <section className="space-y-3 lg:col-span-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-lg font-extrabold tracking-tight text-ink-heading">
                Your Progress
              </h2>
              <div className="flex items-center gap-3">
                <Link
                  to="/knowledge"
                  className="text-xs font-extrabold text-sage-deep hover:underline"
                >
                  Knowledge →
                </Link>
                <Link
                  to="/achievements"
                  className="text-xs font-extrabold text-bluejp-deep hover:underline"
                >
                  Full Stats →
                </Link>
              </div>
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

        {/* F. LEARNING JOURNEY — 12-DESTINATION PREVIEW */}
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
            <div className="flex flex-wrap items-center gap-3">
              {assessHistory && assessHistory.total_attempts > 0 && (
                <span className="rounded-full border border-greenjp-border bg-greenjp-soft px-2.5 py-0.5 text-[11px] font-extrabold text-greenjp-deep">
                  Latest exam: {assessHistory.latest_score}% · {assessHistory.unique_passed} passed
                </span>
              )}
              <Link
                to="/path"
                className="text-xs font-extrabold text-greenjp-deep hover:underline"
              >
                Open Adventure Map →
              </Link>
            </div>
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

        {/* F. QUICK ACCESS (desktop/tablet — mobile shows compact 2x2 above the fold) */}
        <section className="hidden space-y-3 sm:block">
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
