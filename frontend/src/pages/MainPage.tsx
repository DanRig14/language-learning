import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  fetchEngagementSummary,
  fetchGuidedPath,
  fetchPersonalStats,
  recoverStreak,
  type DailyAdventureItem,
  type EngagementSummary,
  type GuidedPathResponse,
  type PersonalStatsResponse,
} from "../api/engagement";
import { startImmersionScenario } from "../api/immersion";
import { getJlptOverview, type JlptOverviewResponse } from "../api/jlpt";
import {
  fetchPersonalizedLearning,
  fetchSrsOverview,
  type AdvancedSrsOverview,
  type PersonalizedLearningResponse,
} from "../api/phases";
import { fetchVocabItems, type VocabItemWithProgress } from "../api/vocabKanji";
import { TulumiMascot, type MascotMood } from "../components/brand/TulumiBrand";
import { TulumiGardenCard } from "../components/brand/TulumiGardenCard";
import { DestinationLandmark } from "../components/path/DestinationLandmarks";
import { getWorldDestination } from "../components/path/adventureWorldData";
import { AppShell } from "../components/ui/AppShell";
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
import { playTulumiJapanese } from "../utils/tulumiAudio";
import { computeGrowthStage, getLevelTitle } from "../utils/tulumiGrowth";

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
  const navigate = useNavigate();
  const [engagement, setEngagement] = useState<EngagementSummary | null>(null);
  const [stats, setStats] = useState<PersonalStatsResponse | null>(null);
  const [pathData, setPathData] = useState<GuidedPathResponse | null>(null);
  const [personalized, setPersonalized] = useState<PersonalizedLearningResponse | null>(null);
  const [srsOverview, setSrsOverview] = useState<AdvancedSrsOverview | null>(null);
  const [jlptOverview, setJlptOverview] = useState<JlptOverviewResponse | null>(null);
  const [dailyWord, setDailyWord] = useState<VocabItemWithProgress | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [launchingConv, setLaunchingConv] = useState<string | null>(null);
  const [convError, setConvError] = useState<string | null>(null);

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

  async function handleStartConversation(slug: string) {
    setLaunchingConv(slug);
    setConvError(null);
    try {
      const attempt = await startImmersionScenario(slug, "guided");
      navigate(`/immersion/attempt/${attempt.id}`);
    } catch (err) {
      setConvError(
        err instanceof Error ? err.message : "Could not open today's conversation."
      );
    } finally {
      setLaunchingConv(null);
    }
  }

  function handleAdventureClick(item: DailyAdventureItem) {
    if (item.scenario_slug) {
      void handleStartConversation(item.scenario_slug);
      return;
    }
    navigate(item.target_route);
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

  const levelNum = engagement?.level ?? 1;
  const levelTitle = engagement?.level_title ?? getLevelTitle(levelNum);
  const xpInto = engagement?.xp_into_level ?? 0;
  const xpNeeded = Math.max(1, engagement?.xp_for_next_level ?? 50);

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

  const dailyConv = engagement?.daily_conversation ?? null;
  const dailyAdventure = engagement?.daily_adventure ?? [];
  const minutesLeft =
    engagement?.estimated_minutes_remaining ??
    (engagement
      ? Math.max(0, Math.ceil((engagement.daily_xp_goal - engagement.today_xp) / 5))
      : 4);

  const isBrandNew =
    Boolean(engagement) &&
    (engagement?.total_xp ?? 0) === 0 &&
    completedLessons === 0;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* 1. WELCOME, LEVEL TITLE & STREAK HEADER */}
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
                    Lv {levelNum} {levelTitle} ({growth.jpLabel})
                  </span>
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight text-ink-heading sm:text-3xl">
                  {greeting.en}, {user?.username ?? "Learner"}
                </h1>
                <p className="text-xs text-ink-secondary sm:text-sm">
                  {isBrandNew
                    ? "Your Japanese garden begins today — take one short step toward speaking real Japanese."
                    : engagement && engagement.today_xp >= engagement.daily_xp_goal
                    ? "Daily goal reached! Explore a conversation or relax with a short story."
                    : `About ${minutesLeft} min left to reach today's ${engagement?.daily_xp_goal ?? 20} XP goal.`}
                </p>
              </div>
            </div>

            {/* Compact Status Pills */}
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
                <span>{(engagement?.total_xp ?? 0).toLocaleString()} XP</span>
              </Badge>
              <span
                title="Protects your streak automatically if you miss a day"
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

          {/* Subtle Level Progress Bar */}
          <div className="mt-4 border-t border-warmgray/70 pt-3">
            <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-ink-secondary">
              <span>
                Level {levelNum} · {levelTitle}
              </span>
              <span>
                {xpInto} / {xpNeeded} XP to Level {levelNum + 1}
              </span>
            </div>
            <ProgressBar value={xpInto} max={xpNeeded} tone="slate" height="h-1.5" />
          </div>
        </section>

        {/* 2. CONTINUE LEARNING (HERO) + DAILY GOAL */}
        <section className="grid gap-5 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-3xl border border-bluejp-soft bg-bluejp-pale/70 p-6 shadow-layered lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full border border-slatejp/40 bg-ivory px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-heading">
                  Continue Learning
                </span>
                {currentChapter && (
                  <span className="text-xs font-extrabold text-ink-secondary">
                    Ch {currentChapter.chapter_number} · {currentDest.name} ({currentDest.jpRegion})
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
                      {currentDest.name}: {currentChapter.completed_lessons}/
                      {currentChapter.total_lessons} lessons ({overallJourneyPct}% overall)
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
                    <span>{isBrandNew ? "Start Lesson 1" : "Continue Learning"}</span>
                  </Button>
                </Link>
                <Link to="/path" className="w-full sm:w-auto">
                  <Button variant="outline" size="lg" className="w-full sm:w-auto">
                    <PathIcon size={15} />
                    <span>Adventure Map</span>
                  </Button>
                </Link>
              </div>
            </div>
          </div>

          {/* Simplified Daily Goal */}
          <div className="flex flex-col justify-between rounded-3xl border border-warmgray bg-ivory p-6 shadow-layered lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-ink-heading">Daily Study Goal</h2>
                <Link
                  to="/achievements"
                  className="text-[11px] font-bold text-ink-secondary hover:text-ink-heading hover:underline"
                >
                  Adjust Target →
                </Link>
              </div>

              <div className="mt-4 flex items-center gap-4 rounded-2xl border border-warmgray bg-cream p-3.5">
                <ProgressRing
                  value={engagement?.today_xp ?? 0}
                  max={engagement?.daily_xp_goal ?? 20}
                  size={66}
                  stroke={6}
                  label={`${engagement?.today_xp ?? 0}`}
                  sublabel={`/${engagement?.daily_xp_goal ?? 20}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-ink-heading">
                    {engagement && engagement.today_xp >= engagement.daily_xp_goal
                      ? "Goal Complete!"
                      : `${Math.max(
                          0,
                          (engagement?.daily_xp_goal ?? 20) - (engagement?.today_xp ?? 0)
                        )} XP to go · ~${minutesLeft} min`}
                  </div>
                  <p className="mt-0.5 text-[11px] text-ink-secondary">
                    Lessons, real conversations, reviews, listening, or reading all count.
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2">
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

        {/* 3. DAILY CONVERSATION (REAL-WORLD FOCUS) + DAILY JAPANESE ADVENTURE */}
        <section className="grid gap-5 lg:grid-cols-12">
          {/* Prominent Daily Conversation Card */}
          <div className="flex flex-col justify-between rounded-3xl border border-sage-border bg-sage/35 p-5 shadow-layered lg:col-span-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sage-border bg-ivory px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-sage-deep">
                  <ImmersionIcon size={12} />
                  <span>Daily Conversation</span>
                </span>
                <span className="text-[11px] font-extrabold text-ink-secondary">
                  ~{dailyConv?.estimated_minutes ?? 5} min · +{dailyConv?.xp_reward ?? 25} XP
                </span>
              </div>

              <h2 className="mt-3 text-xl font-extrabold text-ink-heading">
                {dailyConv?.title ?? "Order at a Ramen Shop"}
              </h2>
              {dailyConv && (
                <p className="font-jp text-sm font-bold text-ink-secondary">
                  {dailyConv.jp_title} · {dailyConv.location_tag}
                </p>
              )}
              <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                Practice speaking and replying naturally with{" "}
                <strong className="text-ink-heading">
                  {dailyConv?.character_name ?? "Sato-san"}
                </strong>{" "}
                ({dailyConv?.character_role ?? "Restaurant Server"}). Choose, type, or speak your reply.
              </p>

              {dailyConv && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge tone="pale">{dailyConv.difficulty_label}</Badge>
                  {dailyConv.is_mastered ? (
                    <Badge tone="sage">Mastered ✓</Badge>
                  ) : dailyConv.completed_before ? (
                    <Badge tone="champagne">Replay in Challenge Mode</Badge>
                  ) : (
                    <Badge tone="tulip">New Today</Badge>
                  )}
                </div>
              )}

              {convError && (
                <p className="mt-2.5 rounded-xl border border-terracotta/50 bg-terracotta-soft px-3 py-1.5 text-xs font-semibold text-ink-heading">
                  {convError}
                </p>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-sage-border/70 pt-3.5">
              <Button
                variant="primary"
                size="md"
                disabled={launchingConv !== null}
                onClick={() =>
                  void handleStartConversation(dailyConv?.slug ?? "japanese-restaurant")
                }
              >
                <MicIcon size={14} />
                <span>
                  {launchingConv ? "Opening…" : "Start Conversation →"}
                </span>
              </Button>
              <Link to="/immersion">
                <Button variant="outline" size="md">
                  All Scenarios
                </Button>
              </Link>
            </div>
          </div>

          {/* Rotating Daily Japanese Adventure */}
          <div className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-ink-heading">
                  Today&apos;s Japanese Adventure
                </h2>
                <p className="text-xs text-ink-secondary">
                  A balanced daily mix rotating lessons, conversation, games, audio, and reading.
                </p>
              </div>
              <Badge tone="pale">Rotates Daily</Badge>
            </div>

            <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
              {dailyAdventure.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleAdventureClick(item)}
                  className="group flex flex-col justify-between rounded-2xl border border-warmgray bg-cream p-3.5 text-left transition hover:-translate-y-0.5 hover:border-slatejp hover:bg-bluejp-mist/60 motion-reduce:hover:translate-y-0"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-bluejp-soft bg-ivory px-2 py-0.5 text-[10px] font-extrabold uppercase text-ink-label">
                        {item.badge}
                      </span>
                      <span className="text-[10px] font-bold text-ink-muted">
                        ~{item.estimated_minutes}m · +{item.xp_reward} XP
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-extrabold text-ink-heading">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      {item.subtitle}
                    </p>
                  </div>
                  <span className="mt-3 text-xs font-extrabold text-slatejp group-hover:text-ink-heading">
                    {item.action_label} →
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 4. DAILY REVIEW QUEUE + REAL-WORLD COMMUNICATION READINESS */}
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="flex flex-col justify-between rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-ink-heading">Daily Review Queue</h2>
                  <p className="text-xs text-ink-secondary">
                    Spaced repetition locks vocabulary, kanji, and grammar into long-term memory.
                  </p>
                </div>
                <span
                  className={`rounded-xl border px-3 py-1 text-xs font-extrabold ${
                    totalWaitingReview > 0
                      ? "border-champagne-border bg-champagne-soft text-champagne-deep"
                      : "border-sage-border bg-sage text-sage-deep"
                  }`}
                >
                  {totalWaitingReview > 0 ? `${totalWaitingReview} due` : "All caught up"}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-4 gap-2">
                {[
                  ["Vocab", vocabDue],
                  ["Kanji", kanjiDue],
                  ["Grammar", grammarDue],
                  ["Mistakes", mistakesDue],
                ].map(([label, count]) => (
                  <div key={String(label)} className="rounded-2xl border border-warmgray bg-cream p-2.5 text-center">
                    <div className="text-[10px] font-extrabold uppercase text-ink-muted">{label}</div>
                    <div className="mt-0.5 text-lg font-extrabold text-ink-heading">{count}</div>
                  </div>
                ))}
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

          {/* Separate Real-World Communication Progress */}
          <div className="flex flex-col justify-between rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-ink-heading">
                    Real-World Communication
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Practical ability to live, travel, and chat in Japan — separate from JLPT.
                  </p>
                </div>
                <Badge tone="sage">
                  {engagement?.communication_badges_earned ?? 0} /{" "}
                  {engagement?.communication_total_skills ?? 9} badges
                </Badge>
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-ink-secondary">
                  <span>Overall practical readiness</span>
                  <span className="text-ink-heading">
                    {engagement?.communication_overall_pct ?? 0}%
                  </span>
                </div>
                <ProgressBar
                  value={engagement?.communication_overall_pct ?? 0}
                  max={100}
                  tone="sage"
                  height="h-3"
                />
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {["Ordering Food", "Shopping", "Directions", "Making Friends", "Listening"].map(
                    (tag) => (
                      <span
                        key={tag}
                        className="rounded-lg border border-warmgray bg-cream px-2 py-0.5 text-[10px] font-bold text-ink-secondary"
                      >
                        {tag}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-warmgray pt-3.5">
              <span className="text-xs font-bold text-ink-secondary">
                {stats?.vocab_learned ?? 0} words · {stats?.kanji_learned ?? 0} kanji ·{" "}
                {stats?.kana_learned ?? 0} kana
              </span>
              <Link to="/achievements#communication">
                <Button variant="outline" size="sm">
                  View All 9 Skills →
                </Button>
              </Link>
            </div>
          </div>
        </section>

        {/* 4B. SMART ADAPTIVE INSIGHT (CONCISE PERSONALIZED GUIDANCE) */}
        {personalized && personalized.recommended_reason && (
          <section className="rounded-3xl border border-bluejp-soft bg-bluejp-mist/60 p-5 shadow-layered">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1.5">
                <span className="inline-block rounded-full border border-bluejp-soft bg-ivory px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                  Smart Recommendation
                </span>
                <p className="text-sm font-extrabold text-ink-heading">
                  {personalized.recommended_reason}
                </p>
                <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-bold">
                  {personalized.strongest_skill && personalized.strongest_skill.accuracy_pct !== null && (
                    <span className="rounded-lg border border-sage-border bg-sage/55 px-2.5 py-0.5 text-ink-heading">
                      Strongest: {personalized.strongest_skill.label} ({personalized.strongest_skill.accuracy_pct}%)
                    </span>
                  )}
                  {personalized.weakest_skill && personalized.weakest_skill.accuracy_pct !== null && (
                    <span className="rounded-lg border border-tulip-border bg-tulip/60 px-2.5 py-0.5 text-ink-heading">
                      Focus: {personalized.weakest_skill.label} ({personalized.weakest_skill.accuracy_pct}%)
                    </span>
                  )}
                  {(personalized.recent_improvements_count ?? 0) > 0 && (
                    <span className="rounded-lg border border-champagne-border bg-champagne-soft px-2.5 py-0.5 text-ink-heading">
                      {personalized.recent_improvements_count} recent improvement
                      {personalized.recent_improvements_count === 1 ? "" : "s"}
                    </span>
                  )}
                </div>
              </div>
              <Link to="/review?tab=smart" className="shrink-0">
                <Button variant="primary" size="md">
                  Start Smart Practice →
                </Button>
              </Link>
            </div>
          </section>
        )}

        {/* 5. LIVING TULUMI GARDEN + WEEKLY RHYTHM */}
        <section className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <TulumiGardenCard
              totalXp={engagement?.total_xp ?? stats?.total_xp ?? 0}
              lessonsCompleted={stats?.path_lessons_completed ?? completedLessons}
              kanaLearned={stats?.kana_learned ?? 0}
              vocabLearned={stats?.vocab_learned ?? 0}
              kanjiLearned={stats?.kanji_learned ?? 0}
              streakDays={engagement?.current_streak ?? 0}
              conversationsCompleted={engagement?.conversations_completed ?? 0}
              compact
            />
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered lg:col-span-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-ink-heading">Weekly Study Rhythm</h2>
                  <p className="text-xs text-ink-secondary">
                    {activeDaysThisWeek}/7 active days · Best streak:{" "}
                    {engagement?.longest_streak ?? 0} days
                  </p>
                </div>
                <Link
                  to="/achievements"
                  className="text-xs font-bold text-slatejp hover:text-ink-heading hover:underline"
                >
                  Full Stats →
                </Link>
              </div>

              <div className="mt-4 grid grid-cols-7 gap-2 rounded-2xl border border-warmgray bg-cream p-3.5">
                {(engagement?.weekly_calendar ?? []).map((day) => {
                  const barH =
                    maxWeeklyXp > 0
                      ? Math.max(
                          day.xp_earned > 0 ? 14 : 4,
                          Math.round((day.xp_earned / maxWeeklyXp) * 100)
                        )
                      : 4;
                  return (
                    <div key={day.date} className="flex flex-col items-center">
                      <div className="flex h-28 w-full items-end justify-center rounded-xl bg-ivory/75 p-1.5">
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
                        {day.xp_earned > 0 ? `${day.xp_earned}` : day.freeze_used ? "❄" : "—"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="mt-3 text-[11px] text-ink-muted">
              Missing a day never erases your knowledge — your Japanese grows steadily over time.
            </p>
          </div>
        </section>

        {/* 6. SECONDARY HIGHLIGHTS: DAILY WORD + JLPT SPRINT + ACHIEVEMENTS */}
        <section className="grid gap-5 md:grid-cols-3">
          {dailyWord && (
            <div className="rounded-3xl border border-bluejp-soft bg-bluejp-mist/75 p-5 shadow-layered">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                  Daily Word · N{dailyWord.jlpt_level}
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
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-bluejp-soft bg-ivory text-ink-heading transition hover:bg-bluejp-pale"
                >
                  <VolumeIcon size={16} />
                </button>
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-2">
                <span className="font-jp text-2xl font-extrabold text-ink-heading">
                  {dailyWord.word}
                </span>
                {dailyWord.reading && dailyWord.reading !== dailyWord.word && (
                  <span className="font-jp text-xs font-bold text-ink-secondary">
                    {dailyWord.reading}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm font-bold text-ink-heading">{dailyWord.meaning}</p>
              <Link
                to="/vocab"
                className="mt-3 inline-block text-xs font-extrabold text-slatejp hover:underline"
              >
                Explore Vocab →
              </Link>
            </div>
          )}

          <div className="rounded-3xl border border-champagne-border bg-champagne-soft/65 p-5 shadow-layered">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-champagne-deep">
                Optional JLPT Sprint
              </span>
              <span className="rounded-lg border border-champagne-border bg-ivory px-2 py-0.5 text-[10px] font-extrabold text-ink-heading">
                {jlptOverview?.daily_challenge_completed_today ? "Done ✓" : "~3 min"}
              </span>
            </div>
            <h3 className="mt-1.5 text-base font-extrabold text-ink-heading">
              {jlptOverview?.target_code ?? "N5"} Daily Check
            </h3>
            <p className="mt-1 text-xs text-ink-secondary">
              5 quick {jlptOverview?.target_code ?? "N5"} exam-style questions.
            </p>
            <Link to="/jlpt" className="mt-3 inline-block">
              <Button variant="champagne" size="sm">
                {jlptOverview?.daily_challenge_completed_today
                  ? "Open JLPT Center →"
                  : "Start Sprint →"}
              </Button>
            </Link>
          </div>

          <div className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <TrophyIcon size={15} className="text-champagne-deep" />
                <h2 className="text-sm font-extrabold text-ink-heading">Milestones</h2>
              </div>
              <Link
                to="/achievements"
                className="text-xs font-bold text-slatejp hover:underline"
              >
                All →
              </Link>
            </div>

            {unlockedBadges.length > 0 ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {unlockedBadges.map((b) => (
                  <div
                    key={b.code}
                    className="rounded-xl border border-warmgray bg-cream p-2 text-xs"
                  >
                    <div className="flex items-center gap-1 font-extrabold text-ink-heading">
                      <CheckIcon size={11} className="shrink-0 text-sage-deep" />
                      <span className="truncate">{b.title}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2.5 text-xs text-ink-secondary">
                Finish your first lesson, story, or conversation to earn your first badge.
              </p>
            )}
          </div>
        </section>

        {/* 7. LOWER-PRIORITY: PERSONALIZED WEAK AREAS + QUICK STUDIO SHORTCUTS */}
        {personalized && personalized.weakest_topics && personalized.weakest_topics.length > 0 && (
          <section className="rounded-3xl border border-tulip-border bg-ivory p-5 shadow-layered">
            <h2 className="text-sm font-extrabold text-ink-heading">
              Topics Worth Reinforcing
            </h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {personalized.weakest_topics.slice(0, 3).map((w, idx) => (
                <Link
                  key={idx}
                  to={w.action_route}
                  className="flex items-center justify-between gap-2 rounded-xl border border-warmgray bg-cream px-3 py-2.5 text-xs hover:border-slatejp"
                >
                  <span className="font-extrabold text-ink-heading">
                    {w.topic}{" "}
                    <span className="font-bold text-ink-muted">({w.miss_count})</span>
                  </span>
                  <span className="font-extrabold text-slatejp">{w.action_label} →</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-ink-heading">All Study Studios</h2>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-muted">
              <SproutIcon size={12} /> 14 studios
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
            {QUICK_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <Link
                  key={tool.to}
                  to={tool.to}
                  className="group flex flex-col items-start justify-between rounded-2xl border border-warmgray bg-cream p-3 transition hover:border-slatejp hover:bg-bluejp-mist/70"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-bluejp-soft bg-ivory text-slatejp group-hover:bg-bluejp-pale">
                    <Icon size={15} />
                  </span>
                  <div className="mt-2">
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
