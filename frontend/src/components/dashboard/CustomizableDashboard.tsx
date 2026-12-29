import { useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import {
  type DashboardWidgetConfig,
  type DashboardWidgetSize,
  type EngagementSummary,
  type GuidedPathResponse,
  type PersonalStatsResponse,
} from "../../api/engagement";
import { type JlptOverviewResponse } from "../../api/jlpt";
import { type AdvancedSrsOverview } from "../../api/phases";
import { type VocabItemWithProgress } from "../../api/vocabKanji";
import { Badge, Button, ProgressBar, ProgressRing } from "../ui/Primitives";
import { playTulumiJapanese } from "../../utils/tulumiAudio";

export interface WidgetMeta {
  id: string;
  title: string;
  description: string;
  defaultSize: DashboardWidgetSize;
}

export const DASHBOARD_WIDGET_CATALOG: WidgetMeta[] = [
  {
    id: "welcome_continue",
    title: "Continue Learning",
    description: "Greeting and 1-tap resume for your next Guided Path lesson.",
    defaultSize: "full",
  },
  {
    id: "daily_goal",
    title: "Daily Learning Goal",
    description: "Today's XP progress toward your customizable daily goal.",
    defaultSize: "small",
  },
  {
    id: "streak_card",
    title: "Current Streak",
    description: "Consecutive study days, longest streak, and freeze status.",
    defaultSize: "small",
  },
  {
    id: "xp_level",
    title: "XP & Level",
    description: "Your overall learner level and progress to the next level.",
    defaultSize: "small",
  },
  {
    id: "daily_word",
    title: "Daily Japanese Word",
    description: "One real N5 word each day with native audio playback.",
    defaultSize: "small",
  },
  {
    id: "srs_reminders",
    title: "SRS Review Reminders",
    description: "Live due review counts across Kana, Vocabulary, and Kanji.",
    defaultSize: "medium",
  },
  {
    id: "weekly_progress",
    title: "Weekly Progress",
    description: "Your 7-day study calendar and daily XP activity.",
    defaultSize: "medium",
  },
  {
    id: "daily_challenges",
    title: "Daily Challenges",
    description: "Today's active study quests and bonus XP progress.",
    defaultSize: "medium",
  },
  {
    id: "kana_progress",
    title: "Kana Progress",
    description: "Hiragana & Katakana mastery with quick launch.",
    defaultSize: "small",
  },
  {
    id: "vocab_progress",
    title: "Vocabulary Progress",
    description: "Total vocabulary words learned and quick review.",
    defaultSize: "small",
  },
  {
    id: "kanji_progress",
    title: "Kanji Progress",
    description: "Kanji & radicals learned so far.",
    defaultSize: "small",
  },
  {
    id: "grammar_progress",
    title: "Grammar Progress",
    description: "Grammar patterns studied and quick reference link.",
    defaultSize: "small",
  },
  {
    id: "jlpt_progress",
    title: "JLPT Progress",
    description: "Your target JLPT level readiness and practice link.",
    defaultSize: "medium",
  },
  {
    id: "recent_lessons",
    title: "Learning Path & Islands",
    description: "Current island chapter progress and upcoming lessons.",
    defaultSize: "full",
  },
];

export const DEFAULT_DASHBOARD_LAYOUT: DashboardWidgetConfig[] = [
  { id: "welcome_continue", size: "full" },
  { id: "daily_goal", size: "small" },
  { id: "streak_card", size: "small" },
  { id: "xp_level", size: "small" },
  { id: "daily_word", size: "small" },
  { id: "srs_reminders", size: "medium" },
  { id: "weekly_progress", size: "medium" },
  { id: "daily_challenges", size: "medium" },
  { id: "jlpt_progress", size: "medium" },
  { id: "kana_progress", size: "small" },
  { id: "vocab_progress", size: "small" },
  { id: "kanji_progress", size: "small" },
  { id: "grammar_progress", size: "small" },
  { id: "recent_lessons", size: "full" },
];

const SIZE_CLASSES: Record<DashboardWidgetSize, string> = {
  small: "col-span-1 lg:col-span-1",
  medium: "col-span-2 md:col-span-2 lg:col-span-2",
  large: "col-span-2 md:col-span-2 lg:col-span-3",
  full: "col-span-2 md:col-span-2 lg:col-span-4",
};

const SIZE_LABELS: Array<{ id: DashboardWidgetSize; label: string }> = [
  { id: "small", label: "S" },
  { id: "medium", label: "M" },
  { id: "large", label: "L" },
  { id: "full", label: "Full" },
];

interface CustomizableDashboardProps {
  username: string;
  greeting: { en: string; jp: string };
  layout: DashboardWidgetConfig[];
  engagement: EngagementSummary | null;
  stats: PersonalStatsResponse | null;
  pathData: GuidedPathResponse | null;
  srsOverview: AdvancedSrsOverview | null;
  jlptOverview: JlptOverviewResponse | null;
  dailyWord: VocabItemWithProgress | null;
  recovering: boolean;
  onRecoverStreak: () => void;
  onSaveLayout: (next: DashboardWidgetConfig[]) => Promise<void>;
  onResetLayout: () => Promise<void>;
}

export function CustomizableDashboard({
  username,
  greeting,
  layout,
  engagement,
  stats,
  pathData,
  srsOverview,
  jlptOverview,
  dailyWord,
  recovering,
  onRecoverStreak,
  onSaveLayout,
  onResetLayout,
}: CustomizableDashboardProps) {
  const [customizing, setCustomizing] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [savingNotice, setSavingNotice] = useState<string | null>(null);

  const activeIds = new Set(layout.map((w) => w.id));
  const availableToAdd = DASHBOARD_WIDGET_CATALOG.filter(
    (meta) => !activeIds.has(meta.id)
  );

  // Derived real metrics from backend data
  const currentChapter =
    pathData?.chapters.find((c) => c.status === "current") ??
    pathData?.chapters[0] ??
    null;
  const nextLesson =
    currentChapter?.lessons.find((l) => l.status === "current") ??
    currentChapter?.lessons[0] ??
    null;

  const totalDueReviews = srsOverview?.overall_due ?? 0;
  const kanaDue =
    srsOverview?.domains.find((d) => d.domain === "kana")?.due_count ?? 0;
  const vocabDue =
    srsOverview?.domains.find((d) => d.domain === "vocab")?.due_count ?? 0;
  const kanjiDue =
    srsOverview?.domains.find((d) => d.domain === "kanji")?.due_count ?? 0;

  async function commitLayout(next: DashboardWidgetConfig[]) {
    setSavingNotice("Saving...");
    await onSaveLayout(next);
    setSavingNotice("Saved to your account");
    window.setTimeout(() => setSavingNotice(null), 1800);
  }

  function handleMove(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= layout.length) return;
    const next = [...layout];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    void commitLayout(next);
  }

  function handleResize(index: number, size: DashboardWidgetSize) {
    const next = layout.map((w, idx) => (idx === index ? { ...w, size } : w));
    void commitLayout(next);
  }

  function handleRemove(index: number) {
    const next = layout.filter((_, idx) => idx !== index);
    void commitLayout(next);
  }

  function handleAddWidget(meta: WidgetMeta) {
    const next: DashboardWidgetConfig[] = [
      ...layout,
      { id: meta.id, size: meta.defaultSize },
    ];
    void commitLayout(next);
  }

  function handleDragStart(idx: number) {
    setDragIndex(idx);
  }

  function handleDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
  }

  function handleDrop(targetIdx: number) {
    if (dragIndex === null || dragIndex === targetIdx) {
      setDragIndex(null);
      return;
    }
    const next = [...layout];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIdx, 0, moved);
    setDragIndex(null);
    void commitLayout(next);
  }

  function renderWidgetContent(widgetId: string) {
    switch (widgetId) {
      case "welcome_continue": {
        const goalPct = engagement
          ? Math.min(
              100,
              Math.round(
                (engagement.today_xp / Math.max(1, engagement.daily_xp_goal)) *
                  100
              )
            )
          : 0;
        return (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="dusty">
                  Level {engagement?.level ?? 1}
                </Badge>
                <Badge tone="sage">
                  {engagement?.current_streak ?? 0}d Streak
                </Badge>
                <span className="font-jp text-xs font-bold text-ink-secondary">
                  {greeting.jp}
                </span>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-ink-heading sm:text-3xl">
                {greeting.en}, {username}!
              </h1>
              <p className="text-sm text-ink-secondary">
                {nextLesson && currentChapter
                  ? `Up next in Island ${currentChapter.chapter_number}: ${nextLesson.title}`
                  : "Continue your structured Japanese learning path."}
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <Link
                  to={
                    nextLesson
                      ? `/path/lesson/${encodeURIComponent(nextLesson.slug)}`
                      : "/path"
                  }
                >
                  <Button size="md">Continue Learning →</Button>
                </Link>
                <Link to="/review">
                  <Button variant="outline" size="md">
                    Due Reviews ({totalDueReviews})
                  </Button>
                </Link>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-bluejp-soft bg-cream px-4 py-3">
              <ProgressRing
                value={goalPct}
                max={100}
                size={68}
                stroke={6}
                label={`${engagement?.today_xp ?? 0}`}
                sublabel={`/${engagement?.daily_xp_goal ?? 20} XP`}
              />
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
                  Daily Goal
                </p>
                <p className="text-sm font-extrabold text-ink-heading">
                  {engagement &&
                  engagement.today_xp >= engagement.daily_xp_goal
                    ? "Goal reached!"
                    : `${Math.max(
                        0,
                        (engagement?.daily_xp_goal ?? 20) -
                          (engagement?.today_xp ?? 0)
                      )} XP to go`}
                </p>
                <p className="text-xs text-ink-secondary">
                  Total: {engagement?.total_xp ?? 0} XP
                </p>
              </div>
            </div>
          </div>
        );
      }

      case "daily_goal": {
        const xp = engagement?.today_xp ?? 0;
        const goal = engagement?.daily_xp_goal ?? 20;
        const pct = Math.min(100, Math.round((xp / Math.max(1, goal)) * 100));
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                Daily Goal
              </span>
              <Badge tone={pct >= 100 ? "sage" : "dusty"}>{pct}%</Badge>
            </div>
            <p className="text-2xl font-extrabold text-ink-heading">
              {xp} / {goal} XP
            </p>
            <ProgressBar value={pct} max={100} />
            <Link
              to="/achievements"
              className="inline-block text-xs font-bold text-dusty-deep hover:underline"
            >
              Adjust daily goal →
            </Link>
          </div>
        );
      }

      case "streak_card":
        return (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                Study Streak
              </span>
              <Badge tone="champagne">
                {engagement?.streak_freezes ?? 0} freeze
              </Badge>
            </div>
            <p className="text-2xl font-extrabold text-ink-heading">
              {engagement?.current_streak ?? 0} days
            </p>
            <p className="text-xs text-ink-secondary">
              Longest streak: {engagement?.longest_streak ?? 0} days
            </p>
            {engagement?.can_recover_streak && (
              <Button
                size="sm"
                variant="outline"
                disabled={recovering}
                onClick={onRecoverStreak}
              >
                {recovering ? "Recovering..." : "Recover Streak"}
              </Button>
            )}
          </div>
        );

      case "xp_level": {
        const lvl = engagement?.level ?? 1;
        const into = engagement?.xp_into_level ?? 0;
        const needed = Math.max(1, engagement?.xp_for_next_level ?? 50);
        const pct = Math.min(100, Math.round((into / needed) * 100));
        return (
          <div className="space-y-2.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
              XP &amp; Level
            </span>
            <p className="text-2xl font-extrabold text-ink-heading">
              Level {lvl}
            </p>
            <ProgressBar value={pct} max={100} />
            <p className="text-xs text-ink-secondary">
              {into} / {needed} XP to Level {lvl + 1} · Total{" "}
              {engagement?.total_xp ?? 0} XP
            </p>
          </div>
        );
      }

      case "daily_word":
        return (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                Daily Word
              </span>
              {dailyWord && (
                <button
                  type="button"
                  onClick={() =>
                    void playTulumiJapanese({
                      text: dailyWord.word,
                      reading: dailyWord.reading,
                      audioType: "word",
                    })
                  }
                  className="min-h-[34px] rounded-lg border border-warmgray bg-cream px-2.5 text-xs font-bold text-ink-heading hover:bg-bluejp-pale"
                  aria-label="Play daily word audio"
                >
                  🔊
                </button>
              )}
            </div>
            {dailyWord ? (
              <>
                <p className="font-jp text-2xl font-extrabold text-ink-heading">
                  {dailyWord.reading}
                </p>
                {dailyWord.word !== dailyWord.reading && (
                  <p className="font-jp text-xs font-semibold text-ink-muted">
                    {dailyWord.word}
                  </p>
                )}
                <p className="text-sm font-bold text-ink-secondary">
                  {dailyWord.meaning}
                </p>
              </>
            ) : (
              <p className="text-xs text-ink-secondary">Loading word...</p>
            )}
          </div>
        );

      case "srs_reminders":
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-ink-heading">
                  SRS Review Reminders
                </h2>
                <p className="text-xs text-ink-secondary">
                  Items ready for spaced repetition
                </p>
              </div>
              <Badge tone={totalDueReviews > 0 ? "champagne" : "sage"}>
                {totalDueReviews} due
              </Badge>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-warmgray bg-cream p-2.5">
                <p className="text-[11px] font-bold text-ink-label">Kana</p>
                <p className="text-lg font-extrabold text-ink-heading">
                  {kanaDue}
                </p>
              </div>
              <div className="rounded-xl border border-warmgray bg-cream p-2.5">
                <p className="text-[11px] font-bold text-ink-label">Vocab</p>
                <p className="text-lg font-extrabold text-ink-heading">
                  {vocabDue}
                </p>
              </div>
              <div className="rounded-xl border border-warmgray bg-cream p-2.5">
                <p className="text-[11px] font-bold text-ink-label">Kanji</p>
                <p className="text-lg font-extrabold text-ink-heading">
                  {kanjiDue}
                </p>
              </div>
            </div>
            <Link to="/review">
              <Button size="sm" variant="outline" className="w-full">
                Open Review Studio →
              </Button>
            </Link>
          </div>
        );

      case "weekly_progress":
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-ink-heading">
                Weekly Activity
              </h2>
              <span className="text-xs font-semibold text-ink-secondary">
                Last 7 days
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {(engagement?.weekly_calendar ?? []).map((day) => (
                <div
                  key={day.date}
                  className={`flex flex-col items-center rounded-lg border px-0.5 py-1.5 text-center sm:rounded-xl sm:p-2 ${
                    day.meaningful_activity
                      ? "border-sage bg-sage-soft"
                      : "border-warmgray bg-cream"
                  }`}
                >
                  <span className="text-[9px] font-bold text-ink-label sm:text-[10px]">
                    {day.day_label}
                  </span>
                  <span className="mt-1 text-xs font-extrabold text-ink-heading">
                    {day.xp_earned}
                  </span>
                  <span className="text-[9px] text-ink-muted">XP</span>
                </div>
              ))}
            </div>
          </div>
        );

      case "daily_challenges":
        return (
          <div className="space-y-3">
            <h2 className="text-sm font-extrabold text-ink-heading">
              Today&apos;s Challenges
            </h2>
            <div className="space-y-2">
              {(engagement?.daily_challenges ?? []).map((ch) => {
                const pct = Math.min(
                  100,
                  Math.round((ch.progress / Math.max(1, ch.target)) * 100)
                );
                return (
                  <div
                    key={ch.code}
                    className="rounded-xl border border-warmgray bg-cream p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-ink-heading">
                      <span>{ch.title}</span>
                      <Badge tone={ch.completed ? "sage" : "dusty"}>
                        {ch.completed ? "Done" : `+${ch.xp_reward} XP`}
                      </Badge>
                    </div>
                    <div className="mt-1.5">
                      <ProgressBar value={pct} max={100} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );

      case "kana_progress":
        return (
          <div className="space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
              Kana Progress
            </span>
            <p className="text-2xl font-extrabold text-ink-heading">
              {stats?.kana_learned ?? 0} / 92
            </p>
            <p className="text-xs text-ink-secondary">
              Hiragana &amp; Katakana characters mastered
            </p>
            <div className="flex gap-2 pt-1">
              <Link
                to="/kana/hiragana"
                className="text-xs font-extrabold text-dusty-deep hover:underline"
              >
                Hiragana →
              </Link>
              <Link
                to="/kana/katakana"
                className="text-xs font-extrabold text-dusty-deep hover:underline"
              >
                Katakana →
              </Link>
            </div>
          </div>
        );

      case "vocab_progress":
        return (
          <div className="space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
              Vocabulary
            </span>
            <p className="text-2xl font-extrabold text-ink-heading">
              {stats?.vocab_learned ?? 0} words
            </p>
            <p className="text-xs text-ink-secondary">
              Accuracy: {stats?.accuracy_pct ?? 0}%
            </p>
            <Link
              to="/vocab"
              className="inline-block text-xs font-extrabold text-dusty-deep hover:underline"
            >
              Study Vocabulary →
            </Link>
          </div>
        );

      case "kanji_progress":
        return (
          <div className="space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
              Kanji &amp; Radicals
            </span>
            <p className="text-2xl font-extrabold text-ink-heading">
              {stats?.kanji_learned ?? 0} learned
            </p>
            <p className="text-xs text-ink-secondary">
              Due reviews: {kanjiDue}
            </p>
            <Link
              to="/kanji"
              className="inline-block text-xs font-extrabold text-dusty-deep hover:underline"
            >
              Study Kanji →
            </Link>
          </div>
        );

      case "grammar_progress":
        return (
          <div className="space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
              Grammar Guide
            </span>
            <p className="text-2xl font-extrabold text-ink-heading">
              {stats?.path_lessons_completed ?? 0} lessons
            </p>
            <p className="text-xs text-ink-secondary">
              Structured N5–N1 patterns &amp; examples
            </p>
            <Link
              to="/grammar"
              className="inline-block text-xs font-extrabold text-dusty-deep hover:underline"
            >
              Open Grammar →
            </Link>
          </div>
        );

      case "jlpt_progress": {
        const targetLvl = jlptOverview?.target_level ?? 5;
        const targetInfo = jlptOverview?.levels.find(
          (l) => l.level === targetLvl
        );
        const pct = Math.round(targetInfo?.overall_completion_pct ?? 0);
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-ink-heading">
                JLPT Readiness ({targetInfo?.code ?? `N${targetLvl}`})
              </h2>
              <Badge tone="dusty">{pct}% ready</Badge>
            </div>
            <ProgressBar value={pct} max={100} />
            <p className="text-xs text-ink-secondary">
              {targetInfo
                ? `Vocab ${Math.round(targetInfo.vocab_progress_pct)}% · Kanji ${Math.round(targetInfo.kanji_progress_pct)}% · Grammar ${Math.round(targetInfo.grammar_progress_pct)}%`
                : "Track your JLPT N5–N1 preparation"}
            </p>
            <Link to="/jlpt">
              <Button size="sm" variant="outline" className="w-full">
                Open JLPT Prep Center →
              </Button>
            </Link>
          </div>
        );
      }

      case "recent_lessons":
        return (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-ink-heading">
                  Guided Learning Path
                </h2>
                <p className="text-xs text-ink-secondary">
                  {pathData?.completed_chapters ?? 0} /{" "}
                  {pathData?.total_chapters ?? 12} Islands completed
                </p>
              </div>
              <Link to="/path">
                <Button size="sm" variant="outline">
                  Open Adventure Map →
                </Button>
              </Link>
            </div>
            {currentChapter && (
              <div className="grid gap-2 sm:grid-cols-3">
                {currentChapter.lessons.slice(0, 3).map((les) => (
                  <Link
                    key={les.slug}
                    to={`/path/lesson/${encodeURIComponent(les.slug)}`}
                    className="flex flex-col justify-between rounded-xl border border-warmgray bg-cream p-3 transition hover:border-slatejp hover:bg-bluejp-pale/50"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <Badge
                        tone={
                          les.status === "completed"
                            ? "sage"
                            : les.status === "current"
                              ? "dusty"
                              : "neutral"
                        }
                      >
                        {les.status === "completed"
                          ? "Done"
                          : les.status === "current"
                            ? "Up Next"
                            : "Locked"}
                      </Badge>
                    </div>
                    <p className="mt-2 text-xs font-extrabold text-ink-heading">
                      {les.title}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        );

      default:
        return null;
    }
  }

  return (
    <section aria-label="Customizable Dashboard" className="space-y-4">
      {/* Customization Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
            Your Study Home
          </span>
          {savingNotice && <Badge tone="sage">{savingNotice}</Badge>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {customizing && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowPicker((v) => !v)}
              >
                {showPicker
                  ? "Close Widget Picker"
                  : `+ Add Widget (${availableToAdd.length})`}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  void onResetLayout();
                  setSavingNotice("Default layout restored");
                  window.setTimeout(() => setSavingNotice(null), 1800);
                }}
              >
                Restore Default
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant={customizing ? "primary" : "outline"}
            onClick={() => {
              setCustomizing((v) => !v);
              setShowPicker(false);
            }}
          >
            {customizing ? "Done Customizing" : "Customize Dashboard"}
          </Button>
        </div>
      </div>

      {/* Add Widget Picker */}
      {customizing && showPicker && (
        <div className="rounded-2xl border border-slatejp/40 bg-ivory p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-ink-heading">
              Add Widgets to Your Dashboard
            </h3>
            <span className="text-xs text-ink-secondary">
              Drag cards on desktop or use ↑ / ↓ on mobile
            </span>
          </div>
          {availableToAdd.length === 0 ? (
            <p className="mt-2 text-xs text-ink-secondary">
              All available widgets are already on your dashboard!
            </p>
          ) : (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {availableToAdd.map((meta) => (
                <div
                  key={meta.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-warmgray bg-cream p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-ink-heading">
                      {meta.title}
                    </p>
                    <p className="truncate text-[11px] text-ink-secondary">
                      {meta.description}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleAddWidget(meta)}
                  >
                    + Add
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Responsive 2-Col Mobile / 4-Col Desktop Widget Grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {layout.map((widget, idx) => {
          const meta = DASHBOARD_WIDGET_CATALOG.find((m) => m.id === widget.id);
          return (
            <div
              key={widget.id}
              draggable={customizing}
              onDragStart={() => handleDragStart(idx)}
              onDragOver={handleDragOver}
              onDrop={() => handleDrop(idx)}
              className={`${SIZE_CLASSES[widget.size]} rounded-2xl border bg-ivory p-3.5 shadow-sm transition sm:p-5 ${
                customizing
                  ? "cursor-move border-dashed border-slatejp ring-1 ring-dusty/40"
                  : "border-warmgray"
              } ${dragIndex === idx ? "opacity-50" : ""}`}
            >
              {customizing && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-warmgray pb-2.5">
                  <span className="text-xs font-extrabold text-ink-heading">
                    ⠿ {meta?.title ?? widget.id}
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {/* Touch-friendly mobile move controls */}
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      aria-label={`Move ${meta?.title ?? widget.id} up`}
                      className="min-h-[36px] min-w-[36px] rounded-lg border border-warmgray bg-cream px-2 text-xs font-extrabold text-ink-heading disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === layout.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      aria-label={`Move ${meta?.title ?? widget.id} down`}
                      className="min-h-[36px] min-w-[36px] rounded-lg border border-warmgray bg-cream px-2 text-xs font-extrabold text-ink-heading disabled:opacity-40"
                    >
                      ↓
                    </button>
                    {/* Size switcher */}
                    <div
                      role="group"
                      aria-label={`Resize ${meta?.title ?? widget.id}`}
                      className="flex overflow-hidden rounded-lg border border-warmgray"
                    >
                      {SIZE_LABELS.map((sz) => (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => handleResize(idx, sz.id)}
                          className={`min-h-[36px] px-2 text-[11px] font-extrabold transition ${
                            widget.size === sz.id
                              ? "bg-dusty text-ink-heading"
                              : "bg-cream text-ink-secondary hover:bg-bluejp-pale"
                          }`}
                        >
                          {sz.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemove(idx)}
                      aria-label={`Remove ${meta?.title ?? widget.id}`}
                      className="min-h-[36px] min-w-[36px] rounded-lg border border-terracotta/50 bg-terracotta-soft px-2 text-xs font-extrabold text-ink-heading"
                    >
                      ×
                    </button>
                  </div>
                </div>
              )}
              {renderWidgetContent(widget.id)}
            </div>
          );
        })}
      </div>
    </section>
  );
}
