import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  fetchKanaCourse,
  fetchKanaDeck,
  updateKanaPreferences,
  type KanaCharacterWithProgress,
  type KanaCourseOverview,
  type KanaDeckResponse,
  type KanaScript,
} from "../api/kana";
import { playTulumiJapanese } from "../utils/tulumiAudio";
import { Kana46CheckpointModal } from "../components/kana/Kana46CheckpointModal";
import { AppShell } from "../components/ui/AppShell";
import {
  Badge,
  Button,
  Card,
  LoadingState,
  PageHeader,
} from "../components/ui/Primitives";

const CONFUSABLE_GROUPS: Record<
  KanaScript,
  Array<{ chars: string[]; tip: string }>
> = {
  hiragana: [
    { chars: ["ぬ", "め"], tip: "ぬ (nu) has a loop tail like noodles; め (me) has no tail." },
    { chars: ["れ", "ね", "わ"], tip: "わ (wa) curves inward, れ (re) kicks outward, ね (ne) ends in a loop." },
    { chars: ["る", "ろ"], tip: "る (ru) holds a ruby loop at the bottom; ろ (ro) is open." },
    { chars: ["さ", "き"], tip: "さ (sa) has 1 horizontal bar; き (ki) has 2 bars like a key." },
    { chars: ["は", "ほ"], tip: "は (ha) has 1 cross-bar; ほ (ho) has 2 cross-bars under a roof." },
  ],
  katakana: [
    { chars: ["シ", "ツ"], tip: "シ (shi) dots stack vertically & stroke goes upward; ツ (tsu) dots sit side-by-side & stroke goes downward." },
    { chars: ["ソ", "ン"], tip: "ソ (so) sweeps downward from top; ン (n) lifts upward from bottom-left." },
    { chars: ["ク", "ケ"], tip: "ク (ku) has no extra bar; ケ (ke) extends horizontally to the right." },
    { chars: ["ウ", "ワ"], tip: "ウ (u) has a short top mohawk stroke; ワ (wa) has a flat top." },
    { chars: ["コ", "ユ"], tip: "コ (ko) stops at the right edge; ユ (yu) extends its bottom line outward." },
  ],
};

export function KanaDeckPage() {
  const { script } = useParams<{ script: string }>();
  const navigate = useNavigate();

  const validScript: KanaScript =
    script === "katakana" ? "katakana" : "hiragana";
  const title = validScript === "hiragana" ? "Hiragana" : "Katakana";

  const [deck, setDeck] = useState<KanaDeckResponse | null>(null);
  const [course, setCourse] = useState<KanaCourseOverview | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [hideRomaji, setHideRomaji] = useState<boolean>(false);
  const [checkpointOpen, setCheckpointOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedIds([]);
    Promise.all([fetchKanaDeck(validScript), fetchKanaCourse(validScript)])
      .then(([deckData, courseData]) => {
        setDeck(deckData);
        setCourse(courseData);
        setHideRomaji(!courseData.show_kana_romaji);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to load deck")
      );
  }, [validScript]);

  async function handleToggleRomaji() {
    const nextHide = !hideRomaji;
    setHideRomaji(nextHide);
    try {
      await updateKanaPreferences(!nextHide);
    } catch {
      // Keep UI responsive
    }
  }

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
            <Button
              variant="champagne"
              size="sm"
              onClick={() => setCheckpointOpen(true)}
            >
              46/46 Checkpoint
            </Button>
            <Link to={`/kana/${validScript}/test`}>
              <Button variant="outline" size="sm">
                Quick Quiz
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
          {/* Structured 14-Unit Kana Course (Teach -> Practice -> Test >=85% -> Vocab) */}
          {course && (
            <Card tone="ivory" className="mb-6 p-4 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="dusty">Structured Mastery Course</Badge>
                    <Badge tone="sage">
                      {course.completed_lessons} / {course.total_lessons} Lessons
                    </Badge>
                  </div>
                  <h2 className="mt-2 text-base font-extrabold text-ink-heading sm:text-lg">
                    {title} Step-by-Step Lessons (Teach → Practice → Words → Review)
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    Complete each lesson&apos;s teaching, practice, and 2–3 real words to unlock the next unit.
                  </p>
                </div>
                {(() => {
                  const activeLesson =
                    course.lessons.find((l) => l.status === "current") ??
                    course.lessons[0];
                  if (!activeLesson) return null;
                  return (
                    <Link to={`/kana/${validScript}/lesson/${activeLesson.slug}`}>
                      <Button size="sm">
                        {activeLesson.completed
                          ? `Replay Lesson ${activeLesson.lesson_number}`
                          : `Continue Lesson ${activeLesson.lesson_number} →`}
                      </Button>
                    </Link>
                  );
                })()}
              </div>

              <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {course.lessons.map((lesson) => {
                  const isLocked = lesson.status === "locked";
                  const isCurrent = lesson.status === "current";
                  const isCompleted = lesson.status === "completed";
                  return (
                    <div
                      key={lesson.slug}
                      className={`flex flex-col justify-between rounded-2xl border p-3.5 transition ${
                        isCurrent
                          ? "border-slatejp bg-bluejp-pale/60 shadow-sm"
                          : isCompleted
                            ? "border-sage/70 bg-sage-soft/50"
                            : "border-warmgray bg-cream/70 opacity-80"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-dusty-deep">
                            Lesson {lesson.lesson_number}
                            {lesson.is_vocab_unit ? " · Final Vocab" : ""}
                          </span>
                          {isCompleted ? (
                            <Badge tone="sage">
                              ✓ {lesson.best_score ?? 100}%
                            </Badge>
                          ) : isCurrent ? (
                            <Badge tone="dusty">Current</Badge>
                          ) : (
                            <Badge>Locked</Badge>
                          )}
                        </div>
                        <p className="mt-1 text-sm font-extrabold text-ink-heading">
                          {lesson.title}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          {lesson.subtitle}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-ink-muted">
                          {lesson.is_vocab_unit
                            ? `${lesson.vocab_count} words`
                            : `${lesson.character_count} kana${
                                lesson.vocab_count > 0
                                  ? ` · ${lesson.vocab_count} words`
                                  : ""
                              }`}
                        </span>
                        {isLocked ? (
                          <span className="text-[11px] font-bold text-ink-muted">
                            Complete L{lesson.lesson_number - 1}
                          </span>
                        ) : (
                          <Link
                            to={`/kana/${validScript}/lesson/${lesson.slug}`}
                            className="inline-flex min-h-[36px] items-center rounded-xl border border-dusty-border bg-ivory px-3 text-xs font-extrabold text-ink-heading hover:bg-dusty"
                          >
                            {isCompleted ? "Replay" : "Start →"}
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 sm:flex-wrap sm:overflow-visible">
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
                    className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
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

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleToggleRomaji()}
                className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                  hideRomaji
                    ? "border-slatejp bg-bluejp-pale text-ink-heading"
                    : "border-warmgray bg-ivory text-ink-secondary hover:text-ink-heading"
                }`}
              >
                {hideRomaji ? "Romaji Hidden (Direct Kana)" : "Hide Romaji"}
              </button>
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
          </div>

          {/* Commonly Confused Lookalike Characters Trainer */}
          <Card tone="ivory" className="mb-5 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-ink-heading">
                  Commonly Confused {title} Lookalikes
                </h2>
                <p className="text-xs text-ink-secondary">
                  Compare tricky pairs side by side and launch a targeted discrimination drill.
                </p>
              </div>
              <Badge tone="champagne">Visual Discrimination</Badge>
            </div>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {CONFUSABLE_GROUPS[validScript].map((grp) => {
                const matchedChars = deck.characters.filter((c) =>
                  grp.chars.includes(c.character)
                );
                const ids = matchedChars.map((c) => c.id);
                return (
                  <div
                    key={grp.chars.join("")}
                    className="flex flex-col justify-between rounded-2xl border border-warmgray bg-cream p-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {matchedChars.map((mc) => (
                            <button
                              key={mc.id}
                              type="button"
                              onClick={() =>
                                void playTulumiJapanese({
                                  text: mc.character,
                                  reading: mc.character,
                                  audioType: "character",
                                  rate: 0.9,
                                })
                              }
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-bluejp-soft bg-ivory px-2.5 py-1 font-jp text-lg font-extrabold text-ink-heading hover:bg-bluejp-pale"
                              title={hideRomaji ? `Play ${mc.character}` : `Play ${mc.character} (${mc.romaji})`}
                            >
                              <span>{mc.character}</span>
                              {!hideRomaji && (
                                <span className="font-sans text-[11px] font-bold text-ink-muted">
                                  {mc.romaji}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                      <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
                        {grp.tip}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={ids.length === 0}
                      onClick={() =>
                        navigate(`/kana/${validScript}/learn`, {
                          state: { kanaIds: ids },
                        })
                      }
                      className="mt-2.5 min-h-[38px] w-full rounded-xl border border-dusty-border bg-bluejp-pale px-3 py-1.5 text-xs font-extrabold text-ink-heading hover:bg-dusty"
                    >
                      Drill {grp.chars.join(" vs ")} →
                    </button>
                  </div>
                );
              })}
            </div>
          </Card>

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
                      {hideRomaji ? "•••" : item.romaji}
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
                      className="rounded-md border border-bluejp-soft bg-bluejp-pale px-1.5 py-0.5 text-[11px] font-semibold text-ink-heading hover:bg-dusty"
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
      {checkpointOpen && (
        <Kana46CheckpointModal
          script={validScript}
          onClose={() => setCheckpointOpen(false)}
          onCompleted={() => {
            Promise.all([fetchKanaDeck(validScript), fetchKanaCourse(validScript)])
              .then(([deckData, courseData]) => {
                setDeck(deckData);
                setCourse(courseData);
              })
              .catch(() => {});
          }}
        />
      )}
    </AppShell>
  );
}
