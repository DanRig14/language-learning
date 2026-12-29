import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { fetchKanjiItems, type KanjiItemWithProgress } from "../api/vocabKanji";
import { AudioPlayButton } from "../components/audio/AudioPlayButton";
import { AppShell } from "../components/ui/AppShell";
import { CloseIcon } from "../components/ui/TulumiIcons";
import {
  Badge,
  Button,
  Card,
  LoadingState,
  PageHeader,
} from "../components/ui/Primitives";

const PAGE_SIZE = 100;

export function KanjiDeckPage() {
  const { category = "all_kanji" } = useParams<{ category: string }>();
  const navigate = useNavigate();

  const [items, setItems] = useState<KanjiItemWithProgress[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [search, setSearch] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [inspected, setInspected] = useState<KanjiItemWithProgress | null>(null);

  useEffect(() => {
    setIsLoading(true);
    setSelectedIds([]);
    fetchKanjiItems(category, 0, PAGE_SIZE, search)
      .then((res) => {
        setItems(res);
        setHasMore(res.length === PAGE_SIZE);
      })
      .finally(() => setIsLoading(false));
  }, [category, search]);

  function loadMore() {
    fetchKanjiItems(category, items.length, PAGE_SIZE, search).then((res) => {
      setItems((prev) => [...prev, ...res]);
      setHasMore(res.length === PAGE_SIZE);
    });
  }

  function toggleSelect(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  return (
    <AppShell>
      <PageHeader
        tone="pale"
        eyebrow="Kanji & Radicals Deck"
        title={category.replace("_", " ").toUpperCase()}
        subtitle="Select cards to study with SRS, or click Details to view readings, strokes, and mnemonics."
        actions={
          <>
            <Link to="/kanji">
              <Button variant="ghost" size="sm">
                ← Kanji Hub
              </Button>
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                navigate("/kanji/test", { state: { category, limit: 25 } })
              }
            >
              Test 25
            </Button>
            <Button
              size="sm"
              onClick={() =>
                navigate("/kanji/learn", {
                  state:
                    selectedIds.length > 0
                      ? { kanjiIds: selectedIds }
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

      <Card tone="ivory" className="mb-4 flex flex-wrap items-center justify-between gap-2.5 p-3 sm:mb-6 sm:gap-3 sm:p-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search kanji, reading, or meaning..."
          className="w-full max-w-sm rounded-xl border border-bluejp-soft bg-cream px-3.5 py-2 text-sm text-ink focus:border-dusty focus:outline-none"
        />
        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="text-xs font-semibold text-dusty-deep hover:underline"
          >
            Clear selection ({selectedIds.length})
          </button>
        )}
      </Card>

      {isLoading ? (
        <LoadingState message="Loading kanji cards..." />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3.5 md:grid-cols-5">
            {items.map((item) => {
              const isSelected = selectedIds.includes(item.id);
              const isLearned = item.repetitions > 0;
              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between rounded-2xl border p-2.5 text-center shadow-layered transition duration-150 sm:p-4 ${
                    isSelected
                      ? "border-slatejp bg-bluejp-pale ring-2 ring-dusty"
                      : isLearned
                      ? "border-bluejp-soft bg-gradient-to-br from-bluejp-mist to-ivory hover:-translate-y-0.5 hover:border-dusty"
                      : "border-warmgray bg-ivory hover:-translate-y-0.5 hover:border-dusty"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-ink-muted">
                      {item.jlpt_level > 0 ? `N${item.jlpt_level}` : "RAD"}
                    </span>
                    <Badge tone={isLearned ? "dusty" : "neutral"}>
                      {isLearned ? "Learned" : "New"}
                    </Badge>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleSelect(item.id)}
                    className="my-3 flex flex-col items-center"
                  >
                    <span className="font-jp text-4xl font-bold text-slatejp">
                      {item.character}
                    </span>
                    <span className="mt-1.5 line-clamp-1 text-xs font-semibold text-ink">
                      {item.meaning}
                    </span>
                    <span className="mt-0.5 line-clamp-1 font-jp text-[11px] text-ink-secondary">
                      {item.onyomi || item.kunyomi || "Radical"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInspected(item)}
                    className="rounded-lg bg-grayblue py-1 text-[11px] font-semibold text-dusty-deep hover:bg-bluejp-pale hover:text-slatejp"
                  >
                    Details
                  </button>
                </div>
              );
            })}
          </div>

          {hasMore && (
            <div className="mt-8 text-center">
              <Button variant="outline" onClick={loadMore}>
                Load more characters
              </Button>
            </div>
          )}
        </>
      )}

      {inspected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slatejp/50 p-4 backdrop-blur-xs">
          <div className="animate-soft-pop w-full max-w-md rounded-3xl border border-bluejp-soft bg-ivory p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <Badge tone="pale">
                {inspected.jlpt_level > 0 ? `JLPT N${inspected.jlpt_level}` : "Radical"}
                {inspected.stroke_count ? ` · ${inspected.stroke_count} strokes` : ""}
              </Badge>
              <button
                type="button"
                onClick={() => setInspected(null)}
                aria-label="Close kanji details"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-bluejp-soft bg-cream text-ink-heading transition hover:bg-bluejp-pale"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="my-5 text-center">
              <div className="font-jp text-7xl font-bold text-slatejp">
                {inspected.character}
              </div>
              <div className="mt-2 text-lg font-bold text-ink">
                {inspected.meaning}
              </div>
            </div>
            <div className="space-y-2 rounded-2xl border border-bluejp-soft bg-bluejp-mist p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-ink-secondary">On&apos;yomi: </span>
                  <span className="font-jp text-slatejp">
                    {inspected.onyomi || "—"}
                  </span>
                </div>
                {inspected.onyomi && (
                  <AudioPlayButton
                    text={inspected.onyomi.split(/[、,・\s]/)[0]}
                    reading={inspected.onyomi.split(/[、,・\s]/)[0]}
                    audioType="word"
                    label="Hear On"
                    size="xs"
                  />
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-ink-secondary">Kun&apos;yomi: </span>
                  <span className="font-jp text-slatejp">
                    {inspected.kunyomi || "—"}
                  </span>
                </div>
                {inspected.kunyomi && (
                  <AudioPlayButton
                    text={inspected.character}
                    reading={inspected.kunyomi.split(/[、,・\s]/)[0].replace(/\./g, "")}
                    audioType="word"
                    label="Hear Kun"
                    size="xs"
                  />
                )}
              </div>
              {inspected.mnemonic && (
                <div>
                  <span className="font-bold text-ink-secondary">Story / Notes: </span>
                  <span className="text-ink">{inspected.mnemonic}</span>
                </div>
              )}
            </div>
            <div className="mt-5 flex justify-end">
              <Button variant="outline" onClick={() => setInspected(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
