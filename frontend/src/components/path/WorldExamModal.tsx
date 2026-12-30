import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchWorldExam,
  submitWorldExam,
  type WorldExamQuestion,
  type WorldExamResponse,
  type WorldExamResult,
} from "../../api/engagement";
import { playTulumiJapanese } from "../../utils/tulumiAudio";
import { playFeedbackChime } from "../../utils/tulumiSfx";
import { TulumiMascot } from "../brand/TulumiBrand";
import { Badge, Button, LoadingState, ProgressBar } from "../ui/Primitives";
import {
  CheckIcon,
  CloseIcon,
  TrophyIcon,
  VolumeIcon,
} from "../ui/TulumiIcons";

function OrderTiles({
  tiles,
  value,
  onChange,
}: {
  tiles: string[];
  value: string;
  onChange: (val: string) => void;
}) {
  const [picked, setPicked] = useState<number[]>([]);

  useEffect(() => {
    if (!value) setPicked([]);
  }, [value]);

  function addTile(idx: number) {
    if (picked.includes(idx)) return;
    const next = [...picked, idx];
    setPicked(next);
    onChange(next.length === tiles.length ? next.map((i) => tiles[i]).join(" / ") : "");
  }

  function removeAt(pos: number) {
    setPicked((prev) => prev.filter((_, i) => i !== pos));
    onChange("");
  }

  return (
    <div className="space-y-2.5">
      <div className="min-h-[52px] rounded-2xl border-2 border-dashed border-bluejp-border bg-cream p-3">
        {picked.length === 0 ? (
          <span className="text-xs text-ink-muted">
            Tap tiles below in natural Japanese word order…
          </span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {picked.map((tileIdx, pos) => (
              <button
                key={`${tileIdx}-${pos}`}
                type="button"
                onClick={() => removeAt(pos)}
                className="min-h-[38px] rounded-xl border border-bluejp-border bg-bluejp-pale px-2.5 py-1 font-jp text-xs font-bold text-bluejp-deep"
              >
                {tiles[tileIdx]}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {tiles.map((tile, idx) => {
          const used = picked.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              disabled={used}
              onClick={() => addTile(idx)}
              className={`min-h-[42px] rounded-xl border px-3 py-1.5 font-jp text-xs font-bold transition ${
                used
                  ? "border-warmgray bg-grayblue/50 text-ink-muted line-through opacity-50"
                  : "border-warmgray bg-ivory text-ink-heading hover:border-bluejp-border hover:bg-bluejp-mist"
              }`}
            >
              {tile}
            </button>
          );
        })}
        {picked.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setPicked([]);
              onChange("");
            }}
            className="ml-auto text-xs font-bold text-ink-secondary hover:underline"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

export function WorldExamModal({
  worldNumber,
  onClose,
  onCompleted,
}: {
  worldNumber: number;
  onClose: () => void;
  onCompleted: () => Promise<void>;
}) {
  const navigate = useNavigate();
  const [payload, setPayload] = useState<WorldExamResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<WorldExamResult | null>(null);
  const [playingAudio, setPlayingAudio] = useState(false);

  function load() {
    setLoading(true);
    setError(null);
    setResult(null);
    setAnswers({});
    setStep(0);
    fetchWorldExam(worldNumber)
      .then((res) => {
        setPayload(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not load World Examination.");
        setLoading(false);
      });
  }

  useEffect(() => {
    load();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [worldNumber]);

  const currentQuestion: WorldExamQuestion | null =
    payload?.questions[step] ?? null;
  const totalQ = payload?.questions.length ?? 0;
  const answeredCount = payload
    ? payload.questions.filter((q) => Boolean(answers[q.id]?.trim())).length
    : 0;
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] ?? "" : "";

  async function handlePlay(text: string) {
    setPlayingAudio(true);
    try {
      await playTulumiJapanese({ text });
    } catch {
      // ignore playback issues
    } finally {
      setPlayingAudio(false);
    }
  }

  async function handleSubmit() {
    if (!payload) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await submitWorldExam(
        worldNumber,
        answers,
        Math.max(0, payload.attempt_number - 1)
      );
      setResult(res);
      playFeedbackChime(res.passed ? "complete" : "incorrect");
      await onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit World Examination.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`World ${worldNumber} Examination`}
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-heading/50 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
        className="animate-soft-pop flex max-h-[95dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-bluejp-border bg-ivory shadow-layered-lg sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-warmgray px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="dusty">World {worldNumber} Exam · 40 Qs</Badge>
              {payload && !result && (
                <span className="text-[11px] font-bold text-ink-secondary">
                  Attempt #{payload.attempt_number} · Pass ≥ {payload.passing_score}% (≥ {payload.island_floor_score}% / island)
                </span>
              )}
            </div>
            <h2 className="mt-0.5 truncate text-base font-extrabold text-ink-heading sm:text-lg">
              {payload?.world_title ?? `World ${worldNumber} Comprehensive Exam`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exam"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-warmgray bg-cream text-ink-heading hover:bg-bluejp-mist"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        {payload && !result && (
          <div className="border-b border-warmgray/70 bg-cream/60 px-4 py-2.5 sm:px-6">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-ink-secondary">
              <span>
                Q{step + 1}/{totalQ}
                {currentQuestion && (
                  <>
                    {" · "}
                    <span className="uppercase">{currentQuestion.difficulty}</span>
                    {" · "}
                    {currentQuestion.is_cumulative
                      ? `Cumulative (Ch. ${currentQuestion.chapter_number})`
                      : `Island ${currentQuestion.chapter_number}`}
                  </>
                )}
              </span>
              <span>
                {payload.difficulty_breakdown.easy ?? 10}E ·{" "}
                {payload.difficulty_breakdown.medium ?? 20}M ·{" "}
                {payload.difficulty_breakdown.hard ?? 10}H ({answeredCount}/{totalQ} answered)
              </span>
            </div>
            <ProgressBar
              value={step + 1}
              max={Math.max(1, totalQ)}
              tone="blue"
              height="h-2"
            />
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {loading && <LoadingState message="Assembling your fresh 40-question examination..." />}
          {error && (
            <div className="rounded-2xl border border-umber/35 bg-umber-soft p-3.5 text-xs font-bold text-umber">
              {error}
            </div>
          )}

          {!loading && payload && !result && currentQuestion && (
            <div className="space-y-4">
              {!payload.readiness.all_requirements_met && step === 0 && (
                <div className="rounded-2xl border border-champagne-border bg-champagne-soft/65 p-3 text-xs text-ink-heading">
                  <strong>Heads up:</strong> You&apos;ve completed{" "}
                  {payload.readiness.lessons_completed}/{payload.readiness.lessons_total} lessons and{" "}
                  {payload.readiness.checkpoints_passed}/{payload.readiness.checkpoints_total} island checkpoints.
                  Passing this exam records verified mastery evidence, and finishing all checkpoints unlocks full world completion.
                </div>
              )}

              {currentQuestion.passage && (
                <div className="whitespace-pre-line rounded-2xl border border-bluejp-soft bg-bluejp-mist p-3.5 font-jp text-sm leading-relaxed text-ink-heading">
                  {currentQuestion.passage}
                </div>
              )}

              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="mb-1 flex flex-wrap gap-1.5">
                    <Badge
                      tone={
                        currentQuestion.difficulty === "easy"
                          ? "sage"
                          : currentQuestion.difficulty === "hard"
                          ? "tulip"
                          : "dusty"
                      }
                    >
                      {currentQuestion.difficulty}
                    </Badge>
                    <Badge tone="neutral">{currentQuestion.skill}</Badge>
                    {currentQuestion.is_cumulative && (
                      <Badge tone="champagne">Cumulative Review</Badge>
                    )}
                  </div>
                  <p className="whitespace-pre-line font-jp text-base font-extrabold leading-snug text-ink-heading sm:text-lg">
                    {currentQuestion.prompt}
                  </p>
                </div>
                {currentQuestion.audio_text && (
                  <button
                    type="button"
                    disabled={playingAudio}
                    onClick={() => handlePlay(currentQuestion.audio_text!)}
                    className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-bluejp-border bg-bluejp-pale px-3 text-xs font-extrabold text-bluejp-deep hover:bg-dusty"
                  >
                    <VolumeIcon size={15} />
                    <span>Listen</span>
                  </button>
                )}
              </div>

              {currentQuestion.question_type === "sentence_order" &&
              currentQuestion.tiles.length > 0 ? (
                <OrderTiles
                  tiles={currentQuestion.tiles}
                  value={currentAnswer}
                  onChange={(val) =>
                    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: val }))
                  }
                />
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {currentQuestion.options.map((opt) => {
                    const selected = currentAnswer === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [currentQuestion.id]: opt,
                          }))
                        }
                        className={`min-h-[50px] rounded-2xl border-2 px-4 py-2.5 text-left font-jp text-sm font-bold transition ${
                          selected
                            ? "border-slatejp bg-bluejp-pale text-ink-heading"
                            : "border-warmgray bg-ivory text-ink-heading hover:border-bluejp-border hover:bg-cream"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {!loading && result && (
            <div className="space-y-4">
              <div
                className={`flex flex-col items-center gap-3 rounded-3xl border-2 p-5 text-center sm:flex-row sm:text-left ${
                  result.passed
                    ? "border-sage-border bg-sage/55"
                    : "border-champagne-border bg-champagne-soft/65"
                }`}
              >
                <TulumiMascot
                  mood={result.passed ? "celebrating" : "encouraging"}
                  stage={result.passed ? "blooming" : "growing"}
                  size={68}
                />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                    <span className="text-2xl font-extrabold text-ink-heading">
                      {result.score}%
                    </span>
                    <Badge tone={result.passed ? "sage" : "champagne"}>
                      {result.passed ? "Exam Passed" : "More Practice Needed"}
                    </Badge>
                    {result.xp_gained > 0 && (
                      <Badge tone="dusty">+{result.xp_gained} XP</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs font-semibold text-ink-secondary">
                    {result.correct_count}/{result.total_questions} correct · Easy{" "}
                    {result.difficulty_results.easy?.accuracy_pct ?? 0}% · Med{" "}
                    {result.difficulty_results.medium?.accuracy_pct ?? 0}% · Hard{" "}
                    {result.difficulty_results.hard?.accuracy_pct ?? 0}%
                  </p>
                  <p className="mt-1 text-xs font-medium text-ink-heading">
                    {result.summary_note}
                  </p>
                </div>
              </div>

              {/* Island-by-Island Coverage Check */}
              <div className="rounded-2xl border border-warmgray bg-cream p-3.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                  Island &amp; Cumulative Breakdown (need ≥ {result.island_floor_score}% per world island)
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {result.island_breakdown.map((b) => (
                    <div
                      key={b.chapter_number}
                      className={`rounded-xl border px-3 py-2 text-xs ${
                        b.is_cumulative
                          ? "border-bluejp-soft bg-bluejp-mist"
                          : b.meets_floor
                          ? "border-sage-border bg-sage/40"
                          : "border-umber/35 bg-umber-soft"
                      }`}
                    >
                      <div className="font-extrabold text-ink-heading">
                        Island {b.chapter_number}
                        {b.is_cumulative ? " (Prev)" : ""}
                      </div>
                      <div className="text-ink-secondary">
                        {b.correct}/{b.total} ({b.accuracy_pct}%)
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Weak Lessons */}
              {result.weak_lessons.length > 0 && (
                <div className="rounded-2xl border border-champagne-border bg-champagne-soft/45 p-3.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                    Recommended Lessons to Review
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {result.weak_lessons.slice(0, 8).map((wl) => (
                      <button
                        key={wl.lesson_slug}
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate(`/path/lesson/${encodeURIComponent(wl.lesson_slug)}`);
                        }}
                        className="rounded-xl border border-warmgray bg-ivory px-3 py-1.5 text-xs font-bold text-ink-heading hover:border-bluejp-border"
                      >
                        Ch. {wl.chapter_number}: {wl.lesson_title} →
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Compact Incorrect Answer Review */}
              <div className="space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                  Missed Questions ({result.question_feedback.filter((f) => !f.is_correct).length})
                </div>
                {result.question_feedback
                  .filter((f) => !f.is_correct)
                  .slice(0, 12)
                  .map((qf) => (
                    <div
                      key={qf.id}
                      className="rounded-xl border border-umber/25 bg-umber-soft/50 p-3 text-xs"
                    >
                      <div className="flex items-start gap-2 font-jp font-bold text-ink-heading">
                        <CloseIcon size={13} className="mt-0.5 shrink-0 text-umber" />
                        <span>{qf.prompt}</span>
                      </div>
                      <div className="mt-1 pl-5 text-ink-secondary">
                        <span className="font-jp text-umber">Yours: {qf.submitted || "(blank)"}</span>
                        {" · "}
                        <span className="font-jp font-bold text-ink-heading">
                          Correct: {qf.correct_answer}
                        </span>
                      </div>
                    </div>
                  ))}
                {result.question_feedback.every((f) => f.is_correct) && (
                  <div className="flex items-center gap-2 rounded-xl border border-sage-border bg-sage/35 p-3 text-xs font-bold text-sage-deep">
                    <CheckIcon size={14} /> Flawless 40/40 examination!
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {!loading && payload && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-warmgray bg-cream/60 px-4 py-3 sm:px-6">
            {result ? (
              <>
                <Button variant="outline" onClick={onClose}>
                  Back to Path
                </Button>
                <Button variant="champagne" onClick={load}>
                  <TrophyIcon size={15} />
                  <span>Retake with Fresh Questions</span>
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  disabled={step === 0}
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                >
                  Back
                </Button>
                {step < totalQ - 1 ? (
                  <Button
                    variant="primary"
                    disabled={!currentAnswer}
                    onClick={() => setStep((s) => Math.min(totalQ - 1, s + 1))}
                  >
                    Next ({step + 2}/{totalQ})
                  </Button>
                ) : (
                  <Button
                    variant="champagne"
                    disabled={answeredCount < totalQ || submitting}
                    onClick={handleSubmit}
                  >
                    {submitting ? "Grading 40 Qs..." : "Submit World Exam"}
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
