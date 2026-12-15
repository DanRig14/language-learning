import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  fetchKanaDeck,
  type KanaCharacterWithProgress,
  type KanaDeckResponse,
  type KanaScript,
} from "../api/kana";
import { playTulumiJapanese } from "../utils/tulumiAudio";
import { AppShell } from "../components/ui/AppShell";
import {
  Badge,
  Button,
  Card,
  LoadingState,
  PageHeader,
} from "../components/ui/Primitives";

export function KanaDeckPage() {
  const { script } = useParams<{ script: string }>();
  const navigate = useNavigate();

  const validScript: KanaScript =
    script === "katakana" ? "katakana" : "hiragana";
  const title = validScript === "hiragana" ? "Hiragana" : "Katakana";

  const [deck, setDeck] = useState<KanaDeckResponse | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedIds([]);
    fetchKanaDeck(validScript)
      .then(setDeck)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to load deck")
      );
  }, [validScript]);

  function toggleCharacter(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function selectBatch(batchNumber: number) {
    if (!deck) return;
    const batchIds = deck.characters
      .filter((c) => c.batch_number === batchNumber)
      .map((c) => c.id);
    setSelectedIds(batchIds);
  }

  function startLearnSelected() {
    navigate(`/kana/${validScript}/learn`, {
      state: selectedIds.length > 0 ? { kanaIds: selectedIds } : undefined,
    });
  }

  const batches = deck
    ? Array.from(new Set(deck.characters.map((c) => c.batch_number))).sort(
        (a, b) => a - b
      )
    : [];

  return (
    <AppShell>
      <PageHeader
        tone={validScript === "hiragana" ? "pale" : "grayblue"}
        eyebrow={
          validScript === "hiragana"
            ? "Japanese Alphabet Step 1 · ひらがな"
            : "Japanese Alphabet Step 2 · カタカナ"
        }
        title={`${title} Chart & Practice`}
        subtitle={
          validScript === "hiragana"
            ? "Hiragana is the everyday Japanese alphabet — each symbol stands for one clear syllable sound. Tap Group 1 below to start with your first 5 characters."
            : "Katakana uses the exact same 46 sounds as Hiragana, mainly for borrowed words like coffee (コーヒー) and taxi (タクシー). Tap any group or characters below to practice."
        }
        actions={
          <>
            <Link
              to={`/kana/${validScript === "hiragana" ? "katakana" : "hiragana"}`}
            >
              <Button variant="ghost" size="sm">
                Switch to {validScript === "hiragana" ? "Katakana" : "Hiragana"}
              </Button>
            </Link>
            <Link to={`/kana/${validScript}/test`}>
              <Button variant="outline" size="sm">
                Test All 46
              </Button>
            </Link>
            <Button size="sm" onClick={startLearnSelected}>
              {selectedIds.length > 0
                ? `Learn Selected (${selectedIds.length})`
                : "Learn Next 5"}
            </Button>
          </>
        }
      />

      {error && (
        <Card tone="cream" className="mb-6 border-umber/40 bg-umber-soft p-4 text-sm text-umber">
          {error}
        </Card>
      )}

      {!deck ? (
        <LoadingState message={`Loading ${title} chart...`} />
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {batches.map((batchNum) => {
                const batchChars = deck.characters.filter(
                  (c) => c.batch_number === batchNum
                );
                const batchIds = batchChars.map((c) => c.id);
                const isBatchActive =
                  batchIds.length > 0 &&
                  batchIds.every((id) => selectedIds.includes(id));

                return (
                  <button
                    key={batchNum}
                    type="button"
                    onClick={() => selectBatch(batchNum)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      isBatchActive
                        ? "border-slatejp bg-dusty text-ink-heading shadow-sm"
                        : "border-bluejp-soft bg-ivory text-ink hover:border-dusty hover:bg-bluejp-pale/60"
                    }`}
                  >
                    Group {batchNum} ({batchChars.map((c) => c.character).join("")})
                  </button>
                );
              })}
            </div>

            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-xs font-semibold text-dusty-deep hover:text-slatejp hover:underline"
              >
                Clear selection ({selectedIds.length})
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {deck.characters.map((item: KanaCharacterWithProgress) => {
              const isSelected = selectedIds.includes(item.id);
              const isLearned = item.repetitions > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleCharacter(item.id)}
                  className={`flex min-h-[132px] flex-col items-center justify-between rounded-2xl border p-4 text-center shadow-layered transition duration-150 ${
                    isSelected
                      ? "border-slatejp bg-bluejp-pale ring-2 ring-dusty"
                      : isLearned
                      ? "border-bluejp-soft bg-gradient-to-br from-bluejp-mist to-ivory hover:-translate-y-0.5 hover:border-dusty"
                      : "border-warmgray bg-ivory hover:-translate-y-0.5 hover:border-dusty"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-[10px] font-bold text-ink-muted">
                      #{item.batch_number}
                    </span>
                    <Badge tone={isLearned ? "dusty" : "neutral"}>
                      {isLearned ? "Learned" : "New"}
                    </Badge>
                  </div>
                  <span className="my-2 font-jp text-4xl font-bold text-slatejp">
                    {item.character}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-dusty-deep">
                      {item.romaji}
                    </span>
                    <span
                      role="button"
                      tabIndex={0}
                      aria-label={`Play ${item.character} pronunciation`}
                      title="Listen to pronunciation"
                      onClick={(e) => {
                        e.stopPropagation();
                        void playTulumiJapanese({
                          text: item.character,
                          reading: item.character,
                          audioType: "character",
                          rate: 0.95,
                        });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          e.stopPropagation();
                          void playTulumiJapanese({
                            text: item.character,
                            reading: item.character,
                            audioType: "character",
                            rate: 0.95,
                          });
                        }
                      }}
                      className="rounded-md border border-dusty-blue/40 bg-pale-blue px-1.5 py-0.5 text-[11px] font-semibold text-deep-slate hover:bg-soft-blue/70"
                    >
                      🔊
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </AppShell>
  );
}
