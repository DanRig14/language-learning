import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getImmersionOverview,
  startImmersionScenario,
  type ImmersionMode,
  type ImmersionOverviewResponse,
} from "../api/immersion";
import { AppShell } from "../components/ui/AppShell";

const REGISTER_LABELS: Record<string, string> = {
  polite_desu_masu: "Polite (です・ます)",
  keigo_polite: "Service Keigo",
  business_keigo: "Business Keigo",
  casual: "Casual (タメ口)",
};

const MODE_INFO: Array<{ id: ImmersionMode; title: string; desc: string }> = [
  {
    id: "guided",
    title: "Guided Mode",
    desc: "Translations, furigana, hints, and suggested replies",
  },
  {
    id: "immersion",
    title: "Immersion Mode",
    desc: "Japanese-first with optional translations and free input",
  },
  {
    id: "challenge",
    title: "Challenge Mode",
    desc: "Japanese-only, natural speed, and unexpected twists",
  },
];

export function ImmersionWorldPage() {
  const navigate = useNavigate();
  const [overview, setOverview] = useState<ImmersionOverviewResponse | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedLevel, setSelectedLevel] = useState<number | "all">("all");
  const [selectedMode, setSelectedMode] = useState<ImmersionMode>("guided");
  const [loading, setLoading] = useState(true);
  const [launchingSlug, setLaunchingSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await getImmersionOverview();
        if (!cancelled) setOverview(res);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load Immersion World");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredScenarios = useMemo(() => {
    if (!overview) return [];
    return overview.scenarios.filter((sc) => {
      if (selectedCategory !== "all" && sc.category !== selectedCategory) return false;
      if (selectedLevel !== "all" && sc.jlpt_level !== selectedLevel) return false;
      return true;
    });
  }, [overview, selectedCategory, selectedLevel]);

  async function handleEnterScenario(slug: string) {
    setLaunchingSlug(slug);
    setError(null);
    try {
      const attempt = await startImmersionScenario(slug, selectedMode);
      navigate(`/immersion/attempt/${attempt.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not enter scenario");
    } finally {
      setLaunchingSlug(null);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Atmospheric World Hero */}
        <section className="rounded-3xl border border-bluejp-soft bg-ivory p-6 shadow-layered">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-dusty-border bg-bluejp-pale px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-ink-heading">
                <span>Japanese Immersion World</span>
                <span className="font-jp">実生活イマージョン</span>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-ink-heading sm:text-3xl">
                Step Into Real-World Japan &amp; Communicate Naturally
              </h1>
              <p className="max-w-2xl text-sm text-ink-secondary">
                Order ramen in Shinjuku, navigate Tokyo Station, chat casually with friends in
                Kichijoji, or handle a clinic visit and job interview—by typing, speaking, or
                choosing authentic Japanese responses.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={launchingSlug !== null}
                onClick={() => void handleEnterScenario("japanese-restaurant")}
                className="rounded-2xl border border-slatejp bg-bluejp-pale px-5 py-3 text-xs font-extrabold text-ink-heading shadow-subtle transition hover:bg-dusty"
              >
                Featured: Enter Japanese Ramen Shop →
              </button>
            </div>
          </div>

          {/* Progression KPIs */}
          {overview && (
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist/70 p-3.5">
                <div className="text-[11px] font-bold uppercase text-ink-muted">Environments</div>
                <div className="mt-1 text-lg font-extrabold text-ink-heading">
                  {overview.stats.scenarios_completed} / {overview.stats.total_scenarios}
                </div>
                <div className="text-[11px] text-ink-secondary">Completed</div>
              </div>
              <div className="rounded-2xl border border-sage-border bg-sage/45 p-3.5">
                <div className="text-[11px] font-bold uppercase text-sage-deep">Mastered</div>
                <div className="mt-1 text-lg font-extrabold text-ink-heading">
                  {overview.stats.scenarios_mastered}
                </div>
                <div className="text-[11px] text-ink-secondary">≥ 85% score</div>
              </div>
              <div className="rounded-2xl border border-warmgray bg-cream p-3.5">
                <div className="text-[11px] font-bold uppercase text-ink-muted">Objectives</div>
                <div className="mt-1 text-lg font-extrabold text-ink-heading">
                  {overview.stats.total_objectives_completed}
                </div>
                <div className="text-[11px] text-ink-secondary">Real goals cleared</div>
              </div>
              <div className="rounded-2xl border border-warmgray bg-cream p-3.5">
                <div className="text-[11px] font-bold uppercase text-ink-muted">Avg Accuracy</div>
                <div className="mt-1 text-lg font-extrabold text-ink-heading">
                  {overview.stats.average_accuracy_pct}%
                </div>
                <div className="text-[11px] text-ink-secondary">
                  {overview.stats.total_attempts} visits
                </div>
              </div>
              <div className="rounded-2xl border border-champagne-border bg-champagne-soft p-3.5">
                <div className="text-[11px] font-bold uppercase text-ink-heading">
                  Words Discovered
                </div>
                <div className="mt-1 text-lg font-extrabold text-ink-heading">
                  {overview.stats.vocab_encountered_count}
                </div>
                <div className="text-[11px] text-ink-secondary">In context</div>
              </div>
              <div className="rounded-2xl border border-warmgray bg-cream p-3.5">
                <div className="text-[11px] font-bold uppercase text-ink-muted">Saved to SRS</div>
                <div className="mt-1 text-lg font-extrabold text-ink-heading">
                  {overview.stats.vocab_saved_to_srs_count}
                </div>
                <div className="text-[11px] text-ink-secondary">Active flashcards</div>
              </div>
            </div>
          )}
        </section>

        {error && (
          <div className="rounded-2xl border border-tulip-border bg-tulip/50 px-4 py-3 text-sm font-bold text-ink-heading">
            {error}
          </div>
        )}

        {/* Daily Recommended Conversation */}
        {overview && overview.scenarios.length > 0 && (() => {
          const uncompleted = overview.scenarios.filter((s) => !s.is_completed);
          const pool = uncompleted.length > 0 ? uncompleted : overview.scenarios;
          const pick = pool[Math.floor(Date.now() / 86_400_000) % pool.length];
          return (
            <section className="rounded-3xl border border-sage-border bg-sage/35 p-5 shadow-layered">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <span className="inline-block rounded-full border border-sage-border bg-ivory px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sage-deep">
                    Daily Recommended Conversation · ~{pick.estimated_minutes} min
                  </span>
                  <h2 className="text-lg font-extrabold text-ink-heading">
                    {pick.title}{" "}
                    <span className="font-jp text-sm font-bold text-ink-secondary">
                      ({pick.jp_title})
                    </span>
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    {pick.location_tag} · {pick.difficulty_label} · Speak with {pick.character_name}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={launchingSlug !== null}
                  onClick={() => void handleEnterScenario(pick.slug)}
                  className="shrink-0 rounded-2xl border border-slatejp bg-dusty px-5 py-2.5 text-xs font-extrabold text-ink-heading shadow-subtle transition hover:bg-bluejp-pale"
                >
                  {launchingSlug === pick.slug ? "Opening…" : "Start Today's Talk →"}
                </button>
              </div>
            </section>
          );
        })()}

        {/* Mode Selector & Category/JLPT Filters */}
        <section className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            {MODE_INFO.map((m) => {
              const active = selectedMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMode(m.id)}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    active
                      ? "border-slatejp bg-bluejp-pale/80 shadow-subtle"
                      : "border-warmgray bg-cream hover:border-dusty-border"
                  }`}
                >
                  <div className="text-xs font-extrabold text-ink-heading">{m.title}</div>
                  <div className="mt-0.5 text-[11px] text-ink-secondary">{m.desc}</div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-warmgray pt-4">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold ${
                  selectedCategory === "all"
                    ? "border-slatejp bg-bluejp-pale text-ink-heading"
                    : "border-warmgray bg-cream text-ink-secondary"
                }`}
              >
                All Environments ({overview?.scenarios.length ?? 0})
              </button>
              {overview?.categories.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold ${
                    selectedCategory === cat.key
                      ? "border-slatejp bg-bluejp-pale text-ink-heading"
                      : "border-warmgray bg-cream text-ink-secondary hover:text-ink-heading"
                  }`}
                >
                  {cat.title} ({cat.completed_count}/{cat.scenario_count})
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-ink-muted">JLPT:</span>
              {(["all", 5, 4, 3, 2, 1] as const).map((lvl) => (
                <button
                  key={String(lvl)}
                  type="button"
                  onClick={() => setSelectedLevel(lvl)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold ${
                    selectedLevel === lvl
                      ? "border-slatejp bg-bluejp-pale text-ink-heading"
                      : "border-warmgray bg-cream text-ink-secondary"
                  }`}
                >
                  {lvl === "all" ? "All" : `N${lvl}`}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Environment Cards Grid */}
        {loading ? (
          <div className="rounded-3xl border border-warmgray bg-ivory p-10 text-center text-sm font-bold text-ink-secondary">
            Opening Japanese Immersion World…
          </div>
        ) : (
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredScenarios.map((sc) => (
              <article
                key={sc.slug}
                className="flex flex-col justify-between rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered transition hover:border-dusty-border"
              >
                <div>
                  {/* Location & Status Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-lg border border-bluejp-soft bg-bluejp-mist px-2.5 py-0.5 text-[11px] font-extrabold text-ink-heading">
                      {sc.location_tag}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-lg border border-warmgray bg-cream px-2 py-0.5 text-[11px] font-extrabold text-ink-heading">
                        {sc.jlpt_code}
                      </span>
                      {sc.is_mastered ? (
                        <span className="rounded-lg border border-sage-border bg-sage px-2 py-0.5 text-[10px] font-extrabold text-sage-deep">
                          Mastered
                        </span>
                      ) : sc.is_completed ? (
                        <span className="rounded-lg border border-champagne-border bg-champagne-soft px-2 py-0.5 text-[10px] font-extrabold text-ink-heading">
                          Completed
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <h2 className="mt-3 text-base font-extrabold text-ink-heading">{sc.title}</h2>
                  <div className="font-jp text-xs font-bold text-ink-secondary">{sc.jp_title}</div>
                  <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                    {sc.setting_description}
                  </p>

                  {/* Character & Register */}
                  <div className="mt-3 rounded-2xl border border-warmgray bg-cream p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-ink-heading">
                        {sc.character_name} ·{" "}
                        <span className="font-jp font-bold text-ink-secondary">
                          {sc.character_jp_name}
                        </span>
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-ink-muted">
                      <span>{REGISTER_LABELS[sc.politeness_register] ?? sc.politeness_register}</span>
                      <span>· {sc.stages_count} stages</span>
                      <span>· ~{sc.estimated_minutes} min</span>
                    </div>
                  </div>

                  {/* Required Vocab Preview */}
                  <div className="mt-3 flex flex-wrap gap-1">
                    {sc.required_vocab.slice(0, 5).map((v) => (
                      <span
                        key={v}
                        className="rounded-md border border-warmgray bg-cream px-2 py-0.5 font-jp text-[11px] font-bold text-ink-secondary"
                      >
                        {v}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-warmgray pt-3">
                  <div className="text-[11px] font-bold text-ink-muted">
                    {sc.attempts_count > 0
                      ? `Best: ${sc.best_score}% (${sc.attempts_count} tries)`
                      : `${sc.objectives_count} objectives`}
                  </div>
                  <button
                    type="button"
                    disabled={launchingSlug === sc.slug}
                    onClick={() => void handleEnterScenario(sc.slug)}
                    className="rounded-xl border border-slatejp bg-bluejp-pale px-4 py-2 text-xs font-extrabold text-ink-heading hover:bg-dusty"
                  >
                    {launchingSlug === sc.slug
                      ? "Entering…"
                      : sc.is_completed
                      ? "Replay Scene →"
                      : "Enter Scene →"}
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </AppShell>
  );
}
