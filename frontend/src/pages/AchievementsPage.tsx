import { useEffect, useState } from "react";
import {
  fetchCommunicationSkills,
  fetchEngagementSummary,
  fetchPersonalStats,
  updateEngagementSettings,
  type CommunicationSkillsResponse,
  type EngagementSummary,
  type PersonalStatsResponse,
} from "../api/engagement";
import { TulumiGardenCard } from "../components/brand/TulumiGardenCard";
import { InstallAppCard } from "../components/settings/InstallAppCard";
import { NotificationSettingsCard } from "../components/settings/NotificationSettingsCard";
import { RealWorldSkillsPanel } from "../components/dashboard/RealWorldSkillsPanel";
import { fetchGrammarPoints } from "../api/grammar";
import { VocabDisplayToggle } from "../components/VocabDisplayToggle";
import { TulumiMascot } from "../components/brand/TulumiBrand";
import { AppShell } from "../components/ui/AppShell";
import { ThemeSwitcher } from "../components/ui/ThemeSwitcher";
import { useTheme } from "../context/ThemeContext";
import { useTypography } from "../context/TypographyContext";
import { type FontSizeOption } from "../api/engagement";
import {
  CheckIcon,
  FlameIcon,
  SproutIcon,
  StarIcon,
  TrophyIcon,
} from "../components/ui/TulumiIcons";
import {
  Badge,
  Button,
  Card,
  LoadingState,
  PageHeader,
  ProgressBar,
  SectionHeader,
} from "../components/ui/Primitives";
import { computeGrowthStage } from "../utils/tulumiGrowth";
import { type VocabDisplayMode } from "../utils/vocabDisplay";

const XP_GOALS: Array<10 | 20 | 30 | 50> = [10, 20, 30, 50];
const FONT_SIZE_OPTIONS: Array<{ value: FontSizeOption; label: string }> = [
  { value: "small", label: "Small" },
  { value: "default", label: "Default" },
  { value: "large", label: "Large" },
  { value: "xlarge", label: "Extra Large" },
];

export function AchievementsPage() {
  const [stats, setStats] = useState<PersonalStatsResponse | null>(null);
  const [summary, setSummary] = useState<EngagementSummary | null>(null);
  const [commSkills, setCommSkills] = useState<CommunicationSkillsResponse | null>(null);
  const [grammarCount, setGrammarCount] = useState<{ studied: number; total: number }>({
    studied: 0,
    total: 0,
  });
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState("09:00");
  const [displayMode, setDisplayMode] = useState<VocabDisplayMode>("kana_first");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const { theme, resolvedTheme } = useTheme();
  const { fontSize, jpFontSize, setFontSize, setJpFontSize } = useTypography();

  useEffect(() => {
    Promise.all([fetchPersonalStats(), fetchEngagementSummary()])
      .then(([s, sum]) => {
        setStats(s);
        setSummary(sum);
        setReminderEnabled(sum.reminder_enabled);
        setReminderTime(sum.reminder_time);
        setDisplayMode(sum.vocab_display_mode);
      })
      .catch(() => {});
    fetchGrammarPoints()
      .then((pts) =>
        setGrammarCount({
          studied: pts.filter((p) => p.times_studied > 0).length,
          total: pts.length,
        })
      )
      .catch(() => {});
    fetchCommunicationSkills().then(setCommSkills).catch(() => {});
  }, []);

  async function handleSaveSettings(
    goal?: 10 | 20 | 30 | 50,
    nextDisplayMode?: VocabDisplayMode
  ) {
    setSaving(true);
    setSaveMessage(null);
    try {
      const browserTz =
        Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const updated = await updateEngagementSettings({
        daily_xp_goal: goal,
        reminder_enabled: reminderEnabled,
        reminder_time: reminderTime,
        timezone: browserTz,
        vocab_display_mode: nextDisplayMode ?? displayMode,
      });
      setSummary(updated);
      if (nextDisplayMode) setDisplayMode(nextDisplayMode);
      setSaveMessage("Preferences saved.");
    } catch (err: unknown) {
      setSaveMessage(
        err instanceof Error ? err.message : "Could not update settings."
      );
    } finally {
      setSaving(false);
    }
  }

  const maxSourceXp = Math.max(
    1,
    ...(stats?.xp_by_source.map((x) => x.xp) ?? [1])
  );
  const growth = computeGrowthStage({
    totalXp: stats?.total_xp ?? 0,
    lessonsCompleted: stats?.path_lessons_completed ?? 0,
    vocabLearned: stats?.vocab_learned ?? 0,
    kanjiLearned: stats?.kanji_learned ?? 0,
    kanaLearned: stats?.kana_learned ?? 0,
  });

  return (
    <AppShell>
      <PageHeader
        tone="pale"
        eyebrow="Tulumi Garden Log · 記録・設定"
        title="Statistics, Growth & Settings"
        subtitle="Watch your Japanese bloom alongside XP, streak records, review accuracy, milestone badges, and study settings."
        actions={
          stats && (
            <Badge tone="dusty">
              Level {stats.level} · {stats.total_xp.toLocaleString()} XP
            </Badge>
          )
        }
      />

      {!stats ? (
        <LoadingState message="Loading statistics..." />
      ) : (
        <div className="space-y-8">
          {/* Statistics Summary — Clean Hairline Strip */}
          <section className="grid divide-y divide-warmgray/80 overflow-hidden rounded-2xl border border-warmgray bg-ivory shadow-subtle sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            <div className="p-5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-label">
                <StarIcon className="h-3.5 w-3.5 text-champagne-deep" />
                Total XP &amp; Level
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-ink-heading">
                Lv. {stats.level} · {stats.total_xp.toLocaleString()} XP
              </div>
              <div className="mt-1 text-xs font-medium text-ink-secondary">
                {stats.active_days} active study day{stats.active_days === 1 ? "" : "s"}
              </div>
            </div>
            <div className="p-5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-label">
                <FlameIcon className="h-3.5 w-3.5 text-tulip-deep" />
                Streak Record
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-ink-heading">
                {stats.current_streak}d{" "}
                <span className="text-sm font-bold text-ink-secondary">
                  (Best {stats.longest_streak}d)
                </span>
              </div>
              <div className="mt-1 text-xs font-medium text-ink-secondary">
                Grows whenever you finish a lesson, practice, or reading session
              </div>
            </div>
            <div className="p-5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-label">
                <TrophyIcon className="h-3.5 w-3.5 text-slatejp" />
                Review Accuracy
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-ink-heading">
                {stats.accuracy_pct}%
              </div>
              <div className="mt-1 text-xs font-medium text-ink-secondary">
                {stats.correct_reviews} / {stats.total_reviews} reviews correct
              </div>
            </div>
            <div className="p-5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-label">
                <SproutIcon className="h-3.5 w-3.5 text-sage-deep" />
                Curriculum Progress
              </div>
              <div className="mt-1.5 text-sm font-extrabold text-ink-heading">
                {stats.kana_learned} Kana · {stats.vocab_learned} Vocab · {stats.kanji_learned} Kanji
              </div>
              <div className="mt-1 text-xs font-medium text-ink-secondary">
                {grammarCount.studied}/{grammarCount.total || 27} Grammar · {stats.path_lessons_completed} Path lessons
              </div>
            </div>
          </section>

          {/* Settings */}
          {summary && (
            <Card tone="ivory" className="p-6">
              <SectionHeader
                title="Study Preferences & Reminders"
                subtitle="Customize your daily XP goal, vocabulary script display, and reminders"
              />
              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                      Daily XP Target
                    </label>
                    <div className="mt-2 inline-flex flex-wrap gap-1 rounded-xl border border-warmgray bg-linen p-1">
                      {XP_GOALS.map((goal) => (
                        <button
                          key={goal}
                          type="button"
                          disabled={saving}
                          onClick={() => handleSaveSettings(goal)}
                          className={`rounded-lg px-4 py-1.5 text-sm font-bold transition ${
                            summary.daily_xp_goal === goal
                              ? "bg-dusty text-ink-heading shadow-sm ring-1 ring-slatejp/30"
                              : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
                          }`}
                        >
                          {goal} XP
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-ink-secondary">
                      Vocabulary Display Mode
                    </label>
                    <VocabDisplayToggle
                      mode={displayMode}
                      saving={saving}
                      onChange={(next) => handleSaveSettings(undefined, next)}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-ink-secondary">
                      Appearance Theme
                    </label>
                    <ThemeSwitcher variant="segmented" />
                    <p className="mt-1.5 text-xs text-ink-secondary">
                      {theme === "system"
                        ? `Following your device appearance (currently ${resolvedTheme} mode).`
                        : `Using ${theme} mode across all Tulumi study screens.`}
                    </p>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-ink-secondary">
                      Global Font Size
                    </label>
                    <div
                      role="group"
                      aria-label="Global Font Size"
                      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                    >
                      {FONT_SIZE_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => void setFontSize(opt.value)}
                          className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                            fontSize === opt.value
                              ? "border-slatejp bg-dusty text-ink-heading shadow-sm"
                              : "border-warmgray bg-cream text-ink-secondary hover:bg-bluejp-pale hover:text-ink-heading"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-ink-secondary">
                      Japanese Character Size (Kana &amp; Kanji)
                    </label>
                    <div
                      role="group"
                      aria-label="Japanese Character Size"
                      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                    >
                      {FONT_SIZE_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => void setJpFontSize(opt.value)}
                          className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                            jpFontSize === opt.value
                              ? "border-slatejp bg-dusty text-ink-heading shadow-sm"
                              : "border-warmgray bg-cream text-ink-secondary hover:bg-bluejp-pale hover:text-ink-heading"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2.5 rounded-2xl border border-bluejp-soft bg-cream p-3.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-ink-label">
                        Live Preview
                      </p>
                      <p className="mt-1 font-jp text-2xl font-extrabold text-ink-heading">
                        こんにちは ・ 食べる ・ 日本語
                      </p>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        Enlarge Japanese characters independently while keeping English labels clean and readable.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                    Daily Study Reminder
                  </label>
                  <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-bluejp-soft bg-bluejp-mist p-4">
                    <label className="flex items-center gap-2 text-sm font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={reminderEnabled}
                        onChange={(e) => setReminderEnabled(e.target.checked)}
                        className="h-4 w-4 rounded border-bluejp-soft text-dusty focus:ring-dusty"
                      />
                      Enable daily reminder
                    </label>
                    <input
                      type="time"
                      value={reminderTime}
                      onChange={(e) => setReminderTime(e.target.value)}
                      className="rounded-xl border border-bluejp-soft bg-ivory px-3 py-1.5 text-sm text-ink"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={saving}
                      onClick={() => handleSaveSettings()}
                    >
                      Save Reminder
                    </Button>
                  </div>
                  {saveMessage && (
                    <p className="text-xs font-semibold text-slatejp">{saveMessage}</p>
                  )}
                </div>
              </div>
            </Card>
          )}

          {/* PWA Installation & App Updates */}
          <InstallAppCard />

          {/* Web Push Notification Settings */}
          <div id="notifications" className="scroll-mt-20">
            <NotificationSettingsCard />
          </div>

          {/* XP Breakdown */}
          {stats.xp_by_source.length > 0 && (
            <Card tone="pale" className="p-6">
              <SectionHeader
                title="XP by Activity"
                subtitle="Where your study experience comes from"
              />
              <div className="space-y-3">
                {stats.xp_by_source.map((item) => (
                  <div key={item.source_type} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="uppercase text-slatejp">
                        {item.source_type}
                      </span>
                      <span className="text-dusty-deep">{item.xp.toLocaleString()} XP</span>
                    </div>
                    <ProgressBar
                      value={item.xp}
                      max={maxSourceXp}
                      tone="slate"
                      height="h-2.5"
                    />
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Living Tulumi Garden + Real-World Communication Skills (Separate from JLPT) */}
          <TulumiGardenCard
            totalXp={stats.total_xp}
            lessonsCompleted={stats.path_lessons_completed}
            kanaLearned={stats.kana_learned}
            vocabLearned={stats.vocab_learned}
            kanjiLearned={stats.kanji_learned}
            streakDays={stats.current_streak}
            conversationsCompleted={commSkills?.conversations_completed ?? 0}
          />

          <div id="communication" className="scroll-mt-20">
            {commSkills && <RealWorldSkillsPanel data={commSkills} />}
          </div>

          {/* Tulumi Botanical Growth Milestones */}
          <Card tone="sage" className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <TulumiMascot mood="happy" stage={growth.id} size={82} />
                <div>
                  <Badge tone="sage">
                    Stage {growth.stageNumber} of 5 · {growth.label} ({growth.jpLabel})
                  </Badge>
                  <h2 className="mt-1.5 text-lg font-extrabold text-ink-heading">
                    Your Tulumi Growth Stage
                  </h2>
                  <p className="mt-0.5 max-w-xl text-xs font-medium text-ink-secondary">
                    {growth.message}
                  </p>
                </div>
              </div>
              {growth.nextLabel && (
                <div className="min-w-[200px] rounded-2xl border border-sage-border bg-ivory p-3">
                  <div className="flex justify-between text-[11px] font-bold text-ink-label">
                    <span>Toward {growth.nextLabel}</span>
                    <span>{growth.progressPct}%</span>
                  </div>
                  <div className="mt-1.5">
                    <ProgressBar value={growth.progressPct} max={100} tone="sage" height="h-2" />
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-5">
              {[
                { n: 1, label: "Seed", jp: "種" },
                { n: 2, label: "Sprout", jp: "芽" },
                { n: 3, label: "Growing Tulip", jp: "つぼみ" },
                { n: 4, label: "Blooming Tulip", jp: "開花" },
                { n: 5, label: "Full Bloom", jp: "満開" },
              ].map((st) => {
                const reached = growth.stageNumber >= st.n;
                const current = growth.stageNumber === st.n;
                return (
                  <div
                    key={st.n}
                    className={`rounded-xl border p-2.5 text-center ${
                      current
                        ? "border-champagne-border bg-champagne-soft text-ink-heading shadow-xs"
                        : reached
                        ? "border-sage-border bg-ivory text-ink-heading"
                        : "border-warmgray bg-cream/70 text-ink-muted"
                    }`}
                  >
                    <div className="font-jp text-xs font-bold">{st.jp}</div>
                    <div className="text-xs font-extrabold">{st.label}</div>
                    <div className="mt-0.5 text-[10px] font-semibold">
                      {current ? (
                        "Current Stage"
                      ) : reached ? (
                        <span className="inline-flex items-center gap-0.5">
                          <CheckIcon className="h-3 w-3" />
                          Bloomed
                        </span>
                      ) : (
                        "Upcoming"
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Achievements (restrained champagne highlights) */}
          <Card tone="ivory" className="p-6">
            <SectionHeader
              title="Achievement Badges"
              subtitle={`${stats.achievements.filter((a) => a.unlocked).length} of ${stats.achievements.length} unlocked`}
            />
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {stats.achievements.map((ach) => (
                <div
                  key={ach.code}
                  className={`flex items-start gap-3.5 rounded-2xl border p-4 transition ${
                    ach.unlocked
                      ? "border-champagne bg-champagne-soft shadow-sm"
                      : "border-warmgray bg-grayblue/55 opacity-75"
                  }`}
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-bluejp-soft bg-ivory text-xl shadow-xs">
                    {ach.badge_icon}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slatejp">
                        {ach.title}
                      </span>
                      {ach.unlocked && <Badge tone="champagne">Unlocked</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-secondary">{ach.description}</p>
                    <p className="mt-1 text-[11px] font-semibold text-champagne-deep">
                      Reward: +{ach.xp_reward} XP
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
