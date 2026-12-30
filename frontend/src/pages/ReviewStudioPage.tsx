import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  type AdvancedSrsOverview,
  type AdvancedSrsQuestion,
  type MistakeNotebookResponse,
  type MistakeQuizQuestion,
  type PersonalizedLearningResponse,
  type SrsDomain,
  type SrsMode,
  type SrsRating,
  createAdvancedSrsSession,
  createMistakeSession,
  fetchMistakes,
  fetchPersonalizedLearning,
  fetchSrsOverview,
  submitAdvancedSrsReview,
  submitMistakeReview,
} from "../api/phases";
import { SmartPracticePanel } from "../components/dashboard/SmartPracticePanel";
import { JapaneseInput } from "../components/JapaneseInput";
import { TulumiMascot } from "../components/brand/TulumiBrand";
import { AppShell } from "../components/ui/AppShell";
import {
  CheckIcon,
  ReviewIcon,
  SproutIcon,
  VolumeIcon,
} from "../components/ui/TulumiIcons";
import { playTulumiJapanese } from "../utils/tulumiAudio";
import {
  KeyBadge,
  ShortcutsHelpModal,
  ShortcutsHintBar,
} from "../components/ui/KeyboardShortcutsUI";
import { useLearningShortcuts } from "../hooks/useLearningShortcuts";
import { playFeedbackChime } from "../utils/tulumiSfx";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingState,
  PageHeader,
  ProgressBar,
  SectionHeader,
} from "../components/ui/Primitives";

type TabId = "smart" | "srs" | "mistakes" | "personalized";

const DOMAIN_OPTIONS: Array<{ value: SrsDomain; label: string; jp: string }> = [
  { value: "vocab", label: "Vocabulary", jp: "語彙" },
  { value: "kanji", label: "Kanji", jp: "漢字" },
  { value: "grammar", label: "Grammar", jp: "文法" },
  { value: "kana", label: "Kana", jp: "かな" },
  { value: "reading", label: "Reading", jp: "読解" },
];

type RecallStyle = "smart" | "typing" | "choice";

const MODE_OPTIONS: Array<{ value: SrsMode; label: string; desc: string }> = [
  { value: "due", label: "Due Reviews", desc: "Cards ready for review right now" },
  { value: "overdue", label: "Overdue", desc: "Past-due items needing attention first" },
  { value: "difficult", label: "Tricky Items", desc: "Words and characters you've found harder" },
  { value: "missed", label: "Past Mistakes", desc: "Active items from your Mistake Notebook" },
  { value: "forgotten", label: "Forgotten Material", desc: "Previously learned cards that lapsed and need re-anchoring" },
  { value: "mixed", label: "Balanced Mix", desc: "Combine due, tricky, missed, and fresh cards" },
];

const MISTAKE_TYPES = [
  { value: "all", label: "All Areas" },
  { value: "vocab", label: "Vocabulary" },
  { value: "kanji", label: "Kanji" },
  { value: "grammar", label: "Grammar" },
  { value: "sentence", label: "Sentences" },
  { value: "kana", label: "Kana" },
];

export function ReviewStudioPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get("tab") as TabId) || "srs";
  const [tab, setTab] = useState<TabId>(
    ["smart", "srs", "mistakes", "personalized"].includes(initialTab) ? initialTab : "srs"
  );

  const [srsOverview, setSrsOverview] = useState<AdvancedSrsOverview | null>(null);
  const [mistakesData, setMistakesData] = useState<MistakeNotebookResponse | null>(null);
  const [personalizedData, setPersonalizedData] =
    useState<PersonalizedLearningResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Phase 3 Custom SRS Builder & Runner State
  const [srsMode, setSrsMode] = useState<SrsMode>("due");
  const [srsDomains, setSrsDomains] = useState<SrsDomain[]>(["vocab", "kanji", "grammar", "kana"]);
  const [srsRecallStyle, setSrsRecallStyle] = useState<RecallStyle>("smart");
  const [srsJlpts, setSrsJlpts] = useState<number[]>([]);
  const [srsCategory, setSrsCategory] = useState<string>("");
  const [srsLimit, setSrsLimit] = useState<number>(25);

  const [srsSession, setSrsSession] = useState<AdvancedSrsQuestion[] | null>(null);
  const [srsIndex, setSrsIndex] = useState(0);
  const [srsSelectedOpt, setSrsSelectedOpt] = useState<string | null>(null);
  const [srsTypedAnswer, setSrsTypedAnswer] = useState("");
  const [srsFeedback, setSrsFeedback] = useState<{
    correct: boolean;
    xp: number;
    state: string;
    interval: number;
  } | null>(null);
  const [srsScore, setSrsScore] = useState({ correct: 0, total: 0 });
  const [startingSrs, setStartingSrs] = useState(false);
  const [submittingSrs, setSubmittingSrs] = useState(false);

  // Phase 4 Mistake Notebook Filter & Drill State
  const [mistakeTypeFilter, setMistakeTypeFilter] = useState("all");
  const [mistakeStatusFilter, setMistakeStatusFilter] = useState("all");
  const [mistakeSession, setMistakeSession] = useState<MistakeQuizQuestion[] | null>(null);
  const [mistakeIdx, setMistakeIdx] = useState(0);
  const [mistakeSelectedOpt, setMistakeSelectedOpt] = useState<string | null>(null);
  const [mistakeFeedback, setMistakeFeedback] = useState<{
    correct: boolean;
    status: string;
    streak: number;
    xp: number;
  } | null>(null);
  const [mistakeScore, setMistakeScore] = useState({ correct: 0, total: 0 });
  const [startingMistakeDrill, setStartingMistakeDrill] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  async function loadAllData(typeFilter = mistakeTypeFilter, statusFilter = mistakeStatusFilter) {
    try {
      setError(null);
      const [ov, mk, pl] = await Promise.all([
        fetchSrsOverview(),
        fetchMistakes({ item_type: typeFilter, status: statusFilter }),
        fetchPersonalizedLearning(),
      ]);
      setSrsOverview(ov);
      setMistakesData(mk);
      setPersonalizedData(pl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Review Studio");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAllData();
  }, []);

  useEffect(() => {
    if (!loading) {
      fetchMistakes({ item_type: mistakeTypeFilter, status: mistakeStatusFilter })
        .then(setMistakesData)
        .catch(() => {});
    }
  }, [mistakeTypeFilter, mistakeStatusFilter]);

  function switchTab(next: TabId) {
    setTab(next);
    setSearchParams(next === "srs" ? {} : { tab: next });
  }

  function toggleSrsDomain(d: SrsDomain) {
    setSrsDomains((prev) => {
      if (prev.includes(d)) {
        return prev.length === 1 ? prev : prev.filter((item) => item !== d);
      }
      return [...prev, d];
    });
  }

  function toggleSrsJlpt(lvl: number) {
    setSrsJlpts((prev) =>
      prev.includes(lvl) ? prev.filter((x) => x !== lvl) : [...prev, lvl]
    );
  }

  async function handleStartSrsSession() {
    setStartingSrs(true);
    setError(null);
    try {
      const res = await createAdvancedSrsSession({
        mode: srsMode,
        domains: srsDomains,
        jlpt_levels: srsJlpts,
        category: srsCategory || null,
        limit: srsLimit,
      });
      setSrsSession(res.questions);
      setSrsIndex(0);
      setSrsSelectedOpt(null);
      setSrsFeedback(null);
      setSrsScore({ correct: 0, total: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start review session");
    } finally {
      setStartingSrs(false);
    }
  }

  async function handleAnswerSrs(option: string, ratingOverride?: SrsRating) {
    if (!srsSession || submittingSrs || srsFeedback) return;
    const currentQ = srsSession[srsIndex];
    const isCorrect = option === currentQ.correct_answer;
    playFeedbackChime(isCorrect ? "correct" : "incorrect");
    setSrsSelectedOpt(option);
    setSubmittingSrs(true);
    try {
      const res = await submitAdvancedSrsReview({
        domain: currentQ.domain,
        item_id: currentQ.item_id,
        is_correct: isCorrect,
        rating: ratingOverride ?? (isCorrect ? "good" : "again"),
        user_answer: option,
      });
      setSrsFeedback({
        correct: isCorrect,
        xp: res.xp_gained,
        state: res.state,
        interval: res.interval_days,
      });
      setSrsScore((prev) => ({
        correct: prev.correct + (isCorrect ? 1 : 0),
        total: prev.total + 1,
      }));
    } finally {
      setSubmittingSrs(false);
    }
  }

  function advanceSrsCard() {
    setSrsSelectedOpt(null);
    setSrsTypedAnswer("");
    setSrsFeedback(null);
    setSrsIndex((prev) => prev + 1);
  }

  async function handleSubmitTypedSrs(rawInput: string) {
    if (!srsSession || srsFeedback || submittingSrs) return;
    const currentQ = srsSession[srsIndex];
    if (!currentQ) return;
    const cleaned = rawInput.trim().toLowerCase();
    if (!cleaned) return;
    setSrsSelectedOpt(rawInput.trim());
    setSubmittingSrs(true);

    const expectedMeaningTokens = currentQ.correct_answer
      .toLowerCase()
      .split(/[,;/()]/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    const expectedReading = (currentQ.reading ?? "").trim().toLowerCase();
    const isCorrect =
      cleaned === currentQ.correct_answer.trim().toLowerCase() ||
      (expectedReading.length > 0 && cleaned === expectedReading) ||
      expectedMeaningTokens.some(
        (tok) => cleaned === tok || (cleaned.length >= 3 && tok.includes(cleaned))
      );

    try {
      const res = await submitAdvancedSrsReview({
        domain: currentQ.domain,
        item_id: currentQ.item_id,
        is_correct: isCorrect,
        rating: isCorrect ? "good" : "again",
        user_answer: rawInput.trim(),
      });
      setSrsFeedback({
        correct: isCorrect,
        xp: res.xp_gained,
        state: res.state,
        interval: res.interval_days,
      });
      setSrsScore((prev) => ({
        correct: prev.correct + (isCorrect ? 1 : 0),
        total: prev.total + 1,
      }));
    } finally {
      setSubmittingSrs(false);
    }
  }

  async function handleStartMistakeDrill(limit = 25) {
    setStartingMistakeDrill(true);
    try {
      const res = await createMistakeSession({
        item_types: mistakeTypeFilter === "all" ? [] : [mistakeTypeFilter],
        statuses:
          mistakeStatusFilter === "all"
            ? ["needs_review", "improving"]
            : [mistakeStatusFilter],
        limit,
      });
      setMistakeSession(res.questions);
      setMistakeIdx(0);
      setMistakeSelectedOpt(null);
      setMistakeFeedback(null);
      setMistakeScore({ correct: 0, total: 0 });
    } finally {
      setStartingMistakeDrill(false);
    }
  }

  async function handleAnswerMistake(option: string) {
    if (!mistakeSession || mistakeFeedback) return;
    const q = mistakeSession[mistakeIdx];
    const isCorrect = option === q.correct_answer;
    playFeedbackChime(isCorrect ? "correct" : "incorrect");
    setMistakeSelectedOpt(option);
    const res = await submitMistakeReview(q.mistake_id, {
      is_correct: isCorrect,
      user_answer: option,
    });
    setMistakeFeedback({
      correct: isCorrect,
      status: res.status,
      streak: res.correct_streak,
      xp: res.xp_gained,
    });
    setMistakeScore((prev) => ({
      correct: prev.correct + (isCorrect ? 1 : 0),
      total: prev.total + 1,
    }));
  }

  const srsFinished = srsSession !== null && srsIndex >= srsSession.length;
  const currentSrsQ =
    srsSession && !srsFinished ? srsSession[srsIndex] : null;

  const mistakeFinished =
    mistakeSession !== null && mistakeIdx >= mistakeSession.length;
  const currentMistakeQ =
    mistakeSession && !mistakeFinished ? mistakeSession[mistakeIdx] : null;

  const activeSessionType =
    tab === "srs" && currentSrsQ
      ? "srs"
      : tab === "mistakes" && currentMistakeQ
      ? "mistakes"
      : null;

  useLearningShortcuts({
    enabled: activeSessionType !== null,
    isModalOpen: shortcutsOpen,
    optionCount:
      activeSessionType === "srs" && currentSrsQ
        ? currentSrsQ.options.length
        : activeSessionType === "mistakes" && currentMistakeQ
        ? currentMistakeQ.options.length
        : 0,
    feedbackVisible:
      activeSessionType === "srs"
        ? Boolean(srsFeedback)
        : activeSessionType === "mistakes"
        ? Boolean(mistakeFeedback)
        : false,
    isBusy: submittingSrs,
    onSelectOption: (idx) => {
      if (activeSessionType === "srs" && currentSrsQ && !srsFeedback && !submittingSrs) {
        const opt = currentSrsQ.options[idx];
        if (opt !== undefined) void handleAnswerSrs(opt);
      } else if (activeSessionType === "mistakes" && currentMistakeQ && !mistakeFeedback) {
        const opt = currentMistakeQ.options[idx];
        if (opt !== undefined) void handleAnswerMistake(opt);
      }
    },
    onContinue: () => {
      if (activeSessionType === "srs" && srsFeedback) {
        advanceSrsCard();
      } else if (activeSessionType === "mistakes" && mistakeFeedback) {
        setMistakeFeedback(null);
        setMistakeSelectedOpt(null);
        setMistakeIdx((i) => i + 1);
      }
    },
    onReplayAudio:
      activeSessionType === "srs" && currentSrsQ
        ? () =>
            void playTulumiJapanese({
              text: currentSrsQ.prompt,
              reading: currentSrsQ.reading || currentSrsQ.prompt,
            })
        : activeSessionType === "mistakes" && currentMistakeQ
        ? () =>
            void playTulumiJapanese({
              text: currentMistakeQ.japanese,
              reading: currentMistakeQ.reading || currentMistakeQ.japanese,
            })
        : undefined,
    onEscape: () => {
      if (shortcutsOpen) setShortcutsOpen(false);
    },
    onToggleHelp: () => setShortcutsOpen((v) => !v),
  });

  return (
    <AppShell>
      <PageHeader
        tone="slate"
        eyebrow="Smart Spaced Repetition · Remember What You Learn"
        title="Review Studio & Mistake Notebook"
        subtitle="Smart reviews bring back each word right before you forget it. Practice due cards, revisit past mistakes, and follow your personalized next steps."
        actions={
          srsOverview && (
            <>
              <Badge tone="champagne">{srsOverview.overall_due} Due Now</Badge>
              {(srsOverview.overall_overdue ?? 0) > 0 && (
                <Badge tone="coral">{srsOverview.overall_overdue} Overdue</Badge>
              )}
              <Badge tone="tulip">{srsOverview.overall_missed} Missed</Badge>
              {(srsOverview.overall_forgotten ?? 0) > 0 && (
                <Badge tone="coral">{srsOverview.overall_forgotten} Forgotten</Badge>
              )}
              {(srsOverview.overall_reinforcement ?? 0) > 0 && (
                <Badge tone="blue">{srsOverview.overall_reinforcement} Weak</Badge>
              )}
              <Badge tone="sage">
                Accuracy:{" "}
                {srsOverview.overall_retention_all != null
                  ? `${srsOverview.overall_retention_all}%`
                  : "—"}
              </Badge>
            </>
          )
        }
      />

      {/* Studio Tabs — Tactile Segmented Control */}
      <div className="no-scrollbar -mx-1 mb-4 flex gap-1.5 overflow-x-auto rounded-2xl border border-warmgray bg-linen p-1.5 shadow-subtle sm:mb-6 sm:inline-flex sm:flex-wrap">
        <button
          type="button"
          onClick={() => switchTab("smart")}
          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition sm:px-4 sm:py-2 ${
            tab === "smart"
              ? "bg-champagne-soft text-ink-heading shadow-sm ring-1 ring-champagne-border"
              : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
          }`}
        >
          Smart
          <span className="hidden sm:inline">Practice</span>
        </button>
        <button
          type="button"
          onClick={() => switchTab("srs")}
          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition sm:px-4 sm:py-2 ${
            tab === "srs"
              ? "bg-botanical text-botanical-fg shadow-sm"
              : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
          }`}
        >
          <ReviewIcon className="h-3.5 w-3.5" />
          <span>Review ({srsOverview?.overall_due ?? 0})</span>
        </button>
        <button
          type="button"
          onClick={() => switchTab("mistakes")}
          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition sm:px-4 sm:py-2 ${
            tab === "mistakes"
              ? "bg-tulip text-tulip-deep shadow-sm ring-1 ring-tulip-border"
              : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
          }`}
        >
          Mistakes ({mistakesData?.summary.needs_review ?? 0})
        </button>
        <button
          type="button"
          onClick={() => switchTab("personalized")}
          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition sm:px-4 sm:py-2 ${
            tab === "personalized"
              ? "bg-sage text-sage-deep shadow-sm ring-1 ring-sage-border"
              : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
          }`}
        >
          <SproutIcon className="h-3.5 w-3.5" />
          <span>Plan</span>
        </button>
      </div>

      {loading ? (
        <LoadingState message="Loading SRS metrics, Mistake Notebook, and personalized recommendations..." />
      ) : error ? (
        <Card tone="peach" className="p-5 text-sm font-bold text-ink-heading">
          {error}
        </Card>
      ) : (
        <>
          {/* ===================== TAB 0: SMART PRACTICE ===================== */}
          {tab === "smart" && (
            <SmartPracticePanel
              recommendedReason={personalizedData?.recommended_reason}
              onSessionComplete={() => void loadAllData()}
            />
          )}

          {/* ===================== TAB 1: PHASE 3 ADVANCED SRS ===================== */}
          {tab === "srs" && srsOverview && (
            <div className="space-y-4 sm:space-y-7">
              {/* Compact Domain Progress Strip (3-across on mobile to stay above the fold) */}
              <div className="grid grid-cols-3 gap-2 sm:gap-4">
                {srsOverview.domains.map((d) => (
                  <Card
                    key={d.domain}
                    tone={
                      d.domain === "vocab"
                        ? "sage"
                        : d.domain === "kanji"
                        ? "peach"
                        : "pale"
                    }
                    className="p-2.5 sm:p-5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[11px] font-extrabold text-ink-heading sm:text-sm">
                        {d.label}
                      </span>
                      <span className="hidden sm:inline-flex">
                        <Badge tone="neutral">
                          {d.learned_cards} / {d.total_available.toLocaleString()}
                        </Badge>
                      </span>
                    </div>
                    <div className="mt-1.5 text-center sm:mt-3 sm:grid sm:grid-cols-3 sm:gap-2">
                      <div className="rounded-lg border border-bluejp-soft bg-ivory p-1.5 sm:rounded-xl sm:p-2">
                        <div className="text-base font-extrabold leading-tight text-ink-heading">
                          {d.due_count}
                        </div>
                        <div className="text-[10px] font-bold text-ink-label">Due</div>
                      </div>
                      <div className="hidden rounded-xl border border-bluejp-soft bg-ivory p-2 sm:block">
                        <div className="text-base font-extrabold text-ink-heading">
                          {d.difficult_count}
                        </div>
                        <div className="text-[10px] font-bold text-ink-label">Difficult</div>
                      </div>
                      <div className="hidden rounded-xl border border-bluejp-soft bg-ivory p-2 sm:block">
                        <div className="text-base font-extrabold text-ink-heading">
                          {d.retention_rate_all != null ? `${d.retention_rate_all}%` : "—"}
                        </div>
                        <div className="text-[10px] font-bold text-ink-label">Retention</div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>

              {/* Active Session Runner OR Custom Session Builder */}
              {srsSession !== null ? (
                <Card tone="ivory" className="p-6">
                  {srsFinished ? (
                    <div className="py-6 text-center">
                      <div className="mb-3 flex justify-center">
                        <TulumiMascot
                          mood={
                            srsScore.total === 0 ||
                            srsScore.correct / srsScore.total >= 0.75
                              ? "celebrating"
                              : "encouraging"
                          }
                          stage="blooming"
                          size={86}
                        />
                      </div>
                      <Badge tone="sage">SM-2 Session Complete</Badge>
                      <h2 className="mt-3 text-2xl font-extrabold text-ink-heading">
                        {srsScore.correct} / {srsScore.total} Correct
                      </h2>
                      <p className="mt-1 text-xs font-semibold text-ink-secondary">
                        All reviews updated your SM-2 intervals and Mistake Notebook automatically.
                      </p>
                      <div className="mt-5 flex flex-wrap justify-center gap-3">
                        <Button
                          variant="primary"
                          onClick={() => {
                            setSrsSession(null);
                            void loadAllData();
                          }}
                        >
                          Done · Back to Filters
                        </Button>
                        <Button variant="outline" onClick={handleStartSrsSession}>
                          Start Another Session
                        </Button>
                      </div>
                    </div>
                  ) : srsSession.length === 0 ? (
                    <EmptyState
                      title="No cards match those SRS filters right now"
                      description="Try switching Mode to Mixed Custom, clearing JLPT/category filters, or studying fresh lessons first."
                      action={
                        <Button variant="secondary" onClick={() => setSrsSession(null)}>
                          Adjust Filters
                        </Button>
                      }
                    />
                  ) : currentSrsQ ? (
                    <div className="mx-auto max-w-2xl space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="slate">
                            {currentSrsQ.domain.toUpperCase()}
                          </Badge>
                          <Badge tone="pale">N{currentSrsQ.jlpt_level}</Badge>
                          {currentSrsQ.mastery_tier && (
                            <Badge
                              tone={
                                currentSrsQ.mastery_tier === "mastered"
                                  ? "sage"
                                  : currentSrsQ.mastery_tier === "strong"
                                  ? "champagne"
                                  : "neutral"
                              }
                            >
                              {currentSrsQ.mastery_tier}
                            </Badge>
                          )}
                          {currentSrsQ.tags.map((t) => (
                            <Badge key={t} tone={t === "missed" ? "tulip" : "champagne"}>
                              {t}
                            </Badge>
                          ))}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-bold text-ink-label">
                            Card {srsIndex + 1} / {srsSession.length}
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setSrsSession(null);
                              void loadAllData();
                            }}
                          >
                            Exit
                          </Button>
                        </div>
                      </div>

                      <ProgressBar value={srsIndex + 1} max={srsSession.length} tone="slate" />

                      {(() => {
                        const isAudioBlind =
                          srsRecallStyle === "smart" &&
                          (currentSrsQ.domain === "vocab" || currentSrsQ.domain === "kana") &&
                          srsIndex % 3 === 2;
                        const isTypingCard =
                          (srsRecallStyle === "typing" ||
                            (srsRecallStyle === "smart" && srsIndex % 3 === 1)) &&
                          currentSrsQ.domain !== "grammar";
                        const audioWord = currentSrsQ.reading || currentSrsQ.display_primary;
                        const canPlayAudio =
                          currentSrsQ.domain === "vocab" ||
                          currentSrsQ.domain === "kana" ||
                          currentSrsQ.domain === "kanji";

                        return (
                          <>
                            <div className="rounded-2xl border border-bluejp-soft bg-cream p-6 text-center">
                              <div className="text-xs font-bold uppercase tracking-wider text-ink-label">
                                {isAudioBlind && !srsFeedback
                                  ? "Listen carefully & identify the meaning (Audio Recall)"
                                  : isTypingCard
                                  ? currentSrsQ.domain === "kana"
                                    ? "Type the romaji sound from memory"
                                    : "Type the reading (kana) or English meaning from memory"
                                  : currentSrsQ.prompt}
                              </div>

                              {(!isAudioBlind || srsFeedback) && (
                                <div className="mt-3 font-jp text-4xl font-extrabold text-ink-heading">
                                  {currentSrsQ.display_primary}
                                </div>
                              )}

                              {canPlayAudio && (
                                <div className="mt-3 flex justify-center">
                                  <button
                                    type="button"
                                    aria-label="Play Japanese pronunciation"
                                    onClick={() =>
                                      void playTulumiJapanese({
                                        text: currentSrsQ.display_primary,
                                        reading: audioWord,
                                        audioType:
                                          currentSrsQ.domain === "kana" ? "character" : "word",
                                      })
                                    }
                                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-dusty-border bg-bluejp-pale px-4 py-2 text-xs font-extrabold text-ink-heading transition hover:bg-dusty"
                                  >
                                    <VolumeIcon size={16} />
                                    <span>{isAudioBlind ? "Play Audio Prompt" : "Hear Audio"}</span>
                                  </button>
                                </div>
                              )}

                              {srsFeedback && currentSrsQ.reading && (
                                <div className="mt-2 font-jp text-sm font-bold text-slatejp">
                                  {currentSrsQ.reading}
                                </div>
                              )}
                              {currentSrsQ.display_secondary && (!isAudioBlind || srsFeedback) && (
                                <div className="mt-1 text-xs font-semibold text-ink-secondary">
                                  {currentSrsQ.display_secondary} ·{" "}
                                  {currentSrsQ.repetitions > 0
                                    ? `Reviewed ${currentSrsQ.repetitions}×`
                                    : "First review"}
                                </div>
                              )}
                            </div>

                            {isTypingCard ? (
                              <div className="space-y-3 rounded-2xl border border-warmgray bg-cream p-4">
                                <JapaneseInput
                                  value={srsTypedAnswer}
                                  onChange={setSrsTypedAnswer}
                                  onSubmit={(val) => void handleSubmitTypedSrs(val)}
                                  mode={currentSrsQ.domain === "kana" ? "romaji" : "direct"}
                                  allowModeSwitch
                                  allowedModes={["hiragana", "katakana", "romaji", "direct"]}
                                  disabled={Boolean(srsFeedback) || submittingSrs}
                                  placeholder={
                                    currentSrsQ.domain === "kana"
                                      ? "Type romaji (e.g. ka, shi, tsu)…"
                                      : "Type meaning in English or kana reading…"
                                  }
                                />
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold text-ink-muted">
                                    Active recall builds 2× stronger memory than recognition.
                                  </span>
                                  <Button
                                    size="md"
                                    variant="primary"
                                    disabled={
                                      Boolean(srsFeedback) ||
                                      submittingSrs ||
                                      !srsTypedAnswer.trim()
                                    }
                                    onClick={() => void handleSubmitTypedSrs(srsTypedAnswer)}
                                  >
                                    Check Answer
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <div className="grid gap-2.5 sm:grid-cols-2">
                                {currentSrsQ.options.map((opt, optIdx) => {
                                  const isPicked = srsSelectedOpt === opt;
                                  const isExpected = opt === currentSrsQ.correct_answer;
                                  let cls =
                                    "border-bluejp-soft bg-cream text-ink-heading hover:bg-bluejp-pale";
                                  if (srsFeedback) {
                                    if (isExpected) {
                                      cls = "border-sage-border bg-sage text-ink-heading animate-correct-pulse";
                                    } else if (isPicked && !isExpected) {
                                      cls = "border-tulip-border bg-tulip text-tulip-deep animate-incorrect-nudge";
                                    }
                                  }
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      disabled={Boolean(srsFeedback) || submittingSrs}
                                      onClick={() => handleAnswerSrs(opt)}
                                      className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm font-bold transition ${cls}`}
                                    >
                                      <span className="flex items-center gap-2 min-w-0">
                                        {!srsFeedback && optIdx < 4 && (
                                          <KeyBadge k={String(optIdx + 1)} />
                                        )}
                                        <span className="truncate">{opt}</span>
                                      </span>
                                      {srsFeedback && isExpected && (
                                        <span aria-label="Correct answer" className="shrink-0 font-extrabold text-sage-deep">
                                          ✓
                                        </span>
                                      )}
                                      {srsFeedback && isPicked && !isExpected && (
                                        <span aria-label="Incorrect selection" className="shrink-0 font-extrabold text-tulip-deep">
                                          ✗
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </>
                        );
                      })()}

                      {srsFeedback && (
                        <div
                          className={`rounded-2xl border p-4 ${
                            srsFeedback.correct
                              ? "border-sage-border bg-sage"
                              : "border-tulip-border bg-tulip"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-extrabold text-ink-heading">
                              {srsFeedback.correct
                                ? `Correct! Next interval: ${srsFeedback.interval}d (+${srsFeedback.xp} XP)`
                                : `Added to Mistake Notebook · Next review: ${srsFeedback.interval}d`}
                            </span>
                            <Button size="sm" variant="primary" onClick={advanceSrsCard}>
                              Next Card →
                            </Button>
                          </div>
                          <p className="mt-1.5 text-xs text-ink-secondary">
                            {currentSrsQ.explanation}
                          </p>
                        </div>
                      )}
                    </div>
                  ) : null}
                </Card>
              ) : (
                <Card tone="ivory" className="p-6">
                  <SectionHeader
                    title="Custom Review Session Builder"
                    subtitle="Choose Due, Difficult, Missed, or Mixed sessions filtered by Domain, JLPT Level, Category, and Batch Size"
                  />

                  <div className="grid gap-6 lg:grid-cols-2">
                    {/* Mode & Domains */}
                    <div className="space-y-4">
                      <div>
                        <label className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-ink-label">
                          Session Focus Mode
                        </label>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {MODE_OPTIONS.map((m) => (
                            <button
                              key={m.value}
                              type="button"
                              onClick={() => setSrsMode(m.value)}
                              className={`rounded-xl border p-3 text-left transition ${
                                srsMode === m.value
                                  ? "border-slatejp bg-bluejp-pale text-ink-heading shadow-xs"
                                  : "border-bluejp-soft bg-cream text-ink-secondary hover:bg-bluejp-pale/50"
                              }`}
                            >
                              <div className="text-xs font-extrabold">{m.label}</div>
                              <div className="mt-0.5 text-[11px]">{m.desc}</div>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-ink-label">
                          Included Domains (Multi-select)
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {DOMAIN_OPTIONS.map((dom) => {
                            const active = srsDomains.includes(dom.value);
                            return (
                              <button
                                key={dom.value}
                                type="button"
                                onClick={() => toggleSrsDomain(dom.value)}
                                className={`min-h-[40px] rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                                  active
                                    ? "border-slatejp bg-dusty text-ink-heading"
                                    : "border-bluejp-soft bg-cream text-ink-secondary"
                                }`}
                              >
                                {dom.label} ({dom.jp})
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-ink-label">
                          Recall Format
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {(
                            [
                              ["smart", "Smart Mix (Typing + Audio + Choice)"],
                              ["typing", "Active Typing Only"],
                              ["choice", "Multiple Choice"],
                            ] as const
                          ).map(([val, lbl]) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => setSrsRecallStyle(val)}
                              className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                                srsRecallStyle === val
                                  ? "border-slatejp bg-bluejp-pale text-ink-heading"
                                  : "border-bluejp-soft bg-cream text-ink-secondary"
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* JLPT, Category & Session Length */}
                    <div className="space-y-4">
                      <div>
                        <label className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-ink-label">
                          JLPT Level Filter
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setSrsJlpts([])}
                            className={`rounded-full border px-3 py-1 text-xs font-bold ${
                              srsJlpts.length === 0
                                ? "border-slatejp bg-dusty text-ink-heading"
                                : "border-bluejp-soft bg-cream text-ink-secondary"
                            }`}
                          >
                            All N5–N1
                          </button>
                          {[5, 4, 3, 2, 1].map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => toggleSrsJlpt(lvl)}
                              className={`rounded-full border px-3 py-1 text-xs font-bold ${
                                srsJlpts.includes(lvl)
                                  ? "border-slatejp bg-dusty text-ink-heading"
                                  : "border-bluejp-soft bg-cream text-ink-secondary"
                              }`}
                            >
                              N{lvl}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-ink-label">
                            Category Filter
                          </label>
                          <select
                            value={srsCategory}
                            onChange={(e) => setSrsCategory(e.target.value)}
                            className="w-full rounded-xl border border-bluejp-muted bg-cream px-3 py-2 text-xs font-semibold text-ink-heading"
                          >
                            <option value="">All Categories</option>
                            {srsOverview.available_categories.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-ink-label">
                            Session Size
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { val: 10, lbl: "10" },
                              { val: 25, lbl: "25" },
                              { val: 50, lbl: "50" },
                              { val: 100, lbl: "100" },
                              { val: 0, lbl: "All" },
                            ].map((sz) => (
                              <button
                                key={sz.val}
                                type="button"
                                onClick={() => setSrsLimit(sz.val)}
                                className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                                  srsLimit === sz.val
                                    ? "border-slatejp bg-dusty text-ink-heading"
                                    : "border-bluejp-soft bg-cream text-ink-secondary"
                                }`}
                              >
                                {sz.lbl}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <Button
                        size="lg"
                        variant="primary"
                        disabled={startingSrs}
                        onClick={handleStartSrsSession}
                        className="w-full"
                      >
                        {startingSrs ? "Building Review Queue..." : "Start Custom SRS Session →"}
                      </Button>
                    </div>
                  </div>
                </Card>
              )}

              {/* JLPT Breakdown & 7-Day Review Retention */}
              <div className="grid gap-6 lg:grid-cols-2">
                <Card tone="cream" className="p-5">
                  <SectionHeader
                    title="JLPT N5–N1 SRS Coverage"
                    subtitle="Learned & currently due cards across Vocabulary, Kanji, and Grammar"
                  />
                  <div className="space-y-2.5">
                    {srsOverview.jlpt_breakdown.map((b) => (
                      <div
                        key={b.jlpt_level}
                        className="grid grid-cols-3 items-center gap-x-2 gap-y-1 rounded-xl border border-bluejp-soft bg-ivory px-3 py-2 text-[11px] sm:grid-cols-4 sm:text-xs"
                      >
                        <span className="col-span-3 font-extrabold text-ink-heading sm:col-span-1">
                          JLPT N{b.jlpt_level}
                        </span>
                        <span className="text-ink-secondary">
                          V: {b.vocab_learned}/{b.vocab_total} ({b.vocab_due} due)
                        </span>
                        <span className="text-ink-secondary">
                          K: {b.kanji_learned}/{b.kanji_total} ({b.kanji_due} due)
                        </span>
                        <span className="text-ink-secondary">
                          G: {b.grammar_learned}/{b.grammar_total} ({b.grammar_due} due)
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card tone="ivory" className="p-5">
                  <SectionHeader
                    title="7-Day Retention Tracking"
                    subtitle={`Total logged reviews: ${srsOverview.total_reviews_logged}`}
                  />
                  <div className="grid grid-cols-7 gap-1 pt-2 sm:gap-2">
                    {srsOverview.daily_history.map((d) => (
                      <div
                        key={d.date}
                        className="flex flex-col items-center rounded-lg border border-bluejp-soft bg-cream px-0.5 py-1.5 text-center sm:rounded-xl sm:p-2"
                      >
                        <span className="text-[9px] font-bold text-ink-label sm:text-[10px]">
                          {d.date.slice(5)}
                        </span>
                        <span className="mt-0.5 text-xs font-extrabold text-ink-heading sm:mt-1 sm:text-sm">
                          {d.total_reviews}
                        </span>
                        <span className="text-[9px] font-semibold text-ink-secondary sm:text-[10px]">
                          {d.retention_pct != null ? `${Math.round(d.retention_pct)}%` : "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </div>
          )}

          {/* ===================== TAB 2: PHASE 4 MISTAKE NOTEBOOK ===================== */}
          {tab === "mistakes" && mistakesData && (
            <div className="space-y-6">
              {/* Summary Strip — Hairline Divided */}
              <div className="grid divide-y divide-warmgray/80 overflow-hidden rounded-2xl border border-warmgray bg-ivory shadow-subtle sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                <div className="p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-ink-label">
                    Total Logged
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-ink-heading">
                    {mistakesData.summary.total}
                  </div>
                </div>
                <div className="bg-tulip/25 p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-tulip-deep">
                    Needs Review
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-ink-heading">
                    {mistakesData.summary.needs_review}
                  </div>
                </div>
                <div className="bg-champagne-soft/45 p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-ink-label">
                    Improving (1+ streak)
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-ink-heading">
                    {mistakesData.summary.improving}
                  </div>
                </div>
                <div className="bg-sage/35 p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-sage-deep">
                    Mastered (2+ streak)
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-ink-heading">
                    {mistakesData.summary.mastered}
                  </div>
                </div>
              </div>

              {/* Active Mistake Drill */}
              {mistakeSession !== null && (
                <Card tone="ivory" className="border-2 border-tulip-border p-6">
                  {mistakeFinished ? (
                    <div className="py-4 text-center">
                      <div className="mb-3 flex justify-center">
                        <TulumiMascot mood="celebrating" stage="blooming" size={78} />
                      </div>
                      <h2 className="text-xl font-extrabold text-ink-heading">
                        Mistake Drill Complete ({mistakeScore.correct}/{mistakeScore.total})
                      </h2>
                      <p className="mt-1 text-xs text-ink-secondary">
                        Correctly answered items moved toward Improving &amp; Mastered!
                      </p>
                      <Button
                        className="mt-4"
                        onClick={() => {
                          setMistakeSession(null);
                          void loadAllData();
                        }}
                      >
                        Return to Mistake Notebook
                      </Button>
                    </div>
                  ) : currentMistakeQ ? (
                    <div className="mx-auto max-w-2xl space-y-4">
                      <div className="flex items-center justify-between">
                        <Badge tone="tulip">
                          {currentMistakeQ.item_type.toUpperCase()} · Missed {currentMistakeQ.miss_count}x
                        </Badge>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setMistakeSession(null)}
                        >
                          Exit Drill
                        </Button>
                      </div>
                      <div className="rounded-2xl border border-bluejp-soft bg-cream p-5 text-center">
                        <div className="text-xs font-bold text-ink-label">
                          {currentMistakeQ.prompt}
                        </div>
                        <div className="mt-2 font-jp text-3xl font-extrabold text-ink-heading">
                          {currentMistakeQ.japanese}
                        </div>
                        {mistakeFeedback && currentMistakeQ.reading && (
                          <div className="mt-1 font-jp text-sm font-semibold text-slatejp">
                            {currentMistakeQ.reading}
                          </div>
                        )}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {currentMistakeQ.options.map((opt, optIdx) => {
                          const isExpected = opt === currentMistakeQ.correct_answer;
                          const isPicked = mistakeSelectedOpt === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={Boolean(mistakeFeedback)}
                              onClick={() => handleAnswerMistake(opt)}
                              className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm font-bold transition ${
                                mistakeFeedback
                                  ? isExpected
                                    ? "border-sage-border bg-sage text-ink-heading animate-correct-pulse"
                                    : isPicked
                                    ? "border-tulip-border bg-tulip text-tulip-deep animate-incorrect-nudge"
                                    : "border-bluejp-soft bg-cream text-ink-secondary"
                                  : "border-bluejp-soft bg-cream text-ink-heading hover:bg-bluejp-pale"
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                {!mistakeFeedback && optIdx < 4 && (
                                  <KeyBadge k={String(optIdx + 1)} />
                                )}
                                <span className="truncate">{opt}</span>
                              </span>
                              {mistakeFeedback && isExpected && (
                                <span aria-label="Correct answer" className="shrink-0 font-extrabold text-sage-deep">
                                  ✓
                                </span>
                              )}
                              {mistakeFeedback && isPicked && !isExpected && (
                                <span aria-label="Incorrect selection" className="shrink-0 font-extrabold text-tulip-deep">
                                  ✗
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {mistakeFeedback && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage-border bg-sage p-3 text-xs font-bold text-ink-heading">
                          <span>
                            {mistakeFeedback.correct
                              ? `Nice repair! Status: ${mistakeFeedback.status} (streak ${mistakeFeedback.streak}) · +${mistakeFeedback.xp} XP`
                              : `Keep practicing—we will keep this in Needs Review. (${currentMistakeQ.explanation})`}
                          </span>
                          <Button
                            size="sm"
                            onClick={() => {
                              setMistakeFeedback(null);
                              setMistakeSelectedOpt(null);
                              setMistakeIdx((i) => i + 1);
                            }}
                          >
                            Next →
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : null}
                </Card>
              )}

              {/* Filters & Custom Drill Launch */}
              <Card tone="cream" className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {MISTAKE_TYPES.map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setMistakeTypeFilter(t.value)}
                        className={`rounded-full border px-3 py-1 text-xs font-bold ${
                          mistakeTypeFilter === t.value
                            ? "border-slatejp bg-dusty text-ink-heading"
                            : "border-bluejp-soft bg-ivory text-ink-secondary"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={mistakeStatusFilter}
                      onChange={(e) => setMistakeStatusFilter(e.target.value)}
                      className="rounded-xl border border-bluejp-muted bg-ivory px-3 py-1.5 text-xs font-bold text-ink-heading"
                    >
                      <option value="all">All Statuses</option>
                      <option value="needs_review">Needs Review</option>
                      <option value="improving">Improving</option>
                      <option value="mastered">Mastered</option>
                    </select>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={
                        startingMistakeDrill ||
                        mistakesData.summary.needs_review + mistakesData.summary.improving === 0
                      }
                      onClick={() => handleStartMistakeDrill(25)}
                    >
                      {startingMistakeDrill ? "Starting..." : "Practice Active Mistakes →"}
                    </Button>
                  </div>
                </div>
              </Card>

              {mistakesData.items.length === 0 ? (
                <EmptyState
                  title="Your Mistake Notebook is spotless!"
                  description="Any incorrect answer across Vocabulary, Kanji, Grammar, Kana, or Sentence exercises is automatically captured here for focused improvement."
                />
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {mistakesData.items.map((m) => (
                    <Card key={m.id} tone="ivory" className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge tone="pale">{m.item_type.toUpperCase()}</Badge>
                          {m.jlpt_level && <Badge tone="neutral">N{m.jlpt_level}</Badge>}
                        </div>
                        <Badge
                          tone={
                            m.status === "mastered"
                              ? "sage"
                              : m.status === "improving"
                              ? "champagne"
                              : "tulip"
                          }
                        >
                          {m.status === "mastered" ? (
                            <span className="inline-flex items-center gap-1">
                              <CheckIcon className="h-3 w-3" />
                              Mastered
                            </span>
                          ) : m.status === "improving"
                            ? `Improving (${m.correct_streak} streak)`
                            : `Missed ${m.miss_count}x`}
                        </Badge>
                      </div>
                      <div className="mt-2 font-jp text-xl font-extrabold text-ink-heading">
                        {m.japanese}
                        {m.reading && (
                          <span className="ml-2 text-xs font-bold text-ink-label">
                            ({m.reading})
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs font-bold text-ink">
                        Answer: {m.expected_answer}
                      </div>
                      {m.last_user_answer && (
                        <div className="mt-0.5 text-[11px] font-semibold text-tulip-deep">
                          Last miss: {m.last_user_answer}
                        </div>
                      )}
                      {m.explanation && (
                        <p className="mt-1.5 text-xs text-ink-secondary">{m.explanation}</p>
                      )}
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 3: PHASE 5 & PHASE 6 ===================== */}
          {tab === "personalized" && personalizedData && (
            <div className="space-y-8">
              {/* Learner Knowledge Snapshot */}
              <Card tone="sage" className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <Badge tone="sage">
                      Estimated Readiness · JLPT N{personalizedData.snapshot.estimated_jlpt_level}
                    </Badge>
                    <h2 className="mt-2 text-xl font-extrabold text-ink-heading">
                      Personalized Tulumi Study Snapshot
                    </h2>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      Recommendations consider your learned Kana, Vocabulary, Kanji, Grammar, SM-2 retention, and Mistake Notebook.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge tone="pale">
                      Kana {personalizedData.snapshot.kana_learned}/{personalizedData.snapshot.kana_total}
                    </Badge>
                    <Badge tone="pale">
                      Vocab {personalizedData.snapshot.vocab_learned}
                    </Badge>
                    <Badge tone="pale">
                      Kanji {personalizedData.snapshot.kanji_learned}
                    </Badge>
                    <Badge tone="champagne">
                      Accuracy {personalizedData.snapshot.overall_accuracy_pct}%
                    </Badge>
                  </div>
                </div>
              </Card>

              {/* Smart Recommendations */}
              <section>
                <SectionHeader
                  title="Recommended Next Steps"
                  subtitle="Ordered dynamically from your retention, due cards, mistakes, and island curriculum"
                />
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {personalizedData.recommendations.map((rec) => (
                    <Card key={rec.id} tone="ivory" interactive className="flex flex-col justify-between p-5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone="slate">{rec.badge || rec.category}</Badge>
                          <span className="text-[11px] font-bold text-ink-label">
                            ~{rec.estimated_minutes} min
                          </span>
                        </div>
                        <h3 className="mt-2.5 text-base font-extrabold text-ink-heading">
                          {rec.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                          {rec.reason}
                        </p>
                      </div>
                      <Link to={rec.target_route} className="mt-4 block">
                        <Button size="sm" variant="primary" className="w-full">
                          {rec.action_label} →
                        </Button>
                      </Link>
                    </Card>
                  ))}
                </div>
              </section>

              {/* Adaptive Sentences Preview */}
              <section>
                <SectionHeader
                  title="Adaptive Sentences Tuned to Your Progress"
                  subtitle="Matched using your learned Kana, Vocabulary, Kanji & Grammar readiness"
                  action={
                    <Link to="/sentences">
                      <Button variant="outline" size="sm">
                        Open Sentences Workshop →
                      </Button>
                    </Link>
                  }
                />
                <div className="grid gap-4 md:grid-cols-2">
                  {personalizedData.adaptive_sentences.slice(0, 4).map((s) => (
                    <Card key={s.id} tone="pale" className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone="champagne">{s.source_label}</Badge>
                        <Badge tone="sage">{s.readiness_pct}% Ready</Badge>
                      </div>
                      <div className="mt-2 font-jp text-lg font-extrabold text-ink-heading">
                        {s.japanese}
                      </div>
                      <div className="mt-0.5 font-jp text-xs font-semibold text-ink-label">
                        {s.reading}
                      </div>
                      <div className="mt-1.5 text-xs font-semibold text-ink">
                        {s.english}
                      </div>
                    </Card>
                  ))}
                </div>
              </section>

              {/* Upcoming Tulumi Features Preview */}
              <Card tone="cream" className="p-6">
                <SectionHeader
                  title="Coming Soon to Tulumi"
                  subtitle="Upcoming study experiences planned for your Japanese journey"
                />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { title: "Reading Passages", status: "Available Now", note: "Graded stories with reading hints, lookup, and audio" },
                    { title: "Variable-Speed Audio", status: "Available Now", note: "Listen at 0.75x, 1.0x, or 1.25x speed in supported stories" },
                    { title: "Listening Practice", status: "Planned", note: "Guided dictation and everyday audio comprehension" },
                    { title: "Kanji Stroke Trainer", status: "Planned", note: "Step-by-step interactive stroke-order writing guide" },
                    { title: "Handwriting Practice", status: "Planned", note: "Draw characters on screen with instant feedback" },
                    { title: "Conversation Practice", status: "Planned", note: "Guided everyday dialogues matched to your level" },
                    { title: "Review Forecast", status: "Planned", note: "14-day review schedule and memory strength insights" },
                    { title: "Smart Review Studio", status: "Available Now", note: "Spaced repetition across Vocab, Kanji, and Grammar" },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="rounded-xl border border-bluejp-soft bg-ivory p-3.5"
                    >
                      <Badge
                        tone={item.status === "Available Now" ? "sage" : "neutral"}
                      >
                        {item.status}
                      </Badge>
                      <div className="mt-2 text-xs font-extrabold text-ink-heading">
                        {item.title}
                      </div>
                      <p className="mt-1 text-[11px] text-ink-secondary">{item.note}</p>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}
        </>
      )}

      {activeSessionType !== null && (
        <ShortcutsHintBar
          items={[
            { key: "1–4", label: "Choose" },
            { key: "Space", label: "Next Card" },
            { key: "R", label: "Audio" },
          ]}
          onOpenHelp={() => setShortcutsOpen(true)}
        />
      )}

      <ShortcutsHelpModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </AppShell>
  );
}
