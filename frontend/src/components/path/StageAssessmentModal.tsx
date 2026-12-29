import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchStageAssessment,
  submitStageAssessment,
  type StageAssessmentPayload,
  type StageAssessmentResult,
} from "../../api/engagement";
import { Badge, Button, Card, LoadingState, ProgressBar } from "../ui/Primitives";
import { CheckIcon, CloseIcon } from "../ui/TulumiIcons";
import { playFeedbackChime } from "../../utils/tulumiSfx";

export function StageAssessmentModal({
  stageNumber,
  onClose,
}: {
  stageNumber: number;
  onClose: () => void;
}) {
  const [payload, setPayload] = useState<StageAssessmentPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<StageAssessmentResult | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchStageAssessment(stageNumber)
      .then(setPayload)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Could not load stage assessment.")
      )
      .finally(() => setLoading(false));
  }, [stageNumber]);

  const answeredCount = payload
    ? payload.questions.filter((q) => Boolean(answers[q.id])).length
    : 0;
  const totalCount = payload?.questions.length ?? 0;

  async function handleSubmit() {
    if (!payload || submitting || answeredCount < totalCount) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await submitStageAssessment(stageNumber, answers);
      playFeedbackChime(res.passed ? "complete" : "incorrect");
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit assessment.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-heading/35 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Stage ${stageNumber} Cumulative Assessment`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Card
        tone="ivory"
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-warmgray shadow-layered-lg"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-warmgray bg-bluejp-mist px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="blue">Stage {stageNumber} Check</Badge>
              {payload?.best_score !== null && payload?.best_score !== undefined && (
                <Badge tone={payload.completed ? "green" : "yellow"}>
                  Best: {payload.best_score}%
                </Badge>
              )}
            </div>
            <h2 className="mt-1 truncate text-lg font-extrabold text-ink-heading">
              {payload ? payload.stage_title : `Stage ${stageNumber} Assessment`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stage assessment"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-warmgray bg-ivory text-ink-heading hover:bg-cream"
          >
            <CloseIcon size={17} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {loading ? (
            <LoadingState message="Preparing cumulative stage questions..." />
          ) : error ? (
            <div className="rounded-2xl border border-coraljp-border bg-coraljp-soft p-4 text-sm font-semibold text-coraljp-text">
              {error}
            </div>
          ) : result ? (
            <div className="space-y-5">
              <div
                className={`rounded-2xl border p-5 text-center ${
                  result.passed
                    ? "border-greenjp-border bg-greenjp-soft"
                    : "border-yellowjp-border bg-yellowjp-soft"
                }`}
              >
                <div className="text-3xl font-extrabold text-ink-heading">
                  {result.score}%
                </div>
                <p className="mt-1 text-sm font-bold text-ink-heading">
                  {result.passed
                    ? `Passed! ${result.correct_count}/${result.total_questions} correct`
                    : `${result.correct_count}/${result.total_questions} correct — ${result.passing_score}% to pass`}
                </p>
                {result.xp_gained > 0 && (
                  <p className="mt-1 text-xs font-extrabold text-greenjp-deep">
                    +{result.xp_gained} XP awarded (cumulative milestone!)
                  </p>
                )}
              </div>

              {result.weak_lessons.length > 0 && (
                <div className="space-y-2 rounded-2xl border border-coraljp-border bg-coraljp-soft/60 p-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-coraljp-text">
                    Recommended Lessons to Revisit
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {result.weak_lessons.map((wl) => (
                      <Link
                        key={wl.slug}
                        to={`/path/lesson/${encodeURIComponent(wl.slug)}`}
                        onClick={onClose}
                        className="rounded-xl border border-coraljp-border bg-ivory px-3 py-1.5 text-xs font-bold text-ink-heading hover:bg-cream"
                      >
                        {wl.title} →
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {result.results.map((r, i) => (
                  <div
                    key={r.id}
                    className={`rounded-2xl border p-3.5 text-xs ${
                      r.is_correct
                        ? "border-greenjp-border bg-greenjp-soft/45"
                        : "border-coraljp-border bg-coraljp-soft/45"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-jp font-bold text-ink-heading">
                        Q{i + 1}: {r.prompt}
                      </span>
                      {r.is_correct ? (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-greenjp-bright text-botanical-fg">
                          <CheckIcon size={11} />
                        </span>
                      ) : (
                        <span className="shrink-0 font-extrabold text-coraljp-text">✗</span>
                      )}
                    </div>
                    <div className="mt-1.5 text-ink-secondary">
                      Your answer: <strong className="text-ink-heading">{r.user_answer || "—"}</strong>
                      {!r.is_correct && (
                        <>
                          {" · "}Correct: <strong className="text-greenjp-deep">{r.correct_answer}</strong>
                        </>
                      )}
                    </div>
                    {r.explanation && (
                      <p className="mt-1 text-ink-secondary">{r.explanation}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : payload ? (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-ink-secondary">
                  <span>
                    Answered {answeredCount} / {totalCount}
                  </span>
                  <span>Pass: ≥ {payload.passing_score}% · +{payload.xp_reward} XP</span>
                </div>
                <ProgressBar value={answeredCount} max={Math.max(1, totalCount)} tone="green" height="h-2" />
              </div>

              {payload.questions.map((q, idx) => (
                <div key={q.id} className="space-y-2.5 rounded-2xl border border-warmgray bg-cream/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-bluejp-deep">
                      Question {idx + 1}
                    </span>
                    <span className="text-[10px] font-bold text-ink-muted">
                      {q.lesson_title}
                    </span>
                  </div>
                  {q.passage && (
                    <p className="rounded-xl border border-warmgray bg-ivory p-3 font-jp text-sm leading-relaxed text-ink-heading">
                      {q.passage}
                    </p>
                  )}
                  <p className="font-jp text-sm font-extrabold text-ink-heading">
                    {q.prompt}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const picked = answers[q.id] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-left font-jp text-xs font-bold transition ${
                            picked
                              ? "border-bluejp-border bg-bluejp-pale text-bluejp-deep shadow-xs"
                              : "border-warmgray bg-ivory text-ink-heading hover:border-bluejp-border"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-warmgray bg-cream px-5 py-3.5">
          {result ? (
            <>
              <Link to="/review" onClick={onClose} className="text-xs font-extrabold text-bluejp-deep hover:underline">
                Practice Mistakes in Review Studio →
              </Link>
              <Button variant="primary" size="sm" onClick={onClose}>
                Done
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!payload || answeredCount < totalCount || submitting}
                onClick={() => void handleSubmit()}
              >
                {submitting
                  ? "Grading…"
                  : answeredCount < totalCount
                  ? `Answer ${totalCount - answeredCount} more`
                  : "Submit Stage Check"}
              </Button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
