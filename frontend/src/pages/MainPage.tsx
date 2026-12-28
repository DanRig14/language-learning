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
import { AppShell } from "../components/ui/AppShell";
import { Button, ProgressBar } from "../components/ui/Primitives";
import {
  ArcadeIcon,
  CheckIcon,
  FlameIcon,
  MicIcon,
  PathIcon,
  PlayIcon,
  ReviewIcon,
  VolumeIcon,
} from "../components/ui/TulumiIcons";
import { useAuth } from "../context/AuthContext";
import { computeGrowthStage, getLevelTitle } from "../utils/tulumiGrowth";

function getTimeGreeting(): { en: string; jp: string } {
  const hour = new Date().getHours();
  if (hour < 12) return { en: "Good morning", jp: "おはようございます" };
  if (hour < 18) return { en: "Good afternoon", jp: "こんにちは" };
  return { en: "Good evening", jp: "こんばんは" };
}

const CORE_LINKS = [
  { to: "/path", label: "Learning Path", icon: PathIcon },
  { to: "/review", label: "Review Studio", icon: ReviewIcon },
  { to: "/arcade", label: "Practice Arcade", icon: ArcadeIcon },
  { to: "/listening", label: "Listening", icon: VolumeIcon },
  { to: "/speaking", label: "Speaking", icon: MicIcon },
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

      const allFailed = results.every((r) => r.status === "rejected");
      if (allFailed) {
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

  const currentDest = getWorldDestination(currentChapter?.chapter_number ?? 1);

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
  const todayXp = engagement?.today_xp ?? 0;
  const dailyGoal = engagement?.daily_xp_goal ?? 20;
  const goalDone = todayXp >= dailyGoal;
  const currentStreak = engagement?.current_streak ?? 0;

  const dueCount = srsOverview?.overall_due ?? 0;
  const mistakesCount = personalized?.snapshot.active_mistakes_count ?? 0;
  const reviewWaiting = dueCount + mistakesCount;

  const dailyConv = engagement?.daily_conversation ?? null;

  const growth = computeGrowthStage({
    totalXp: engagement?.total_xp ?? 0,
    lessonsCompleted: completedLessons,
  });

  const mascotMood: MascotMood = goalDone
    ? "celebrating"
    : todayXp > 0
    ? "happy"
    : "welcoming";

  const isBrandNew =
    Boolean(engagement) && (engagement?.total_xp ?? 0) === 0 && completedLessons === 0;

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6 sm:space-y-8">
        {/* ERROR STATE */}
        {loadError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-tulip-border bg-tulip/50 px-4 py-3 text-sm font-semibold text-ink-heading">
            <span>{loadError}</span>
            <Button size="sm" variant="outline" onClick={() => void loadDashboard()}>
              Retry
            </Button>
          </div>
        )}

        {/* A. WELCOME & DAILY PROGRESS (compact, single visual band) */}
        <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="hidden shrink-0 sm:block">
              <TulumiMascot mood={mascotMood} stage={growth.id} size={52} />
            </div>
            <div>
              <p className="font-jp text-xs font-semibold text-ink-muted">
                {greeting.jp}
              </p>
              <h1 className="text-2xl font-extrabold tracking-tight text-ink-heading">
                {greeting.en}, {user?.username ?? "Learner"}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-bold text-ink-secondary">
            <span>
              Lv {levelNum} · {levelTitle}
            </span>
            <span className="inline-flex items-center gap-1 text-ink-heading">
              <FlameIcon size={13} className="text-tulip-deep" />
              {currentStreak}d streak
            </span>
            <span className={goalDone ? "text-sage-deep" : "text-ink-heading"}>
              {todayXp} / {dailyGoal} XP today{goalDone ? " ✓" : ""}
            </span>
            {engagement?.can_recover_streak && (
              <Button
                variant="champagne"
                size="sm"
                disabled={recovering}
                onClick={() => void handleRecoverStreak()}
              >
                {recovering ? "Recovering…" : `Recover ${engagement.missed_streak_backup}d`}
              </Button>
            )}
          </div>
        </section>

        {/* B. CONTINUE LEARNING — THE MAIN FOCUS */}
        <section className="rounded-3xl border border-bluejp-soft bg-bluejp-pale/65 p-6 shadow-layered sm:p-7">
          {loading && !pathData ? (
            <div className="space-y-3 py-4">
              <div className="h-3 w-28 animate-pulse rounded bg-warmgray/70" />
              <div className="h-7 w-64 animate-pulse rounded bg-warmgray/70" />
              <div className="h-4 w-full max-w-md animate-pulse rounded bg-warmgray/60" />
              <div className="h-10 w-44 animate-pulse rounded-xl bg-warmgray/70" />
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                  {currentDest.name} · Ch {currentChapter?.chapter_number ?? 1}
                </span>
                <span className="text-xs font-bold text-ink-secondary">
                  {chapterDone} / {chapterTotal || "—"} lessons ({chapterPct}%)
                </span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-2xl font-extrabold tracking-tight text-ink-heading sm:text-[1.75rem]">
                  {nextLesson?.title ?? currentChapter?.title ?? "Hiragana Vowels"}
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-ink-secondary">
                  {nextLesson?.summary ??
                    currentChapter?.description ??
                    "Continue learning Japanese step by step."}
                </p>
              </div>

              <ProgressBar
                value={chapterDone}
                max={Math.max(1, chapterTotal)}
                tone="slate"
                height="h-2"
              />

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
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
                    <span>{isBrandNew ? "Start First Lesson" : "Continue Learning"}</span>
                  </Button>
                </Link>

                <Link
                  to="/path"
                  className="text-center text-xs font-bold text-ink-label hover:text-ink-heading hover:underline sm:text-right"
                >
                  Open full Learning Path →
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* C. TODAY'S LEARNING PLAN (max 3 calm, actionable items) */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
            <h2 className="text-base font-extrabold text-ink-heading">
              Today&apos;s Learning Plan
            </h2>
            {personalized?.recommended_reason && (
              <p className="text-xs text-ink-secondary">
                {personalized.recommended_reason}
              </p>
            )}
          </div>

          <div className="divide-y divide-warmgray/80 overflow-hidden rounded-3xl border border-warmgray bg-ivory shadow-subtle">
            {/* 1. Continue current lesson */}
            <Link
              to={
                nextLesson
                  ? `/path/lesson/${encodeURIComponent(nextLesson.slug)}`
                  : "/path"
              }
              className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-cream/80"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold ${
                    (engagement?.daily_challenges.find(
                      (c) => c.code === "daily_lesson_or_sentence"
                    )?.completed ?? false)
                      ? "border-sage-border bg-sage text-sage-deep"
                      : "border-bluejp-soft bg-bluejp-mist text-ink-heading"
                  }`}
                >
                  {(engagement?.daily_challenges.find(
                    (c) => c.code === "daily_lesson_or_sentence"
                  )?.completed ?? false) ? (
                    <CheckIcon size={13} />
                  ) : (
                    "1"
                  )}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-ink-heading">
                    {nextLesson ? nextLesson.title : "Continue your lesson"}
                  </div>
                  <div className="text-xs text-ink-secondary">
                    {currentDest.name} · ~{nextLesson?.estimated_minutes ?? 8} min
                  </div>
                </div>
              </div>
              <span className="shrink-0 text-xs font-extrabold text-slatejp">
                Start →
              </span>
            </Link>

            {/* 2. Complete due reviews */}
            <Link
              to={reviewWaiting > 0 ? "/review" : "/review?tab=smart"}
              className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-cream/80"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold ${
                    reviewWaiting === 0
                      ? "border-sage-border bg-sage text-sage-deep"
                      : "border-champagne-border bg-champagne-soft text-ink-heading"
                  }`}
                >
                  {reviewWaiting === 0 ? <CheckIcon size={13} /> : "2"}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-ink-heading">
                    {reviewWaiting > 0
                      ? `Complete ${reviewWaiting} due review${reviewWaiting === 1 ? "" : "s"}`
                      : "Quick Smart Review"}
                  </div>
                  <div className="text-xs text-ink-secondary">
                    {reviewWaiting > 0
                      ? `${dueCount} SRS due${mistakesCount > 0 ? ` · ${mistakesCount} mistake${mistakesCount === 1 ? "" : "s"}` : ""} · ~${Math.max(3, Math.min(12, Math.ceil(reviewWaiting / 2)))} min`
                      : "All caught up · Optional 5-min practice"}
                  </div>
                </div>
              </div>
              <span className="shrink-0 text-xs font-extrabold text-slatejp">
                {reviewWaiting > 0 ? "Review →" : "Practice →"}
              </span>
            </Link>

            {/* 3. Listening or real-world conversation */}
            {dailyConv ? (
              <button
                type="button"
                disabled={launchingConv}
                onClick={() => void handleOpenDailyConversation(dailyConv.slug)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-cream/80 disabled:opacity-60"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold ${
                      dailyConv.completed_before
                        ? "border-sage-border bg-sage text-sage-deep"
                        : "border-bluejp-soft bg-bluejp-mist text-ink-heading"
                    }`}
                  >
                    {dailyConv.completed_before ? <CheckIcon size={13} /> : "3"}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold text-ink-heading">
                      Conversation: {dailyConv.title}
                    </div>
                    <div className="text-xs text-ink-secondary">
                      {dailyConv.location_tag} · ~{dailyConv.estimated_minutes} min
                      {dailyConv.completed_before ? " · Completed" : ""}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-extrabold text-slatejp">
                  {launchingConv ? "Opening…" : "Speak →"}
                </span>
              </button>
            ) : (
              <Link
                to="/listening"
                className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-cream/80"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-bluejp-soft bg-bluejp-mist text-xs font-extrabold text-ink-heading">
                    3
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold text-ink-heading">
                      Listening Practice
                    </div>
                    <div className="text-xs text-ink-secondary">
                      Train your ear on natural Japanese · ~5 min
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-extrabold text-slatejp">
                  Listen →
                </span>
              </Link>
            )}
          </div>

          {convError && (
            <p className="text-xs font-semibold text-tulip-deep">{convError}</p>
          )}
        </section>

        {/* D. LEARNING JOURNEY (compact 12-destination progress strip) */}
        <section className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-subtle sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-ink-heading">
                Learning Journey
              </h2>
              <p className="text-xs text-ink-secondary">
                {pathData?.completed_chapters ?? 0} of {pathData?.total_chapters ?? 12} destinations completed · {overallJourneyPct}% overall
              </p>
            </div>
            <Link
              to="/path"
              className="text-xs font-extrabold text-slatejp hover:text-ink-heading hover:underline"
            >
              Open Map →
            </Link>
          </div>

          <div
            aria-label="12-destination Japanese learning progress"
            className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-12"
          >
            {(pathData?.chapters ?? Array.from({ length: 12 }, (_, i) => ({
              chapter_number: i + 1,
              title: getWorldDestination(i + 1).name,
              status: i === 0 ? "current" : "locked",
            }))).map((ch) => {
              const dest = getWorldDestination(ch.chapter_number);
              const isDone = ch.status === "completed";
              const isCurrent = ch.status === "current";
              return (
                <Link
                  key={ch.chapter_number}
                  to="/path"
                  title={`${dest.name} (${ch.status})`}
                  className={`flex h-10 flex-col items-center justify-center rounded-xl border text-xs font-extrabold transition ${
                    isDone
                      ? "border-sage-border bg-sage text-sage-deep hover:opacity-90"
                      : isCurrent
                      ? "border-slatejp bg-dusty text-ink-heading shadow-sm ring-1 ring-slatejp/30"
                      : "border-warmgray bg-cream text-ink-muted hover:text-ink-secondary"
                  }`}
                >
                  {isDone ? <CheckIcon size={13} /> : ch.chapter_number}
                </Link>
              );
            })}
          </div>

          {/* Minimal 5-link quick access footer */}
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-warmgray/75 pt-4 text-xs font-bold text-ink-secondary">
            {CORE_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="inline-flex items-center gap-1.5 transition hover:text-ink-heading"
                >
                  <Icon size={14} className="text-ink-muted" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
