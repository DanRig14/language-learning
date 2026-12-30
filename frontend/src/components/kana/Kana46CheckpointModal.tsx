import { useEffect, useState } from "react";
import {
  fetchKana46Checkpoint,
  submitKana46Checkpoint,
  type Kana46CheckpointQuestion,
  type Kana46CheckpointResponse,
  type Kana46CheckpointResult,
  type KanaScript,
} from "../../api/kana";
import { playTulumiJapanese } from "../../utils/tulumiAudio";
import { playFeedbackChime } from "../../utils/tulumiSfx";
import { Badge, Button, LoadingState, ProgressBar } from "../ui/Primitives";
import { CheckIcon, CloseIcon, TrophyIcon, VolumeIcon } from "../ui/TulumiIcons";

export function Kana46CheckpointModal({
  script,
  onClose,
  onCompleted,
}: {
  script: KanaScript;
  onClose: () => void;
  onCompleted?: () => void;
}) {
  const [payload, setPayload] = useState<Kana46CheckpointResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<Kana46CheckpointResult | null>(null);
  const [playing, setPlaying] = useState(false);

  function load() {
    setLoading(true);
    setError(null);
    setResult(null);
    setAnswers({});
    setStep(0);
    fetchKana46Checkpoint(script)
      .then((res) => {
        setPayload(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not load 46-character checkpoint.");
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
  }, [script]);

  const currentQ: Kana46CheckpointQuestion | null = payload?.questions[step] ?? null;
  const totalQ = payload?.questions.length ?? 46;
  const currentAns = currentQ ? answers[currentQ.id] ?? "" : "";
  const answeredCount = payload
    ? payload.questions.filter((q) => Boolean(answers[q.id]?.trim())).length
    : 0;

  async function handlePlay(text: string) {
    setPlaying(true);
    try {
      await playTulumiJapanese({ text });
    } catch {
      // ignore playback issues
    } finally {
      setPlaying(false);
    }
  }

  async function handleSubmit() {
    if (!payload) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await submitKana46Checkpoint(script, answers, payload.attempt_seed);
      setResult(res);
      playFeedbackChime(res.passed ? "complete" : "incorrect");
      onCompleted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to grade checkpoint.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${script} 46-character mastery checkpoint`}
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-heading/50 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
        className="animate-soft-pop flex max-h-[95dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-champagne-border bg-ivory shadow-layered-lg sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-warmgray px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="champagne">Mandatory 46 / 46</Badge>
              <span className="text-[11px] font-bold text-ink-secondary">
                {script === "hiragana" ? "ひらがな" : "カタカナ"} · Zero Skip
              </span>
            </div>
            <h2 className="mt-0.5 truncate text-base font-extrabold text-ink-heading sm:text-lg">
              {payload?.title ?? `${script.charAt(0).toUpperCase() + script.slice(1)} 46-Character Checkpoint`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkpoint"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-warmgray bg-cream text-ink-heading hover:bg-bluejp-mist"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        {payload && !result && (
          <div className="border-b border-warmgray/70 bg-cream/60 px-4 py-2.5 sm:px-6">
            <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-ink-secondary">
              <span>
                Character {step + 1} of {totalQ}
              </span>
              <span>
                {answeredCount}/{totalQ} answered · Attempt #{payload.attempt_number}
              </span>
            </div>
            <ProgressBar value={step + 1} max={Math.max(1, totalQ)} tone="champagne" height="h-2" />
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {loading && <LoadingState message="Shuffling all 46 characters..." />}
          {error && (
            <div className="rounded-2xl border border-umber/35 bg-umber-soft p-3 text-xs font-bold text-umber">
              {error}
            </div>
          )}

          {!loading && payload && !result && currentQ && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="dusty">
                  {currentQ.kind === "typed_recall"
                    ? "Independent Typed Recall"
                    : currentQ.kind === "listen_to_kana"
                    ? "Audio Recognition"
                    : currentQ.kind === "lookalike_pick"
                    ? "Lookalike Contrast"
                    : currentQ.kind === "kana_to_sound"
                    ? "Character → Sound"
                    : "Sound → Character"}
                </Badge>
                <button
                  type="button"
                  disabled={playing}
                  onClick={() => void handlePlay(currentQ.audio_text)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-bluejp-border bg-bluejp-pale px-3 text-xs font-extrabold text-bluejp-deep hover:bg-dusty"
                >
                  <VolumeIcon size={15} />
                  <span>{playing ? "Playing" : "Listen"}</span>
                </button>
              </div>

              {(currentQ.kind === "kana_to_sound" || currentQ.kind === "typed_recall") && (
                <div className="rounded-3xl border-2 border-bluejp-soft bg-bluejp-mist py-6 text-center">
                  <div className="font-jp text-6xl font-extrabold text-ink-heading sm:text-7xl">
                    {currentQ.target_kana}
                  </div>
                </div>
              )}

              <p className="text-sm font-extrabold text-ink-heading sm:text-base">
                {currentQ.prompt}
              </p>

              {currentQ.kind === "typed_recall" ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={currentAns}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [currentQ.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && currentAns.trim() && step < totalQ - 1) {
                        setStep((s) => s + 1);
                      }
                    }}
                    placeholder="Type romaji (e.g. ka, shi, tsu, n)"
                    className="min-h-[52px] w-full rounded-2xl border-2 border-bluejp-soft bg-cream px-4 py-3 text-base font-bold text-ink-heading placeholder:text-ink-muted focus:border-slatejp focus:bg-ivory"
                  />
                  <p className="text-[11px] text-ink-muted">
                    Romaji options are hidden here to verify independent recall.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {currentQ.options.map((opt) => {
                    const selected = currentAns === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [currentQ.id]: opt }))
                        }
                        className={`min-h-[60px] rounded-2xl border-2 px-4 py-3 text-center font-jp text-xl font-extrabold transition ${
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
                className={`rounded-3xl border-2 p-5 text-center ${
                  result.passed
                    ? "border-sage-border bg-sage/55"
                    : "border-coraljp-border bg-coraljp-soft/65"
                }`}
              >
                <div className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                  {result.passed ? "All 46 Characters Mastered!" : "More Targeted Practice Needed"}
                </div>
                <div className="mt-1 text-3xl font-extrabold text-ink-heading">
                  {result.correct_count} / 46 ({result.score}%)
                </div>
                <p className="mt-1 text-xs font-semibold text-ink-heading">
                  {result.summary_note}
                </p>
                {result.xp_gained > 0 && (
                  <div className="mt-2">
                    <Badge tone="dusty">+{result.xp_gained} XP</Badge>
                  </div>
                )}
              </div>

              {result.missed_characters.length > 0 && (
                <div className="rounded-2xl border border-coraljp-border bg-cream p-3.5">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-ink-heading">
                    Characters Missed ({result.missed_characters.length}) — Sent to SM-2 &amp; Mistake Notebook
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {result.missed_characters.map((mc, i) => (
                      <div
                        key={`${mc.kana}-${i}`}
                        className="rounded-xl border border-umber/30 bg-ivory p-2 text-center"
                      >
                        <div className="font-jp text-2xl font-extrabold text-ink-heading">
                          {mc.kana}
                        </div>
                        <div className="text-xs font-extrabold text-sage-deep">
                          {mc.expected_answer}
                        </div>
                        {mc.user_answer && (
                          <div className="text-[10px] text-umber">
                            You: {mc.user_answer}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {result.passed && (
                <div className="flex items-center gap-2 rounded-2xl border border-sage-border bg-sage/35 p-3 text-xs font-bold text-sage-deep">
                  <CheckIcon size={15} /> All 46 characters verified and actively scheduled in SM-2 spaced review.
                </div>
              )}
            </div>
          )}
        </div>

        {!loading && payload && (
          <div className="flex items-center justify-between gap-2 border-t border-warmgray bg-cream/60 px-4 py-3 sm:px-6">
            {result ? (
              <>
                <Button variant="outline" onClick={onClose}>
                  Done
                </Button>
                <Button variant="champagne" onClick={load}>
                  <TrophyIcon size={15} />
                  <span>{result.passed ? "Practice All 46 Again" : "Retake All 46 (Shuffled)"}</span>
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
                    disabled={!currentAns.trim()}
                    onClick={() => setStep((s) => Math.min(totalQ - 1, s + 1))}
                  >
                    Next ({step + 2}/{totalQ})
                  </Button>
                ) : (
                  <Button
                    variant="champagne"
                    disabled={answeredCount < totalQ || submitting}
                    onClick={() => void handleSubmit()}
                  >
                    {submitting ? "Grading 46/46..." : "Submit All 46"}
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
