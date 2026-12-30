import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  fetchIslandAssessment,
  submitIslandAssessment,
  type IslandAssessmentDetailResponse,
  type IslandCheckpointSubmitResult,
  type PathQuizQuestion,
} from "../api/engagement";
import { TulumiMascot } from "../components/brand/TulumiBrand";
import { Badge, Button, Card, LoadingState } from "../components/ui/Primitives";
import { CheckIcon, CloseIcon, VolumeIcon } from "../components/ui/TulumiIcons";
import { playTulumiJapanese } from "../utils/tulumiAudio";

function SentenceOrderWidget({
  q,
  chosen,
  onChange,
}: {
  q: PathQuizQuestion;
  chosen: string;
  onChange: (val: string) => void;
}) {
  const tiles = q.tiles ?? [];
  const [picked, setPicked] = useState<number[]>([]);

  useEffect(() => {
    if (!chosen) setPicked([]);
  }, [chosen]);

  function pickTile(idx: number) {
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
    const next = picked.filter((_, i) => i !== pos);
    setPicked(next);
    onChange("");
  }

  return (
    <div className="mt-4 space-y-3">
      <div className="min-h-[56px] rounded-2xl border-2 border-dashed border-bluejp-muted bg-ivory p-3.5">
        {picked.length === 0 ? (
          <span className="text-xs font-medium text-ink-muted">
            Tap tiles in order to build the Japanese sentence...
          </span>
        ) : (
          <div className="flex flex-wrap gap-2">
            {picked.map((tileIdx, pos) => (
              <button
                key={`${tileIdx}-${pos}`}
                type="button"
                onClick={() => removeAt(pos)}
                className="min-h-[40px] rounded-xl border border-slatejp bg-bluejp-pale px-3 py-1.5 font-jp text-sm font-extrabold text-ink-heading"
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
              onClick={() => pickTile(idx)}
              className={`min-h-[42px] rounded-xl border px-3.5 py-2 font-jp text-sm transition ${
                used
                  ? "border-warmgray bg-grayblue/50 text-ink-muted line-through opacity-50"
                  : "border-bluejp-muted bg-ivory font-bold text-ink-heading hover:bg-bluejp-pale"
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
            className="ml-auto text-xs font-bold text-ink-label hover:underline"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

function MatchingWidget({
  q,
  chosen,
  onChange,
}: {
  q: PathQuizQuestion;
  chosen: string;
  onChange: (val: string) => void;
}) {
  const pairs = q.pairs ?? [];
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matched, setMatched] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!chosen) {
      setSelectedLeft(null);
      setMatched({});
    }
  }, [chosen]);

  const shuffledRight = useMemo(() => {
    const items = pairs.map((p) => p.right);
    return [...items].sort((a, b) => a.localeCompare(b));
  }, [pairs]);

  function handleRight(rightVal: string) {
    if (!selectedLeft) return;
    const next = { ...matched, [selectedLeft]: rightVal };
    setMatched(next);
    setSelectedLeft(null);
    if (Object.keys(next).length === pairs.length) {
      const canonical = pairs
        .map((p) => `${p.left}=${next[p.left] ?? ""}`)
        .join(" | ");
      onChange(canonical);
    } else {
      onChange("");
    }
  }

  return (
    <div className="mt-4 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
            1. Select Japanese Item
          </div>
          {pairs.map((p) => {
            const isSel = selectedLeft === p.left;
            const paired = matched[p.left];
            return (
              <button
                key={p.left}
                type="button"
                onClick={() => setSelectedLeft(p.left)}
                className={`min-h-[44px] w-full rounded-xl border px-3.5 py-2 text-left font-jp text-sm font-bold transition ${
                  isSel
                    ? "border-slatejp bg-dusty text-ink-heading"
                    : paired
                      ? "border-sage bg-sage-soft text-ink-heading"
                      : "border-bluejp-soft bg-ivory text-ink-heading hover:bg-bluejp-pale"
                }`}
              >
                <div>{p.left}</div>
                {paired && (
                  <div className="mt-0.5 text-[11px] font-semibold text-ink-secondary">
                    → {paired}
                  </div>
                )}
              </button>
            );
          })}
        </div>
        <div className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
            2. Match Meaning
          </div>
          {shuffledRight.map((rightVal) => {
            const used = Object.values(matched).includes(rightVal);
            return (
              <button
                key={rightVal}
                type="button"
                onClick={() => handleRight(rightVal)}
                className={`min-h-[44px] w-full rounded-xl border px-3.5 py-2 text-left text-sm font-semibold transition ${
                  selectedLeft
                    ? "border-dusty bg-cream text-ink-heading hover:bg-bluejp-pale"
                    : used
                      ? "border-bluejp-soft bg-bluejp-mist text-ink-secondary"
                      : "border-bluejp-soft bg-ivory text-ink-heading"
                }`}
              >
                {rightVal}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex items-center justify-between text-xs text-ink-secondary">
        <span>
          {Object.keys(matched).length} / {pairs.length} paired
        </span>
        {Object.keys(matched).length > 0 && (
          <button
            type="button"
            onClick={() => {
              setSelectedLeft(null);
              setMatched({});
              onChange("");
            }}
            className="font-bold text-ink-label hover:underline"
          >
            Reset Pairs
          </button>
        )}
      </div>
    </div>
  );
}

export function IslandAssessmentPage() {
  const { chapterNumber } = useParams<{ chapterNumber: string }>();
  const navigate = useNavigate();
  const parsedChapter = Number(chapterNumber) || 1;

  const [detail, setDetail] = useState<IslandAssessmentDetailResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [stage, setStage] = useState<"intro" | "taking" | "results">("intro");
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] =
    useState<IslandCheckpointSubmitResult | null>(null);

  const loadAssessment = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchIslandAssessment(parsedChapter);
      setDetail(data);
      setStage("intro");
      setQIdx(0);
      setAnswers({});
      setSubmitResult(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load island assessment."
      );
    } finally {
      setLoading(false);
    }
  }, [parsedChapter]);

  useEffect(() => {
    void loadAssessment();
  }, [loadAssessment]);

  const questions = detail?.challenge.questions ?? [];
  const currentQ = questions[qIdx];

  async function handleFinishAssessment() {
    if (!detail || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const answersByKey: Record<string, string> = {};
      questions.forEach((q, idx) => {
        const val = (answers[idx] ?? "").trim();
        if (val) {
          answersByKey[q.id ?? String(idx)] = val;
        }
      });
      const res = await submitIslandAssessment(
        detail.chapter_number,
        answersByKey,
        detail.attempt_seed
      );
      setSubmitResult(res);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              attempts_history: [
                {
                  score: res.score,
                  passed: res.passed,
                  created_at: new Date().toISOString(),
                },
                ...(prev.attempts_history ?? []),
              ],
            }
          : prev
      );
      setStage("results");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to submit assessment."
      );
    } finally {
      setSubmitting(false);
    }
  }

  // Authoritative per-lesson coverage from server-graded results
  const lessonBreakdown = useMemo(() => {
    if (!submitResult) return [];
    return submitResult.concept_coverage.map((c) => ({
      slug: c.lesson_slug,
      title: c.lesson_title,
      correct: c.correct,
      total: c.total,
      pct: c.accuracy_pct,
      passed: c.passed,
    }));
  }, [submitResult]);

  const strongLessons = useMemo(
    () => lessonBreakdown.filter((l) => l.pct >= 80),
    [lessonBreakdown]
  );
  const weakLessons = useMemo(
    () => lessonBreakdown.filter((l) => l.pct < 80).sort((a, b) => a.pct - b.pct),
    [lessonBreakdown]
  );

  const missedQuestions = useMemo(
    () =>
      (submitResult?.results ?? [])
        .map((r, idx) => ({ r, idx }))
        .filter(({ r }) => !r.is_correct),
    [submitResult]
  );

  const totalCorrect = submitResult?.correct_count ?? 0;

  return (
    <div className="min-h-dvh-safe bg-cream pb-safe text-ink">
      <header
        style={{ paddingTop: "env(safe-area-inset-top)" }}
        className="sticky top-0 z-30 border-b border-warmgray bg-ivory/95 backdrop-blur-md"
      >
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <Link
            to="/path"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-bluejp-soft bg-cream px-3 text-xs font-extrabold text-ink-heading hover:bg-bluejp-pale"
          >
            <CloseIcon size={15} />
            <span>Exit</span>
          </Link>

          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-extrabold text-ink-heading sm:text-sm">
              {detail
                ? `Island ${detail.chapter_number} Final Assessment · ${detail.chapter_title}`
                : `Island ${parsedChapter} Final Assessment`}
            </p>
            {stage === "taking" && questions.length > 0 && (
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-cream">
                <div
                  className="h-full rounded-full bg-slatejp transition-all"
                  style={{
                    width: `${Math.round(((qIdx + 1) / questions.length) * 100)}%`,
                  }}
                />
              </div>
            )}
          </div>

          {stage === "taking" && questions.length > 0 && (
            <Badge tone="champagne">
              {qIdx + 1} / {questions.length}
            </Badge>
          )}
        </div>
      </header>

      <main
        style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
        className="mx-auto max-w-3xl px-3 py-3 sm:px-4 sm:py-8"
      >
        {loading ? (
          <LoadingState message="Preparing your Island Final Assessment..." />
        ) : error || !detail ? (
          <Card tone="ivory" className="mx-auto max-w-xl p-7 text-center">
            <div className="flex justify-center">
              <TulumiMascot mood="encouraging" stage="sprout" size={80} />
            </div>
            <h1 className="mt-3 text-xl font-extrabold text-ink-heading">
              Unable to load Island Assessment
            </h1>
            <p className="mt-1.5 text-sm text-ink-secondary">
              {error || "Please try again."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Button onClick={() => void loadAssessment()}>Retry</Button>
              <Link to="/path">
                <Button variant="outline">← Back to Learning Path</Button>
              </Link>
            </div>
          </Card>
        ) : detail.challenge.status === "locked" ? (
          <Card tone="champagne" className="mx-auto max-w-xl p-7 text-center">
            <div className="flex justify-center">
              <TulumiMascot mood="encouraging" stage="seed" size={80} />
            </div>
            <h1 className="mt-3 text-xl font-extrabold text-ink-heading">
              Island {detail.chapter_number} Final Assessment Locked
            </h1>
            <p className="mt-2 text-sm text-ink-secondary">
              Complete all {detail.lessons.length} lessons in Island{" "}
              {detail.chapter_number} ({detail.chapter_title}) first to unlock
              this ~20-minute comprehensive assessment.
            </p>
            <div className="mt-5 flex justify-center">
              <Link to="/path">
                <Button>← Return to Island {detail.chapter_number}</Button>
              </Link>
            </div>
          </Card>
        ) : stage === "intro" ? (
          <Card tone="ivory" className="space-y-4 p-4 sm:space-y-5 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="champagne">
                    Island {detail.chapter_number} Capstone Assessment
                  </Badge>
                  <Badge tone="dusty">
                    ~{detail.challenge.estimated_minutes ?? 20} Minutes
                  </Badge>
                  <Badge tone="neutral">{questions.length} Questions</Badge>
                </div>
                <h1 className="mt-3 text-2xl font-extrabold text-ink-heading">
                  {detail.challenge.title}
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                  {detail.challenge.description}
                </p>
              </div>
              <TulumiMascot mood="happy" stage="growing" size={84} />
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <div className="rounded-2xl border border-warmgray bg-cream p-2.5 text-center sm:p-3.5">
                <div className="text-[10px] font-bold text-ink-label sm:text-xs">Length</div>
                <div className="mt-0.5 text-sm font-extrabold text-ink-heading sm:mt-1 sm:text-lg">
                  {questions.length} Qs
                </div>
              </div>
              <div className="rounded-2xl border border-warmgray bg-cream p-2.5 text-center sm:p-3.5">
                <div className="text-[10px] font-bold text-ink-label sm:text-xs">
                  Pass
                </div>
                <div className="mt-1 text-lg font-extrabold text-ink-heading">
                  {detail.challenge.passing_score}%+
                </div>
              </div>
              <div className="rounded-2xl border border-warmgray bg-cream p-3.5 text-center">
                <div className="text-xs font-bold text-ink-label">
                  Your Best Score
                </div>
                <div className="mt-1 text-lg font-extrabold text-ink-heading">
                  {detail.challenge.score !== null &&
                  detail.challenge.score !== undefined
                    ? `${detail.challenge.score}%`
                    : "Not taken yet"}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-bluejp-soft bg-cream p-4">
              <div className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                Lessons Evaluated ({detail.lessons.length})
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {detail.lessons.map((l) => (
                  <span
                    key={l.slug}
                    className="rounded-xl border border-warmgray bg-ivory px-2.5 py-1 text-xs font-semibold text-ink-heading"
                  >
                    {l.title}
                  </span>
                ))}
              </div>
            </div>

            {(detail.attempts_history?.length ?? 0) > 0 && (
              <div className="rounded-2xl border border-warmgray bg-cream p-4">
                <div className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                  Assessment History ({detail.attempts_history!.length})
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {detail.attempts_history!.slice(0, 6).map((att, idx) => (
                    <span
                      key={`${att.created_at}-${idx}`}
                      className={`rounded-xl border px-2.5 py-1 text-xs font-bold ${
                        att.passed
                          ? "border-sage bg-sage-soft text-ink-heading"
                          : "border-warmgray bg-ivory text-ink-secondary"
                      }`}
                    >
                      {att.score}% · {att.passed ? "Passed" : "Retry"} ·{" "}
                      {new Date(att.created_at).toLocaleDateString()}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Link to="/path">
                <Button variant="outline">← Back to Learning Path</Button>
              </Link>
              <Button
                size="lg"
                onClick={() => {
                  setStage("taking");
                  setQIdx(0);
                  setAnswers({});
                  setSubmitResult(null);
                }}
              >
                {detail.challenge.completed
                  ? "Retake Island Final Assessment →"
                  : "Start Island Final Assessment →"}
              </Button>
            </div>
          </Card>
        ) : stage === "taking" && currentQ ? (
          <Card tone="ivory" className="space-y-5 p-5 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="dusty">
                  Question {qIdx + 1} of {questions.length}
                </Badge>
                {currentQ.lesson_title && (
                  <Badge tone="neutral">{currentQ.lesson_title}</Badge>
                )}
              </div>
              {(currentQ.audio_text || currentQ.passage) && (
                <Button
                  size="sm"
                  variant="subtle"
                  onClick={() =>
                    void playTulumiJapanese({
                      text: currentQ.audio_text || currentQ.passage || "",
                      rate: 0.92,
                    })
                  }
                >
                  <VolumeIcon size={14} />
                  <span>Play Audio</span>
                </Button>
              )}
            </div>

            {currentQ.passage && (
              <div className="whitespace-pre-line rounded-2xl border border-bluejp-soft bg-cream p-4 font-jp text-lg font-bold leading-relaxed text-ink-heading">
                {currentQ.passage}
              </div>
            )}

            <h2 className="whitespace-pre-line font-jp text-lg font-extrabold text-ink-heading sm:text-xl">
              {currentQ.question}
            </h2>

            {currentQ.kana_kind === "typed_recall" ||
            currentQ.question_type === "typed_recall" ? (
              <div className="space-y-2.5">
                {currentQ.target_kana && (
                  <div className="rounded-2xl border-2 border-bluejp-soft bg-bluejp-mist py-5 text-center font-jp text-6xl font-extrabold text-ink-heading">
                    {currentQ.target_kana}
                  </div>
                )}
                <input
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={answers[qIdx] ?? ""}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [qIdx]: e.target.value }))
                  }
                  placeholder="Type the romaji reading from memory (e.g. ka, shi, tsu)"
                  className="min-h-[52px] w-full rounded-2xl border-2 border-bluejp-soft bg-cream px-4 py-3 text-base font-bold text-ink-heading placeholder:text-ink-muted focus:border-slatejp focus:bg-ivory"
                />
              </div>
            ) : currentQ.question_type === "sentence_order" &&
            (currentQ.tiles?.length ?? 0) > 0 ? (
              <SentenceOrderWidget
                q={currentQ}
                chosen={answers[qIdx] ?? ""}
                onChange={(val) =>
                  setAnswers((prev) => ({ ...prev, [qIdx]: val }))
                }
              />
            ) : currentQ.question_type === "matching" &&
              (currentQ.pairs?.length ?? 0) > 0 ? (
              <MatchingWidget
                q={currentQ}
                chosen={answers[qIdx] ?? ""}
                onChange={(val) =>
                  setAnswers((prev) => ({ ...prev, [qIdx]: val }))
                }
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {currentQ.options.map((opt) => {
                  const active = answers[qIdx] === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [qIdx]: opt }))
                      }
                      className={`min-h-[54px] rounded-2xl border px-4 py-3 text-left font-jp text-sm font-bold transition ${
                        active
                          ? "border-slatejp bg-dusty text-ink-heading shadow-sm"
                          : "border-bluejp-soft bg-cream text-ink-heading hover:bg-bluejp-pale/60"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-warmgray pt-4">
              <Button
                variant="outline"
                disabled={qIdx === 0}
                onClick={() => setQIdx((i) => Math.max(0, i - 1))}
              >
                ← Previous
              </Button>
              {qIdx + 1 < questions.length ? (
                <Button
                  size="lg"
                  disabled={!answers[qIdx]}
                  onClick={() => setQIdx((i) => i + 1)}
                >
                  Next Question →
                </Button>
              ) : (
                <Button
                  variant="champagne"
                  size="lg"
                  disabled={!answers[qIdx] || submitting}
                  onClick={() => void handleFinishAssessment()}
                >
                  <CheckIcon size={16} />
                  <span>
                    {submitting
                      ? "Grading Assessment..."
                      : "Submit Island Assessment"}
                  </span>
                </Button>
              )}
            </div>
          </Card>
        ) : (
          /* RESULTS & DIAGNOSTIC REPORT */
          <Card tone="ivory" className="space-y-6 p-5 sm:p-8">
            <div
              className={`rounded-2xl border p-6 text-center ${
                submitResult?.passed
                  ? "border-sage bg-sage-soft"
                  : "border-terracotta bg-terracotta-soft"
              }`}
            >
              <p className="text-xs font-extrabold uppercase tracking-wider text-ink-secondary">
                {submitResult?.passed
                  ? `Island ${detail.chapter_number} Mastered!`
                  : `Keep Reviewing — ${detail.challenge.passing_score}% Needed to Pass`}
              </p>
              <p className="mt-2 text-4xl font-extrabold text-ink-heading">
                {submitResult?.score ?? 0}%
              </p>
              <p className="mt-1 text-sm font-semibold text-ink-secondary">
                {totalCorrect} correct · {missedQuestions.length} incorrect ·{" "}
                {submitResult?.total_questions ?? questions.length} total
                {submitResult && submitResult.xp_gained > 0
                  ? ` · +${submitResult.xp_gained} XP`
                  : ""}
              </p>
              {submitResult?.summary_note && (
                <p className="mt-2 text-xs font-bold text-ink-heading">
                  {submitResult.summary_note}
                </p>
              )}
            </div>

            {submitResult && submitResult.failed_kana_characters.length > 0 && (
              <div className="rounded-2xl border border-coraljp-border bg-coraljp-soft/45 p-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-heading">
                  Basic Kana Characters to Master ({submitResult.failed_kana_characters.length})
                </h3>
                <p className="mt-1 text-xs text-ink-secondary">
                  All 46 Hiragana and 46 Katakana must be answered accurately before passing Island 1.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {submitResult.failed_kana_characters.map((fk, i) => (
                    <span
                      key={`${fk.script}-${fk.kana}-${i}`}
                      className="rounded-xl border border-coraljp-border bg-ivory px-3 py-1.5 font-jp text-sm font-extrabold text-ink-heading"
                    >
                      {fk.kana} <span className="text-xs font-semibold text-ink-secondary">({fk.romaji})</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Strengths & Weaknesses */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-sage/60 bg-sage-soft/40 p-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-heading">
                  Topics You Understand ({strongLessons.length})
                </h3>
                {strongLessons.length === 0 ? (
                  <p className="mt-2 text-xs text-ink-secondary">
                    Review the lessons below and retake to build strong mastery.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-xs font-semibold text-ink-heading">
                    {strongLessons.map((l) => (
                      <li key={l.slug} className="flex justify-between gap-2">
                        <span className="truncate">✓ {l.title}</span>
                        <span className="shrink-0 font-extrabold">{l.pct}%</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-terracotta/50 bg-terracotta-soft/40 p-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-heading">
                  Recommended Lessons to Review ({weakLessons.length})
                </h3>
                {weakLessons.length === 0 ? (
                  <p className="mt-2 text-xs text-ink-secondary">
                    Strong performance across every lesson in this island!
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2 text-xs">
                    {weakLessons.map((l) => (
                      <li
                        key={l.slug}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate font-semibold text-ink-heading">
                          {l.title} ({l.correct}/{l.total})
                        </span>
                        <Link
                          to={`/path/lesson/${encodeURIComponent(l.slug)}`}
                          className="shrink-0 font-extrabold text-dusty-deep underline"
                        >
                          Revisit →
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Performance by Lesson */}
            <div className="rounded-2xl border border-warmgray bg-cream p-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                Performance by Lesson
              </h3>
              <div className="mt-3 space-y-2.5">
                {lessonBreakdown.map((l) => (
                  <div key={l.slug} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold text-ink-heading">
                      <span className="truncate">{l.title}</span>
                      <span className="shrink-0">
                        {l.correct}/{l.total} ({l.pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-ivory">
                      <div
                        className={`h-full rounded-full ${
                          l.pct >= 80 ? "bg-sage" : "bg-terracotta"
                        }`}
                        style={{ width: `${l.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Missed Questions Review */}
            {missedQuestions.length > 0 && (
              <div className="space-y-2.5 rounded-2xl border border-warmgray bg-cream p-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                  Missed Questions &amp; Explanations ({missedQuestions.length})
                </h3>
                {missedQuestions.slice(0, 12).map((m) => (
                  <div
                    key={m.r.id}
                    className="rounded-xl border border-bluejp-soft bg-ivory p-3 text-xs"
                  >
                    <p className="font-jp font-bold text-ink-heading">
                      Q{m.idx + 1}: {m.r.prompt}
                    </p>
                    <p className="mt-1 text-ink-secondary">
                      Your answer:{" "}
                      <span className="font-bold text-ink-heading">
                        {m.r.user_answer || "—"}
                      </span>{" "}
                      · Correct:{" "}
                      <span className="font-extrabold text-ink-heading">
                        {m.r.correct_answer}
                      </span>
                    </p>
                    <p className="mt-1 text-ink-secondary">{m.r.explanation}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap gap-2">
                <Link to="/path">
                  <Button variant="outline">← Back to Learning Path</Button>
                </Link>
                <Button
                  variant="outline"
                  onClick={() => {
                    void loadAssessment();
                    setStage("taking");
                    setQIdx(0);
                    setAnswers({});
                    setSubmitResult(null);
                  }}
                >
                  Retake Assessment (Fresh Shuffle)
                </Button>
              </div>
              {submitResult?.passed && detail.next_chapter_first_lesson_slug && (
                <Button
                  size="lg"
                  onClick={() =>
                    navigate(
                      `/path/lesson/${encodeURIComponent(
                        detail.next_chapter_first_lesson_slug!
                      )}`
                    )
                  }
                >
                  Start Island {detail.next_chapter_number} →
                </Button>
              )}
            </div>
          </Card>
        )}
      </main>
    </div>
  );
}
