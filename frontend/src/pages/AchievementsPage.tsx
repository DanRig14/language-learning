import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { resolveSettingsTab, SETTINGS_TABS, type SettingsTabId } from "../utils/mobileLayout";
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
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const activeTab: SettingsTabId = resolveSettingsTab(searchParams.get("tab"));
  const setActiveTab = (tab: SettingsTabId) => {
    setSearchParams(tab === "progress" ? {} : { tab }, { replace: true });
  };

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
        eyebrow="Profile & Settings · 記録・設定"
        title="Stats & Settings"
        subtitle="Track your Japanese growth, customize display & audio preferences, manage notifications, and install Tulumi."
        actions={
          stats && (
            <Badge tone="dusty">
              Lv {stats.level} · {stats.total_xp.toLocaleString()} XP
            </Badge>
          )
        }
      />

      {/* Organized 4-Tab Bar (avoids endless wall of controls on iPhone) */}
      <div
        role="tablist"
        aria-label="Profile and settings sections"
        className="mb-4 grid grid-cols-4 gap-1 rounded-2xl border border-warmgray bg-ivory p-1 shadow-subtle sm:mb-6 sm:inline-flex"
      >
        {SETTINGS_TABS.map((t) => {
          const isCurrent = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[40px] rounded-xl px-2 py-1.5 text-xs font-extrabold transition sm:px-4 ${
                isCurrent
                  ? "bg-botanical text-botanical-fg shadow-xs"
                  : "text-ink-secondary hover:bg-cream hover:text-ink-heading"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {!stats && activeTab === "progress" ? (
        <LoadingState message="Loading statistics..." />
      ) : (
        <div className="space-y-5 sm:space-y-7">
          {activeTab === "progress" && stats && (
          <>
          {/* Statistics Summary — Compact 2x2 on mobile, 4-col on desktop */}
          <section className="grid grid-cols-2 divide-x divide-y divide-warmgray/80 overflow-hidden rounded-2xl border border-warmgray bg-ivory shadow-subtle lg:grid-cols-4 lg:divide-y-0">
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

          {/* XP Breakdown */}
          {stats.xp_by_source.length > 0 && (
            <Card tone="pale" className="p-4 sm:p-6">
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
          </>
          )}

          {/* PREFERENCES TAB (Learning, Display, Japanese Script, Font Scaling, Accessibility & Audio) */}
          {activeTab === "learning" && (
            <div className="space-y-4">
              {!summary ? (
                <LoadingState message="Loading preferences..." />
              ) : (
                <Card tone="ivory" className="p-4 sm:p-6">
                  <SectionHeader
                    title="Learning &amp; Display Preferences"
                    subtitle="Personalize your daily XP goal, Japanese display, theme, and accessible text scaling"
                  />
                  <div className="grid gap-5 md:grid-cols-2">
                    <div className="space-y-4">
                      <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                          Daily XP Target
                        </label>
                        <div className="mt-2 grid grid-cols-4 gap-1 rounded-xl border border-warmgray bg-linen p-1">
                          {XP_GOALS.map((goal) => (
                            <button
                              key={goal}
                              type="button"
                              disabled={saving}
                              onClick={() => handleSaveSettings(goal)}
                              className={`min-h-[42px] rounded-lg px-2 py-1.5 text-xs font-bold transition sm:text-sm ${
                                summary.daily_xp_goal === goal
                                  ? "bg-botanical text-botanical-fg shadow-sm"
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
                          Japanese Vocabulary Display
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
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-ink-secondary">
                          Accessibility · Global Font Size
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
                                  ? "border-greenjp-border bg-greenjp-soft text-greenjp-deep shadow-sm"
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
                                  ? "border-greenjp-border bg-greenjp-soft text-greenjp-deep shadow-sm"
                                  : "border-warmgray bg-cream text-ink-secondary hover:bg-bluejp-pale hover:text-ink-heading"
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <div className="mt-2.5 rounded-2xl border border-bluejp-soft bg-cream p-3">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-ink-label">
                            Live Preview
                          </p>
                          <p className="mt-1 font-jp text-xl font-extrabold text-ink-heading sm:text-2xl">
                            こんにちは ・ 食べる ・ 日本語
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                          Legacy Reminder Schedule
                        </label>
                        <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-bluejp-soft bg-bluejp-mist p-3.5">
                          <label className="flex items-center gap-2 text-xs font-bold text-ink">
                            <input
                              type="checkbox"
                              checked={reminderEnabled}
                              onChange={(e) => setReminderEnabled(e.target.checked)}
                              className="h-4 w-4 rounded border-bluejp-soft text-botanical focus:ring-botanical"
                            />
                            Enable reminder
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
                            Save
                          </Button>
                        </div>
                        {saveMessage && (
                          <p className="text-xs font-semibold text-greenjp-deep">{saveMessage}</p>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>
              )}

              <Card tone="pale" className="p-4 sm:p-5">
                <h3 className="text-sm font-extrabold text-ink-heading">
                  Audio &amp; Motion Accessibility
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  Japanese audio plays native speaker recordings on tap with safe Japanese-only browser fallback. Tulumi also honors your device&apos;s Reduce Motion and pinch-to-zoom settings automatically.
                </p>
              </Card>
            </div>
          )}

          {/* ALERTS / NOTIFICATIONS TAB */}
          {activeTab === "notifications" && (
            <div id="notifications" className="scroll-mt-20">
              <NotificationSettingsCard />
            </div>
          )}

          {/* APP, ACCOUNT & PRIVACY TAB */}
          {activeTab === "app" && (
            <div className="space-y-4">
              <Card tone="ivory" className="p-4 sm:p-6">
                <SectionHeader
                  title="Account"
                  subtitle="Signed-in profile synced across all your devices"
                />
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warmgray bg-cream p-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-pinkjp-border bg-pinkjp-soft text-base font-extrabold uppercase text-pinkjp-text">
                      {(user?.username ?? "L").slice(0, 1)}
                    </span>
                    <div>
                      <div className="text-sm font-extrabold text-ink-heading">
                        {user?.username ?? "Learner"}
                      </div>
                      <div className="text-xs text-ink-secondary">
                        {user?.email ?? ""}
                      </div>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      logout();
                      navigate("/login", { replace: true });
                    }}
                  >
                    Log out
                  </Button>
                </div>
              </Card>

              <InstallAppCard />

              <Card tone="cream" className="p-4 sm:p-5">
                <h3 className="text-sm font-extrabold text-ink-heading">
                  Privacy &amp; Data
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  Your learning progress, XP, streaks, saved reading words, and notification subscriptions are strictly scoped to your account. Authenticated API responses are never cached in browser offline storage.
                </p>
              </Card>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
