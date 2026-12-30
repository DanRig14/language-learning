import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchWorldPlacement,
  submitWorldPlacement,
  type WorldPlacementQuestion,
  type WorldPlacementResponse,
  type WorldPlacementResult,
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
    if (next.length === tiles.length) {
      onChange(next.map((i) => tiles[i]).join(" / "));
    } else {
      onChange("");
    }
  }

  function removeAt(pos: number) {
    setPicked((prev) => prev.filter((_, i) => i !== pos));
    onChange("");
  }

  return (
    <div className="space-y-3">
      <div className="min-h-[54px] rounded-2xl border-2 border-dashed border-bluejp-border bg-cream p-3">
        {picked.length === 0 ? (
          <span className="text-xs text-ink-muted">
            Tap the tiles below in natural Japanese word order…
          </span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {picked.map((tileIdx, pos) => (
              <button
                key={`${tileIdx}-${pos}`}
                type="button"
                onClick={() => removeAt(pos)}
                className="min-h-[40px] rounded-xl border border-bluejp-border bg-bluejp-pale px-3 py-1 font-jp text-sm font-bold text-bluejp-deep"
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
              className={`min-h-[44px] rounded-xl border px-3.5 py-2 font-jp text-sm font-bold transition ${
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

export function WorldPlacementModal({
  worldNumber,
  onClose,
  onUnlocked,
}: {
  worldNumber: number;
  onClose: () => void;
  onUnlocked: (worldNumber: number, entryChapter: number) => Promise<void>;
}) {
  const navigate = useNavigate();
  const [payload, setPayload] = useState<WorldPlacementResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<WorldPlacementResult | null>(null);
  const [playingAudio, setPlayingAudio] = useState(false);

  const storageKey = `tulumi_placement_w${worldNumber}`;

  function load(resetSaved = false) {
    setLoading(true);
    setError(null);
    setResult(null);
    if (resetSaved) {
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        // ignore storage errors
      }
      setAnswers({});
      setStep(0);
    }
    fetchWorldPlacement(worldNumber)
      .then((res) => {
        setPayload(res);
        // Restore interrupted attempt progress ONLY when attempt_seed matches
        if (!resetSaved) {
          try {
            const raw = sessionStorage.getItem(storageKey);
            if (raw) {
              const saved = JSON.parse(raw) as {
                attempt_seed?: number;
                step?: number;
                answers?: Record<string, string>;
              };
              if (saved.attempt_seed === (res.attempt_seed ?? 0) && saved.answers) {
                setAnswers(saved.answers);
                const maxIdx = Math.max(0, res.questions.length - 1);
                setStep(Math.min(maxIdx, Math.max(0, saved.step ?? 0)));
              }
            }
          } catch {
            // ignore corrupted storage
          }
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load placement challenge."
        );
        setLoading(false);
      });
  }

  useEffect(() => {
    if (!payload || result) return;
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({
          attempt_seed: payload.attempt_seed ?? 0,
          step,
          answers,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [answers, step, payload, result, storageKey]);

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

  const currentQuestion: WorldPlacementQuestion | null =
    payload && payload.questions[step] ? payload.questions[step] : null;
  const totalQ = payload?.questions.length ?? payload?.total_questions ?? 0;
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] ?? "" : "";
  const answeredCount = payload
    ? payload.questions.filter((q) => Boolean(answers[q.id]?.trim())).length
    : 0;
  const allAnswered = Boolean(payload) && totalQ > 0 && answeredCount === totalQ;

  async function handlePlayAudio(text: string) {
    setPlayingAudio(true);
    try {
      await playTulumiJapanese({ text });
    } catch {
      // Soft fallback: silent failure never blocks test completion
    } finally {
      setPlayingAudio(false);
    }
  }

  async function handleSubmit() {
    if (!payload) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await submitWorldPlacement(
        worldNumber,
        answers,
        payload.attempt_seed
      );
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        // ignore storage errors
      }
      setResult(res);
      playFeedbackChime(res.passed ? "complete" : "incorrect");
      if (res.passed) {
        await onUnlocked(res.world_number, res.entry_chapter_number);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to grade placement test."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`World ${worldNumber} Placement Challenge`}
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-heading/45 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
        className="animate-soft-pop flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-champagne-border bg-ivory shadow-layered-lg sm:rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-warmgray px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="champagne">World {worldNumber} Placement</Badge>
              {payload && !result && (
                <span className="text-[11px] font-bold text-ink-secondary">
                  Pass ≥ {payload.passing_score}%
                </span>
              )}
            </div>
            <h2 className="mt-0.5 truncate text-base font-extrabold text-ink-heading sm:text-lg">
              {payload?.world_title ?? `Test to unlock World ${worldNumber}`}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close placement challenge"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-warmgray bg-cream text-ink-heading hover:bg-bluejp-mist"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        {/* Step Progress Bar */}
        {payload && !result && (
          <div className="border-b border-warmgray/70 bg-cream/60 px-4 py-2.5 sm:px-6">
            <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-ink-secondary">
              <span>
                Question {step + 1} of {totalQ}
                {currentQuestion?.difficulty ? ` · ${currentQuestion.difficulty.toUpperCase()}` : ""}
                {currentQuestion ? ` · ${currentQuestion.skill}` : ""}
              </span>
              <span>
                {payload.difficulty_breakdown
                  ? `${payload.difficulty_breakdown.easy ?? 10}E · ${payload.difficulty_breakdown.medium ?? 20}M · ${payload.difficulty_breakdown.hard ?? 10}H · `
                  : ""}
                {answeredCount}/{totalQ} answered
              </span>
            </div>
            <ProgressBar
              value={step + 1}
              max={Math.max(1, totalQ)}
              tone="champagne"
              height="h-2"
            />
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {loading && <LoadingState message="Preparing your placement challenge..." />}

          {error && (
            <div className="rounded-2xl border border-umber/35 bg-umber-soft p-3.5 text-xs font-bold text-umber">
              {error}
            </div>
          )}

          {/* Active Question Screen */}
          {!loading && payload && !result && currentQuestion && (
            <div className="space-y-4">
              {currentQuestion.passage && (
                <div className="whitespace-pre-line rounded-2xl border border-bluejp-soft bg-bluejp-mist p-3.5 font-jp text-sm leading-relaxed text-ink-heading">
                  {currentQuestion.passage}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <p className="whitespace-pre-line font-jp text-base font-extrabold leading-snug text-ink-heading sm:text-lg">
                    {currentQuestion.prompt}
                  </p>
                  {currentQuestion.audio_text && (
                    <button
                      type="button"
                      disabled={playingAudio}
                      onClick={() => handlePlayAudio(currentQuestion.audio_text!)}
                      className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-bluejp-border bg-bluejp-pale px-3 text-xs font-extrabold text-bluejp-deep transition hover:bg-dusty"
                    >
                      <VolumeIcon size={15} />
                      <span>{playingAudio ? "Playing" : "Listen"}</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] font-semibold text-ink-muted">
                  From Ch. {currentQuestion.chapter_number} · {currentQuestion.lesson_title}
                </p>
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
                        className={`min-h-[52px] rounded-2xl border-2 px-4 py-3 text-left font-jp text-sm font-bold transition active:translate-y-px ${
                          selected
                            ? "border-slatejp bg-bluejp-pale text-ink-heading shadow-subtle"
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

          {/* Results & Per-Question Feedback Screen */}
          {!loading && result && (
            <div className="space-y-4">
              <div
                className={`flex flex-col items-center gap-2 rounded-3xl border-2 p-5 text-center sm:flex-row sm:text-left ${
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
                      {result.passed ? `World ${result.world_number} Unlocked` : "Keep Practicing"}
                    </Badge>
                    {result.xp_gained > 0 && (
                      <Badge tone="dusty">+{result.xp_gained} XP</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs font-semibold text-ink-secondary">
                    {result.correct_count} / {result.total_questions} correct · Pass ≥{" "}
                    {result.passing_score}%
                    {result.difficulty_results
                      ? ` · Easy ${result.difficulty_results.easy?.accuracy_pct ?? 0}% · Med ${result.difficulty_results.medium?.accuracy_pct ?? 0}% · Hard ${result.difficulty_results.hard?.accuracy_pct ?? 0}%`
                      : ""}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-heading">
                    {result.skipped_lessons_note}
                  </p>
                </div>
              </div>

              {/* Skill Breakdown */}
              {result.skill_breakdown.length > 0 && (
                <div className="rounded-2xl border border-warmgray bg-cream p-3.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                    Skill Breakdown
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {result.skill_breakdown.map((sk) => (
                      <div
                        key={sk.skill}
                        className="rounded-xl border border-warmgray bg-ivory px-3 py-2"
                      >
                        <div className="text-[11px] font-extrabold text-ink-heading">
                          {sk.skill}
                        </div>
                        <div className="text-xs font-bold text-ink-secondary">
                          {sk.correct}/{sk.total} ({sk.accuracy_pct}%)
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Direct Links to Weak Prerequisite Lessons */}
              {result.weak_lessons.length > 0 && (
                <div className="rounded-2xl border border-champagne-border bg-champagne-soft/45 p-3.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                    Topics to Review
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {result.weak_lessons.map((wl) => (
                      <button
                        key={wl.lesson_slug}
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate(`/path/lesson/${encodeURIComponent(wl.lesson_slug)}`);
                        }}
                        className="rounded-xl border border-warmgray bg-ivory px-3 py-1.5 text-left text-xs font-bold text-ink-heading transition hover:border-bluejp-border hover:bg-bluejp-pale"
                      >
                        Ch. {wl.chapter_number}: {wl.lesson_title} →
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Detailed Per-Question Feedback */}
              <div className="space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                  Answer Review
                </div>
                {result.question_feedback.map((qf, idx) => (
                  <div
                    key={qf.id}
                    className={`rounded-2xl border p-3 text-xs ${
                      qf.is_correct
                        ? "border-sage-border bg-sage/30"
                        : "border-umber/30 bg-umber-soft/60"
                    }`}
                  >
                    <div className="flex items-start gap-2 font-jp font-bold text-ink-heading">
                      <span className="mt-0.5 shrink-0">
                        {qf.is_correct ? (
                          <CheckIcon size={14} className="text-sage-deep" />
                        ) : (
                          <CloseIcon size={14} className="text-umber" />
                        )}
                      </span>
                      <span>
                        {idx + 1}. {qf.prompt}
                      </span>
                    </div>
                    <div className="mt-1 pl-5 text-ink-secondary">
                      {!qf.is_correct && (
                        <div className="font-jp font-semibold text-umber">
                          Your answer: {qf.submitted || "(blank)"}
                        </div>
                      )}
                      <div className="font-jp font-bold text-ink-heading">
                        Correct: {qf.correct_answer}
                      </div>
                      {qf.explanation && (
                        <p className="mt-0.5 leading-relaxed">{qf.explanation}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {!loading && payload && (
          <div className="flex items-center justify-between gap-2 border-t border-warmgray bg-cream/60 px-4 py-3 sm:px-6">
            {result ? (
              result.passed ? (
                <>
                  <Button variant="outline" onClick={onClose}>
                    Stay Here
                  </Button>
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => {
                      onClose();
                      document
                        .getElementById(`island-${result.entry_chapter_number}`)
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                  >
                    <TrophyIcon size={16} />
                    <span>Enter World {result.world_number}</span>
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" onClick={onClose}>
                    Review Path
                  </Button>
                  <Button variant="champagne" onClick={() => load(true)}>
                    Try Again
                  </Button>
                </>
              )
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
                    Next Question
                  </Button>
                ) : (
                  <Button
                    variant="champagne"
                    disabled={!allAnswered || submitting}
                    onClick={handleSubmit}
                  >
                    {submitting ? "Grading..." : "Submit Placement Test"}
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
