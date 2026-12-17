import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchEngagementSummary,
  fetchGuidedPath,
  fetchPersonalStats,
  recoverStreak,
  type EngagementSummary,
  type GuidedPathResponse,
  type PersonalStatsResponse,
} from "../api/engagement";
import { getJlptOverview, type JlptOverviewResponse } from "../api/jlpt";
import {
  fetchPersonalizedLearning,
  fetchSrsOverview,
  type AdvancedSrsOverview,
  type PersonalizedLearningResponse,
} from "../api/phases";
import { fetchVocabItems, type VocabItemWithProgress } from "../api/vocabKanji";
import { TulumiMascot, type MascotMood } from "../components/brand/TulumiBrand";
import { DestinationLandmark } from "../components/path/DestinationLandmarks";
import { getWorldDestination } from "../components/path/adventureWorldData";
import { AppShell } from "../components/ui/AppShell";
import { playTulumiJapanese } from "../utils/tulumiAudio";
import {
  Badge,
  Button,
  ProgressBar,
  ProgressRing,
} from "../components/ui/Primitives";
import {
  ArcadeIcon,
  BookOpenIcon,
  CardsIcon,
  CheckIcon,
  FlameIcon,
  GrammarIcon,
  ImmersionIcon,
  JlptIcon,
  KanaIcon,
  KanjiIcon,
  MicIcon,
  PathIcon,
  PenIcon,
  PlayIcon,
  ReviewIcon,
  SentenceIcon,
  ShieldSnowIcon,
  SproutIcon,
  StarIcon,
  TrophyIcon,
  VolumeIcon,
} from "../components/ui/TulumiIcons";
import { useAuth } from "../context/AuthContext";
import { computeGrowthStage } from "../utils/tulumiGrowth";

function getTimeGreeting(): { en: string; jp: string } {
  const hour = new Date().getHours();
  if (hour < 12) return { en: "Good morning", jp: "おはようございます" };
  if (hour < 18) return { en: "Good afternoon", jp: "こんにちは" };
  return { en: "Good evening", jp: "こんばんは" };
}

const QUICK_TOOLS = [
  { to: "/kana/hiragana", label: "Hiragana", jp: "ひらがな", icon: KanaIcon },
  { to: "/kana/katakana", label: "Katakana", jp: "カタカナ", icon: KanaIcon },
  { to: "/vocab", label: "Vocabulary", jp: "語彙", icon: CardsIcon },
  { to: "/kanji", label: "Kanji", jp: "漢字", icon: KanjiIcon },
  { to: "/grammar", label: "Grammar", jp: "文法", icon: GrammarIcon },
  { to: "/sentences", label: "Sentences", jp: "例文", icon: SentenceIcon },
  { to: "/reading", label: "Reading", jp: "読解", icon: BookOpenIcon },
  { to: "/listening", label: "Listening", jp: "聴解", icon: VolumeIcon },
  { to: "/speaking", label: "Speaking", jp: "会話", icon: MicIcon },
  { to: "/writing", label: "Writing", jp: "書く", icon: PenIcon },
  { to: "/arcade", label: "Practice Arcade", jp: "練習ゲーム", icon: ArcadeIcon },
  { to: "/jlpt", label: "JLPT Prep", jp: "能力試験", icon: JlptIcon },
  { to: "/immersion", label: "Immersion World", jp: "実生活", icon: ImmersionIcon },
  { to: "/dictionary", label: "Dictionary", jp: "辞書", icon: BookOpenIcon },
];

export function MainPage() {
  const { user } = useAuth();
  const [engagement, setEngagement] = useState<EngagementSummary | null>(null);
  const [stats, setStats] = useState<PersonalStatsResponse | null>(null);
  const [pathData, setPathData] = useState<GuidedPathResponse | null>(null);
  const [personalized, setPersonalized] = useState<PersonalizedLearningResponse | null>(null);
  const [srsOverview, setSrsOverview] = useState<AdvancedSrsOverview | null>(null);
  const [jlptOverview, setJlptOverview] = useState<JlptOverviewResponse | null>(null);
  const [dailyWord, setDailyWord] = useState<VocabItemWithProgress | null>(null);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    fetchEngagementSummary().then(setEngagement).catch(() => {});
    fetchPersonalStats().then(setStats).catch(() => {});
    fetchGuidedPath().then(setPathData).catch(() => {});
    fetchPersonalizedLearning().then(setPersonalized).catch(() => {});
    fetchSrsOverview().then(setSrsOverview).catch(() => {});
    getJlptOverview().then(setJlptOverview).catch(() => {});
    fetchVocabItems("n5", 0, 60)
      .then((items) => {
        if (items.length > 0) {
          const daySeed = Math.floor(Date.now() / 86_400_000);
          setDailyWord(items[daySeed % items.length]);
        }
      })
      .catch(() => {});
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

  const greeting = useMemo(() => getTimeGreeting(), []);

  const currentChapter =
    pathData?.chapters.find((c) => c.chapter_number === pathData.current_chapter_number) ??
    pathData?.chapters.find((c) => c.status === "current") ??
    pathData?.chapters[0] ??
    null;

  const currentDest = getWorldDestination(currentChapter?.chapter_number ?? 1);

  const nextLesson =
    currentChapter?.lessons.find((l) => l.status === "current") ??
    currentChapter?.lessons[0] ??
    null;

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

  const chapterPct =
    currentChapter && currentChapter.total_lessons > 0
      ? Math.round((currentChapter.completed_lessons / currentChapter.total_lessons) * 100)
      : 0;

  const growth = computeGrowthStage({
    totalXp: engagement?.total_xp ?? stats?.total_xp ?? 0,
    lessonsCompleted: stats?.path_lessons_completed ?? completedLessons,
    vocabLearned: stats?.vocab_learned ?? 0,
    kanjiLearned: stats?.kanji_learned ?? 0,
    kanaLearned: stats?.kana_learned ?? 0,
  });

  const mascotMood: MascotMood =
    engagement && engagement.today_xp >= engagement.daily_xp_goal
      ? "celebrating"
      : (engagement?.today_xp ?? 0) > 0
      ? "happy"
      : "welcoming";

  const vocabDue = srsOverview?.domains.find((d) => d.domain === "vocab")?.due_count ?? 0;
  const kanjiDue = srsOverview?.domains.find((d) => d.domain === "kanji")?.due_count ?? 0;
  const grammarDue = srsOverview?.domains.find((d) => d.domain === "grammar")?.due_count ?? 0;
  const mistakesDue = personalized?.snapshot.active_mistakes_count ?? 0;
  const totalWaitingReview = (srsOverview?.overall_due ?? 0) + mistakesDue;

  const maxWeeklyXp = useMemo(() => {
    if (!engagement?.weekly_calendar.length) return 30;
    return Math.max(
      engagement.daily_xp_goal,
      ...engagement.weekly_calendar.map((d) => d.xp_earned)
    );
  }, [engagement]);

  const activeDaysThisWeek = useMemo(
    () => engagement?.weekly_calendar.filter((d) => d.meaningful_activity).length ?? 0,
    [engagement]
  );

  const unlockedBadges = useMemo(
    () => stats?.achievements.filter((a) => a.unlocked).slice(0, 4) ?? [],
    [stats]
  );

  const isBrandNew =
    Boolean(engagement) &&
    (engagement?.total_xp ?? 0) === 0 &&
    completedLessons === 0;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* 1. PERSONALIZED WELCOME & STREAK HEADER */}
        <section className="rounded-3xl border border-bluejp-soft bg-ivory p-5 shadow-layered sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-4">
              <div className="hidden shrink-0 sm:block">
                <TulumiMascot mood={mascotMood} stage={growth.id} size={64} />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-ink-muted">
                  <span className="font-jp">{greeting.jp}</span>
                  <span>·</span>
                  <span>
                    {growth.label} ({growth.jpLabel})
                  </span>
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight text-ink-heading sm:text-3xl">
                  {greeting.en}, {user?.username ?? "Learner"}
                </h1>
                <p className="text-xs text-ink-secondary sm:text-sm">
                  {isBrandNew
                    ? "Your Japanese garden begins today — start your first guided lesson and grow one word at a time."
                    : engagement && engagement.today_xp >= engagement.daily_xp_goal
                    ? "Daily goal reached! Keep exploring at your own pace or reinforce your reviews."
                    : "Steady daily steps build lasting fluency. Here is where you left off."}
                </p>
              </div>
            </div>

            {/* Compact Status Pills: Streak, Target JLPT, Level */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="tulip">
                <FlameIcon size={12} />
                <span>{engagement?.current_streak ?? 0}-day streak</span>
              </Badge>
              <Link to="/jlpt" className="transition hover:opacity-85">
                <Badge tone="pale">
                  <JlptIcon size={12} />
                  <span>Target: {jlptOverview?.target_code ?? "N5"}</span>
                </Badge>
              </Link>
              <Badge tone="champagne">
                <StarIcon size={12} />
                <span>
                  Lv {engagement?.level ?? 1} · {(engagement?.total_xp ?? 0).toLocaleString()} XP
                </span>
              </Badge>
              <span
                title="Protects your streak if you miss a day"
                className="inline-flex items-center gap-1 rounded-full border border-warmgray bg-cream px-2.5 py-0.5 text-[11px] font-bold text-ink-secondary"
              >
                <ShieldSnowIcon size={12} />
                <span>{engagement?.streak_freezes ?? 0}</span>
              </span>
              {engagement?.can_recover_streak && (
                <Button
                  variant="champagne"
                  size="sm"
                  disabled={recovering}
                  onClick={handleRecoverStreak}
                >
                  {recovering ? "Recovering…" : `Recover ${engagement.missed_streak_backup}d`}
                </Button>
              )}
            </div>
          </div>
        </section>

        {/* 2. CONTINUE LEARNING (PRIMARY FOCUS) + 3. DAILY GOALS */}
        <section className="grid gap-5 lg:grid-cols-12">
          {/* Primary Focus: Continue Learning */}
          <div className="flex flex-col justify-between rounded-3xl border border-bluejp-soft bg-bluejp-pale/70 p-6 shadow-layered lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full border border-slatejp/40 bg-ivory px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-heading">
                  Continue Learning
                </span>
                {currentChapter && (
                  <span className="text-xs font-extrabold text-ink-secondary">
                    Chapter {currentChapter.chapter_number} · {currentDest.name} ({currentDest.jpRegion})
                  </span>
                )}
              </div>

              <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1.5">
                  <h2 className="text-xl font-extrabold text-ink-heading sm:text-2xl">
                    {nextLesson ? nextLesson.title : currentChapter?.title ?? "Begin Kana Gardens"}
                  </h2>
                  <p className="max-w-lg text-xs leading-relaxed text-ink-secondary sm:text-sm">
                    {nextLesson?.summary ??
                      currentChapter?.description ??
                      "Master Hiragana sounds step by step in your first destination."}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-bold text-ink-label">
                    {currentChapter?.jlpt_band && (
                      <span className="rounded-lg border border-bluejp-soft bg-ivory px-2 py-0.5">
                        {currentChapter.jlpt_band}
                      </span>
                    )}
                    {nextLesson?.estimated_minutes && (
                      <span className="rounded-lg border border-bluejp-soft bg-ivory px-2 py-0.5">
                        ~{nextLesson.estimated_minutes} min
                      </span>
                    )}
                    {nextLesson && (
                      <span className="rounded-lg border border-champagne-border bg-champagne-soft px-2 py-0.5 text-champagne-deep">
                        +{nextLesson.xp_reward} XP
                      </span>
                    )}
                  </div>
                </div>

                <div className="hidden shrink-0 sm:block">
                  <DestinationLandmark
                    biome={currentDest.biome}
                    status={currentChapter?.status ?? "current"}
                    size={122}
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-3 border-t border-bluejp-soft/80 pt-4">
              {currentChapter && (
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] font-extrabold text-ink-secondary">
                    <span>
                      {currentDest.name} Progress: {currentChapter.completed_lessons}/
                      {currentChapter.total_lessons} lessons
                    </span>
                    <span>{chapterPct}%</span>
                  </div>
                  <ProgressBar
                    value={currentChapter.completed_lessons}
                    max={Math.max(1, currentChapter.total_lessons)}
                    tone="slate"
                    height="h-2"
                  />
                </div>
              )}

              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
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
                    <span>{isBrandNew ? "Start Lesson 1" : "Continue Lesson"}</span>
                  </Button>
                </Link>
                <Link to="/path" className="w-full sm:w-auto">
                  <Button variant="outline" size="lg" className="w-full sm:w-auto">
                    <PathIcon size={15} />
                    <span>Open Adventure Map</span>
                  </Button>
                </Link>
              </div>
            </div>
          </div>

          {/* Daily Learning Goals */}
          <div className="flex flex-col justify-between rounded-3xl border border-warmgray bg-ivory p-6 shadow-layered lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-ink-heading">Daily Learning Goals</h2>
                <Link
                  to="/achievements"
                  className="text-[11px] font-bold text-ink-secondary hover:text-ink-heading hover:underline"
                >
                  Edit Goal →
                </Link>
              </div>

              <div className="mt-4 flex items-center gap-4 rounded-2xl border border-warmgray bg-cream p-3.5">
                <ProgressRing
                  value={engagement?.today_xp ?? 0}
                  max={engagement?.daily_xp_goal ?? 10}
                  size={66}
                  stroke={6}
                  label={`${engagement?.today_xp ?? 0}`}
                  sublabel={`/${engagement?.daily_xp_goal ?? 10}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-ink-heading">
                    {engagement && engagement.today_xp >= engagement.daily_xp_goal
                      ? "Daily XP Goal Complete!"
                      : `${Math.max(
                          0,
                          (engagement?.daily_xp_goal ?? 10) - (engagement?.today_xp ?? 0)
                        )} XP to reach today's goal`}
                  </div>
                  <p className="mt-0.5 text-[11px] text-ink-secondary">
                    Earn XP through lessons, SRS reviews, reading, listening, or immersion.
                  </p>
                </div>
              </div>

              {/* Real Persisted Daily Challenges / Goals */}
              <div className="mt-4 space-y-2.5">
                {(engagement?.daily_challenges ?? []).slice(0, 3).map((ch) => {
                  const pct =
                    ch.target > 0
                      ? Math.min(100, Math.round((ch.progress / ch.target) * 100))
                      : 0;
                  return (
                    <div
                      key={ch.code}
                      className={`rounded-2xl border px-3.5 py-2.5 ${
                        ch.completed
                          ? "border-sage-border bg-sage/45"
                          : "border-warmgray bg-cream/70"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-extrabold text-ink-heading">
                          {ch.completed ? "✓ " : ""}
                          {ch.title}
                        </span>
                        <span className="shrink-0 text-[11px] font-bold text-ink-secondary">
                          {ch.progress}/{ch.target} · +{ch.xp_reward} XP
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-warmgray/80">
                        <div
                          className={`h-full rounded-full transition-all ${
                            ch.completed ? "bg-sage-deep" : "bg-slatejp"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 4. DAILY REVIEW + 5. LEARNING JOURNEY OVERVIEW */}
        <section className="grid gap-5 lg:grid-cols-2">
          {/* Daily Review */}
          <div className="flex flex-col justify-between rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-ink-heading">Daily Review Queue</h2>
                  <p className="text-xs text-ink-secondary">
                    Spaced repetition keeps vocabulary, kanji, and grammar fresh.
                  </p>
                </div>
                <span
                  className={`rounded-xl border px-3 py-1 text-xs font-extrabold ${
                    totalWaitingReview > 0
                      ? "border-champagne-border bg-champagne-soft text-champagne-deep"
                      : "border-sage-border bg-sage text-sage-deep"
                  }`}
                >
                  {totalWaitingReview > 0 ? `${totalWaitingReview} waiting` : "All caught up"}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-2xl border border-warmgray bg-cream p-3 text-center">
                  <div className="text-[10px] font-extrabold uppercase text-ink-muted">Vocab</div>
                  <div className="mt-1 text-lg font-extrabold text-ink-heading">{vocabDue}</div>
                </div>
                <div className="rounded-2xl border border-warmgray bg-cream p-3 text-center">
                  <div className="text-[10px] font-extrabold uppercase text-ink-muted">Kanji</div>
                  <div className="mt-1 text-lg font-extrabold text-ink-heading">{kanjiDue}</div>
                </div>
                <div className="rounded-2xl border border-warmgray bg-cream p-3 text-center">
                  <div className="text-[10px] font-extrabold uppercase text-ink-muted">Grammar</div>
                  <div className="mt-1 text-lg font-extrabold text-ink-heading">{grammarDue}</div>
                </div>
                <div className="rounded-2xl border border-warmgray bg-cream p-3 text-center">
                  <div className="text-[10px] font-extrabold uppercase text-ink-muted">Mistakes</div>
                  <div className="mt-1 text-lg font-extrabold text-ink-heading">{mistakesDue}</div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-warmgray pt-3.5">
              <span className="text-xs font-bold text-ink-secondary">
                {srsOverview?.overall_retention_7d !== null &&
                srsOverview?.overall_retention_7d !== undefined
                  ? `7-day retention: ${srsOverview.overall_retention_7d}%`
                  : `${stats?.total_reviews ?? 0} lifetime reviews logged`}
              </span>
              <Link to="/review">
                <Button variant="secondary" size="sm">
                  <ReviewIcon size={14} />
                  <span>Open Review Studio →</span>
                </Button>
              </Link>
            </div>
          </div>

          {/* Learning Journey Overview (Compact Shortcut to Adventure Map) */}
          <div className="flex flex-col justify-between rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-ink-heading">Learning Journey</h2>
                  <p className="text-xs text-ink-secondary">
                    From Kana Gardens to Mastery Summit across 12 destinations.
                  </p>
                </div>
                <span className="rounded-xl border border-bluejp-soft bg-bluejp-mist px-2.5 py-1 text-xs font-extrabold text-ink-heading">
                  {overallJourneyPct}% overall
                </span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl border border-warmgray bg-cream p-3">
                  <div className="text-[10px] font-extrabold uppercase text-ink-muted">
                    Current Stop
                  </div>
                  <div className="mt-1 truncate text-xs font-extrabold text-ink-heading">
                    Ch {currentChapter?.chapter_number ?? 1} · {currentDest.name}
                  </div>
                </div>
                <div className="rounded-2xl border border-warmgray bg-cream p-3">
                  <div className="text-[10px] font-extrabold uppercase text-ink-muted">
                    Islands Cleared
                  </div>
                  <div className="mt-1 text-base font-extrabold text-ink-heading">
                    {pathData?.completed_chapters ?? 0} / {pathData?.total_chapters ?? 12}
                  </div>
                </div>
                <div className="rounded-2xl border border-warmgray bg-cream p-3">
                  <div className="text-[10px] font-extrabold uppercase text-ink-muted">
                    Lessons Done
                  </div>
                  <div className="mt-1 text-base font-extrabold text-ink-heading">
                    {completedLessons} / {totalLessons || 134}
                  </div>
                </div>
              </div>

              <div className="mt-3.5">
                <ProgressBar
                  value={completedLessons}
                  max={Math.max(1, totalLessons || 134)}
                  tone="sage"
                  height="h-2.5"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-warmgray pt-3.5">
              <span className="text-xs font-bold text-ink-secondary">
                {stats?.vocab_learned ?? 0} words · {stats?.kanji_learned ?? 0} kanji ·{" "}
                {stats?.kana_learned ?? 0} kana learned
              </span>
              <Link to="/path">
                <Button variant="outline" size="sm">
                  <PathIcon size={14} />
                  <span>Explore Adventure World →</span>
                </Button>
              </Link>
            </div>
          </div>
        </section>

        {/* 5B. PERSONALIZED TODAY'S STUDY PLAN + 5-TIER MASTERY & WEAK TOPICS */}
        {personalized &&
          ((personalized.daily_plan?.length ?? 0) > 0 ||
            (personalized.mastery_breakdown?.total_tracked ?? 0) > 0 ||
            (personalized.weakest_topics?.length ?? 0) > 0) && (
            <section className="grid gap-5 lg:grid-cols-12">
              {/* Today's Personalized Plan */}
              {personalized.daily_plan && personalized.daily_plan.length > 0 && (
                <div className="rounded-3xl border border-bluejp-soft bg-ivory p-5 shadow-layered lg:col-span-7">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-extrabold text-ink-heading">
                        Today&apos;s Personalized Study Plan
                      </h2>
                      <p className="text-xs text-ink-secondary">
                        Adapted to your due reviews, mistakes, and current chapter.
                      </p>
                    </div>
                    <span className="rounded-lg border border-bluejp-soft bg-bluejp-mist px-2.5 py-1 text-[10px] font-extrabold text-ink-heading">
                      Est. N{personalized.snapshot.estimated_jlpt_level}
                    </span>
                  </div>
                  <ol className="mt-3.5 space-y-2">
                    {personalized.daily_plan.map((step) => (
                      <li key={step.step_number}>
                        <Link
                          to={step.target_route}
                          className="group flex items-center justify-between gap-3 rounded-2xl border border-warmgray bg-cream px-3.5 py-2.5 transition hover:border-slatejp hover:bg-bluejp-mist/70"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-dusty-border bg-bluejp-pale text-xs font-extrabold text-ink-heading">
                              {step.step_number}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-extrabold text-ink-heading">
                                {step.title}
                              </div>
                              <div className="truncate text-[11px] text-ink-secondary">
                                {step.subtitle}
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <span className="block text-[10px] font-extrabold text-ink-muted">
                              ~{step.estimated_minutes}m
                            </span>
                            <span className="text-[11px] font-extrabold text-slatejp group-hover:text-ink-heading">
                              Go →
                            </span>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* 5-Tier Mastery Distribution + Weakest Topics */}
              <div className="space-y-4 lg:col-span-5">
                {personalized.mastery_breakdown && (
                  <div className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-extrabold text-ink-heading">
                        5-Tier Item Mastery
                      </h2>
                      <span className="text-[11px] font-bold text-ink-muted">
                        {personalized.mastery_breakdown.total_tracked} tracked
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-5 gap-1.5 text-center">
                      {(
                        [
                          ["New", personalized.mastery_breakdown.new, "bg-cream border-warmgray"],
                          ["Learning", personalized.mastery_breakdown.learning, "bg-tulip/45 border-tulip-border"],
                          ["Familiar", personalized.mastery_breakdown.familiar, "bg-bluejp-mist border-bluejp-soft"],
                          ["Strong", personalized.mastery_breakdown.strong, "bg-champagne-soft border-champagne-border"],
                          ["Mastered", personalized.mastery_breakdown.mastered, "bg-sage border-sage-border"],
                        ] as const
                      ).map(([label, count, tone]) => (
                        <div key={label} className={`rounded-xl border px-1 py-2 ${tone}`}>
                          <div className="text-sm font-extrabold text-ink-heading">{count}</div>
                          <div className="mt-0.5 text-[9px] font-extrabold uppercase text-ink-secondary">
                            {label}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {personalized.weakest_topics && personalized.weakest_topics.length > 0 && (
                  <div className="rounded-3xl border border-tulip-border bg-ivory p-5 shadow-layered">
                    <h2 className="text-sm font-extrabold text-ink-heading">
                      Weakest Topics to Reinforce
                    </h2>
                    <div className="mt-2.5 space-y-2">
                      {personalized.weakest_topics.slice(0, 3).map((w, idx) => (
                        <Link
                          key={idx}
                          to={w.action_route}
                          className="flex items-center justify-between gap-2 rounded-xl border border-warmgray bg-cream px-3 py-2 text-xs hover:border-slatejp"
                        >
                          <span className="font-extrabold text-ink-heading">
                            {w.topic}{" "}
                            <span className="font-bold text-ink-muted">({w.miss_count} misses)</span>
                          </span>
                          <span className="font-extrabold text-slatejp">{w.action_label} →</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

        {/* 6. WEEKLY ACTIVITY + 7. FEATURED DAILY CHALLENGE & ACHIEVEMENTS */}
        <section className="grid gap-5 lg:grid-cols-12">
          {/* Weekly Activity Chart */}
          <div className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-ink-heading">Weekly Study Activity</h2>
                <p className="text-xs text-ink-secondary">
                  {activeDaysThisWeek}/7 active days this week · Longest streak:{" "}
                  {engagement?.longest_streak ?? 0} days
                </p>
              </div>
              <Link
                to="/achievements"
                className="text-xs font-bold text-slatejp hover:text-ink-heading hover:underline"
              >
                Full Statistics →
              </Link>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-2 rounded-2xl border border-warmgray bg-cream p-3.5">
              {(engagement?.weekly_calendar ?? []).map((day) => {
                const barH =
                  maxWeeklyXp > 0
                    ? Math.max(day.xp_earned > 0 ? 14 : 4, Math.round((day.xp_earned / maxWeeklyXp) * 100))
                    : 4;
                return (
                  <div key={day.date} className="flex flex-col items-center">
                    <div className="flex h-24 w-full items-end justify-center rounded-xl bg-ivory/75 p-1.5">
                      <div
                        className={`w-full max-w-[26px] rounded-lg transition-all duration-300 ${
                          day.meaningful_activity
                            ? "bg-slatejp"
                            : day.freeze_used
                            ? "bg-dusty"
                            : "bg-warmgray"
                        }`}
                        style={{ height: `${barH}%` }}
                        title={`${day.day_label}: ${day.xp_earned} XP`}
                      />
                    </div>
                    <span className="mt-2 text-[11px] font-extrabold text-ink-heading">
                      {day.day_label}
                    </span>
                    <span className="text-[10px] font-bold text-ink-muted">
                      {day.xp_earned > 0 ? `${day.xp_earned}xp` : day.freeze_used ? "freeze" : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Stack: Daily Word + Daily Challenge + Compact Achievements */}
          <div className="space-y-5 lg:col-span-5">
            {/* Daily Japanese Word (Real JMdict Vocab + Native Audio) */}
            {dailyWord && (
              <div className="rounded-3xl border border-bluejp-soft bg-bluejp-mist/75 p-5 shadow-layered">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                    Daily Japanese Word · N{dailyWord.jlpt_level}
                  </span>
                  <button
                    type="button"
                    aria-label={`Play pronunciation for ${dailyWord.word}`}
                    onClick={() =>
                      void playTulumiJapanese({
                        text: dailyWord.word,
                        reading: dailyWord.reading,
                        audioType: "word",
                      })
                    }
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-bluejp-soft bg-ivory text-ink-heading transition hover:bg-bluejp-pale"
                  >
                    <VolumeIcon size={17} />
                  </button>
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                  <span className="font-jp text-2xl font-extrabold text-ink-heading">
                    {dailyWord.word}
                  </span>
                  {dailyWord.reading && dailyWord.reading !== dailyWord.word && (
                    <span className="font-jp text-sm font-bold text-ink-secondary">
                      {dailyWord.reading}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm font-bold text-ink-heading">{dailyWord.meaning}</p>
                <div className="mt-2.5 flex items-center justify-between text-xs">
                  <span className="capitalize text-ink-muted">{dailyWord.part_of_speech}</span>
                  <Link
                    to="/vocab"
                    className="font-extrabold text-slatejp hover:text-ink-heading hover:underline"
                  >
                    Practice Vocab →
                  </Link>
                </div>
              </div>
            )}

            {/* Featured Daily JLPT Challenge */}
            <div className="rounded-3xl border border-champagne-border bg-champagne-soft/65 p-5 shadow-layered">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-champagne-deep">
                  Featured Daily Challenge
                </span>
                <span className="rounded-lg border border-champagne-border bg-ivory px-2 py-0.5 text-[10px] font-extrabold text-ink-heading">
                  {jlptOverview?.daily_challenge_completed_today ? "Completed ✓" : "~3 min"}
                </span>
              </div>
              <h3 className="mt-1.5 text-base font-extrabold text-ink-heading">
                Daily {jlptOverview?.target_code ?? "N5"} JLPT Sprint
              </h3>
              <p className="mt-1 text-xs text-ink-secondary">
                5 curated {jlptOverview?.target_code ?? "N5"} questions testing vocab, kanji, grammar,
                reading, and listening · Current challenge streak:{" "}
                <strong className="text-ink-heading">
                  {jlptOverview?.daily_challenge_streak ?? 0}d
                </strong>
                .
              </p>
              <Link to="/jlpt" className="mt-3 inline-block">
                <Button variant="champagne" size="sm">
                  {jlptOverview?.daily_challenge_completed_today
                    ? "Open JLPT Center →"
                    : "Start Daily Challenge →"}
                </Button>
              </Link>
            </div>

            {/* Achievements & Milestones */}
            <div className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <TrophyIcon size={15} className="text-champagne-deep" />
                  <h2 className="text-sm font-extrabold text-ink-heading">Achievements</h2>
                </div>
                <Link
                  to="/achievements"
                  className="text-xs font-bold text-slatejp hover:text-ink-heading hover:underline"
                >
                  View All →
                </Link>
              </div>

              {unlockedBadges.length > 0 ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {unlockedBadges.map((b) => (
                    <div
                      key={b.code}
                      className="rounded-2xl border border-warmgray bg-cream p-2.5 text-xs"
                    >
                      <div className="flex items-center gap-1.5 font-extrabold text-ink-heading">
                        <CheckIcon size={12} className="shrink-0 text-sage-deep" />
                        <span className="truncate">{b.title}</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-ink-muted">+{b.xp_reward} XP</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2.5 text-xs text-ink-secondary">
                  Complete your first lesson or review session to unlock your first Tulumi milestone
                  badge.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* 8. QUICK ACCESS TO ALL 13 LEARNING TOOLS */}
        <section className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-ink-heading">Quick Access</h2>
              <p className="text-xs text-ink-secondary">
                Jump directly into any Tulumi study studio or practice mode.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-muted">
              <SproutIcon size={12} /> 13 active studios
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7">
            {QUICK_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <Link
                  key={tool.to}
                  to={tool.to}
                  className="group flex flex-col items-start justify-between rounded-2xl border border-warmgray bg-cream p-3 transition duration-150 hover:-translate-y-0.5 hover:border-slatejp hover:bg-bluejp-mist/70 motion-reduce:hover:translate-y-0"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-bluejp-soft bg-ivory text-slatejp group-hover:bg-bluejp-pale">
                    <Icon size={16} />
                  </span>
                  <div className="mt-2.5">
                    <div className="text-xs font-extrabold text-ink-heading">{tool.label}</div>
                    <div className="font-jp text-[10px] font-bold text-ink-muted">{tool.jp}</div>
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
