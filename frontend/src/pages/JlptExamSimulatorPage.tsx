import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  getJlptExamDetail,
  saveJlptExamResponse,
  submitJlptExam,
  type JlptExamDetail,
  type JlptQuestionClient,
} from "../api/jlpt";
import { playTulumiJapanese, stopTulumiAudio } from "../utils/tulumiAudio";

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function JlptExamSimulatorPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();

  const [exam, setExam] = useState<JlptExamDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [startedTimer, setStartedTimer] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [audioStatus, setAudioStatus] = useState<string | null>(null);
  const [showPracticeReading, setShowPracticeReading] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<"all" | "incorrect" | "flagged" | "correct">("all");

  const questionOpenedAtRef = useRef<number>(Date.now());
  const autoSubmittedRef = useRef<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!attemptId) return;
      setLoading(true);
      setError(null);
      try {
        const detail = await getJlptExamDetail(attemptId);
        if (cancelled) return;
        setExam(detail);
        setElapsedSeconds(detail.elapsed_seconds);
        // Resume directly if the user already started or answered anything
        if (detail.status !== "in_progress" || detail.elapsed_seconds > 0 || detail.answered_count > 0) {
          setStartedTimer(true);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load exam attempt");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
      stopTulumiAudio();
    };
  }, [attemptId]);

  const handleFinalizeSubmit = useCallback(
    async (timedOut = false) => {
      if (!attemptId || !exam || exam.status !== "in_progress" || submitting) return;
      setSubmitting(true);
      setShowConfirmSubmit(false);
      stopTulumiAudio();
      try {
        const graded = await submitJlptExam(attemptId, elapsedSeconds, timedOut);
        setExam(graded);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to submit exam");
      } finally {
        setSubmitting(false);
      }
    },
    [attemptId, exam, elapsedSeconds, submitting]
  );

  // Live 1-second timer while exam is active
  useEffect(() => {
    if (!exam || exam.status !== "in_progress" || !startedTimer) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (next >= exam.time_limit_seconds && !autoSubmittedRef.current) {
          autoSubmittedRef.current = true;
          void handleFinalizeSubmit(true);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [exam, startedTimer, handleFinalizeSubmit]);

  useEffect(() => {
    questionOpenedAtRef.current = Date.now();
    setAudioStatus(null);
    stopTulumiAudio();
  }, [currentIndex]);

  const remainingSeconds = exam ? Math.max(0, exam.time_limit_seconds - elapsedSeconds) : 0;
  const currentQuestion: JlptQuestionClient | null = exam?.questions[currentIndex] ?? null;

  const unansweredCount = useMemo(() => {
    if (!exam) return 0;
    return exam.questions.filter((q) => q.selected_index === null).length;
  }, [exam]);

  const flaggedCount = useMemo(() => {
    if (!exam) return 0;
    return exam.questions.filter((q) => q.flagged).length;
  }, [exam]);

  async function handleSelectOption(optionIdx: number) {
    if (!exam || !currentQuestion || exam.status !== "in_progress" || !attemptId) return;
    const responseMs = Math.max(300, Date.now() - questionOpenedAtRef.current);

    setExam((prev) => {
      if (!prev) return prev;
      const updated = prev.questions.map((q, idx) =>
        idx === currentIndex ? { ...q, selected_index: optionIdx } : q
      );
      return {
        ...prev,
        questions: updated,
        answered_count: updated.filter((q) => q.selected_index !== null).length,
      };
    });

    try {
      await saveJlptExamResponse(attemptId, {
        question_id: currentQuestion.id,
        selected_index: optionIdx,
        response_ms: responseMs,
        elapsed_seconds: elapsedSeconds,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save response");
    }
  }

  async function handleToggleFlag() {
    if (!exam || !currentQuestion || exam.status !== "in_progress" || !attemptId) return;
    const nextFlag = !currentQuestion.flagged;

    setExam((prev) => {
      if (!prev) return prev;
      const updated = prev.questions.map((q, idx) =>
        idx === currentIndex ? { ...q, flagged: nextFlag } : q
      );
      return {
        ...prev,
        questions: updated,
        flagged_count: updated.filter((q) => q.flagged).length,
      };
    });

    try {
      await saveJlptExamResponse(attemptId, {
        question_id: currentQuestion.id,
        flagged: nextFlag,
        elapsed_seconds: elapsedSeconds,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update flag");
    }
  }

  async function handlePlayExamAudio(q: JlptQuestionClient, rate = 1.0) {
    if (!exam || !attemptId || !q.audio_text) return;
    const maxPlays = q.max_audio_plays;
    if (exam.status === "in_progress" && maxPlays !== null && q.audio_plays >= maxPlays) {
      setAudioStatus(`Replay limit reached (${maxPlays}/${maxPlays} plays in exam mode).`);
      return;
    }

    const nextPlays = q.audio_plays + 1;
    if (exam.status === "in_progress") {
      setExam((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          questions: prev.questions.map((item) =>
            item.id === q.id ? { ...item, audio_plays: nextPlays } : item
          ),
        };
      });
      void saveJlptExamResponse(attemptId, {
        question_id: q.id,
        audio_plays: nextPlays,
        elapsed_seconds: elapsedSeconds,
      });
    }

    setAudioStatus("Playing audio…");
    const outcome = await playTulumiJapanese({
      text: q.audio_text,
      reading: q.audio_reading ?? undefined,
      audioType: "sentence",
      rate,
    });
    setAudioStatus(
      outcome.played
        ? outcome.isNativeHuman
          ? `Native recording (${outcome.sourceLabel})`
          : "Japanese speech synthesis"
        : "Audio playback unavailable"
    );
  }

  const filteredReviewQuestions = useMemo(() => {
    if (!exam) return [];
    return exam.questions.filter((q) => {
      if (reviewFilter === "incorrect") return q.is_correct === false;
      if (reviewFilter === "correct") return q.is_correct === true;
      if (reviewFilter === "flagged") return q.flagged;
      return true;
    });
  }, [exam, reviewFilter]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream p-6 text-ink">
        <div className="rounded-3xl border border-warmgray bg-ivory px-8 py-6 text-sm font-bold text-ink-secondary shadow-layered">
          Loading JLPT Exam Simulator…
        </div>
      </div>
    );
  }

  if (error && !exam) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream p-6 text-ink">
        <div className="max-w-md space-y-4 rounded-3xl border border-tulip-border bg-ivory p-6 text-center shadow-layered">
          <h1 className="text-lg font-extrabold text-ink-heading">Unable to Open Exam</h1>
          <p className="text-sm text-ink-secondary">{error}</p>
          <button
            type="button"
            onClick={() => navigate("/jlpt")}
            className="rounded-xl border border-slatejp bg-bluejp-pale px-5 py-2 text-xs font-extrabold text-ink-heading"
          >
            Back to JLPT Center
          </button>
        </div>
      </div>
    );
  }

  if (!exam) return null;

  // 1. PRE-EXAM INSTRUCTION SCREEN
  if (exam.status === "in_progress" && !startedTimer) {
    return (
      <div
        style={{
          paddingTop: "max(1.25rem, env(safe-area-inset-top))",
          paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
        }}
        className="min-h-dvh-safe bg-cream px-3 text-ink sm:px-4"
      >
        <div className="mx-auto max-w-2xl rounded-2xl border border-bluejp-soft bg-ivory p-4 shadow-layered sm:rounded-3xl sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-dusty-border bg-bluejp-pale px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-ink-heading">
            <span>JLPT {exam.code} Exam Instructions</span>
            <span className="capitalize">· {exam.exam_type.replace("_", " ")}</span>
          </div>
          <h1 className="mt-3 text-2xl font-extrabold text-ink-heading">
            Ready to Begin Your {exam.code} Simulation?
          </h1>
          <p className="mt-2 text-sm text-ink-secondary">
            Review the examination rules below before starting the countdown timer.
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2 sm:mt-5 sm:gap-3">
            <div className="rounded-2xl border border-warmgray bg-cream p-2.5 sm:p-4">
              <div className="text-[10px] font-bold uppercase text-ink-muted sm:text-[11px]">Questions</div>
              <div className="mt-0.5 text-lg font-extrabold text-ink-heading sm:mt-1 sm:text-xl">
                {exam.total_questions}
              </div>
            </div>
            <div className="rounded-2xl border border-warmgray bg-cream p-2.5 sm:p-4">
              <div className="text-[10px] font-bold uppercase text-ink-muted sm:text-[11px]">Time</div>
              <div className="mt-0.5 text-lg font-extrabold text-ink-heading sm:mt-1 sm:text-xl">
                {Math.round(exam.time_limit_seconds / 60)}m
              </div>
            </div>
            <div className="rounded-2xl border border-warmgray bg-cream p-2.5 sm:p-4">
              <div className="text-[10px] font-bold uppercase text-ink-muted sm:text-[11px]">Target</div>
              <div className="mt-0.5 text-lg font-extrabold text-ink-heading sm:mt-1 sm:text-xl">
                {exam.overall_pass_score}/180
              </div>
            </div>
          </div>

          <ul className="mt-5 space-y-2 rounded-2xl border border-warmgray bg-cream p-4 text-xs text-ink-secondary">
            <li>
              • <strong className="text-ink-heading">Answers are locked during the exam:</strong>{" "}
              Correct answers and explanations appear only after you submit.
            </li>
            <li>
              • <strong className="text-ink-heading">Auto-save enabled:</strong> Every answer and
              flagged question persists immediately to the database if you refresh.
            </li>
            <li>
              • <strong className="text-ink-heading">Listening playback rules:</strong>{" "}
              {exam.mode === "exam"
                ? "Strict Exam Mode limits listening clips to 2 plays per question."
                : "Practice Mode allows unlimited audio replays and reading hints."}
            </li>
            <li>
              • <strong className="text-ink-heading">Official sectional cutoffs:</strong> You must
              meet both the overall score ({exam.overall_pass_score}/180) and every sectional minimum
              to earn a Simulated Pass.
            </li>
          </ul>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/jlpt"
              className="rounded-xl border border-warmgray bg-cream px-4 py-2.5 text-xs font-extrabold text-ink-secondary hover:text-ink-heading"
            >
              ← Return to JLPT Center
            </Link>
            <button
              type="button"
              onClick={() => setStartedTimer(true)}
              className="rounded-xl border border-slatejp bg-bluejp-pale px-6 py-2.5 text-sm font-extrabold text-ink-heading shadow-subtle hover:bg-dusty"
            >
              Start Exam Timer →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. POST-SUBMISSION RESULTS & REVIEW SCREEN
  if (exam.status !== "in_progress") {
    return (
      <div className="min-h-screen bg-cream px-4 py-8 text-ink">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/jlpt"
              className="rounded-xl border border-warmgray bg-ivory px-4 py-2 text-xs font-extrabold text-ink-heading hover:border-slatejp"
            >
              ← Back to JLPT Preparation Center
            </Link>
            <span className="text-xs font-bold text-ink-muted">
              {exam.code} · {exam.exam_type.replace("_", " ")} · Completed
            </span>
          </div>

          {/* Score Summary Card */}
          <section className="rounded-3xl border border-bluejp-soft bg-ivory p-6 shadow-layered">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-lg border px-3 py-1 text-xs font-extrabold ${
                      exam.passed_simulated
                        ? "border-sage-border bg-sage text-sage-deep"
                        : "border-tulip-border bg-tulip text-ink-heading"
                    }`}
                  >
                    {exam.passed_simulated ? "Simulated Pass" : "Simulated Not Passed"}
                  </span>
                  {exam.readiness_classification && (
                    <span className="rounded-lg border border-bluejp-soft bg-bluejp-pale px-3 py-1 text-xs font-extrabold text-ink-heading">
                      Readiness: {exam.readiness_classification}
                    </span>
                  )}
                  {exam.xp_awarded > 0 && (
                    <span className="rounded-lg border border-champagne-border bg-champagne-soft px-3 py-1 text-xs font-extrabold text-ink-heading">
                      +{exam.xp_awarded} XP
                    </span>
                  )}
                </div>
                <h1 className="mt-2 text-2xl font-extrabold text-ink-heading">
                  {exam.code} Exam Results &amp; Breakdown
                </h1>
                <p className="mt-1 text-xs text-ink-secondary">{exam.scoring_disclaimer}</p>
              </div>

              <div className="rounded-2xl border border-slatejp/40 bg-bluejp-mist px-6 py-4 text-center">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                  Simulated Score
                </div>
                <div className="mt-1 text-3xl font-extrabold text-ink-heading">
                  {exam.estimated_scaled_score ?? 0}
                  <span className="text-base font-bold text-ink-muted"> / 180</span>
                </div>
                <div className="mt-0.5 text-[11px] font-bold text-ink-secondary">
                  Pass target: {exam.overall_pass_score}/180 · Raw: {exam.correct_count}/
                  {exam.total_questions} ({exam.raw_accuracy_pct}%)
                </div>
              </div>
            </div>

            {/* Official Sectional Minimum Breakdown */}
            {exam.section_results.length > 0 && (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {exam.section_results.map((sec) => (
                  <div
                    key={sec.key}
                    className="rounded-2xl border border-warmgray bg-cream p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-ink-heading">{sec.label}</span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${
                          sec.passed_minimum
                            ? "border-sage-border bg-sage text-sage-deep"
                            : "border-tulip-border bg-tulip text-ink-heading"
                        }`}
                      >
                        {sec.passed_minimum ? "Passed Min" : "Below Min"}
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline justify-between">
                      <span className="text-xl font-extrabold text-ink-heading">
                        {sec.simulated_score}
                        <span className="text-xs font-bold text-ink-muted">
                          {" "}
                          / {sec.max_points}
                        </span>
                      </span>
                      <span className="text-xs font-bold text-ink-secondary">
                        Min {sec.min_pass} · Raw {sec.raw_correct}/{sec.raw_total} (
                        {sec.accuracy_pct}%)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Question-by-Question Review */}
          <section className="rounded-3xl border border-warmgray bg-ivory p-6 shadow-layered">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-warmgray pb-4">
              <h2 className="text-base font-extrabold text-ink-heading">
                Question-by-Question Review ({filteredReviewQuestions.length})
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {(["all", "incorrect", "flagged", "correct"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setReviewFilter(f)}
                    className={`rounded-lg border px-3 py-1 text-xs font-extrabold capitalize ${
                      reviewFilter === f
                        ? "border-slatejp bg-bluejp-pale text-ink-heading"
                        : "border-warmgray bg-cream text-ink-secondary"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-4">
              {filteredReviewQuestions.map((q) => (
                <div
                  key={q.id}
                  className="rounded-2xl border border-warmgray bg-cream p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-extrabold">
                      <span className="text-ink-heading">Q{q.question_order}</span>
                      <span className="rounded-md border border-warmgray bg-ivory px-2 py-0.5 capitalize text-ink-secondary">
                        {q.category} · {q.topic}
                      </span>
                      {q.flagged && (
                        <span className="rounded-md border border-champagne-border bg-champagne-soft px-2 py-0.5 text-ink-heading">
                          Flagged
                        </span>
                      )}
                    </div>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-extrabold ${
                        q.is_correct
                          ? "border-sage-border bg-sage text-sage-deep"
                          : "border-tulip-border bg-tulip text-ink-heading"
                      }`}
                    >
                      {q.is_correct ? "Correct" : q.selected_index === null ? "Unanswered" : "Incorrect"}
                    </span>
                  </div>

                  {q.passage && (
                    <p className="mt-2 whitespace-pre-line rounded-xl border border-warmgray/80 bg-ivory p-3 font-jp text-sm text-ink-heading">
                      {q.passage}
                    </p>
                  )}

                  {q.audio_text && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-bluejp-soft bg-bluejp-mist/70 p-2.5 text-xs">
                      <button
                        type="button"
                        onClick={() => void handlePlayExamAudio(q, 1.0)}
                        className="rounded-lg border border-slatejp bg-ivory px-2.5 py-1 font-extrabold text-ink-heading"
                      >
                        Replay Audio
                      </button>
                      <span className="font-jp text-ink-heading">{q.audio_text}</span>
                    </div>
                  )}

                  <p className="mt-2 font-jp text-sm font-extrabold text-ink-heading">{q.prompt}</p>

                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt, idx) => {
                      const isCorrectOpt = q.correct_index === idx;
                      const isSelected = q.selected_index === idx;
                      let cls = "border-warmgray bg-ivory text-ink-secondary";
                      if (isCorrectOpt) cls = "border-sage-border bg-sage text-sage-deep font-extrabold";
                      else if (isSelected && !isCorrectOpt)
                        cls = "border-tulip-border bg-tulip text-ink-heading font-extrabold";
                      return (
                        <div
                          key={idx}
                          className={`rounded-xl border px-3 py-2 font-jp text-xs ${cls}`}
                        >
                          {idx + 1}. {opt}
                          {isCorrectOpt ? " (Correct)" : ""}
                          {isSelected && !isCorrectOpt ? " (Your Answer)" : ""}
                        </div>
                      );
                    })}
                  </div>

                  {q.explanation && (
                    <p className="mt-3 rounded-xl border border-bluejp-soft bg-ivory p-3 text-xs leading-relaxed text-ink-heading">
                      <strong className="text-ink-heading">Explanation: </strong>
                      {q.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // 3. ACTIVE DISTRACTION-FREE EXAM SIMULATOR
  const timerWarning = remainingSeconds <= 120;

  return (
    <div className="min-h-dvh-safe bg-cream text-ink">
      {/* Sticky Exam Top Bar (iPhone Safe-Area Aware) */}
      <header
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
        className="sticky top-0 z-30 border-b border-warmgray bg-ivory/95 px-3.5 pb-3 backdrop-blur-md sm:px-4"
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/jlpt"
              className="rounded-xl border border-warmgray bg-cream px-3 py-1.5 text-xs font-extrabold text-ink-secondary hover:text-ink-heading"
            >
              Exit
            </Link>
            <div>
              <div className="text-xs font-extrabold text-ink-heading">
                JLPT {exam.code} ·{" "}
                <span className="capitalize">{exam.exam_type.replace("_", " ")}</span>
              </div>
              <div className="text-[11px] font-bold text-ink-muted">
                Answered {exam.answered_count} / {exam.total_questions} · Flagged {flaggedCount}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`rounded-xl border px-3.5 py-1.5 font-mono text-sm font-extrabold ${
                timerWarning
                  ? "border-tulip-border bg-tulip text-ink-heading"
                  : "border-bluejp-soft bg-bluejp-mist text-ink-heading"
              }`}
              aria-label="Time remaining"
            >
              ⏱ {formatClock(remainingSeconds)}
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowConfirmSubmit(true)}
              className="rounded-xl border border-slatejp bg-bluejp-pale px-4 py-1.5 text-xs font-extrabold text-ink-heading hover:bg-dusty"
            >
              Submit Exam
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div className="mx-auto mt-4 max-w-6xl px-4">
          <div className="rounded-2xl border border-tulip-border bg-tulip/50 px-4 py-2.5 text-xs font-bold text-ink-heading">
            {error}
          </div>
        </div>
      )}

      {/* Main Two-Column Exam Layout */}
      <main
        style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom))" }}
        className="mx-auto grid max-w-6xl gap-5 px-3.5 pt-5 sm:px-4 lg:grid-cols-[1fr_280px]"
      >
        {/* Question Area */}
        {currentQuestion && (
          <section className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warmgray pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg border border-dusty-border bg-bluejp-pale px-2.5 py-1 text-xs font-extrabold text-ink-heading">
                  Question {currentIndex + 1} of {exam.total_questions}
                </span>
                <span className="rounded-lg border border-warmgray bg-cream px-2.5 py-1 text-xs font-bold capitalize text-ink-secondary">
                  {currentQuestion.category} · {currentQuestion.topic}
                </span>
              </div>

              <button
                type="button"
                onClick={() => void handleToggleFlag()}
                className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                  currentQuestion.flagged
                    ? "border-champagne-border bg-champagne-soft text-ink-heading"
                    : "border-warmgray bg-cream text-ink-secondary hover:text-ink-heading"
                }`}
              >
                {currentQuestion.flagged ? "★ Flagged for Review" : "☆ Flag Question"}
              </button>
            </div>

            {/* Reading Passage */}
            {currentQuestion.passage && (
              <div className="mt-4 rounded-2xl border border-warmgray bg-cream p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-ink-heading">
                    {currentQuestion.passage_title ?? "Passage"}
                  </span>
                  {exam.mode === "practice" && currentQuestion.passage_reading && (
                    <button
                      type="button"
                      onClick={() => setShowPracticeReading((v) => !v)}
                      className="rounded-lg border border-warmgray bg-ivory px-2.5 py-1 text-[11px] font-bold text-ink-secondary"
                    >
                      {showPracticeReading ? "Hide Reading" : "Show Reading"}
                    </button>
                  )}
                </div>
                <p className="mt-2 whitespace-pre-line font-jp text-base leading-relaxed text-ink-heading">
                  {currentQuestion.passage}
                </p>
                {exam.mode === "practice" &&
                  showPracticeReading &&
                  currentQuestion.passage_reading && (
                    <p className="mt-2 border-t border-warmgray/70 pt-2 font-jp text-xs text-ink-secondary">
                      {currentQuestion.passage_reading}
                    </p>
                  )}
              </div>
            )}

            {/* Listening Audio Player */}
            {currentQuestion.audio_text && (
              <div className="mt-4 rounded-2xl border border-bluejp-soft bg-bluejp-mist/80 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        currentQuestion.max_audio_plays !== null &&
                        currentQuestion.audio_plays >= currentQuestion.max_audio_plays
                      }
                      onClick={() => void handlePlayExamAudio(currentQuestion, 1.0)}
                      className="rounded-xl border border-slatejp bg-bluejp-pale px-4 py-2 text-xs font-extrabold text-ink-heading disabled:opacity-50"
                    >
                      Play Listening Clip
                    </button>
                    {exam.mode === "practice" && (
                      <button
                        type="button"
                        onClick={() => void handlePlayExamAudio(currentQuestion, 0.8)}
                        className="rounded-xl border border-warmgray bg-ivory px-3 py-2 text-xs font-bold text-ink-heading"
                      >
                        Slow (0.8x)
                      </button>
                    )}
                  </div>
                  <span className="text-xs font-extrabold text-ink-secondary">
                    {currentQuestion.max_audio_plays !== null
                      ? `Plays used: ${currentQuestion.audio_plays} / ${currentQuestion.max_audio_plays}`
                      : `Plays: ${currentQuestion.audio_plays} (Unlimited)`}
                  </span>
                </div>
                {audioStatus && (
                  <p className="mt-2 text-xs font-medium text-ink-secondary">{audioStatus}</p>
                )}
              </div>
            )}

            {/* Prompt */}
            <h2 className="mt-5 font-jp text-lg font-extrabold leading-relaxed text-ink-heading">
              {currentQuestion.prompt}
            </h2>

            {/* Choices */}
            <div className="mt-5 space-y-2.5">
              {currentQuestion.options.map((opt, idx) => {
                const selected = currentQuestion.selected_index === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void handleSelectOption(idx)}
                    className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3.5 text-left font-jp text-sm font-bold transition ${
                      selected
                        ? "border-slatejp bg-bluejp-pale text-ink-heading shadow-subtle"
                        : "border-warmgray bg-cream text-ink-heading hover:border-dusty-border hover:bg-bluejp-mist/60"
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-extrabold ${
                        selected
                          ? "border-slatejp bg-ivory text-ink-heading"
                          : "border-warmgray bg-ivory text-ink-secondary"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            {/* Footer Prev/Next */}
            <div className="mt-6 flex items-center justify-between border-t border-warmgray pt-4">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="rounded-xl border border-warmgray bg-cream px-4 py-2 text-xs font-extrabold text-ink-heading disabled:opacity-40"
              >
                ← Previous
              </button>
              {currentIndex + 1 < exam.total_questions ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.min(exam.total_questions - 1, i + 1))}
                  className="rounded-xl border border-slatejp bg-bluejp-pale px-5 py-2 text-xs font-extrabold text-ink-heading hover:bg-dusty"
                >
                  Next Question →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowConfirmSubmit(true)}
                  className="rounded-xl border border-sage-border bg-sage px-5 py-2 text-xs font-extrabold text-sage-deep"
                >
                  Review &amp; Submit Exam
                </button>
              )}
            </div>
          </section>
        )}

        {/* Question Navigation Grid */}
        <aside className="h-fit rounded-3xl border border-warmgray bg-ivory p-4 shadow-layered">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
            Question Navigator
          </h3>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {exam.questions.map((q, idx) => {
              const isCurrent = idx === currentIndex;
              const isAnswered = q.selected_index !== null;
              let cls = "border-warmgray bg-cream text-ink-secondary";
              if (q.flagged) {
                cls = "border-champagne-border bg-champagne-soft text-ink-heading";
              } else if (isAnswered) {
                cls = "border-sage-border bg-sage text-sage-deep";
              }
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`relative flex min-h-[44px] items-center justify-center rounded-xl border text-xs font-extrabold transition ${cls} ${
                    isCurrent ? "ring-2 ring-slatejp ring-offset-1" : ""
                  }`}
                  aria-label={`Question ${idx + 1}${isAnswered ? ", answered" : ", unanswered"}${
                    q.flagged ? ", flagged" : ""
                  }`}
                >
                  {idx + 1}
                  {q.flagged && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-slatejp"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 space-y-1.5 border-t border-warmgray pt-3 text-[11px] font-bold text-ink-secondary">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded border border-sage-border bg-sage" />
              <span>Answered ({exam.answered_count})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded border border-warmgray bg-cream" />
              <span>Unanswered ({unansweredCount})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded border border-champagne-border bg-champagne-soft" />
              <span>Flagged ({flaggedCount})</span>
            </div>
          </div>
        </aside>
      </main>

      {/* Submit Confirmation Modal */}
      {showConfirmSubmit && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slatejp/40 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-3xl border border-bluejp-soft bg-ivory p-6 shadow-layered-lg">
            <h2 className="text-lg font-extrabold text-ink-heading">Submit JLPT {exam.code} Exam?</h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Once submitted, your answers are locked and graded against official N{exam.jlpt_level}{" "}
              sectional minimums.
            </p>
            {(unansweredCount > 0 || flaggedCount > 0) && (
              <div className="mt-3 rounded-2xl border border-champagne-border bg-champagne-soft p-3 text-xs font-bold text-ink-heading">
                {unansweredCount > 0 && (
                  <div>• You still have {unansweredCount} unanswered question(s).</div>
                )}
                {flaggedCount > 0 && (
                  <div>• You have {flaggedCount} flagged question(s) marked for review.</div>
                )}
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmSubmit(false)}
                className="rounded-xl border border-warmgray bg-cream px-4 py-2 text-xs font-extrabold text-ink-heading"
              >
                Continue Exam
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinalizeSubmit(false)}
                className="rounded-xl border border-slatejp bg-bluejp-pale px-5 py-2 text-xs font-extrabold text-ink-heading hover:bg-dusty"
              >
                {submitting ? "Grading…" : "Confirm & Submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
