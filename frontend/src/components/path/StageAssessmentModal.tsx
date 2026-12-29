import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchStageAssessment,
  submitStageAssessment,
  type StageAssessmentPayload,
  type StageAssessmentResult,
} from "../../api/engagement";
import { Badge, Button, Card, LoadingState, ProgressBar } from "../ui/Primitives";
import { CheckIcon, CloseIcon, VolumeIcon } from "../ui/TulumiIcons";
import { playTulumiJapanese } from "../../utils/tulumiAudio";
import { playFeedbackChime } from "../../utils/tulumiSfx";

function SentenceOrderTiles({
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

  function toggleTile(idx: number) {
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
    <div className="space-y-2.5">
      <div className="min-h-[48px] rounded-xl border border-dashed border-bluejp-border bg-ivory p-2.5">
        {picked.length === 0 ? (
          <span className="text-xs text-ink-muted">
            Tap the Japanese tiles below in order…
          </span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {picked.map((tileIdx, pos) => (
              <button
                key={`${tileIdx}-${pos}`}
                type="button"
                onClick={() => removeAt(pos)}
                className="min-h-[36px] rounded-lg border border-bluejp-border bg-bluejp-pale px-2.5 py-1 font-jp text-xs font-extrabold text-bluejp-deep"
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
              onClick={() => toggleTile(idx)}
              className={`min-h-[40px] rounded-xl border px-3 py-1.5 font-jp text-xs font-bold transition ${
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

export function StageAssessmentModal({
  stageNumber,
  onClose,
  onCompleted,
}: {
  stageNumber: number;
  onClose: () => void;
  onCompleted?: () => void;
}) {
  const [payload, setPayload] = useState<StageAssessmentPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<StageAssessmentResult | null>(null);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);

  function loadExam() {
    setLoading(true);
    setError(null);
    setAnswers({});
    setResult(null);
    setAudioNotice(null);
    fetchStageAssessment(stageNumber)
      .then(setPayload)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Could not load stage assessment.")
      )
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadExam();
  }, [stageNumber]);

  const answeredCount = payload
    ? payload.questions.filter((q) => Boolean(answers[q.id])).length
    : 0;
  const totalCount = payload?.questions.length ?? 0;

  async function handlePlayAudio(text: string) {
    setAudioNotice(null);
    const out = await playTulumiJapanese({ text, rate: 0.92 });
    if (!out.played) {
      setAudioNotice(
        out.error ?? "Audio could not play. Check your device volume or mute switch."
      );
    }
  }

  async function handleSubmit() {
    if (!payload || submitting || answeredCount < totalCount) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await submitStageAssessment(stageNumber, answers);
      playFeedbackChime(res.passed ? "complete" : "incorrect");
      setResult(res);
      onCompleted?.();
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
        className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-warmgray shadow-layered-lg"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-warmgray bg-bluejp-mist px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="blue">Stage {stageNumber} Cumulative Exam</Badge>
              {payload?.best_score !== null && payload?.best_score !== undefined && (
                <Badge tone={payload.completed ? "green" : "yellow"}>
                  Best: {payload.best_score}% ({payload.attempt_count ?? 1} attempt
                  {(payload.attempt_count ?? 1) === 1 ? "" : "s"})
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
            <LoadingState message="Building cumulative multi-skill assessment..." />
          ) : error ? (
            <div className="rounded-2xl border border-coraljp-border bg-coraljp-soft p-4 text-sm font-semibold text-coraljp-text">
              {error}
            </div>
          ) : result ? (
            <div className="space-y-5">
              {/* Score Banner */}
              <div
                className={`rounded-2xl border p-5 text-center ${
                  result.passed
                    ? "border-greenjp-border bg-greenjp-soft"
                    : "border-yellowjp-border bg-yellowjp-soft"
                }`}
              >
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Badge tone={result.passed ? "green" : "coral"}>
                    {result.passed ? "Passed" : "Needs Improvement"}
                  </Badge>
                  {result.attempt_number && (
                    <Badge tone="neutral">Attempt #{result.attempt_number}</Badge>
                  )}
                  {result.score_delta !== null && result.score_delta !== undefined && (
                    <Badge tone={result.score_delta >= 0 ? "green" : "yellow"}>
                      {result.score_delta >= 0 ? `+${result.score_delta}` : result.score_delta}% vs last
                    </Badge>
                  )}
                </div>
                <div className="mt-2 text-4xl font-extrabold text-ink-heading">
                  {result.score}%
                </div>
                <p className="mt-1 text-sm font-bold text-ink-heading">
                  {result.correct_count}/{result.total_questions} correct · Pass threshold {result.passing_score}%
                </p>
                {result.xp_gained > 0 && (
                  <p className="mt-1 text-xs font-extrabold text-greenjp-deep">
                    +{result.xp_gained} XP awarded (cumulative milestone!)
                  </p>
                )}
              </div>

              {/* Skill Breakdown */}
              {result.skill_breakdown && result.skill_breakdown.length > 0 && (
                <div className="space-y-3 rounded-2xl border border-warmgray bg-cream/60 p-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                    Performance by Skill
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {result.skill_breakdown.map((sk) => (
                      <div key={sk.skill} className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-bold text-ink-heading">
                          <span>{sk.label}</span>
                          <span>
                            {sk.correct}/{sk.total} ({sk.pct}%)
                          </span>
                        </div>
                        <ProgressBar
                          value={sk.pct}
                          max={100}
                          tone={sk.pct >= 80 ? "green" : sk.pct >= 50 ? "yellow" : "coral"}
                          height="h-2"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Personalized Remediation */}
              {((result.remediation_links?.length ?? 0) > 0 || result.weak_lessons.length > 0) && (
                <div className="space-y-3 rounded-2xl border border-coraljp-border bg-coraljp-soft/55 p-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-coraljp-text">
                    Recommended Next Practice
                  </div>
                  {result.remediation_links && result.remediation_links.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {result.remediation_links.map((rl) => (
                        <Link
                          key={rl.label}
                          to={rl.route}
                          onClick={onClose}
                          className="rounded-xl border border-coraljp-border bg-ivory px-3 py-1.5 text-xs font-bold text-ink-heading hover:bg-cream"
                        >
                          {rl.label} →
                        </Link>
                      ))}
                    </div>
                  )}
                  {result.weak_lessons.length > 0 && (
                    <div className="flex flex-wrap gap-2 border-t border-coraljp-border/60 pt-2.5">
                      {result.weak_lessons.map((wl) => (
                        <Link
                          key={wl.slug}
                          to={`/path/lesson/${encodeURIComponent(wl.slug)}`}
                          onClick={onClose}
                          className="rounded-lg border border-warmgray bg-ivory px-2.5 py-1 text-[11px] font-bold text-ink-secondary hover:text-ink-heading"
                        >
                          Revisit: {wl.title}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Answer Review */}
              <div className="space-y-2.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                  Detailed Answer Review
                </div>
                {result.results.map((r, i) => (
                  <div
                    key={r.id}
                    className={`rounded-2xl border p-3.5 text-xs ${
                      r.is_correct
                        ? "border-greenjp-border bg-greenjp-soft/40"
                        : "border-coraljp-border bg-coraljp-soft/40"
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
              {/* Skills tested summary */}
              {payload.skills_tested && payload.skills_tested.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {payload.skills_tested.map((s) => (
                    <Badge key={s.skill} tone="blue">
                      {s.label}: {s.count}
                    </Badge>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-ink-secondary">
                  <span>
                    Answered {answeredCount} / {totalCount}
                  </span>
                  <span>Pass ≥ {payload.passing_score}% · +{payload.xp_reward} XP (first pass)</span>
                </div>
                <ProgressBar value={answeredCount} max={Math.max(1, totalCount)} tone="green" height="h-2" />
              </div>

              {audioNotice && (
                <div className="rounded-xl border border-yellowjp-border bg-yellowjp-soft px-3.5 py-2 text-xs font-bold text-yellowjp-text">
                  {audioNotice}
                </div>
              )}

              {payload.questions.map((q, idx) => (
                <div key={q.id} className="space-y-2.5 rounded-2xl border border-warmgray bg-cream/55 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-bluejp-deep">
                        Q{idx + 1}
                      </span>
                      <Badge tone={q.question_type === "listening" ? "teal" : q.question_type === "sentence_order" ? "purple" : "neutral"}>
                        {q.question_type.replace(/_/g, " ")}
                      </Badge>
                    </div>
                    <span className="text-[10px] font-bold text-ink-muted">
                      {q.lesson_title}
                    </span>
                  </div>

                  {q.passage && (
                    <p className="rounded-xl border border-warmgray bg-ivory p-3 font-jp text-sm leading-relaxed text-ink-heading">
                      {q.passage}
                    </p>
                  )}

                  {q.question_type === "listening" && q.audio_text && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void handlePlayAudio(q.audio_text!)}
                      >
                        <VolumeIcon size={14} />
                        <span>Play Japanese Audio</span>
                      </Button>
                      <span className="text-[11px] font-medium text-ink-muted">
                        Tap to hear the spoken prompt
                      </span>
                    </div>
                  )}

                  <p className="font-jp text-sm font-extrabold text-ink-heading">
                    {q.prompt}
                  </p>

                  {q.question_type === "sentence_order" && q.tiles && q.tiles.length > 0 ? (
                    <SentenceOrderTiles
                      tiles={q.tiles}
                      value={answers[q.id] ?? ""}
                      onChange={(val) => setAnswers((prev) => ({ ...prev, [q.id]: val }))}
                    />
                  ) : (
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
                  )}
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-warmgray bg-cream px-5 py-3.5">
          {result ? (
            <>
              <button
                type="button"
                onClick={loadExam}
                className="text-xs font-extrabold text-bluejp-deep hover:underline"
              >
                Retake Exam ↻
              </button>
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
                  : "Submit Cumulative Exam"}
              </Button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
