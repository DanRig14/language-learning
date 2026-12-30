import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  type CurriculumAuditResponse,
  type KanaMatrixCell,
  type KnowledgeProfileResponse,
  type RemediationOverviewResponse,
  type RemediationSessionResponse,
  createRemediationSession,
  fetchCurriculumAudit,
  fetchKnowledgeProfile,
  fetchRemediationOverview,
  submitRemediationAnswer,
} from "../api/intelligence";
import { AppShell } from "../components/ui/AppShell";
import {
  Badge,
  Button,
  Card,
  LoadingState,
  PageHeader,
  ProgressBar,
  SectionHeader,
} from "../components/ui/Primitives";
import {
  CheckIcon,
  CloseIcon,
  ReviewIcon,
  StarIcon,
} from "../components/ui/TulumiIcons";

type KanaTab = "hiragana" | "katakana" | "extended";

function cellStyle(state: string): string {
  switch (state) {
    case "mastered":
      return "border-sage-border bg-sage text-ink-heading";
    case "due_for_review":
      return "border-champagne-border bg-champagne-soft text-ink-heading";
    case "provisional_mastery":
      return "border-bluejp-border bg-bluejp-pale text-ink-heading";
    case "needs_reinforcement":
      return "border-umber/40 bg-umber-soft text-umber";
    case "independent_practice":
    case "guided_practice":
    case "introduced":
      return "border-bluejp-soft bg-bluejp-mist text-ink-secondary";
    default:
      return "border-warmgray bg-ivory text-ink-muted";
  }
}

function shortStateLabel(state: string): string {
  const map: Record<string, string> = {
    not_started: "New",
    introduced: "Seen",
    guided_practice: "Guided",
    independent_practice: "Practice",
    provisional_mastery: "Provisional",
    mastered: "Mastered",
    due_for_review: "Due",
    needs_reinforcement: "Weak",
  };
  return map[state] ?? state;
}

export function KnowledgeOverviewPage() {
  const [profile, setProfile] = useState<KnowledgeProfileResponse | null>(null);
  const [remediation, setRemediation] = useState<RemediationOverviewResponse | null>(null);
  const [audit, setAudit] = useState<CurriculumAuditResponse | null>(null);
  const [kanaTab, setKanaTab] = useState<KanaTab>("hiragana");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active targeted remediation modal state
  const [session, setSession] = useState<RemediationSessionResponse | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [hintShown, setHintShown] = useState(false);
  const [feedback, setFeedback] = useState<{
    is_correct: boolean;
    expected: string;
    updated_state: string;
  } | null>(null);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [p, r, a] = await Promise.all([
        fetchKnowledgeProfile(),
        fetchRemediationOverview(),
        fetchCurriculumAudit(),
      ]);
      setProfile(p);
      setRemediation(r);
      setAudit(a);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load knowledge overview.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function startSession(args: { pair_id?: string; concept_id?: string }) {
    try {
      const s = await createRemediationSession(args);
      setSession(s);
      setStepIdx(0);
      setHintShown(false);
      setFeedback(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start targeted practice.");
    }
  }

  async function answerStep(choice: string) {
    if (!session) return;
    const step = session.steps[stepIdx];
    if (!step || !step.correct_answer) return;
    try {
      const res = await submitRemediationAnswer({
        concept_id: step.concept_id,
        question_type: step.question_type || "remediation",
        selected_answer: choice,
        expected_answer: step.correct_answer,
        used_hint: Boolean(step.used_hint_default || hintShown),
        prompt: step.prompt || "",
        confused_with_concept_id: step.confused_with_concept_id,
      });
      setFeedback({
        is_correct: res.is_correct,
        expected: res.expected_answer,
        updated_state: res.updated_state,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save response.");
    }
  }

  function nextStep() {
    if (!session) return;
    if (stepIdx + 1 >= session.steps.length) {
      setSession(null);
      setFeedback(null);
      loadAll();
      return;
    }
    setStepIdx((i) => i + 1);
    setHintShown(false);
    setFeedback(null);
  }

  const renderGrid = (cells: KanaMatrixCell[]) => (
    <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8 md:grid-cols-10">
      {cells.map((cell) => (
        <div
          key={cell.concept_id}
          title={`${cell.char} (${cell.romaji}) · ${shortStateLabel(cell.state)} · ${cell.confidence_score}%`}
          className={`flex flex-col items-center justify-center rounded-xl border px-1 py-2 text-center ${cellStyle(cell.state)}`}
        >
          <span className="font-jp text-lg font-extrabold leading-none">{cell.char}</span>
          <span className="mt-1 text-[10px] font-bold opacity-80">{cell.romaji}</span>
          <span className="text-[9px] font-semibold uppercase tracking-tight">
            {shortStateLabel(cell.state)}
          </span>
        </div>
      ))}
    </div>
  );

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-5 pb-8">
        <PageHeader
          tone="pale"
          eyebrow="学習インテリジェンス · Knowledge Profile"
          title="Knowledge Profile"
          subtitle="Track completion, mastery, retention, workload, and reading independently."
          actions={
            <Link to="/review">
              <Button variant="primary" size="sm">
                <ReviewIcon size={14} />
                <span>Open Review Studio</span>
              </Button>
            </Link>
          }
        />

        {loading && <LoadingState message="Analyzing your Japanese knowledge graph..." />}
        {error && (
          <div className="rounded-2xl border border-umber/35 bg-umber-soft p-3.5 text-xs font-bold text-umber">
            {error}
          </div>
        )}

        {!loading && profile && (
          <>
            {/* 5 Strictly Separate Progress Indicators (Never collapsed!) */}
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Card className="p-3.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                  1 · Completion
                </div>
                <div className="mt-1 text-2xl font-extrabold text-ink-heading">
                  {profile.indicators.curriculum_completion.pct}%
                </div>
                <div className="text-xs font-semibold text-ink-secondary">
                  {profile.indicators.curriculum_completion.completed} /{" "}
                  {profile.indicators.curriculum_completion.total} lessons
                </div>
                <div className="mt-2">
                  <ProgressBar
                    value={profile.indicators.curriculum_completion.pct}
                    max={100}
                    tone="dusty"
                    height="h-1.5"
                  />
                </div>
              </Card>

              <Card className="p-3.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                  2 · Concept Mastery
                </div>
                <div className="mt-1 text-2xl font-extrabold text-ink-heading">
                  {profile.indicators.concept_mastery.pct}%
                </div>
                <div className="text-xs font-semibold text-ink-secondary">
                  {profile.indicators.concept_mastery.mastered} mastered ·{" "}
                  {profile.indicators.concept_mastery.provisional} provisional
                </div>
                <div className="mt-2">
                  <ProgressBar
                    value={profile.indicators.concept_mastery.pct}
                    max={100}
                    tone="sage"
                    height="h-1.5"
                  />
                </div>
              </Card>

              <Card className="p-3.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                  3 · Retention (SM-2)
                </div>
                <div className="mt-1 text-2xl font-extrabold text-ink-heading">
                  {profile.indicators.retention.retention_7d_pct !== null
                    ? `${profile.indicators.retention.retention_7d_pct}%`
                    : "—"}
                </div>
                <div className="text-xs font-semibold text-ink-secondary">
                  {profile.indicators.retention.reviews_logged > 0
                    ? `${profile.indicators.retention.reviews_logged} logged reviews`
                    : "Complete reviews to measure"}
                </div>
              </Card>

              <Card className="p-3.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                  4 · Review Workload
                </div>
                <div className="mt-1 text-2xl font-extrabold text-ink-heading">
                  {profile.indicators.review_workload.due_now}
                </div>
                <div className="text-xs font-semibold text-ink-secondary">
                  {profile.indicators.review_workload.overdue} overdue ·{" "}
                  {profile.indicators.review_workload.forgotten} forgotten
                </div>
              </Card>

              <Card className="p-3.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                  5 · Reading Level
                </div>
                <div className="mt-1 text-2xl font-extrabold text-ink-heading">
                  {profile.indicators.reading_development.passages_completed}
                </div>
                <div className="text-xs font-semibold text-ink-secondary">
                  of {profile.indicators.reading_development.passages_total} passages
                  {profile.indicators.reading_development.avg_comprehension_pct !== null
                    ? ` · ${profile.indicators.reading_development.avg_comprehension_pct}% quiz`
                    : ""}
                </div>
              </Card>
            </section>

            {/* Evidence-Backed Next Actions */}
            {profile.next_actions.length > 0 && (
              <section className="grid gap-3 sm:grid-cols-2">
                {profile.next_actions.map((act) => (
                  <Card key={act.title} className="flex flex-col justify-between gap-2 p-4">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-sage-deep">
                        <StarIcon size={12} /> Recommended Next Step
                      </div>
                      <h3 className="mt-1 text-sm font-extrabold text-ink-heading">
                        {act.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-ink-secondary">{act.reason}</p>
                    </div>
                    <Link to={act.route}>
                      <Button variant="outline" size="sm">
                        {act.cta}
                      </Button>
                    </Link>
                  </Card>
                ))}
              </section>
            )}

            {/* Kana 46 + Extended Kana Matrix */}
            <Card className="p-4 sm:p-5">
              <SectionHeader
                title="Kana Mastery Matrix"
                subtitle="Basic 46 Hiragana, basic 46 Katakana, and extended kana are tracked independently."
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {(
                  [
                    ["hiragana", `Hiragana (${profile.domains.hiragana_basic_46.mastered}/46)`],
                    ["katakana", `Katakana (${profile.domains.katakana_basic_46.mastered}/46)`],
                    ["extended", `Extended (${profile.domains.extended_kana.mastered}/${profile.domains.extended_kana.total})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setKanaTab(id)}
                    className={`min-h-[40px] rounded-full border px-3.5 text-xs font-extrabold transition ${
                      kanaTab === id
                        ? "border-slatejp bg-bluejp-pale text-ink-heading"
                        : "border-warmgray bg-ivory text-ink-secondary hover:bg-cream"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="mt-4 space-y-4">
                {kanaTab === "hiragana" && renderGrid(profile.domains.hiragana_basic_46.matrix)}
                {kanaTab === "katakana" && renderGrid(profile.domains.katakana_basic_46.matrix)}
                {kanaTab === "extended" && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-label">
                        Hiragana Dakuten & Handakuten
                      </h4>
                      {renderGrid([
                        ...profile.domains.extended_kana.hiragana_dakuten,
                        ...profile.domains.extended_kana.hiragana_handakuten,
                      ])}
                    </div>
                    <div>
                      <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-label">
                        Katakana Dakuten & Handakuten
                      </h4>
                      {renderGrid([
                        ...profile.domains.extended_kana.katakana_dakuten,
                        ...profile.domains.extended_kana.katakana_handakuten,
                      ])}
                    </div>
                    <div>
                      <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-label">
                        Script Spelling Rules
                      </h4>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {profile.domains.extended_kana.rules.map((r) => (
                          <div
                            key={r.concept_id}
                            className={`rounded-xl border p-3 ${cellStyle(r.state)}`}
                          >
                            <div className="font-jp text-sm font-extrabold">{r.japanese}</div>
                            <div className="text-xs font-bold">{r.name}</div>
                            <div className="text-[10px] font-semibold uppercase">
                              {shortStateLabel(r.state)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </Card>

            {/* Adaptive Weaknesses & Confusion Pairs */}
            {remediation && (
              <section className="grid gap-4 lg:grid-cols-2">
                <Card className="p-4 sm:p-5">
                  <SectionHeader
                    title="Weak Concepts & Remediation"
                    subtitle="Recurring errors are separated from isolated slips."
                  />
                  {remediation.weak_concepts.length === 0 ? (
                    <p className="mt-3 rounded-xl border border-sage-border bg-sage/30 p-3 text-xs font-semibold text-ink-heading">
                      No recurring weak concepts right now!
                      {remediation.isolated_errors.length > 0
                        ? ` (${remediation.isolated_errors.length} isolated slip being monitored.)`
                        : " Keep building evidence across lessons and reviews."}
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {remediation.weak_concepts.slice(0, 6).map((w) => (
                        <div
                          key={w.concept_id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-umber/25 bg-umber-soft/50 p-3"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-jp text-sm font-extrabold text-ink-heading">
                              {w.name}
                            </div>
                            <div className="text-[11px] font-semibold text-ink-secondary">
                              {w.reason}
                            </div>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => startSession({ concept_id: w.concept_id })}
                          >
                            Practice
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card className="p-4 sm:p-5">
                  <SectionHeader
                    title="Confusion Pair Trainer"
                    subtitle="Compare commonly confused kana and particles you have learned."
                  />
                  {remediation.confusion_pairs.length === 0 ? (
                    <p className="mt-3 rounded-xl border border-warmgray bg-cream p-3 text-xs text-ink-secondary">
                      Comparison exercises unlock automatically as you learn kana and grammar particles.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {remediation.confusion_pairs.slice(0, 6).map((p) => (
                        <div
                          key={p.pair_id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-warmgray bg-cream p-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-jp text-sm font-extrabold text-ink-heading">
                              <span>{p.label}</span>
                              {p.recommended && <Badge tone="champagne">Priority</Badge>}
                            </div>
                            <div className="truncate text-[11px] text-ink-secondary">
                              {p.key_difference}
                            </div>
                          </div>
                          <Button
                            variant="champagne"
                            size="sm"
                            onClick={() => startSession({ pair_id: p.pair_id })}
                          >
                            Compare
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </section>
            )}

            {/* Domain Breakdown + Content Audit */}
            <section className="grid gap-4 lg:grid-cols-2">
              <Card className="p-4 sm:p-5">
                <SectionHeader title="Domain Breakdown" subtitle="Live progress across skills" />
                <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-warmgray bg-cream p-3">
                    <div className="font-bold text-ink-label">Vocabulary</div>
                    <div className="mt-0.5 text-base font-extrabold text-ink-heading">
                      {profile.domains.vocabulary.mastered} mastered
                    </div>
                    <div className="text-ink-secondary">
                      {profile.domains.vocabulary.introduced} seen ·{" "}
                      {profile.domains.vocabulary.recalled} recalled
                    </div>
                  </div>
                  <div className="rounded-xl border border-warmgray bg-cream p-3">
                    <div className="font-bold text-ink-label">Kanji</div>
                    <div className="mt-0.5 text-base font-extrabold text-ink-heading">
                      {profile.domains.kanji.mastered} mastered
                    </div>
                    <div className="text-ink-secondary">
                      {profile.domains.kanji.introduced} seen ·{" "}
                      {profile.domains.kanji.due_for_review} due
                    </div>
                  </div>
                  <div className="rounded-xl border border-warmgray bg-cream p-3">
                    <div className="font-bold text-ink-label">Grammar</div>
                    <div className="mt-0.5 text-base font-extrabold text-ink-heading">
                      {profile.domains.grammar.mastered} mastered
                    </div>
                    <div className="text-ink-secondary">
                      {profile.domains.grammar.practiced} practiced ·{" "}
                      {profile.domains.grammar.due_for_review} due
                    </div>
                  </div>
                  <div className="rounded-xl border border-warmgray bg-cream p-3">
                    <div className="font-bold text-ink-label">Listening</div>
                    <div className="mt-0.5 text-base font-extrabold text-ink-heading">
                      {profile.domains.listening.avg_accuracy_pct !== null
                        ? `${profile.domains.listening.avg_accuracy_pct}%`
                        : "—"}
                    </div>
                    <div className="text-ink-secondary">
                      {profile.domains.listening.attempts} completed sessions
                    </div>
                  </div>
                </div>
              </Card>

              {audit && (
                <Card className="p-4 sm:p-5">
                  <SectionHeader
                    title="Curriculum Coverage Audit"
                    subtitle="Live integrity validation across the concept registry"
                  />
                  <div className="mt-3 space-y-1.5 text-xs text-ink-secondary">
                    <div className="flex justify-between">
                      <span>Total registered concepts</span>
                      <span className="font-extrabold text-ink-heading">
                        {audit.curriculum_graph.total_concepts}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Basic Hiragana / Katakana</span>
                      <span className="font-extrabold text-ink-heading">
                        {audit.curriculum_graph.basic_hiragana_count} /{" "}
                        {audit.curriculum_graph.basic_katakana_count}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Extended kana tracked separately</span>
                      <span className="font-extrabold text-ink-heading">
                        {audit.curriculum_graph.extended_kana_count}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Guided lessons validated</span>
                      <span className="font-extrabold text-ink-heading">
                        {audit.curriculum_graph.lesson_concepts_count}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Reading library passages</span>
                      <span className="font-extrabold text-ink-heading">
                        {audit.reading_library.internal_with_quiz} /{" "}
                        {audit.reading_library.internal_passages} internal with quizzes
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Registry validation issues</span>
                      <Badge tone={audit.curriculum_graph.valid ? "sage" : "champagne"}>
                        {audit.curriculum_graph.issues_count} issues
                      </Badge>
                    </div>
                  </div>
                </Card>
              )}
            </section>
          </>
        )}

        {/* Targeted Remediation Modal */}
        {session && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-end justify-center bg-ink-heading/45 p-0 sm:items-center sm:p-4"
          >
            <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-sage-border bg-ivory shadow-layered-lg sm:rounded-3xl">
              <div className="flex items-center justify-between border-b border-warmgray px-5 py-3.5">
                <div>
                  <Badge tone="blue">{session.steps[stepIdx]?.stage.replace("_", " ")}</Badge>
                  <h3 className="mt-0.5 text-base font-extrabold text-ink-heading">
                    {session.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSession(null)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-warmgray bg-cream text-ink-heading"
                >
                  <CloseIcon size={15} />
                </button>
              </div>
              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                {(() => {
                  const st = session.steps[stepIdx];
                  if (!st) return null;
                  if (st.stage === "explain") {
                    return (
                      <div className="space-y-3">
                        <h4 className="font-jp text-lg font-extrabold text-ink-heading">
                          {st.title}
                        </h4>
                        <p className="text-sm leading-relaxed text-ink-secondary">{st.body}</p>
                        {st.mnemonic && (
                          <div className="rounded-xl border border-champagne-border bg-champagne-soft/60 p-3 text-xs font-semibold text-ink-heading">
                            {st.mnemonic}
                          </div>
                        )}
                        {(st.examples_a?.length || st.examples_b?.length) ? (
                          <div className="grid gap-2 sm:grid-cols-2">
                            {st.examples_a && st.examples_a.length > 0 && (
                              <div className="rounded-xl border border-warmgray bg-cream p-2.5 text-xs font-jp">
                                {st.examples_a.map((ex) => (
                                  <div key={ex}>{ex}</div>
                                ))}
                              </div>
                            )}
                            {st.examples_b && st.examples_b.length > 0 && (
                              <div className="rounded-xl border border-warmgray bg-cream p-2.5 text-xs font-jp">
                                {st.examples_b.map((ex) => (
                                  <div key={ex}>{ex}</div>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  }
                  return (
                    <div className="space-y-3">
                      <p className="font-jp text-base font-extrabold text-ink-heading">
                        {st.prompt}
                      </p>
                      {st.hint && !hintShown && !feedback && (
                        <button
                          type="button"
                          onClick={() => setHintShown(true)}
                          className="text-xs font-bold text-slatejp underline"
                        >
                          Show hint (counts as guided, not independent recall)
                        </button>
                      )}
                      {st.hint && (hintShown || st.used_hint_default) && (
                        <div className="rounded-xl border border-bluejp-border bg-bluejp-mist p-2.5 text-xs text-ink-secondary">
                          Hint: {st.hint}
                        </div>
                      )}
                      <div className="grid gap-2 sm:grid-cols-2">
                        {(st.options || []).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            disabled={Boolean(feedback)}
                            onClick={() => answerStep(opt)}
                            className="min-h-[48px] rounded-xl border-2 border-warmgray bg-ivory px-4 py-2 font-jp text-sm font-bold text-ink-heading hover:border-bluejp-border"
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      {feedback && (
                        <div
                          className={`rounded-xl border p-3 text-xs font-semibold ${
                            feedback.is_correct
                              ? "border-sage-border bg-sage/40 text-ink-heading"
                              : "border-umber/40 bg-umber-soft text-umber"
                          }`}
                        >
                          <div className="flex items-center gap-1.5 font-extrabold">
                            {feedback.is_correct ? (
                              <CheckIcon size={14} />
                            ) : (
                              <CloseIcon size={14} />
                            )}
                            <span>
                              {feedback.is_correct ? "Correct!" : `Expected: ${feedback.expected}`}
                            </span>
                          </div>
                          <div className="mt-1">
                            Concept state: {shortStateLabel(feedback.updated_state)}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
              <div className="flex justify-end border-t border-warmgray bg-cream px-5 py-3">
                <Button
                  variant="primary"
                  disabled={session.steps[stepIdx]?.stage !== "explain" && !feedback}
                  onClick={nextStep}
                >
                  {stepIdx + 1 >= session.steps.length ? "Finish" : "Continue"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
