import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  fetchGrammarCategories,
  fetchGrammarComparisons,
  fetchGrammarPointDetail,
  fetchGrammarPoints,
  markGrammarStudied,
  type GrammarComparisonOut,
  type GrammarPointDetail,
  type GrammarPointSummary,
} from "../api/grammar";
import { submitGrammarPracticeAnswer } from "../api/phases";
import { AudioPlayButton } from "../components/audio/AudioPlayButton";
import { AppShell } from "../components/ui/AppShell";
import { CheckIcon, CloseIcon } from "../components/ui/TulumiIcons";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingState,
  PageHeader,
} from "../components/ui/Primitives";

const JLPT_LABELS: Record<number, string> = {
  5: "N5 · Beginner",
  4: "N4 · Elementary",
  3: "N3 · Intermediate",
  2: "N2 · Upper-Int",
  1: "N1 · Advanced",
};

export function GrammarPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<"points" | "comparisons">("points");
  const [points, setPoints] = useState<GrammarPointSummary[]>([]);
  const [comparisons, setComparisons] = useState<GrammarComparisonOut[]>([]);
  const [categories, setCategories] = useState<Array<{ category: string; count: number }>>([]);
  const [jlptFilter, setJlptFilter] = useState<number | undefined>(undefined);
  const [catFilter, setCatFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<GrammarPointDetail | null>(null);
  const [studyMsg, setStudyMsg] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({});

  async function loadPoints() {
    setLoading(true);
    try {
      const data = await fetchGrammarPoints({
        jlpt_level: jlptFilter,
        category: catFilter || undefined,
        search: search || undefined,
      });
      setPoints(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchGrammarCategories().then((res) => setCategories(res.categories));
    fetchGrammarComparisons().then(setComparisons);
  }, []);

  useEffect(() => {
    void loadPoints();
  }, [jlptFilter, catFilter]);

  useEffect(() => {
    const slug = searchParams.get("slug");
    if (slug) {
      setStudyMsg(null);
      setQuizAnswers({});
      fetchGrammarPointDetail(slug).then(setDetail).catch(() => {});
    } else {
      setDetail(null);
    }
  }, [searchParams]);

  function openPoint(slug: string) {
    setSearchParams({ slug });
  }

  function closePoint() {
    setSearchParams({});
  }

  async function handleMarkStudied() {
    if (!detail) return;
    const res = await markGrammarStudied(detail.slug);
    setStudyMsg(
      `Studied! Mastery Level ${res.mastery_level}/3 · +${res.xp_gained} XP (Level ${res.level})`
    );
    setDetail({
      ...detail,
      mastery_level: res.mastery_level,
      times_studied: res.times_studied,
    });
    void loadPoints();
  }

  return (
    <AppShell>
      <PageHeader
        tone="pale"
        eyebrow="Japanese Grammar Reference · Beginner (N5) to Advanced (N1)"
        title="Grammar Guide"
        subtitle="Understand how Japanese sentences are built — from small marker words (particles like は and を) to everyday verb forms, with clear comparisons and natural examples."
        actions={
          <>
            <Link to="/path">
              <Button variant="outline" size="sm">
                Guided Path
              </Button>
            </Link>
            <Link to="/resources">
              <Button variant="ghost" size="sm">
                Resources Used
              </Button>
            </Link>
          </>
        }
      />

      <div className="mb-4 grid w-full grid-cols-2 gap-1.5 rounded-2xl border border-warmgray bg-linen p-1 shadow-subtle sm:mb-6 sm:inline-flex sm:w-auto sm:p-1.5">
        <button
          type="button"
          onClick={() => setTab("points")}
          className={`min-h-[40px] rounded-xl px-2.5 py-1.5 text-xs font-extrabold transition sm:px-4 sm:py-2 ${
            tab === "points"
              ? "bg-botanical text-botanical-fg shadow-sm"
              : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
          }`}
        >
          Patterns ({points.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("comparisons")}
          className={`min-h-[40px] rounded-xl px-2.5 py-1.5 text-xs font-extrabold transition sm:px-4 sm:py-2 ${
            tab === "comparisons"
              ? "bg-botanical text-botanical-fg shadow-sm"
              : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
          }`}
        >
          Comparisons ({comparisons.length})
        </button>
      </div>

      {tab === "points" ? (
        <>
          <Card tone="ivory" className="mb-4 flex flex-col gap-2.5 p-3 sm:mb-6 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 sm:p-4">
            <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 sm:flex-wrap sm:overflow-visible">
              <button
                type="button"
                onClick={() => setJlptFilter(undefined)}
                className={`min-h-[36px] shrink-0 rounded-xl px-3 py-1 text-xs font-bold transition ${
                  jlptFilter === undefined
                    ? "border border-greenjp-border bg-greenjp-soft text-greenjp-deep"
                    : "bg-grayblue text-ink hover:bg-bluejp-pale"
                }`}
              >
                All
              </button>
              {[5, 4, 3, 2, 1].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setJlptFilter(lvl)}
                  className={`min-h-[36px] shrink-0 rounded-xl px-3 py-1 text-xs font-bold transition ${
                    jlptFilter === lvl
                      ? "border border-greenjp-border bg-greenjp-soft text-greenjp-deep"
                      : "bg-grayblue text-ink hover:bg-bluejp-pale"
                  }`}
                >
                  N{lvl}
                </button>
              ))}
            </div>

            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="rounded-xl border border-bluejp-soft bg-cream px-3 py-1.5 text-xs font-medium text-ink focus:border-dusty focus:outline-none"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.category} value={c.category}>
                  {c.category} ({c.count})
                </option>
              ))}
            </select>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadPoints();
              }}
              className="flex flex-1 items-center gap-2"
            >
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search pattern, meaning, or usage..."
                className="w-full min-w-[180px] rounded-xl border border-bluejp-soft bg-cream px-3 py-1.5 text-xs text-ink focus:border-dusty focus:outline-none"
              />
              <Button type="submit" variant="secondary" size="sm">
                Search
              </Button>
            </form>
          </Card>

          {loading ? (
            <LoadingState message="Loading grammar patterns..." />
          ) : points.length === 0 ? (
            <EmptyState
              title="No matching grammar patterns"
              description="Try clearing your search or selecting another JLPT level."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {points.map((pt, idx) => (
                <button
                  key={pt.slug}
                  type="button"
                  onClick={() => openPoint(pt.slug)}
                  className="text-left"
                >
                  <Card
                    tone={pt.mastery_level > 0 ? "pale" : idx % 2 === 0 ? "ivory" : "grayblue"}
                    interactive
                    className="flex h-full flex-col justify-between p-3.5 sm:p-5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge tone={pt.mastery_level > 0 ? "dusty" : "pale"}>
                          {JLPT_LABELS[pt.jlpt_level] ?? `N${pt.jlpt_level}`}
                        </Badge>
                        <span className="text-[11px] font-medium text-ink-secondary">
                          {pt.category}
                        </span>
                      </div>
                      <h2 className="mt-2.5 font-jp text-lg font-bold text-slatejp">
                        {pt.pattern}
                      </h2>
                      <p className="mt-1 text-sm text-ink-secondary">{pt.meaning}</p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-warmgray pt-3 text-xs">
                      <span className="text-ink-secondary">{pt.example_count} examples</span>
                      <span
                        className={
                          pt.mastery_level > 0
                            ? "font-semibold text-slatejp"
                            : "text-ink-muted"
                        }
                      >
                        {pt.mastery_level > 0
                          ? `Studied (${pt.times_studied}×)`
                          : "Not studied yet"}
                      </span>
                    </div>
                  </Card>
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          {comparisons.map((comp, idx) => (
            <Card key={comp.slug} tone={idx % 2 === 0 ? "ivory" : "pale"} className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-jp text-lg font-bold text-slatejp">
                  {comp.title}
                </h2>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openPoint(comp.primary_slug)}
                  >
                    {comp.primary_pattern}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openPoint(comp.compared_slug)}
                  >
                    {comp.compared_pattern}
                  </Button>
                </div>
              </div>
              <p className="mt-2 text-sm text-ink">{comp.difference_summary}</p>
              {comp.usage_contrast.length > 0 && (
                <div className="mt-4 overflow-x-auto rounded-xl border border-bluejp-soft bg-cream/70 p-3">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-bluejp-soft text-ink-secondary">
                        <th className="py-2 pr-3">Situation</th>
                        <th className="py-2 pr-3">{comp.primary_pattern}</th>
                        <th className="py-2">{comp.compared_pattern}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-warmgray font-jp">
                      {comp.usage_contrast.map((row, rIdx) => (
                        <tr key={rIdx}>
                          <td className="py-2 pr-3 font-sans font-semibold text-slatejp">
                            {row.situation}
                          </td>
                          <td className="py-2 pr-3 text-ink">{row.pattern_a}</td>
                          <td className="py-2 text-ink">{row.pattern_b}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slatejp/50 p-4 backdrop-blur-xs">
          <div className="animate-soft-pop max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-bluejp-soft bg-ivory p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-warmgray pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="dusty">
                    {JLPT_LABELS[detail.jlpt_level] ?? `N${detail.jlpt_level}`}
                  </Badge>
                  <span className="text-xs font-medium text-ink-secondary">
                    {detail.category}
                  </span>
                </div>
                <h2 className="mt-2 font-jp text-2xl font-bold text-slatejp">
                  {detail.pattern}
                </h2>
                <p className="mt-1 text-sm font-medium text-ink-secondary">
                  {detail.meaning}
                </p>
              </div>
              <button
                type="button"
                onClick={closePoint}
                aria-label="Close grammar detail"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-bluejp-soft bg-cream text-ink-heading transition hover:bg-bluejp-pale"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            {detail.formation_rules.length > 0 && (
              <div className="mt-4 rounded-2xl border border-bluejp-soft bg-bluejp-pale/75 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slatejp">
                  Formation Rules
                </h3>
                <ul className="mt-1.5 space-y-1 font-jp text-sm font-medium text-ink">
                  {detail.formation_rules.map((r, i) => (
                    <li key={i}>• {r}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-4 space-y-3 text-sm text-ink">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                  Explanation
                </h3>
                <p className="mt-1 leading-relaxed">{detail.explanation}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {detail.when_to_use && (
                  <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist p-3.5">
                    <h4 className="text-xs font-bold text-slatejp">When to Use</h4>
                    <p className="mt-1 text-xs text-ink">{detail.when_to_use}</p>
                  </div>
                )}
                {detail.when_not_to_use && (
                  <div className="rounded-2xl border border-umber/35 bg-umber-soft p-3.5">
                    <h4 className="text-xs font-bold text-umber">When Not to Use</h4>
                    <p className="mt-1 text-xs text-ink">{detail.when_not_to_use}</p>
                  </div>
                )}
              </div>
              {detail.nuances_and_exceptions && (
                <div className="rounded-2xl border border-champagne/60 bg-champagne-soft p-3.5">
                  <h4 className="text-xs font-bold text-champagne-deep">
                    Nuances &amp; Exceptions
                  </h4>
                  <p className="mt-1 text-xs text-ink">
                    {detail.nuances_and_exceptions}
                  </p>
                </div>
              )}
            </div>

            {detail.common_mistakes.length > 0 && (
              <div className="mt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                  Common Learner Mistakes
                </h3>
                <div className="mt-2 space-y-2">
                  {detail.common_mistakes.map((m, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-warmgray bg-cream/75 p-3 text-xs"
                    >
                      <div className="flex items-center gap-1.5 font-jp font-semibold text-tulip-deep">
                        <CloseIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{m.wrong}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 font-jp font-bold text-sage-deep">
                        <CheckIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{m.right}</span>
                      </div>
                      <div className="mt-1 text-ink-secondary">{m.why}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                Natural Examples ({detail.examples.length})
              </h3>
              <div className="mt-2 space-y-2.5">
                {detail.examples.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-2xl border border-bluejp-soft/80 bg-bluejp-mist/70 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-jp text-base font-bold text-slatejp">
                        {ex.japanese}
                      </span>
                      <div className="flex items-center gap-2">
                        <AudioPlayButton
                          text={ex.japanese}
                          reading={ex.reading}
                          audioType="sentence"
                          label="Listen"
                          size="xs"
                        />
                        <Badge tone="neutral">{ex.speech_register}</Badge>
                      </div>
                    </div>
                    <div className="font-jp text-xs font-medium text-dusty-deep">
                      {ex.reading}
                    </div>
                    <div className="mt-1 text-sm font-medium text-ink">
                      {ex.english}
                    </div>
                    {ex.explanation && (
                      <div className="mt-1 text-xs text-ink-secondary">
                        {ex.explanation}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {detail.questions.length > 0 && (
              <div className="mt-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                  Quick Check
                </h3>
                {detail.questions.map((q, idx) => {
                  const chosen = quizAnswers[idx];
                  return (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-bluejp-soft bg-cream/70 p-4"
                    >
                      <p className="font-jp text-sm font-semibold text-slatejp">
                        {q.prompt}
                      </p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {q.choices.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              if (chosen) return;
                              setQuizAnswers((prev) => ({ ...prev, [idx]: opt }));
                              submitGrammarPracticeAnswer(detail.slug, {
                                question_id: q.id,
                                user_answer: opt,
                                is_correct: opt === q.correct_answer,
                              }).catch(() => {});
                            }}
                            className={`rounded-xl border px-3 py-2 text-left font-jp text-xs font-semibold transition ${
                              chosen
                                ? opt === q.correct_answer
                                  ? "border-sage-border bg-sage text-ink-heading font-bold"
                                  : chosen === opt
                                  ? "border-tulip-border bg-tulip text-tulip-deep font-bold"
                                  : "border-warmgray bg-ivory text-ink-muted"
                                : "border-bluejp-soft bg-ivory text-ink-heading hover:border-dusty hover:bg-bluejp-pale/60"
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      {chosen && (
                        <p className="mt-2 text-xs text-ink-secondary">
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {studyMsg && (
              <div className="mt-4 rounded-2xl border border-slatejp/40 bg-bluejp-pale p-3 text-xs font-semibold text-slatejp">
                {studyMsg}
              </div>
            )}

            <div className="mt-6 flex items-center justify-between gap-3">
              <Button variant="outline" onClick={closePoint}>
                Close
              </Button>
              <Button onClick={handleMarkStudied}>
                Mark as Studied (+10 XP)
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
