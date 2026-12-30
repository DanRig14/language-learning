import { useEffect, useState } from "react";
import {
  type WorldPreparationResponse,
  type WorldReviewSessionResponse,
  fetchWorldPreparation,
  fetchWorldReviewSession,
  submitRemediationAnswer,
} from "../../api/intelligence";
import { Badge, Button, LoadingState, ProgressBar } from "../ui/Primitives";
import { CheckIcon, CloseIcon, TrophyIcon } from "../ui/TulumiIcons";

interface Props {
  worldNumber: number;
  onClose: () => void;
  onStartExam: () => void;
}

const READINESS_META: Record<
  WorldPreparationResponse["readiness_state"],
  { label: string; tone: "neutral" | "champagne" | "dusty" | "sage" }
> = {
  not_ready: { label: "Not Ready", tone: "neutral" },
  needs_review: { label: "Needs Review", tone: "champagne" },
  almost_ready: { label: "Almost Ready", tone: "dusty" },
  ready: { label: "Ready for Exam", tone: "sage" },
};

export function WorldPreparationModal({ worldNumber, onClose, onStartExam }: Props) {
  const [prep, setPrep] = useState<WorldPreparationResponse | null>(null);
  const [review, setReview] = useState<WorldReviewSessionResponse | null>(null);
  const [rIdx, setRIdx] = useState(0);
  const [rFeedback, setRFeedback] = useState<{ correct: boolean; expected: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchWorldPreparation(worldNumber)
      .then((res) => setPrep(res))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load readiness."))
      .finally(() => setLoading(false));
  }, [worldNumber]);

  async function startWarmupReview() {
    try {
      const s = await fetchWorldReviewSession(worldNumber, 12);
      setReview(s);
      setRIdx(0);
      setRFeedback(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not build world review.");
    }
  }

  async function answerReview(opt: string) {
    if (!review) return;
    const q = review.questions[rIdx];
    if (!q) return;
    try {
      const res = await submitRemediationAnswer({
        concept_id: q.concept_id,
        question_type: q.question_type,
        selected_answer: opt,
        expected_answer: q.correct_answer,
        used_hint: false,
        prompt: q.prompt,
      });
      setRFeedback({ correct: res.is_correct, expected: res.expected_answer });
    } catch {
      setRFeedback({ correct: opt === q.correct_answer, expected: q.correct_answer });
    }
  }

  const meta = prep ? READINESS_META[prep.readiness_state] : READINESS_META.not_ready;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`World ${worldNumber} Preparation`}
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-heading/45 sm:items-center sm:p-4"
    >
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-bluejp-border bg-ivory shadow-layered-lg sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-warmgray px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <Badge tone="blue">World {worldNumber} Preparation</Badge>
              {prep && <Badge tone={meta.tone}>{meta.label}</Badge>}
            </div>
            <h2 className="mt-0.5 text-base font-extrabold text-ink-heading">
              {prep?.world_title ?? `World ${worldNumber} Readiness`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preparation modal"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-warmgray bg-cream text-ink-heading"
          >
            <CloseIcon size={15} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {loading && <LoadingState message="Calculating real world readiness..." />}
          {error && (
            <div className="rounded-xl border border-umber/35 bg-umber-soft p-3 text-xs font-bold text-umber">
              {error}
            </div>
          )}

          {!loading && prep && !review && (
            <>
              <div className="rounded-2xl border border-warmgray bg-cream p-3.5 text-xs text-ink-secondary">
                {prep.readiness_reasons.map((r) => (
                  <p key={r} className="leading-relaxed">
                    • {r}
                  </p>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
                <div className="rounded-xl border border-warmgray bg-ivory p-3">
                  <div className="font-bold text-ink-label">Completion</div>
                  <div className="text-lg font-extrabold text-ink-heading">
                    {prep.completion_pct}%
                  </div>
                  <div className="text-ink-secondary">
                    {prep.lessons_completed}/{prep.lessons_total} lessons
                  </div>
                </div>
                <div className="rounded-xl border border-warmgray bg-ivory p-3">
                  <div className="font-bold text-ink-label">Concept Mastery</div>
                  <div className="text-lg font-extrabold text-ink-heading">
                    {prep.mastery_coverage_pct}%
                  </div>
                  <div className="text-ink-secondary">
                    {prep.concepts_mastered}/{prep.concepts_total} mastered
                  </div>
                </div>
                <div className="rounded-xl border border-warmgray bg-ivory p-3">
                  <div className="font-bold text-ink-label">Retention</div>
                  <div className="text-lg font-extrabold text-ink-heading">
                    {prep.retention_pct !== null ? `${prep.retention_pct}%` : "—"}
                  </div>
                  <div className="text-ink-secondary">{prep.due_reviews} due reviews</div>
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px] font-bold text-ink-secondary">
                  <span>Islands completed</span>
                  <span>
                    {prep.islands_completed} / {prep.islands_total}
                  </span>
                </div>
                <ProgressBar
                  value={prep.islands_completed}
                  max={Math.max(1, prep.islands_total)}
                  tone="sage"
                  height="h-2"
                />
              </div>

              {prep.weak_concepts.length > 0 && (
                <div>
                  <h3 className="mb-1.5 text-xs font-extrabold uppercase tracking-wider text-ink-label">
                    Concepts Needing Reinforcement ({prep.concepts_needing_reinforcement})
                  </h3>
                  <div className="space-y-1.5">
                    {prep.weak_concepts.slice(0, 5).map((wc) => (
                      <div
                        key={wc.concept_id}
                        className="rounded-xl border border-umber/25 bg-umber-soft/50 px-3 py-2 text-xs"
                      >
                        <div className="font-extrabold text-ink-heading">{wc.name}</div>
                        <div className="text-ink-secondary">{wc.reason}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {review && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] font-bold text-ink-secondary">
                <span>
                  Review {rIdx + 1} of {review.questions.length}
                </span>
                <span>Fresh items (separate from 40Q exam)</span>
              </div>
              {(() => {
                const q = review.questions[rIdx];
                if (!q) return null;
                return (
                  <>
                    <div className="text-[11px] font-semibold text-sage-deep">{q.reason}</div>
                    <p className="font-jp text-base font-extrabold text-ink-heading">{q.prompt}</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {q.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={Boolean(rFeedback)}
                          onClick={() => answerReview(opt)}
                          className="min-h-[46px] rounded-xl border-2 border-warmgray bg-ivory px-3.5 py-2 font-jp text-sm font-bold text-ink-heading hover:border-bluejp-border"
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    {rFeedback && (
                      <div
                        className={`rounded-xl border p-3 text-xs ${
                          rFeedback.correct
                            ? "border-sage-border bg-sage/40 text-ink-heading"
                            : "border-umber/35 bg-umber-soft text-umber"
                        }`}
                      >
                        <div className="flex items-center gap-1 font-extrabold">
                          {rFeedback.correct ? <CheckIcon size={14} /> : <CloseIcon size={14} />}
                          <span>
                            {rFeedback.correct ? "Correct!" : `Correct: ${rFeedback.expected}`}
                          </span>
                        </div>
                        {q.explanation && <p className="mt-1">{q.explanation}</p>}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-warmgray bg-cream px-5 py-3">
          {review ? (
            <>
              <Button variant="outline" onClick={() => setReview(null)}>
                Back to Summary
              </Button>
              <Button
                variant="primary"
                disabled={!rFeedback}
                onClick={() => {
                  if (rIdx + 1 >= review.questions.length) {
                    setReview(null);
                  } else {
                    setRIdx((i) => i + 1);
                    setRFeedback(null);
                  }
                }}
              >
                {rIdx + 1 >= review.questions.length ? "Finish Review" : "Next"}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={startWarmupReview}>
                Start Prep Review
              </Button>
              <Button variant="champagne" onClick={onStartExam}>
                <TrophyIcon size={15} />
                <span>Take 40-Question Exam</span>
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
