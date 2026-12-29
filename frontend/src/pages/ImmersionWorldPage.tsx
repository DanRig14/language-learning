import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getImmersionOverview,
  getTravelJournal,
  saveImmersionVocab,
  startImmersionScenario,
  type ImmersionMode,
  type ImmersionOverviewResponse,
  type TravelJournalResponse,
} from "../api/immersion";
import { AppShell } from "../components/ui/AppShell";
import { playTulumiJapanese } from "../utils/tulumiAudio";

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
  const [activeTab, setActiveTab] = useState<"missions" | "journal" | "characters">("missions");
  const [overview, setOverview] = useState<ImmersionOverviewResponse | null>(null);
  const [journal, setJournal] = useState<TravelJournalResponse | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedLevel, setSelectedLevel] = useState<number | "all">("all");
  const [selectedMode, setSelectedMode] = useState<ImmersionMode>("guided");
  const [loading, setLoading] = useState(true);
  const [launchingSlug, setLaunchingSlug] = useState<string | null>(null);
  const [savingWord, setSavingWord] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [res, jr] = await Promise.all([
          getImmersionOverview(),
          getTravelJournal(),
        ]);
        if (!cancelled) {
          setOverview(res);
          setJournal(jr);
        }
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

  async function handleSaveVocab(word: string, reading: string, meaning: string) {
    setSavingWord(word);
    try {
      await saveImmersionVocab({ word, reading, meaning });
      setJournal((prev) =>
        prev
          ? {
              ...prev,
              vocab_discovered: prev.vocab_discovered.map((v) =>
                v.word === word ? { ...v, saved_to_srs: true } : v
              ),
            }
          : prev
      );
    } finally {
      setSavingWord(null);
    }
  }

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
            <div className="mt-4 grid grid-cols-3 gap-2 sm:mt-5 sm:gap-3 lg:grid-cols-6">
              <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist/70 p-2.5 sm:p-3.5">
                <div className="text-[10px] font-bold uppercase text-ink-muted sm:text-[11px]">Spots</div>
                <div className="mt-0.5 text-base font-extrabold text-ink-heading sm:mt-1 sm:text-lg">
                  {overview.stats.scenarios_completed}/{overview.stats.total_scenarios}
                </div>
                <div className="hidden text-[11px] text-ink-secondary sm:block">Completed</div>
              </div>
              <div className="rounded-2xl border border-sage-border bg-sage/45 p-2.5 sm:p-3.5">
                <div className="text-[10px] font-bold uppercase text-sage-deep sm:text-[11px]">Mastered</div>
                <div className="mt-0.5 text-base font-extrabold text-ink-heading sm:mt-1 sm:text-lg">
                  {overview.stats.scenarios_mastered}
                </div>
                <div className="hidden text-[11px] text-ink-secondary sm:block">≥ 85% score</div>
              </div>
              <div className="rounded-2xl border border-warmgray bg-cream p-2.5 sm:p-3.5">
                <div className="text-[10px] font-bold uppercase text-ink-muted sm:text-[11px]">Goals</div>
                <div className="mt-0.5 text-base font-extrabold text-ink-heading sm:mt-1 sm:text-lg">
                  {overview.stats.total_objectives_completed}
                </div>
                <div className="hidden text-[11px] text-ink-secondary sm:block">Real goals cleared</div>
              </div>
              <div className="rounded-2xl border border-warmgray bg-cream p-2.5 sm:p-3.5">
                <div className="text-[10px] font-bold uppercase text-ink-muted sm:text-[11px]">Accuracy</div>
                <div className="mt-0.5 text-base font-extrabold text-ink-heading sm:mt-1 sm:text-lg">
                  {overview.stats.average_accuracy_pct}%
                </div>
                <div className="hidden text-[11px] text-ink-secondary sm:block">
                  {overview.stats.total_attempts} visits
                </div>
              </div>
              <div className="rounded-2xl border border-champagne-border bg-champagne-soft p-2.5 sm:p-3.5">
                <div className="text-[10px] font-bold uppercase text-ink-heading sm:text-[11px]">
                  Words
                </div>
                <div className="mt-0.5 text-base font-extrabold text-ink-heading sm:mt-1 sm:text-lg">
                  {overview.stats.vocab_encountered_count}
                </div>
                <div className="hidden text-[11px] text-ink-secondary sm:block">In context</div>
              </div>
              <div className="rounded-2xl border border-warmgray bg-cream p-2.5 sm:p-3.5">
                <div className="text-[10px] font-bold uppercase text-ink-muted sm:text-[11px]">SRS</div>
                <div className="mt-0.5 text-base font-extrabold text-ink-heading sm:mt-1 sm:text-lg">
                  {overview.stats.vocab_saved_to_srs_count}
                </div>
                <div className="hidden text-[11px] text-ink-secondary sm:block">Active flashcards</div>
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

        {/* Section Tabs: Missions · Travel Journal · Characters */}
        <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-warmgray bg-linen p-1.5 shadow-subtle">
          <button
            type="button"
            onClick={() => setActiveTab("missions")}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === "missions"
                ? "bg-dusty text-ink-heading shadow-sm ring-1 ring-slatejp/30"
                : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
            }`}
          >
            Explore Missions ({overview?.scenarios.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("journal")}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === "journal"
                ? "bg-champagne-soft text-ink-heading shadow-sm ring-1 ring-champagne-border"
                : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
            }`}
          >
            Travel Journal ({journal?.souvenirs_unlocked_count ?? 0}/{journal?.total_locations ?? 14})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("characters")}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === "characters"
                ? "bg-sage text-sage-deep shadow-sm ring-1 ring-sage-border"
                : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
            }`}
          >
            Japan Cast ({journal?.characters.length ?? 0})
          </button>
        </div>

        {/* ===================== TAB 2: TRAVEL JOURNAL & SOUVENIRS ===================== */}
        {activeTab === "journal" && journal && (
          <div className="space-y-6">
            <section className="rounded-3xl border border-champagne-border bg-ivory p-5 shadow-layered">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-ink-heading">
                    Collectible Destination Souvenirs &amp; Stamps
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Earn a unique stamp for every real-world Japan mission you complete. Tap any stamp to visit or replay.
                  </p>
                </div>
                <span className="rounded-full border border-champagne-border bg-champagne-soft px-3 py-1 text-xs font-extrabold text-ink-heading">
                  {journal.souvenirs_unlocked_count} / {journal.total_locations} collected
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {journal.souvenirs.map((s) => (
                  <button
                    key={s.scenario_slug}
                    type="button"
                    disabled={launchingSlug !== null}
                    onClick={() => void handleEnterScenario(s.scenario_slug)}
                    className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                      s.mastered
                        ? "border-sage-border bg-sage/45 hover:bg-sage/65"
                        : s.unlocked
                        ? "border-champagne-border bg-champagne-soft/65 hover:bg-champagne-soft"
                        : "border-warmgray bg-cream opacity-75 hover:opacity-100"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className={`text-2xl ${s.unlocked ? "" : "grayscale"}`}>
                        {s.stamp_icon}
                      </span>
                      <span className="rounded-md border border-warmgray bg-ivory px-1.5 py-0.5 text-[10px] font-extrabold text-ink-label">
                        {s.mission_type}
                      </span>
                    </div>
                    <div className="mt-2 text-xs font-extrabold text-ink-heading">
                      {s.title}
                    </div>
                    <div className="font-jp text-[10px] font-bold text-ink-secondary">
                      {s.jp_title} · {s.location_tag}
                    </div>
                    <div className="mt-2 text-[10px] font-bold text-ink-muted">
                      {s.mastered
                        ? `Mastered · Best ${s.best_score}%`
                        : s.unlocked
                        ? `Collected · Best ${s.best_score}%`
                        : "Not visited yet →"}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Learned Phrases from Completed Missions */}
            <section className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered">
              <h2 className="text-base font-extrabold text-ink-heading">
                Useful Phrases Learned
              </h2>
              <p className="text-xs text-ink-secondary">
                Practical expressions earned from missions you have completed. Tap Listen to review aloud.
              </p>
              {journal.phrases_learned.length === 0 ? (
                <p className="mt-3 rounded-2xl border border-warmgray bg-cream p-4 text-xs text-ink-secondary">
                  Complete your first mission to start filling your Travel Journal with real-world phrases!
                </p>
              ) : (
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {journal.phrases_learned.map((ph, i) => (
                    <div
                      key={`${ph.scenario_slug}-${i}`}
                      className="flex items-start justify-between gap-2 rounded-2xl border border-warmgray bg-cream p-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-jp text-sm font-extrabold text-ink-heading">
                          {ph.japanese}
                        </div>
                        <div className="mt-0.5 text-xs text-ink-secondary">{ph.meaning}</div>
                        <div className="mt-1 text-[10px] font-bold text-ink-muted">
                          {ph.location_tag} · {ph.stage_title}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void playTulumiJapanese({ text: ph.japanese, reading: ph.japanese })}
                        className="shrink-0 rounded-xl border border-bluejp-soft bg-ivory px-2.5 py-1.5 text-xs font-extrabold text-ink-heading hover:bg-bluejp-pale"
                        aria-label={`Play phrase ${ph.japanese}`}
                      >
                        🔊
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Discovered Vocabulary */}
            <section className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered">
              <h2 className="text-base font-extrabold text-ink-heading">
                Vocabulary Discovered ({journal.vocab_discovered.length})
              </h2>
              {journal.vocab_discovered.length === 0 ? (
                <p className="mt-3 rounded-2xl border border-warmgray bg-cream p-4 text-xs text-ink-secondary">
                  Inspect words inside any mission to save them here and into your SRS deck.
                </p>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {journal.vocab_discovered.map((v) => (
                    <div
                      key={v.word}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-warmgray bg-cream px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="font-jp text-sm font-extrabold text-ink-heading">
                          {v.word}{" "}
                          {v.reading && v.reading !== v.word && (
                            <span className="text-xs font-bold text-ink-muted">
                              ({v.reading})
                            </span>
                          )}
                        </div>
                        <div className="truncate text-xs text-ink-secondary">{v.meaning}</div>
                      </div>
                      {v.saved_to_srs ? (
                        <span className="shrink-0 rounded-lg border border-sage-border bg-sage px-2 py-0.5 text-[10px] font-extrabold text-sage-deep">
                          In SRS
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={savingWord === v.word}
                          onClick={() => void handleSaveVocab(v.word, v.reading, v.meaning)}
                          className="shrink-0 rounded-lg border border-slatejp bg-bluejp-pale px-2.5 py-1 text-[10px] font-extrabold text-ink-heading hover:bg-dusty"
                        >
                          {savingWord === v.word ? "Saving…" : "+ Save"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ===================== TAB 3: RECURRING JAPAN CAST ===================== */}
        {activeTab === "characters" && journal && (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {journal.characters.map((ch) => (
              <div
                key={`${ch.scenario_slug}-${ch.character_name}`}
                className="flex flex-col justify-between rounded-3xl border border-warmgray bg-ivory p-5 shadow-layered"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-bluejp-soft bg-bluejp-pale font-jp text-lg font-extrabold text-ink-heading">
                        {ch.character_jp_name.slice(0, 1)}
                      </span>
                      <div>
                        <div className="text-sm font-extrabold text-ink-heading">
                          {ch.character_name}
                        </div>
                        <div className="font-jp text-[11px] font-bold text-ink-secondary">
                          {ch.character_jp_name} · {ch.character_role}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                        ch.relationship === "trusted"
                          ? "border-sage-border bg-sage text-sage-deep"
                          : ch.relationship === "met"
                          ? "border-champagne-border bg-champagne-soft text-ink-heading"
                          : "border-warmgray bg-cream text-ink-muted"
                      }`}
                    >
                      {ch.relationship === "trusted"
                        ? "Trusted"
                        : ch.relationship === "met"
                        ? "Met"
                        : "New"}
                    </span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
                    {ch.character_personality}
                  </p>
                  <p className="mt-2 text-[11px] font-bold text-ink-muted">
                    Found at: {ch.location_tag}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={launchingSlug !== null}
                  onClick={() => void handleEnterScenario(ch.scenario_slug)}
                  className="mt-4 w-full rounded-xl border border-slatejp bg-bluejp-pale px-4 py-2 text-xs font-extrabold text-ink-heading hover:bg-dusty"
                >
                  {launchingSlug === ch.scenario_slug
                    ? "Opening…"
                    : ch.relationship === "new"
                    ? `Meet ${ch.character_name} →`
                    : `Talk Again →`}
                </button>
              </div>
            ))}
          </section>
        )}

        {/* Mode Selector & Category/JLPT Filters (Explore Missions tab) */}
        {activeTab === "missions" && (
        <>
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
        </>
        )}
      </div>
    </AppShell>
  );
}
