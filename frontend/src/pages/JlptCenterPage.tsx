import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  getJlptAnalytics,
  getJlptLevelDashboard,
  getJlptMistakes,
  getJlptOverview,
  setJlptTargetLevel,
  startJlptExam,
  startJlptPractice,
  submitJlptPracticeAnswer,
  type ExamType,
  type JlptAnalyticsResponse,
  type JlptCategory,
  type JlptLevelDashboardResponse,
  type JlptMistakeItem,
  type JlptOverviewResponse,
  type JlptQuestionClient,
  type PracticeAnswerResponse,
  type PracticeFilter,
  type PracticeMode,
} from "../api/jlpt";
import { AppShell } from "../components/ui/AppShell";
import { playTulumiJapanese, stopTulumiAudio } from "../utils/tulumiAudio";

type WorkspaceTab = "roadmap" | "practice" | "exams" | "analytics";

const CATEGORY_LABELS: Record<JlptCategory, string> = {
  vocab: "Vocabulary",
  kanji: "Kanji",
  grammar: "Grammar",
  reading: "Reading",
  listening: "Listening",
};

const ALL_CATEGORIES: JlptCategory[] = ["vocab", "kanji", "grammar", "reading", "listening"];

const STATUS_BADGES: Record<string, string> = {
  not_started: "border-warmgray bg-cream text-ink-muted",
  started: "border-bluejp-soft bg-bluejp-mist text-ink-heading",
  practiced: "border-champagne-border bg-champagne-soft text-ink-heading",
  mastered: "border-sage-border bg-sage text-sage-deep",
};

const READINESS_BADGES: Record<string, string> = {
  "Exam Ready": "border-sage-border bg-sage text-sage-deep",
  "Nearly Ready": "border-champagne-border bg-champagne-soft text-ink-heading",
  "Needs More Practice": "border-bluejp-soft bg-bluejp-pale text-ink-heading",
  "Not Ready Yet": "border-warmgray bg-cream text-ink-secondary",
};

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

export function JlptCenterPage() {
  const navigate = useNavigate();

  const [overview, setOverview] = useState<JlptOverviewResponse | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<number>(5);
  const [levelDash, setLevelDash] = useState<JlptLevelDashboardResponse | null>(null);
  const [analytics, setAnalytics] = useState<JlptAnalyticsResponse | null>(null);
  const [mistakes, setMistakes] = useState<JlptMistakeItem[]>([]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("roadmap");

  const [loading, setLoading] = useState(true);
  const [levelLoading, setLevelLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingTarget, setSavingTarget] = useState(false);

  // Practice Center state
  const [practiceMode, setPracticeMode] = useState<PracticeMode>("quick");
  const [practiceCategories, setPracticeCategories] = useState<JlptCategory[]>([]);
  const [practiceDifficulty, setPracticeDifficulty] = useState<number | null>(null);
  const [practiceFilter, setPracticeFilter] = useState<PracticeFilter>("all");
  const [practiceCount, setPracticeCount] = useState<number>(8);
  const [practiceQuestions, setPracticeQuestions] = useState<JlptQuestionClient[]>([]);
  const [practiceIndex, setPracticeIndex] = useState<number>(0);
  const [practiceResult, setPracticeResult] = useState<PracticeAnswerResponse | null>(null);
  const [practiceSelectedOption, setPracticeSelectedOption] = useState<string | null>(null);
  const [practiceScore, setPracticeScore] = useState<{ correct: number; total: number; xp: number }>({
    correct: 0,
    total: 0,
    xp: 0,
  });
  const [practiceFinished, setPracticeFinished] = useState(false);
  const [practiceBusy, setPracticeBusy] = useState(false);
  const [showReadingHint, setShowReadingHint] = useState(true);
  const [audioStatus, setAudioStatus] = useState<string | null>(null);
  const [questionStartMs, setQuestionStartMs] = useState<number>(Date.now());
  const [isDailySession, setIsDailySession] = useState(false);

  // Exam Launcher state
  const [sectionExamCategory, setSectionExamCategory] = useState<JlptCategory>("vocab");
  const [customCategories, setCustomCategories] = useState<JlptCategory[]>(["vocab", "grammar"]);
  const [customCount, setCustomCount] = useState<number>(15);
  const [customMinutes, setCustomMinutes] = useState<number>(20);
  const [customMode, setCustomMode] = useState<"exam" | "practice">("exam");
  const [launchingExam, setLaunchingExam] = useState(false);

  async function loadInitial(preferredLevel?: number) {
    setLoading(true);
    setError(null);
    try {
      const ov = await getJlptOverview();
      setOverview(ov);
      const lvl = preferredLevel ?? ov.target_level;
      setSelectedLevel(lvl);
      const [ld, an, mk] = await Promise.all([
        getJlptLevelDashboard(lvl),
        getJlptAnalytics(),
        getJlptMistakes(lvl),
      ]);
      setLevelDash(ld);
      setAnalytics(an);
      setMistakes(mk);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load JLPT Preparation Center");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadInitial();
    return () => stopTulumiAudio();
  }, []);

  async function handleSelectLevel(level: number) {
    setSelectedLevel(level);
    setLevelLoading(true);
    try {
      const [ld, mk] = await Promise.all([
        getJlptLevelDashboard(level),
        getJlptMistakes(level),
      ]);
      setLevelDash(ld);
      setMistakes(mk);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load level data");
    } finally {
      setLevelLoading(false);
    }
  }

  async function handleSetTarget(level: number) {
    setSavingTarget(true);
    try {
      await setJlptTargetLevel(level);
      const ov = await getJlptOverview();
      setOverview(ov);
      await handleSelectLevel(level);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update target level");
    } finally {
      setSavingTarget(false);
    }
  }

  async function launchPractice(opts: {
    mode: PracticeMode;
    level?: number;
    categories?: JlptCategory[];
    difficulty?: number | null;
    filterBy?: PracticeFilter;
    count?: number;
  }) {
    setPracticeBusy(true);
    setError(null);
    stopTulumiAudio();
    try {
      const lvl = opts.level ?? selectedLevel;
      const res = await startJlptPractice({
        jlpt_level: lvl,
        mode: opts.mode,
        categories: opts.categories ?? [],
        difficulty: opts.difficulty ?? null,
        filter_by: opts.filterBy ?? "all",
        count: opts.count ?? 8,
      });
      setPracticeQuestions(res.questions);
      setPracticeIndex(0);
      setPracticeResult(null);
      setPracticeSelectedOption(null);
      setPracticeScore({ correct: 0, total: 0, xp: 0 });
      setPracticeFinished(false);
      setIsDailySession(opts.mode === "daily_challenge");
      setQuestionStartMs(Date.now());
      setActiveTab("practice");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start practice session");
    } finally {
      setPracticeBusy(false);
    }
  }

  async function handlePracticeSelect(optionText: string) {
    const current = practiceQuestions[practiceIndex];
    if (!current || practiceResult || practiceBusy) return;
    setPracticeBusy(true);
    setPracticeSelectedOption(optionText);
    try {
      const elapsed = Math.max(500, Date.now() - questionStartMs);
      const res = await submitJlptPracticeAnswer({
        question_id: current.id,
        selected_option_text: optionText,
        response_ms: elapsed,
        is_daily_challenge: isDailySession,
      });
      setPracticeResult(res);
      setPracticeScore((prev) => ({
        correct: prev.correct + (res.is_correct ? 1 : 0),
        total: prev.total + 1,
        xp: prev.xp + res.xp_awarded,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit answer");
    } finally {
      setPracticeBusy(false);
    }
  }

  async function handleNextPracticeQuestion() {
    stopTulumiAudio();
    setAudioStatus(null);
    if (practiceIndex + 1 >= practiceQuestions.length) {
      setPracticeFinished(true);
      // Refresh dashboard & analytics so progress updates immediately
      try {
        const [ov, ld, an, mk] = await Promise.all([
          getJlptOverview(),
          getJlptLevelDashboard(selectedLevel),
          getJlptAnalytics(),
          getJlptMistakes(selectedLevel),
        ]);
        setOverview(ov);
        setLevelDash(ld);
        setAnalytics(an);
        setMistakes(mk);
      } catch {
        // Non-fatal refresh error
      }
      return;
    }
    setPracticeIndex((i) => i + 1);
    setPracticeResult(null);
    setPracticeSelectedOption(null);
    setQuestionStartMs(Date.now());
  }

  async function handlePlayListeningAudio(text: string, reading?: string | null, rate = 1.0) {
    setAudioStatus("Playing…");
    const outcome = await playTulumiJapanese({
      text,
      reading: reading ?? undefined,
      audioType: "sentence",
      rate,
    });
    setAudioStatus(
      outcome.played
        ? outcome.isNativeHuman
          ? `Native audio (${outcome.sourceLabel})`
          : "Japanese speech synthesis"
        : "Audio unavailable on this device"
    );
  }

  async function handleStartExam(
    examType: ExamType,
    opts?: { categories?: JlptCategory[]; questionCount?: number; timeLimitMinutes?: number | null; mode?: "exam" | "practice" }
  ) {
    setLaunchingExam(true);
    setError(null);
    try {
      const attempt = await startJlptExam({
        jlpt_level: selectedLevel,
        exam_type: examType,
        mode: opts?.mode ?? "exam",
        categories: opts?.categories ?? [],
        question_count: opts?.questionCount ?? 15,
        time_limit_minutes: opts?.timeLimitMinutes ?? null,
      });
      navigate(`/jlpt/exam/${attempt.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start exam simulation");
    } finally {
      setLaunchingExam(false);
    }
  }

  const inProgressExam = useMemo(
    () => overview?.recent_exams.find((e) => e.status === "in_progress") ?? null,
    [overview]
  );

  const completedExamsForChart = useMemo(() => {
    if (!analytics) return [];
    return [...analytics.exam_history]
      .filter((e) => e.status !== "in_progress" && e.estimated_scaled_score !== null)
      .reverse()
      .slice(-8);
  }, [analytics]);

  const currentPracticeQuestion = practiceQuestions[practiceIndex] ?? null;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header & Target Switcher */}
        <section className="rounded-3xl border border-bluejp-soft bg-ivory p-6 shadow-layered">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-dusty-border bg-bluejp-pale px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-ink-heading">
                <span>JLPT Preparation Center</span>
                <span className="font-jp">日本語能力試験</span>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-ink-heading sm:text-3xl">
                Structured JLPT Readiness, N5 through N1
              </h1>
              <p className="max-w-2xl text-sm text-ink-secondary">
                Master official JLPT exam sections with adaptive practice, realistic timed mock exams,
                sectional pass checks, and automatic SRS reinforcement.
              </p>
            </div>

            {overview && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Target Level:
                </span>
                {[5, 4, 3, 2, 1].map((lvl) => {
                  const isTarget = overview.target_level === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      disabled={savingTarget}
                      onClick={() => void handleSetTarget(lvl)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                        isTarget
                          ? "border-slatejp bg-bluejp-pale text-ink-heading shadow-subtle"
                          : "border-warmgray bg-cream text-ink-secondary hover:border-dusty-border hover:text-ink-heading"
                      }`}
                    >
                      N{lvl}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Summary KPI strip */}
          {overview && (
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist/70 p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Readiness ({overview.target_code})
                </div>
                <div className="mt-1 text-sm font-extrabold text-ink-heading">
                  {overview.overall_readiness}
                </div>
              </div>
              <div className="rounded-2xl border border-warmgray bg-cream p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Overall Accuracy
                </div>
                <div className="mt-1 text-lg font-extrabold text-ink-heading">
                  {overview.overall_accuracy_pct}%
                </div>
                <div className="text-[11px] text-ink-muted">
                  {overview.total_questions_answered} answered
                </div>
              </div>
              <div className="rounded-2xl border border-warmgray bg-cream p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Study Streak
                </div>
                <div className="mt-1 text-lg font-extrabold text-ink-heading">
                  {overview.study_streak}d
                </div>
                <div className="text-[11px] text-ink-muted">
                  Daily JLPT: {overview.daily_challenge_streak}d
                </div>
              </div>
              <div className="rounded-2xl border border-sage-border bg-sage/45 p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sage-deep">
                  Strongest Skill
                </div>
                <div className="mt-1 text-sm font-extrabold capitalize text-ink-heading">
                  {overview.strongest_skill ?? "Start practicing"}
                </div>
              </div>
              <div className="rounded-2xl border border-tulip-border bg-tulip/45 p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-ink-heading">
                  Focus Area
                </div>
                <div className="mt-1 text-sm font-extrabold capitalize text-ink-heading">
                  {overview.weakest_skill ?? "Take diagnostic"}
                </div>
              </div>
              <div className="rounded-2xl border border-champagne-border bg-champagne-soft p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-ink-heading">
                  Question Bank
                </div>
                <div className="mt-1 text-lg font-extrabold text-ink-heading">
                  {overview.total_question_bank_size}
                </div>
                <div className="text-[11px] text-ink-secondary">N5–N1 verified items</div>
              </div>
            </div>
          )}

          {/* Quick Actions: Daily Challenge & Resume In-Progress Exam */}
          {overview && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={practiceBusy}
                onClick={() =>
                  void launchPractice({
                    mode: "daily_challenge",
                    level: overview.target_level,
                    count: 5,
                  })
                }
                className="rounded-xl border border-champagne-border bg-champagne-soft px-4 py-2 text-xs font-extrabold text-ink-heading transition hover:bg-champagne"
              >
                {overview.daily_challenge_completed_today
                  ? "Replay Daily JLPT Challenge (Completed Today)"
                  : `Start Daily ${overview.target_code} Challenge (5 Qs)`}
              </button>
              <button
                type="button"
                disabled={launchingExam}
                onClick={() =>
                  void handleStartExam("diagnostic", { questionCount: 12, timeLimitMinutes: 15 })
                }
                className="rounded-xl border border-dusty-border bg-bluejp-pale px-4 py-2 text-xs font-extrabold text-ink-heading transition hover:bg-dusty"
              >
                Take N{selectedLevel} Short Diagnostic (15m)
              </button>
              {inProgressExam && (
                <button
                  type="button"
                  onClick={() => navigate(`/jlpt/exam/${inProgressExam.id}`)}
                  className="rounded-xl border border-sage-border bg-sage px-4 py-2 text-xs font-extrabold text-sage-deep transition hover:opacity-90"
                >
                  Resume In-Progress {inProgressExam.code} Exam →
                </button>
              )}
            </div>
          )}
        </section>

        {error && (
          <div className="rounded-2xl border border-tulip-border bg-tulip/50 px-4 py-3 text-sm font-bold text-ink-heading">
            {error}
          </div>
        )}

        {loading && !overview ? (
          <div className="rounded-3xl border border-warmgray bg-ivory p-10 text-center text-sm font-bold text-ink-secondary">
            Loading JLPT Preparation Center…
          </div>
        ) : (
          overview && (
            <>
              {/* 5 Level Cards (N5 through N1) */}
              <section aria-label="JLPT Proficiency Levels">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-ink-heading">
                    JLPT Proficiency Levels (N5 → N1)
                  </h2>
                  <span className="text-xs font-medium text-ink-muted">
                    Select any level to open its roadmap, practice bank, and mock exams
                  </span>
                </div>
                <div className="no-scrollbar -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible xl:grid-cols-5">
                  {overview.levels.map((lvl) => {
                    const isSelected = selectedLevel === lvl.level;
                    const badgeClass =
                      READINESS_BADGES[lvl.readiness_status] ??
                      "border-warmgray bg-cream text-ink-secondary";
                    return (
                      <button
                        key={lvl.code}
                        type="button"
                        onClick={() => void handleSelectLevel(lvl.level)}
                        className={`flex w-[220px] shrink-0 flex-col rounded-2xl border p-3.5 text-left transition sm:w-auto sm:p-4 ${
                          isSelected
                            ? "border-slatejp bg-bluejp-pale/80 shadow-layered"
                            : "border-warmgray bg-ivory hover:border-dusty-border hover:bg-bluejp-mist/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xl font-extrabold text-ink-heading">{lvl.code}</span>
                          <span
                            className={`rounded-lg border px-2 py-0.5 text-[10px] font-extrabold ${badgeClass}`}
                          >
                            {lvl.readiness_status}
                          </span>
                        </div>
                        <div className="mt-1 text-xs font-bold text-ink-heading">
                          {lvl.difficulty_label}
                        </div>
                        <div className="mt-0.5 text-[11px] text-ink-secondary line-clamp-2">
                          {lvl.description}
                        </div>

                        <div className="mt-3 space-y-1.5 text-[11px]">
                          {(
                            [
                              ["Vocab", lvl.vocab_progress_pct],
                              ["Kanji", lvl.kanji_progress_pct],
                              ["Grammar", lvl.grammar_progress_pct],
                              ["Reading", lvl.reading_progress_pct],
                              ["Listening", lvl.listening_progress_pct],
                            ] as const
                          ).map(([label, pct]) => (
                            <div key={label} className="flex items-center gap-2">
                              <span className="w-14 shrink-0 font-bold text-ink-secondary">
                                {label}
                              </span>
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-warmgray/70">
                                <div
                                  className="h-full rounded-full bg-slatejp transition-all"
                                  style={{ width: `${Math.min(100, pct)}%` }}
                                />
                              </div>
                              <span className="w-7 text-right font-bold text-ink-muted">{pct}%</span>
                            </div>
                          ))}
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-warmgray/70 pt-2 text-[11px] font-bold text-ink-muted">
                          <span>Pass: {lvl.overall_pass_score}/180</span>
                          <span>{lvl.question_bank_count} Qs</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Workspace Navigation Tabs */}
              <section className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-warmgray pb-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-ink-heading">
                      JLPT N{selectedLevel} Workspace
                      {levelDash ? ` · ${levelDash.card.difficulty_label}` : ""}
                    </h2>
                    {levelDash && (
                      <p className="text-xs text-ink-secondary">
                        Est. scope: {levelDash.card.estimated_vocab_scope} ·{" "}
                        {levelDash.card.estimated_kanji_scope} · Official duration:{" "}
                        {levelDash.card.total_minutes} min
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5" role="tablist">
                    {(
                      [
                        ["roadmap", "Study Roadmap & Exam Guide"],
                        ["practice", "Practice Center"],
                        ["exams", "Exam Simulator"],
                        ["analytics", "Analytics & History"],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === id}
                        onClick={() => setActiveTab(id)}
                        className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
                          activeTab === id
                            ? "border-slatejp bg-bluejp-pale text-ink-heading"
                            : "border-warmgray bg-cream text-ink-secondary hover:border-dusty-border hover:text-ink-heading"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {levelLoading ? (
                  <div className="py-10 text-center text-sm font-bold text-ink-secondary">
                    Loading N{selectedLevel} curriculum…
                  </div>
                ) : (
                  <>
                    {/* TAB 1: STUDY ROADMAP & OFFICIAL EXAM STRUCTURE */}
                    {activeTab === "roadmap" && levelDash && (
                      <div className="mt-5 space-y-6">
                        {/* Adaptive Recommendations */}
                        {levelDash.recommendations.length > 0 && (
                          <div className="grid gap-3 md:grid-cols-2">
                            {levelDash.recommendations.map((rec, idx) => (
                              <div
                                key={idx}
                                className="flex flex-col justify-between rounded-2xl border border-bluejp-soft bg-bluejp-mist/75 p-4"
                              >
                                <div>
                                  <div className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                                    Adaptive Recommendation
                                  </div>
                                  <h3 className="mt-1 text-sm font-extrabold text-ink-heading">
                                    {rec.title}
                                  </h3>
                                  <p className="mt-1 text-xs text-ink-secondary">{rec.message}</p>
                                </div>
                                <div className="mt-3 flex flex-wrap gap-2">
                                  <Link
                                    to={rec.action_route}
                                    className="rounded-xl border border-dusty-border bg-ivory px-3 py-1.5 text-xs font-extrabold text-ink-heading hover:bg-bluejp-pale"
                                  >
                                    {rec.action_label} →
                                  </Link>
                                  {rec.category &&
                                    ALL_CATEGORIES.includes(rec.category as JlptCategory) && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void launchPractice({
                                            mode: "focused",
                                            level: rec.level,
                                            categories: [rec.category as JlptCategory],
                                            count: 8,
                                          })
                                        }
                                        className="rounded-xl border border-sage-border bg-sage px-3 py-1.5 text-xs font-extrabold text-sage-deep"
                                      >
                                        Drill {CATEGORY_LABELS[rec.category as JlptCategory]}
                                      </button>
                                    )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* 6-Step Study Roadmap */}
                        <div>
                          <h3 className="text-sm font-extrabold text-ink-heading">
                            N{selectedLevel} Structured Study Roadmap
                          </h3>
                          <p className="mt-0.5 text-xs text-ink-secondary">
                            Each milestone connects directly to Tulumi&apos;s Vocabulary, Kanji,
                            Grammar, Reading, and Listening modules plus focused JLPT drills.
                          </p>
                          <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                            {levelDash.roadmap.map((step, i) => (
                              <div
                                key={step.step}
                                className="flex flex-col justify-between rounded-2xl border border-warmgray bg-cream p-4"
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-extrabold text-ink-muted">
                                      Step {i + 1}
                                    </span>
                                    <span
                                      className={`rounded-lg border px-2 py-0.5 text-[10px] font-extrabold capitalize ${
                                        STATUS_BADGES[step.status] ?? STATUS_BADGES.not_started
                                      }`}
                                    >
                                      {step.status.replace("_", " ")}
                                    </span>
                                  </div>
                                  <h4 className="mt-1.5 text-sm font-extrabold text-ink-heading">
                                    {step.title}
                                  </h4>
                                  <p className="mt-1 text-xs text-ink-secondary">
                                    {step.objective}
                                  </p>
                                  <div className="mt-3 flex items-center gap-2">
                                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-warmgray/80">
                                      <div
                                        className="h-full rounded-full bg-slatejp"
                                        style={{ width: `${step.progress_pct}%` }}
                                      />
                                    </div>
                                    <span className="text-xs font-extrabold text-ink-heading">
                                      {step.progress_pct}%
                                    </span>
                                  </div>
                                </div>
                                <div className="mt-3 flex flex-wrap gap-2 border-t border-warmgray/70 pt-3">
                                  <Link
                                    to={step.tulumi_route}
                                    className="rounded-lg border border-warmgray bg-ivory px-2.5 py-1 text-[11px] font-extrabold text-ink-heading hover:border-dusty-border"
                                  >
                                    Study in Tulumi
                                  </Link>
                                  {step.practice_category === "exam" ? (
                                    <button
                                      type="button"
                                      onClick={() => setActiveTab("exams")}
                                      className="rounded-lg border border-dusty-border bg-bluejp-pale px-2.5 py-1 text-[11px] font-extrabold text-ink-heading"
                                    >
                                      Open Exam Simulator
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void launchPractice({
                                          mode: "focused",
                                          categories: [step.practice_category as JlptCategory],
                                          count: 8,
                                        })
                                      }
                                      className="rounded-lg border border-dusty-border bg-bluejp-pale px-2.5 py-1 text-[11px] font-extrabold text-ink-heading"
                                    >
                                      JLPT Drill
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Official Japan Foundation / JEES Exam Structure */}
                        <div className="grid gap-4 lg:grid-cols-2">
                          <div className="rounded-2xl border border-warmgray bg-cream p-4">
                            <h3 className="text-sm font-extrabold text-ink-heading">
                              Official N{selectedLevel} Test Sections &amp; Timing
                            </h3>
                            <p className="mt-0.5 text-[11px] text-ink-muted">
                              Per Japan Foundation / JEES official JLPT guidelines (Total:{" "}
                              {levelDash.card.total_minutes} minutes)
                            </p>
                            <div className="mt-3 space-y-2">
                              {levelDash.test_sections.map((sec) => (
                                <div
                                  key={sec.key}
                                  className="flex items-center justify-between rounded-xl border border-warmgray/80 bg-ivory px-3 py-2 text-xs"
                                >
                                  <span className="font-bold text-ink-heading">{sec.label}</span>
                                  <span className="font-extrabold text-ink-secondary">
                                    {sec.minutes} min
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="rounded-2xl border border-warmgray bg-cream p-4">
                            <h3 className="text-sm font-extrabold text-ink-heading">
                              Official N{selectedLevel} Passing Requirements
                            </h3>
                            <p className="mt-0.5 text-[11px] text-ink-muted">
                              Must pass BOTH overall ({levelDash.card.overall_pass_score}/180) AND
                              every sectional minimum:
                            </p>
                            <div className="mt-3 space-y-2">
                              {levelDash.scoring_sections.map((sec) => (
                                <div
                                  key={sec.key}
                                  className="flex items-center justify-between rounded-xl border border-warmgray/80 bg-ivory px-3 py-2 text-xs"
                                >
                                  <span className="font-bold text-ink-heading">{sec.label}</span>
                                  <span className="font-extrabold text-ink-secondary">
                                    Min {sec.min_pass} / {sec.max_points} pts
                                  </span>
                                </div>
                              ))}
                            </div>
                            <p className="mt-3 text-[11px] text-ink-muted">
                              Note: The Japan Foundation does not publish an official exhaustive
                              vocabulary or kanji list. Scope ranges are widely used educational
                              estimates, and mock exam scores are simulated estimates rather than
                              official IRT scaled scores.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TAB 2: PRACTICE CENTER (ALL 6 MODES) */}
                    {activeTab === "practice" && (
                      <div className="mt-5 space-y-5">
                        {/* Mode Launchers */}
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <button
                            type="button"
                            disabled={practiceBusy}
                            onClick={() =>
                              void launchPractice({ mode: "quick", count: 8 })
                            }
                            className="rounded-2xl border border-bluejp-soft bg-bluejp-mist/80 p-4 text-left transition hover:border-slatejp"
                          >
                            <div className="text-sm font-extrabold text-ink-heading">
                              1. Quick Practice
                            </div>
                            <p className="mt-1 text-xs text-ink-secondary">
                              8 balanced N{selectedLevel} questions prioritized for unseen and weak
                              items.
                            </p>
                          </button>

                          <button
                            type="button"
                            disabled={practiceBusy}
                            onClick={() =>
                              void launchPractice({ mode: "mixed", count: 12 })
                            }
                            className="rounded-2xl border border-warmgray bg-cream p-4 text-left transition hover:border-slatejp"
                          >
                            <div className="text-sm font-extrabold text-ink-heading">
                              2. Mixed Practice
                            </div>
                            <p className="mt-1 text-xs text-ink-secondary">
                              12 questions blending Vocabulary, Kanji, Grammar, Reading, and
                              Listening.
                            </p>
                          </button>

                          <button
                            type="button"
                            disabled={practiceBusy}
                            onClick={() =>
                              void launchPractice({ mode: "weak_area", count: 10 })
                            }
                            className="rounded-2xl border border-tulip-border bg-tulip/40 p-4 text-left transition hover:border-slatejp"
                          >
                            <div className="text-sm font-extrabold text-ink-heading">
                              3. Weak-Area Practice
                            </div>
                            <p className="mt-1 text-xs text-ink-secondary">
                              Automatically targets your lowest-accuracy N{selectedLevel} skills and
                              missed items.
                            </p>
                          </button>

                          <button
                            type="button"
                            disabled={practiceBusy}
                            onClick={() =>
                              void launchPractice({
                                mode: "focused",
                                filterBy: "incorrect",
                                count: 10,
                              })
                            }
                            className="rounded-2xl border border-warmgray bg-cream p-4 text-left transition hover:border-slatejp"
                          >
                            <div className="text-sm font-extrabold text-ink-heading">
                              4. Review Mistakes ({mistakes.length})
                            </div>
                            <p className="mt-1 text-xs text-ink-secondary">
                              Retry previously missed JLPT questions until you master them.
                            </p>
                          </button>

                          <button
                            type="button"
                            disabled={practiceBusy}
                            onClick={() =>
                              void launchPractice({ mode: "daily_challenge", count: 5 })
                            }
                            className="rounded-2xl border border-champagne-border bg-champagne-soft p-4 text-left transition hover:border-slatejp"
                          >
                            <div className="text-sm font-extrabold text-ink-heading">
                              5. Daily JLPT Challenge
                            </div>
                            <p className="mt-1 text-xs text-ink-secondary">
                              5 curated N{selectedLevel} questions to build your daily JLPT streak.
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => setPracticeMode("focused")}
                            className="rounded-2xl border border-sage-border bg-sage/45 p-4 text-left transition hover:border-slatejp"
                          >
                            <div className="text-sm font-extrabold text-ink-heading">
                              6. Focused Custom Filters ↓
                            </div>
                            <p className="mt-1 text-xs text-ink-secondary">
                              Filter by exact category, difficulty (1–3), and mastery status below.
                            </p>
                          </button>
                        </div>

                        {/* Focused Practice Controls */}
                        <div className="rounded-2xl border border-warmgray bg-cream p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                              Focused Practice Filters (N{selectedLevel})
                            </h3>
                            <button
                              type="button"
                              disabled={practiceBusy}
                              onClick={() =>
                                void launchPractice({
                                  mode: "focused",
                                  categories: practiceCategories,
                                  difficulty: practiceDifficulty,
                                  filterBy: practiceFilter,
                                  count: practiceCount,
                                })
                              }
                              className="rounded-xl border border-slatejp bg-bluejp-pale px-4 py-1.5 text-xs font-extrabold text-ink-heading hover:bg-dusty"
                            >
                              Start Focused Session ({practiceCount} Qs)
                            </button>
                          </div>

                          <div className="mt-3 grid gap-3 md:grid-cols-3">
                            <div>
                              <div className="mb-1 text-[11px] font-bold text-ink-secondary">
                                Categories (empty = all)
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {ALL_CATEGORIES.map((cat) => {
                                  const on = practiceCategories.includes(cat);
                                  return (
                                    <button
                                      key={cat}
                                      type="button"
                                      onClick={() =>
                                        setPracticeCategories((prev) =>
                                          on ? prev.filter((c) => c !== cat) : [...prev, cat]
                                        )
                                      }
                                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                                        on
                                          ? "border-slatejp bg-bluejp-pale text-ink-heading"
                                          : "border-warmgray bg-ivory text-ink-secondary"
                                      }`}
                                    >
                                      {CATEGORY_LABELS[cat]}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div>
                              <div className="mb-1 text-[11px] font-bold text-ink-secondary">
                                Mastery Filter
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {(["all", "unseen", "incorrect", "mastered"] as const).map((f) => (
                                  <button
                                    key={f}
                                    type="button"
                                    onClick={() => setPracticeFilter(f)}
                                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold capitalize ${
                                      practiceFilter === f
                                        ? "border-slatejp bg-bluejp-pale text-ink-heading"
                                        : "border-warmgray bg-ivory text-ink-secondary"
                                    }`}
                                  >
                                    {f}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="flex items-end gap-3">
                              <label className="flex-1 text-[11px] font-bold text-ink-secondary">
                                Difficulty
                                <select
                                  value={practiceDifficulty ?? ""}
                                  onChange={(e) =>
                                    setPracticeDifficulty(
                                      e.target.value ? Number(e.target.value) : null
                                    )
                                  }
                                  className="mt-1 w-full rounded-lg border border-warmgray bg-ivory px-2.5 py-1.5 text-xs font-bold text-ink-heading"
                                >
                                  <option value="">All difficulties</option>
                                  <option value="1">Standard (1)</option>
                                  <option value="2">Moderate (2)</option>
                                  <option value="3">Challenging (3)</option>
                                </select>
                              </label>
                              <label className="w-24 text-[11px] font-bold text-ink-secondary">
                                Questions
                                <select
                                  value={practiceCount}
                                  onChange={(e) => setPracticeCount(Number(e.target.value))}
                                  className="mt-1 w-full rounded-lg border border-warmgray bg-ivory px-2.5 py-1.5 text-xs font-bold text-ink-heading"
                                >
                                  {[5, 8, 10, 15, 20].map((n) => (
                                    <option key={n} value={n}>
                                      {n}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>
                          </div>
                        </div>

                        {/* Active Practice Runner */}
                        {practiceQuestions.length > 0 && !practiceFinished && currentPracticeQuestion && (
                          <div className="rounded-3xl border border-bluejp-soft bg-ivory p-5 shadow-layered">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warmgray pb-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-lg border border-dusty-border bg-bluejp-pale px-2.5 py-0.5 text-xs font-extrabold text-ink-heading">
                                  N{currentPracticeQuestion.jlpt_level} ·{" "}
                                  {CATEGORY_LABELS[currentPracticeQuestion.category]}
                                </span>
                                <span className="text-xs font-bold text-ink-muted">
                                  {currentPracticeQuestion.topic}
                                </span>
                              </div>
                              <span className="text-xs font-extrabold text-ink-heading">
                                Question {practiceIndex + 1} / {practiceQuestions.length}
                              </span>
                            </div>

                            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-warmgray/70">
                              <div
                                className="h-full rounded-full bg-slatejp transition-all"
                                style={{
                                  width: `${((practiceIndex + 1) / practiceQuestions.length) * 100}%`,
                                }}
                              />
                            </div>

                            {/* Reading Passage */}
                            {currentPracticeQuestion.passage && (
                              <div className="mt-4 rounded-2xl border border-warmgray bg-cream p-4">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="text-xs font-extrabold text-ink-heading">
                                    {currentPracticeQuestion.passage_title ?? "Reading Passage"}
                                  </div>
                                  {currentPracticeQuestion.passage_reading && (
                                    <button
                                      type="button"
                                      onClick={() => setShowReadingHint((v) => !v)}
                                      className="rounded-lg border border-warmgray bg-ivory px-2.5 py-1 text-[11px] font-bold text-ink-secondary"
                                    >
                                      {showReadingHint ? "Hide Reading" : "Show Reading"}
                                    </button>
                                  )}
                                </div>
                                <p className="mt-2 whitespace-pre-line font-jp text-base leading-relaxed text-ink-heading">
                                  {currentPracticeQuestion.passage}
                                </p>
                                {showReadingHint && currentPracticeQuestion.passage_reading && (
                                  <p className="mt-2 border-t border-warmgray/70 pt-2 font-jp text-xs leading-relaxed text-ink-secondary">
                                    {currentPracticeQuestion.passage_reading}
                                  </p>
                                )}
                              </div>
                            )}

                            {/* Listening Audio Player */}
                            {currentPracticeQuestion.audio_text && (
                              <div className="mt-4 rounded-2xl border border-bluejp-soft bg-bluejp-mist/80 p-4">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handlePlayListeningAudio(
                                        currentPracticeQuestion.audio_text!,
                                        currentPracticeQuestion.audio_reading,
                                        1.0
                                      )
                                    }
                                    className="rounded-xl border border-slatejp bg-bluejp-pale px-4 py-2 text-xs font-extrabold text-ink-heading hover:bg-dusty"
                                  >
                                    Play Audio (1.0x)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handlePlayListeningAudio(
                                        currentPracticeQuestion.audio_text!,
                                        currentPracticeQuestion.audio_reading,
                                        0.8
                                      )
                                    }
                                    className="rounded-xl border border-warmgray bg-ivory px-3 py-2 text-xs font-bold text-ink-heading hover:border-dusty-border"
                                  >
                                    Slow (0.8x)
                                  </button>
                                  {audioStatus && (
                                    <span className="text-xs font-medium text-ink-secondary">
                                      {audioStatus}
                                    </span>
                                  )}
                                </div>
                                {practiceResult && (
                                  <div className="mt-3 border-t border-bluejp-soft pt-2 text-xs text-ink-secondary">
                                    <span className="font-extrabold text-ink-heading">
                                      Transcript:{" "}
                                    </span>
                                    <span className="font-jp">{currentPracticeQuestion.audio_text}</span>
                                  </div>
                                )}
                              </div>
                            )}

                            <h3 className="mt-4 font-jp text-lg font-extrabold leading-relaxed text-ink-heading">
                              {currentPracticeQuestion.prompt}
                            </h3>

                            {/* Answer Options */}
                            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                              {currentPracticeQuestion.options.map((opt, idx) => {
                                const isChosen = practiceSelectedOption === opt;
                                const isCorrectOpt =
                                  practiceResult?.correct_option_text === opt;
                                let cls =
                                  "border-warmgray bg-cream text-ink-heading hover:border-slatejp hover:bg-bluejp-mist";
                                if (practiceResult) {
                                  if (isCorrectOpt) {
                                    cls = "border-sage-border bg-sage text-sage-deep";
                                  } else if (isChosen && !practiceResult.is_correct) {
                                    cls = "border-tulip-border bg-tulip text-ink-heading";
                                  } else {
                                    cls = "border-warmgray bg-cream/60 text-ink-muted";
                                  }
                                }
                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    disabled={Boolean(practiceResult) || practiceBusy}
                                    onClick={() => void handlePracticeSelect(opt)}
                                    className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-left font-jp text-sm font-bold transition ${cls}`}
                                  >
                                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-warmgray bg-ivory text-xs font-extrabold text-ink-heading">
                                      {idx + 1}
                                    </span>
                                    <span>{opt}</span>
                                  </button>
                                );
                              })}
                            </div>

                            {/* Immediate Feedback & SRS Reinforcement */}
                            {practiceResult && (
                              <div className="mt-4 space-y-3 rounded-2xl border border-bluejp-soft bg-bluejp-mist/70 p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span
                                    className={`rounded-lg border px-2.5 py-1 text-xs font-extrabold ${
                                      practiceResult.is_correct
                                        ? "border-sage-border bg-sage text-sage-deep"
                                        : "border-tulip-border bg-tulip text-ink-heading"
                                    }`}
                                  >
                                    {practiceResult.is_correct
                                      ? `Correct · +${practiceResult.xp_awarded} XP`
                                      : `Incorrect · Correct answer: ${practiceResult.correct_option_text}`}
                                  </span>
                                  {practiceResult.reinforced_srs_items.length > 0 && (
                                    <span className="rounded-lg border border-champagne-border bg-champagne-soft px-2.5 py-1 text-[11px] font-bold text-ink-heading">
                                      Queued for SRS review:{" "}
                                      {practiceResult.reinforced_srs_items.join(", ")}
                                    </span>
                                  )}
                                </div>
                                <p className="text-sm leading-relaxed text-ink-heading">
                                  {practiceResult.explanation}
                                </p>
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                                    {practiceResult.related_vocab.map((v) => (
                                      <Link
                                        key={v}
                                        to="/vocab"
                                        className="rounded-md border border-warmgray bg-ivory px-2 py-0.5 font-jp font-bold text-ink-secondary hover:text-ink-heading"
                                      >
                                        Vocab: {v}
                                      </Link>
                                    ))}
                                    {practiceResult.related_kanji.map((k) => (
                                      <Link
                                        key={k}
                                        to="/kanji"
                                        className="rounded-md border border-warmgray bg-ivory px-2 py-0.5 font-jp font-bold text-ink-secondary hover:text-ink-heading"
                                      >
                                        Kanji: {k}
                                      </Link>
                                    ))}
                                    {practiceResult.related_grammar && (
                                      <Link
                                        to="/grammar"
                                        className="rounded-md border border-warmgray bg-ivory px-2 py-0.5 font-jp font-bold text-ink-secondary hover:text-ink-heading"
                                      >
                                        Grammar: {practiceResult.related_grammar}
                                      </Link>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => void handleNextPracticeQuestion()}
                                    className="rounded-xl border border-slatejp bg-bluejp-pale px-5 py-2 text-xs font-extrabold text-ink-heading hover:bg-dusty"
                                  >
                                    {practiceIndex + 1 >= practiceQuestions.length
                                      ? "Finish Session"
                                      : "Next Question →"}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Practice Session Summary */}
                        {practiceFinished && (
                          <div className="rounded-3xl border border-sage-border bg-sage/40 p-6 text-center">
                            <div className="text-xs font-extrabold uppercase tracking-wider text-sage-deep">
                              Practice Complete
                            </div>
                            <h3 className="mt-1 text-2xl font-extrabold text-ink-heading">
                              {practiceScore.correct} / {practiceScore.total} Correct (
                              {practiceScore.total > 0
                                ? Math.round((practiceScore.correct / practiceScore.total) * 100)
                                : 0}
                              %)
                            </h3>
                            <p className="mt-1 text-sm font-bold text-ink-secondary">
                              Earned +{practiceScore.xp} XP · Progress and adaptive weights updated
                            </p>
                            <div className="mt-4 flex flex-wrap justify-center gap-3">
                              <button
                                type="button"
                                onClick={() =>
                                  void launchPractice({ mode: practiceMode, count: 8 })
                                }
                                className="rounded-xl border border-slatejp bg-bluejp-pale px-4 py-2 text-xs font-extrabold text-ink-heading"
                              >
                                Practice Again
                              </button>
                              <button
                                type="button"
                                onClick={() => setActiveTab("exams")}
                                className="rounded-xl border border-warmgray bg-ivory px-4 py-2 text-xs font-extrabold text-ink-heading"
                              >
                                Try Exam Simulator
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Mistake Notebook Preview */}
                        {mistakes.length > 0 && (
                          <div className="rounded-2xl border border-warmgray bg-cream p-4">
                            <div className="flex items-center justify-between">
                              <h3 className="text-sm font-extrabold text-ink-heading">
                                Recent N{selectedLevel} JLPT Mistakes ({mistakes.length})
                              </h3>
                              <button
                                type="button"
                                onClick={() =>
                                  void launchPractice({
                                    mode: "focused",
                                    filterBy: "incorrect",
                                    count: Math.min(15, Math.max(5, mistakes.length)),
                                  })
                                }
                                className="rounded-lg border border-tulip-border bg-tulip px-3 py-1 text-xs font-extrabold text-ink-heading"
                              >
                                Drill Missed Questions
                              </button>
                            </div>
                            <div className="mt-3 space-y-2">
                              {mistakes.slice(0, 5).map((m) => (
                                <div
                                  key={m.question_id}
                                  className="rounded-xl border border-warmgray/80 bg-ivory p-3 text-xs"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-extrabold uppercase text-ink-muted">
                                      N{m.jlpt_level} · {m.category}
                                    </span>
                                    <span className="font-bold text-ink-secondary">
                                      Accuracy: {m.accuracy_pct}% ({m.attempts} tries)
                                    </span>
                                  </div>
                                  <p className="mt-1 font-jp font-bold text-ink-heading">
                                    {m.prompt}
                                  </p>
                                  <p className="mt-1 text-ink-secondary">
                                    Answer:{" "}
                                    <span className="font-jp font-extrabold text-ink-heading">
                                      {m.correct_answer}
                                    </span>{" "}
                                    — {m.explanation}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* TAB 3: EXAM SIMULATOR LAUNCHER */}
                    {activeTab === "exams" && levelDash && (
                      <div className="mt-5 space-y-5">
                        <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist/70 p-4 text-xs text-ink-secondary">
                          <span className="font-extrabold text-ink-heading">
                            Realistic JLPT Exam Simulator:
                          </span>{" "}
                          Correct answers and explanations remain hidden until you submit. Progress
                          saves automatically so refreshing never loses your work. Official
                          sectional minimum passing thresholds are enforced during grading.
                        </div>

                        <div className="grid gap-4 md:grid-cols-2">
                          {/* Official-Format Full Mock Exam */}
                          <div className="flex flex-col justify-between rounded-2xl border border-slatejp/60 bg-bluejp-pale/50 p-5">
                            <div>
                              <span className="rounded-lg border border-slatejp bg-ivory px-2.5 py-0.5 text-[11px] font-extrabold text-ink-heading">
                                Official Structure
                              </span>
                              <h3 className="mt-2 text-base font-extrabold text-ink-heading">
                                Full N{selectedLevel} Mock Exam
                              </h3>
                              <p className="mt-1 text-xs text-ink-secondary">
                                Uses official Japan Foundation N{selectedLevel} section structure (
                                {levelDash.card.total_minutes} min), listening replay limits, and
                                sectional minimum pass checks ({levelDash.card.overall_pass_score}
                                /180 simulated pass threshold).
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={launchingExam}
                              onClick={() =>
                                void handleStartExam("full_mock", {
                                  questionCount: 30,
                                  mode: "exam",
                                })
                              }
                              className="mt-4 w-full rounded-xl border border-slatejp bg-ivory px-4 py-2.5 text-xs font-extrabold text-ink-heading hover:bg-bluejp-pale"
                            >
                              {launchingExam ? "Preparing Exam…" : `Launch Full N${selectedLevel} Mock Exam`}
                            </button>
                          </div>

                          {/* Short Diagnostic */}
                          <div className="flex flex-col justify-between rounded-2xl border border-warmgray bg-cream p-5">
                            <div>
                              <span className="rounded-lg border border-warmgray bg-ivory px-2.5 py-0.5 text-[11px] font-extrabold text-ink-secondary">
                                15 Minutes · 12 Questions
                              </span>
                              <h3 className="mt-2 text-base font-extrabold text-ink-heading">
                                Short N{selectedLevel} Diagnostic
                              </h3>
                              <p className="mt-1 text-xs text-ink-secondary">
                                Quickly gauge your readiness across Vocab, Kanji, Grammar, Reading,
                                and Listening to unlock tailored study recommendations.
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={launchingExam}
                              onClick={() =>
                                void handleStartExam("diagnostic", {
                                  questionCount: 12,
                                  timeLimitMinutes: 15,
                                  mode: "exam",
                                })
                              }
                              className="mt-4 w-full rounded-xl border border-dusty-border bg-bluejp-pale px-4 py-2.5 text-xs font-extrabold text-ink-heading hover:bg-dusty"
                            >
                              Start Short Diagnostic
                            </button>
                          </div>

                          {/* Timed Practice Exam */}
                          <div className="flex flex-col justify-between rounded-2xl border border-warmgray bg-cream p-5">
                            <div>
                              <span className="rounded-lg border border-warmgray bg-ivory px-2.5 py-0.5 text-[11px] font-extrabold text-ink-secondary">
                                25 Minutes · 20 Questions
                              </span>
                              <h3 className="mt-2 text-base font-extrabold text-ink-heading">
                                Timed Practice Exam
                              </h3>
                              <p className="mt-1 text-xs text-ink-secondary">
                                Mid-length timed exam for building test-day stamina and pacing
                                without committing to a full sitting.
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={launchingExam}
                              onClick={() =>
                                void handleStartExam("timed_practice", {
                                  questionCount: 20,
                                  timeLimitMinutes: 25,
                                  mode: "exam",
                                })
                              }
                              className="mt-4 w-full rounded-xl border border-dusty-border bg-bluejp-pale px-4 py-2.5 text-xs font-extrabold text-ink-heading hover:bg-dusty"
                            >
                              Start Timed Practice Exam
                            </button>
                          </div>

                          {/* Individual Section Exam */}
                          <div className="flex flex-col justify-between rounded-2xl border border-warmgray bg-cream p-5">
                            <div>
                              <span className="rounded-lg border border-warmgray bg-ivory px-2.5 py-0.5 text-[11px] font-extrabold text-ink-secondary">
                                Single-Section Focus
                              </span>
                              <h3 className="mt-2 text-base font-extrabold text-ink-heading">
                                Individual Section Exam
                              </h3>
                              <p className="mt-1 text-xs text-ink-secondary">
                                Test one skill under exam conditions.
                              </p>
                              <div className="mt-3 flex flex-wrap gap-1.5">
                                {ALL_CATEGORIES.map((cat) => (
                                  <button
                                    key={cat}
                                    type="button"
                                    onClick={() => setSectionExamCategory(cat)}
                                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                                      sectionExamCategory === cat
                                        ? "border-slatejp bg-bluejp-pale text-ink-heading"
                                        : "border-warmgray bg-ivory text-ink-secondary"
                                    }`}
                                  >
                                    {CATEGORY_LABELS[cat]}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={launchingExam}
                              onClick={() =>
                                void handleStartExam("section", {
                                  categories: [sectionExamCategory],
                                  questionCount: 10,
                                  timeLimitMinutes: 15,
                                  mode: "exam",
                                })
                              }
                              className="mt-4 w-full rounded-xl border border-dusty-border bg-bluejp-pale px-4 py-2.5 text-xs font-extrabold text-ink-heading hover:bg-dusty"
                            >
                              Start {CATEGORY_LABELS[sectionExamCategory]} Section Exam
                            </button>
                          </div>
                        </div>

                        {/* Custom Exam Builder */}
                        <div className="rounded-2xl border border-warmgray bg-cream p-5">
                          <h3 className="text-sm font-extrabold text-ink-heading">
                            Custom N{selectedLevel} Exam Builder
                          </h3>
                          <div className="mt-3 grid gap-4 md:grid-cols-4">
                            <div className="md:col-span-2">
                              <div className="mb-1 text-[11px] font-bold text-ink-secondary">
                                Include Categories
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {ALL_CATEGORIES.map((cat) => {
                                  const on = customCategories.includes(cat);
                                  return (
                                    <button
                                      key={cat}
                                      type="button"
                                      onClick={() =>
                                        setCustomCategories((prev) =>
                                          on ? prev.filter((c) => c !== cat) : [...prev, cat]
                                        )
                                      }
                                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                                        on
                                          ? "border-slatejp bg-bluejp-pale text-ink-heading"
                                          : "border-warmgray bg-ivory text-ink-secondary"
                                      }`}
                                    >
                                      {CATEGORY_LABELS[cat]}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                            <label className="text-[11px] font-bold text-ink-secondary">
                              Questions ({customCount})
                              <input
                                type="range"
                                min={5}
                                max={30}
                                value={customCount}
                                onChange={(e) => setCustomCount(Number(e.target.value))}
                                className="mt-2 w-full"
                              />
                            </label>
                            <label className="text-[11px] font-bold text-ink-secondary">
                              Time Limit (min)
                              <input
                                type="number"
                                min={5}
                                max={165}
                                value={customMinutes}
                                onChange={(e) => setCustomMinutes(Number(e.target.value))}
                                className="mt-1 w-full rounded-lg border border-warmgray bg-ivory px-2.5 py-1.5 text-xs font-bold text-ink-heading"
                              />
                            </label>
                          </div>
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2 text-xs font-bold text-ink-secondary">
                              <span>Mode:</span>
                              {(["exam", "practice"] as const).map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setCustomMode(m)}
                                  className={`rounded-lg border px-3 py-1 capitalize ${
                                    customMode === m
                                      ? "border-slatejp bg-bluejp-pale text-ink-heading"
                                      : "border-warmgray bg-ivory text-ink-secondary"
                                  }`}
                                >
                                  {m === "exam" ? "Strict Exam Mode" : "Practice Mode (Unlimited Audio)"}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              disabled={launchingExam}
                              onClick={() =>
                                void handleStartExam("custom", {
                                  categories:
                                    customCategories.length > 0 ? customCategories : ALL_CATEGORIES,
                                  questionCount: customCount,
                                  timeLimitMinutes: customMinutes,
                                  mode: customMode,
                                })
                              }
                              className="rounded-xl border border-slatejp bg-bluejp-pale px-5 py-2 text-xs font-extrabold text-ink-heading hover:bg-dusty"
                            >
                              Launch Custom Exam
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TAB 4: ANALYTICS & EXAM HISTORY */}
                    {activeTab === "analytics" && analytics && (
                      <div className="mt-5 space-y-6">
                        <div className="grid gap-4 md:grid-cols-3">
                          <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist/70 p-4">
                            <div className="text-[11px] font-bold uppercase text-ink-muted">
                              Performance Trend
                            </div>
                            <div className="mt-1 text-xl font-extrabold text-ink-heading">
                              {analytics.trend_status}
                            </div>
                            <div className="mt-0.5 text-xs text-ink-secondary">
                              Based on persisted completed mock exams
                            </div>
                          </div>
                          <div className="rounded-2xl border border-warmgray bg-cream p-4">
                            <div className="text-[11px] font-bold uppercase text-ink-muted">
                              Lifetime JLPT Accuracy
                            </div>
                            <div className="mt-1 text-xl font-extrabold text-ink-heading">
                              {analytics.overall_accuracy_pct}%
                            </div>
                            <div className="mt-0.5 text-xs text-ink-secondary">
                              Across {analytics.total_questions_answered} answered questions
                            </div>
                          </div>
                          <div className="rounded-2xl border border-warmgray bg-cream p-4">
                            <div className="text-[11px] font-bold uppercase text-ink-muted">
                              Completed Exams
                            </div>
                            <div className="mt-1 text-xl font-extrabold text-ink-heading">
                              {
                                analytics.exam_history.filter((e) => e.status !== "in_progress")
                                  .length
                              }
                            </div>
                            <div className="mt-0.5 text-xs text-ink-secondary">
                              Click any exam below to reopen full review
                            </div>
                          </div>
                        </div>

                        {/* Skill Accuracy Comparison + Score Trend SVG */}
                        <div className="grid gap-4 lg:grid-cols-2">
                          <div className="rounded-2xl border border-warmgray bg-cream p-4">
                            <h3 className="text-sm font-extrabold text-ink-heading">
                              Skill Accuracy Breakdown
                            </h3>
                            <div className="mt-3 space-y-3">
                              {ALL_CATEGORIES.map((cat) => {
                                const pct = analytics.skill_accuracy[cat] ?? 0;
                                return (
                                  <div key={cat} className="space-y-1">
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="font-bold text-ink-heading">
                                        {CATEGORY_LABELS[cat]}
                                      </span>
                                      <span className="font-extrabold text-ink-secondary">
                                        {pct}%
                                      </span>
                                    </div>
                                    <div className="h-2.5 overflow-hidden rounded-full bg-warmgray/80">
                                      <div
                                        className="h-full rounded-full bg-slatejp transition-all"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div className="rounded-2xl border border-warmgray bg-cream p-4">
                            <h3 className="text-sm font-extrabold text-ink-heading">
                              Simulated Exam Score Trend (out of 180)
                            </h3>
                            {completedExamsForChart.length === 0 ? (
                              <p className="mt-6 text-center text-xs text-ink-muted">
                                Complete your first Diagnostic or Mock Exam to see your score
                                progression chart.
                              </p>
                            ) : (
                              <div className="mt-3">
                                <svg
                                  viewBox="0 0 360 150"
                                  className="h-40 w-full"
                                  role="img"
                                  aria-label="Simulated JLPT exam score trend"
                                >
                                  {[0, 60, 120, 180].map((v) => {
                                    const y = 130 - (v / 180) * 110;
                                    return (
                                      <g key={v}>
                                        <line
                                          x1="32"
                                          y1={y}
                                          x2="345"
                                          y2={y}
                                          stroke="currentColor"
                                          className="text-warmgray"
                                          strokeDasharray="3 3"
                                        />
                                        <text
                                          x="26"
                                          y={y + 3}
                                          textAnchor="end"
                                          className="fill-current text-[9px] text-ink-muted"
                                        >
                                          {v}
                                        </text>
                                      </g>
                                    );
                                  })}
                                  {completedExamsForChart.length > 1 && (
                                    <polyline
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2.5"
                                      className="text-slatejp"
                                      points={completedExamsForChart
                                        .map((ex, i) => {
                                          const x =
                                            42 +
                                            (i * 290) /
                                              Math.max(1, completedExamsForChart.length - 1);
                                          const y =
                                            130 - ((ex.estimated_scaled_score ?? 0) / 180) * 110;
                                          return `${x},${y}`;
                                        })
                                        .join(" ")}
                                    />
                                  )}
                                  {completedExamsForChart.map((ex, i) => {
                                    const x =
                                      completedExamsForChart.length === 1
                                        ? 185
                                        : 42 +
                                          (i * 290) /
                                            Math.max(1, completedExamsForChart.length - 1);
                                    const score = ex.estimated_scaled_score ?? 0;
                                    const y = 130 - (score / 180) * 110;
                                    return (
                                      <g key={ex.id}>
                                        <circle
                                          cx={x}
                                          cy={y}
                                          r="4.5"
                                          className="fill-current text-slatejp"
                                        />
                                        <text
                                          x={x}
                                          y={y - 8}
                                          textAnchor="middle"
                                          className="fill-current text-[9px] font-bold text-ink-heading"
                                        >
                                          {score}
                                        </text>
                                        <text
                                          x={x}
                                          y="145"
                                          textAnchor="middle"
                                          className="fill-current text-[9px] text-ink-muted"
                                        >
                                          {ex.code}
                                        </text>
                                      </g>
                                    );
                                  })}
                                </svg>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Weak vs Mastered Topics */}
                        <div className="grid gap-4 lg:grid-cols-2">
                          <div className="rounded-2xl border border-tulip-border bg-tulip/30 p-4">
                            <h3 className="text-sm font-extrabold text-ink-heading">
                              Weak Topics Requiring Review
                            </h3>
                            {analytics.weak_topics.length === 0 ? (
                              <p className="mt-2 text-xs text-ink-secondary">
                                No weak topics detected yet — keep practicing!
                              </p>
                            ) : (
                              <div className="mt-3 space-y-2">
                                {analytics.weak_topics.map((t, idx) => (
                                  <div
                                    key={idx}
                                    className="flex items-center justify-between rounded-xl border border-warmgray bg-ivory px-3 py-2 text-xs"
                                  >
                                    <div>
                                      <span className="font-extrabold text-ink-heading">
                                        N{t.level} · {t.topic}
                                      </span>
                                      <span className="ml-2 text-ink-muted capitalize">
                                        ({t.category})
                                      </span>
                                    </div>
                                    <span className="font-extrabold text-ink-heading">
                                      {t.accuracy_pct}%
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="rounded-2xl border border-sage-border bg-sage/35 p-4">
                            <h3 className="text-sm font-extrabold text-ink-heading">
                              Mastered Topics
                            </h3>
                            {analytics.mastered_topics.length === 0 ? (
                              <p className="mt-2 text-xs text-ink-secondary">
                                Reach ≥ 80% accuracy on topics to add them here.
                              </p>
                            ) : (
                              <div className="mt-3 space-y-2">
                                {analytics.mastered_topics.map((t, idx) => (
                                  <div
                                    key={idx}
                                    className="flex items-center justify-between rounded-xl border border-warmgray bg-ivory px-3 py-2 text-xs"
                                  >
                                    <div>
                                      <span className="font-extrabold text-ink-heading">
                                        N{t.level} · {t.topic}
                                      </span>
                                      <span className="ml-2 text-ink-muted capitalize">
                                        ({t.category})
                                      </span>
                                    </div>
                                    <span className="font-extrabold text-sage-deep">
                                      {t.accuracy_pct}%
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Exam History Table */}
                        <div className="rounded-2xl border border-warmgray bg-cream p-4">
                          <h3 className="text-sm font-extrabold text-ink-heading">
                            Persisted Exam History
                          </h3>
                          {analytics.exam_history.length === 0 ? (
                            <p className="mt-2 text-xs text-ink-secondary">
                              No exam attempts recorded yet. Launch a Diagnostic or Mock Exam from
                              the Exam Simulator tab.
                            </p>
                          ) : (
                            <div className="mt-3 overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead>
                                  <tr className="border-b border-warmgray text-ink-muted">
                                    <th className="py-2 pr-3 font-extrabold">Level</th>
                                    <th className="py-2 pr-3 font-extrabold">Format</th>
                                    <th className="py-2 pr-3 font-extrabold">Status</th>
                                    <th className="py-2 pr-3 font-extrabold">Accuracy</th>
                                    <th className="py-2 pr-3 font-extrabold">Sim. Score</th>
                                    <th className="py-2 pr-3 font-extrabold">Duration</th>
                                    <th className="py-2 font-extrabold">Action</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-warmgray/60">
                                  {analytics.exam_history.map((ex) => (
                                    <tr key={ex.id}>
                                      <td className="py-2.5 pr-3 font-extrabold text-ink-heading">
                                        {ex.code}
                                      </td>
                                      <td className="py-2.5 pr-3 capitalize text-ink-secondary">
                                        {ex.exam_type.replace("_", " ")}
                                      </td>
                                      <td className="py-2.5 pr-3">
                                        <span
                                          className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${
                                            ex.status === "in_progress"
                                              ? "border-champagne-border bg-champagne-soft text-ink-heading"
                                              : ex.passed_simulated
                                              ? "border-sage-border bg-sage text-sage-deep"
                                              : "border-tulip-border bg-tulip text-ink-heading"
                                          }`}
                                        >
                                          {ex.status === "in_progress"
                                            ? "In Progress"
                                            : ex.passed_simulated
                                            ? "Simulated Pass"
                                            : "Needs Work"}
                                        </span>
                                      </td>
                                      <td className="py-2.5 pr-3 font-bold text-ink-heading">
                                        {ex.status === "in_progress"
                                          ? "—"
                                          : `${ex.correct_count}/${ex.total_questions} (${ex.raw_accuracy_pct}%)`}
                                      </td>
                                      <td className="py-2.5 pr-3 font-extrabold text-ink-heading">
                                        {ex.estimated_scaled_score !== null
                                          ? `${ex.estimated_scaled_score}/180`
                                          : "—"}
                                      </td>
                                      <td className="py-2.5 pr-3 text-ink-secondary">
                                        {formatDuration(ex.elapsed_seconds)}
                                      </td>
                                      <td className="py-2.5">
                                        <button
                                          type="button"
                                          onClick={() => navigate(`/jlpt/exam/${ex.id}`)}
                                          className="rounded-lg border border-dusty-border bg-ivory px-2.5 py-1 font-extrabold text-ink-heading hover:bg-bluejp-pale"
                                        >
                                          {ex.status === "in_progress" ? "Resume" : "Review"}
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>
            </>
          )
        )}
      </div>
    </AppShell>
  );
}
