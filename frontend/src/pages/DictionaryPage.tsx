import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  saveDictionaryVocabToSrs,
  searchDictionary,
  type DictionarySearchResponse,
} from "../api/dictionary";
import { AppShell } from "../components/ui/AppShell";
import { Badge, Button, Card, EmptyState, LoadingState } from "../components/ui/Primitives";
import { CheckIcon, VolumeIcon } from "../components/ui/TulumiIcons";
import { playTulumiJapanese } from "../utils/tulumiAudio";

export function DictionaryPage() {
  const [query, setQuery] = useState("");
  const [jlptLevel, setJlptLevel] = useState<number | undefined>(undefined);
  const [results, setResults] = useState<DictionarySearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      searchDictionary(query, jlptLevel)
        .then(setResults)
        .catch((err) =>
          setError(err instanceof Error ? err.message : "Dictionary search failed")
        )
        .finally(() => setLoading(false));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [query, jlptLevel]);

  async function handleSaveVocab(vocabId: number) {
    setSavingId(vocabId);
    setNotice(null);
    try {
      const res = await saveDictionaryVocabToSrs(vocabId);
      setNotice(
        res.already_existed
          ? `「${res.word}」 is already in your SRS review deck.`
          : `Added 「${res.word}」 (${res.reading}) to your SRS review deck!`
      );
      setResults((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          vocab: prev.vocab.map((v) =>
            v.id === vocabId ? { ...v, in_srs: true } : v
          ),
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save to SRS");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <header className="rounded-2xl border border-bluejp-soft bg-ivory p-4 shadow-layered sm:rounded-3xl sm:p-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-dusty-border bg-bluejp-pale px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-ink-heading sm:px-3 sm:text-[11px]">
            <span>Japanese Dictionary</span>
            <span className="font-jp">統合辞書</span>
          </div>
          <h1 className="text-fluid-title mt-1.5 font-extrabold text-ink-heading">
            Search Vocabulary, Kanji &amp; Grammar
          </h1>
          <p className="mt-1 hidden text-xs text-ink-secondary sm:block sm:text-sm">
            Search by Japanese (食べる), Kana (たべる), Romaji (taberu), Kanji (食), or English (eat) — and save words directly to SRS.
          </p>

          <div className="mt-3 flex flex-col gap-2.5 sm:mt-4 sm:flex-row sm:items-center sm:gap-3">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Try: mizu, 食べる, water, たい…"
              aria-label="Search Japanese dictionary"
              className="min-h-[46px] flex-1 rounded-2xl border border-bluejp-soft bg-cream px-3.5 py-2 text-base font-bold text-ink-heading placeholder:font-medium placeholder:text-ink-muted"
            />
            <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 sm:flex-wrap sm:overflow-visible">
              {([undefined, 5, 4, 3, 2, 1] as const).map((lvl) => (
                <button
                  key={String(lvl)}
                  type="button"
                  onClick={() => setJlptLevel(lvl)}
                  className={`min-h-[40px] shrink-0 rounded-xl border px-3 text-xs font-extrabold transition ${
                    jlptLevel === lvl
                      ? "border-greenjp-border bg-greenjp-soft text-greenjp-deep"
                      : "border-warmgray bg-cream text-ink-secondary hover:text-ink-heading"
                  }`}
                >
                  {lvl ? `N${lvl}` : "All"}
                </button>
              ))}
            </div>
          </div>

          {results?.hiragana_query && (
            <div className="mt-2 text-xs font-bold text-ink-secondary">
              Also matching kana:{" "}
              <span className="font-jp text-ink-heading">{results.hiragana_query}</span>
            </div>
          )}
        </header>

        {notice && (
          <div className="rounded-2xl border border-sage-border bg-sage/50 px-4 py-3 text-xs font-extrabold text-sage-deep">
            {notice}
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-tulip-border bg-tulip/50 px-4 py-3 text-xs font-bold text-ink-heading">
            {error}
          </div>
        )}

        {loading ? (
          <LoadingState message="Searching Tulumi's Japanese dictionary…" />
        ) : results &&
          results.vocab.length === 0 &&
          results.kanji.length === 0 &&
          results.grammar.length === 0 ? (
          <EmptyState
            title="No matching entries found"
            description="Try a shorter root word, romaji spelling (e.g. taberu), or English meaning."
          />
        ) : (
          results && (
            <div className="space-y-6">
              {/* Vocabulary Matches */}
              {results.vocab.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold uppercase tracking-wider text-ink-label">
                      Vocabulary ({results.vocab.length})
                    </h2>
                    <Link
                      to="/vocab"
                      className="text-xs font-extrabold text-slatejp hover:underline"
                    >
                      Open Vocab Decks →
                    </Link>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {results.vocab.map((v) => (
                      <Card key={v.id} tone="ivory" className="flex flex-col justify-between p-4">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span className="font-jp text-2xl font-extrabold text-ink-heading">
                                  {v.word}
                                </span>
                                <span className="font-jp text-sm font-bold text-ink-secondary">
                                  {v.reading}
                                </span>
                              </div>
                              <p className="mt-1 text-sm font-bold text-ink-heading">{v.meaning}</p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Badge tone="pale">N{v.jlpt_level}</Badge>
                              <button
                                type="button"
                                aria-label={`Play ${v.word}`}
                                onClick={() =>
                                  void playTulumiJapanese({
                                    text: v.word,
                                    reading: v.reading,
                                    audioType: "word",
                                  })
                                }
                                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-bluejp-soft bg-cream text-ink-heading hover:bg-bluejp-pale"
                              >
                                <VolumeIcon size={16} />
                              </button>
                            </div>
                          </div>

                          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-bold text-ink-muted">
                            <span className="capitalize">{v.part_of_speech}</span>
                            <span>·</span>
                            <span className="capitalize">{v.category}</span>
                          </div>

                          {v.examples.length > 0 && (
                            <div className="mt-3 space-y-1.5 rounded-xl border border-warmgray bg-cream p-2.5 text-xs">
                              {v.examples.map((ex, i) => (
                                <div key={i}>
                                  <div className="font-jp font-bold text-ink-heading">
                                    {ex.japanese}
                                  </div>
                                  <div className="text-[11px] text-ink-secondary">{ex.english}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="mt-3 flex justify-end border-t border-warmgray/70 pt-3">
                          <Button
                            size="sm"
                            variant={v.in_srs ? "subtle" : "secondary"}
                            disabled={v.in_srs || savingId === v.id}
                            onClick={() => void handleSaveVocab(v.id)}
                          >
                            {v.in_srs ? (
                              <>
                                <CheckIcon size={13} />
                                <span>In SRS Deck</span>
                              </>
                            ) : savingId === v.id ? (
                              "Saving…"
                            ) : (
                              "+ Save to SRS"
                            )}
                          </Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                </section>
              )}

              {/* Kanji Matches */}
              {results.kanji.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold uppercase tracking-wider text-ink-label">
                      Kanji ({results.kanji.length})
                    </h2>
                    <Link
                      to="/kanji"
                      className="text-xs font-extrabold text-slatejp hover:underline"
                    >
                      Open Kanji Studio →
                    </Link>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {results.kanji.map((k) => (
                      <Card key={k.id} tone="ivory" className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-jp text-4xl font-extrabold text-ink-heading">
                            {k.character}
                          </span>
                          <div className="flex flex-col items-end gap-1">
                            <Badge tone="pale">N{k.jlpt_level}</Badge>
                            <span className="text-[10px] font-bold text-ink-muted">
                              {k.stroke_count} strokes
                            </span>
                          </div>
                        </div>
                        <div className="mt-2 text-sm font-extrabold text-ink-heading">
                          {k.meaning}
                        </div>
                        <div className="mt-1 space-y-0.5 font-jp text-xs text-ink-secondary">
                          {k.on_readings && <div>On: {k.on_readings}</div>}
                          {k.kun_readings && <div>Kun: {k.kun_readings}</div>}
                        </div>
                        {k.mnemonic && (
                          <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
                            {k.mnemonic}
                          </p>
                        )}
                      </Card>
                    ))}
                  </div>
                </section>
              )}

              {/* Grammar Matches */}
              {results.grammar.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold uppercase tracking-wider text-ink-label">
                      Grammar Patterns ({results.grammar.length})
                    </h2>
                    <Link
                      to="/grammar"
                      className="text-xs font-extrabold text-slatejp hover:underline"
                    >
                      Open Grammar KB →
                    </Link>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {results.grammar.map((g) => (
                      <Link key={g.slug} to={`/grammar?slug=${encodeURIComponent(g.slug)}`}>
                        <Card tone="ivory" interactive className="h-full p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-jp text-base font-extrabold text-ink-heading">
                              {g.pattern}
                            </span>
                            <Badge tone="champagne">N{g.jlpt_level}</Badge>
                          </div>
                          <div className="mt-1 text-xs font-bold text-ink-heading">{g.meaning}</div>
                          <p className="mt-1 line-clamp-2 text-[11px] text-ink-secondary">
                            {g.explanation}
                          </p>
                        </Card>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )
        )}
      </div>
    </AppShell>
  );
}
