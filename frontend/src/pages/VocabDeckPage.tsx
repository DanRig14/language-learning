import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  fetchEngagementSummary,
  updateEngagementSettings,
} from "../api/engagement";
import { fetchVocabItems, type VocabItemWithProgress } from "../api/vocabKanji";
import { VocabDisplayToggle } from "../components/VocabDisplayToggle";
import { playTulumiJapanese } from "../utils/tulumiAudio";
import { AppShell } from "../components/ui/AppShell";
import {
  Badge,
  Button,
  Card,
  LoadingState,
  PageHeader,
} from "../components/ui/Primitives";
import {
  formatVocabDisplay,
  type VocabDisplayMode,
} from "../utils/vocabDisplay";

const PAGE_SIZE = 100;

export function VocabDeckPage() {
  const { category = "all" } = useParams<{ category: string }>();
  const navigate = useNavigate();

  const [items, setItems] = useState<VocabItemWithProgress[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "new" | "learning" | "due" | "mastered">("all");
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [displayMode, setDisplayMode] = useState<VocabDisplayMode>("kana_first");

  useEffect(() => {
    fetchEngagementSummary()
      .then((s) => setDisplayMode(s.vocab_display_mode))
      .catch(() => {});
  }, []);

  async function handleModeChange(next: VocabDisplayMode) {
    setDisplayMode(next);
    await updateEngagementSettings({ vocab_display_mode: next }).catch(() => {});
  }

  useEffect(() => {
    setIsLoading(true);
    setSelectedIds([]);
    fetchVocabItems(category, 0, PAGE_SIZE, search)
      .then((res) => {
        setItems(res);
        setHasMore(res.length === PAGE_SIZE);
      })
      .finally(() => setIsLoading(false));
  }, [category, search]);

  function loadMore() {
    fetchVocabItems(category, items.length, PAGE_SIZE, search).then((res) => {
      setItems((prev) => [...prev, ...res]);
      setHasMore(res.length === PAGE_SIZE);
    });
  }

  function toggleSelect(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  const filteredItems = items.filter((item) => {
    if (statusFilter === "new") return item.repetitions === 0;
    if (statusFilter === "learning") return item.repetitions > 0 && item.repetitions < 4;
    if (statusFilter === "due") return item.is_due;
    if (statusFilter === "mastered") return item.repetitions >= 4;
    return true;
  });

  const counts = {
    all: items.length,
    new: items.filter((i) => i.repetitions === 0).length,
    learning: items.filter((i) => i.repetitions > 0 && i.repetitions < 4).length,
    due: items.filter((i) => i.is_due).length,
    mastered: items.filter((i) => i.repetitions >= 4).length,
  };

  return (
    <AppShell>
      <PageHeader
        tone="pale"
        eyebrow="Vocabulary Deck"
        title={category.replace("_", " & ").toUpperCase()}
        subtitle="Select cards to drill with SRS, or switch display mode between Kana-First, Kanji + Furigana, and Standard Japanese."
        actions={
          <>
            <Link to="/vocab">
              <Button variant="ghost" size="sm">
                ← Vocab Hub
              </Button>
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                navigate("/vocab/test", { state: { category, limit: 25 } })
              }
            >
              Test 25
            </Button>
            <Button
              size="sm"
              onClick={() =>
                navigate("/vocab/learn", {
                  state:
                    selectedIds.length > 0
                      ? { vocabIds: selectedIds }
                      : { category, limit: 10 },
                })
              }
            >
              {selectedIds.length > 0
                ? `Learn Selected (${selectedIds.length})`
                : "Learn Next 10"}
            </Button>
          </>
        }
      />

      <Card tone="ivory" className="mb-4 space-y-2.5 p-3 sm:mb-6 sm:space-y-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search word, reading, or meaning..."
            className="w-full max-w-sm rounded-xl border border-bluejp-soft bg-cream px-3.5 py-2 text-sm text-ink focus:border-dusty focus:outline-none"
          />
          <VocabDisplayToggle mode={displayMode} onChange={handleModeChange} />
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-warmgray pt-3" role="tablist" aria-label="Filter vocabulary status">
          {(
            [
              { id: "all", label: "All", tone: "blue" },
              { id: "new", label: "New", tone: "neutral" },
              { id: "learning", label: "Learning", tone: "yellow" },
              { id: "due", label: "Due", tone: "coral" },
              { id: "mastered", label: "Mastered", tone: "green" },
            ] as const
          ).map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(f.id)}
                className={`rounded-full border px-3 py-1 text-xs font-extrabold transition ${
                  active
                    ? "border-greenjp-border bg-greenjp-soft text-greenjp-deep shadow-xs"
                    : "border-warmgray bg-cream text-ink-secondary hover:border-bluejp-border hover:text-ink-heading"
                }`}
              >
                {f.label} ({counts[f.id]})
              </button>
            );
          })}
        </div>
      </Card>

      {isLoading ? (
        <LoadingState message="Loading vocabulary cards..." />
      ) : filteredItems.length === 0 ? (
        <Card tone="ivory" className="p-8 text-center">
          <p className="text-sm font-bold text-ink-heading">
            No vocabulary cards match this filter yet.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={() => setStatusFilter("all")}
          >
            Show All Cards
          </Button>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-5">
            {filteredItems.map((item) => {
              const isSelected = selectedIds.includes(item.id);
              const isLearned = item.repetitions > 0;
              const fmt = formatVocabDisplay(
                item.word,
                item.reading,
                item.jlpt_level,
                displayMode
              );
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleSelect(item.id)}
                  className={`flex min-h-[146px] flex-col items-center justify-between rounded-2xl border p-4 text-center shadow-layered transition duration-150 ${
                    isSelected
                      ? "border-slatejp bg-bluejp-pale ring-2 ring-dusty"
                      : isLearned
                      ? "border-bluejp-soft bg-gradient-to-br from-bluejp-mist to-ivory hover:-translate-y-0.5 hover:border-dusty"
                      : "border-warmgray bg-ivory hover:-translate-y-0.5 hover:border-dusty"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-[10px] font-bold text-ink-muted">
                      N{item.jlpt_level}
                    </span>
                    <Badge tone={isLearned ? "dusty" : "neutral"}>
                      {isLearned ? "Learned" : "New"}
                    </Badge>
                  </div>

                  <div className="my-2">
                    <div className="font-jp text-xl font-bold text-slatejp">
                      {fmt.primary}
                    </div>
                    {fmt.secondary && (
                      <div className="mt-0.5 font-jp text-xs text-ink-secondary">
                        {fmt.secondaryLabel ? `${fmt.secondaryLabel}: ` : ""}
                        {fmt.secondary}
                      </div>
                    )}
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-2">
                    <div className="line-clamp-2 text-xs font-medium text-ink">
                      {item.meaning}
                    </div>
                    <span
                      role="button"
                      tabIndex={0}
                      aria-label={`Play ${item.word} pronunciation`}
                      title="Listen to native pronunciation"
                      onClick={(e) => {
                        e.stopPropagation();
                        void playTulumiJapanese({
                          text: item.word,
                          reading: item.reading,
                          audioType: "word",
                          rate: 0.95,
                        });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          e.stopPropagation();
                          void playTulumiJapanese({
                            text: item.word,
                            reading: item.reading,
                            audioType: "word",
                            rate: 0.95,
                          });
                        }
                      }}
                      className="shrink-0 rounded-md border border-dusty-blue/40 bg-pale-blue px-2 py-0.5 text-[11px] font-semibold text-deep-slate hover:bg-soft-blue/70"
                    >
                      🔊
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {hasMore && (
            <div className="mt-8 text-center">
              <Button variant="outline" onClick={loadMore}>
                Load more words
              </Button>
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
