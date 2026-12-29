import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  createKanjiSession,
  submitKanjiReview,
  type KanjiQuizQuestion,
} from "../api/vocabKanji";
import { JapaneseInput } from "../components/JapaneseInput";
import { TulumiMascot } from "../components/brand/TulumiBrand";
import { AppShell } from "../components/ui/AppShell";
import {
  Badge,
  Button,
  Card,
  LoadingState,
  PageHeader,
  ProgressBar,
} from "../components/ui/Primitives";
import { checkJapaneseAnswer } from "../utils/answerCheck";
import {
  KeyBadge,
  ShortcutsHelpModal,
  ShortcutsHintBar,
} from "../components/ui/KeyboardShortcutsUI";
import { useLearningShortcuts } from "../hooks/useLearningShortcuts";
import { playFeedbackChime } from "../utils/tulumiSfx";

interface KanjiLocationState {
  category?: string;
  itemType?: "radical" | "kanji";
  kanjiIds?: number[];
  limit?: number;
}

function extractCleanReadings(onyomi: string, kunyomi: string): string[] {
  const combined = `${kunyomi} ${onyomi}`;
  return combined
    .split(/[・、,\s/]+/)
    .map((r) => r.split(".")[0].replace(/[^ぁ-ゖァ-ヶー]/g, "").trim())
    .filter(Boolean);
}

export function KanjiQuizPage({ mode }: { mode: "learn" | "test" }) {
  const location = useLocation();
  const state = (location.state as KanjiLocationState | null) ?? null;

  const [queue, setQueue] = useState<KanjiQuizQuestion[]>([]);
  const [phase, setPhase] = useState<"teach" | "practice">(
    mode === "learn" ? "teach" : "practice"
  );
  const [teachIdx, setTeachIdx] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [typedReading, setTypedReading] = useState("");
  const [typingStatus, setTypingStatus] = useState<"idle" | "correct" | "incorrect" | "incomplete">("idle");
  const [typingMsg, setTypingMsg] = useState<string | null>(null);
  const [preferChoices, setPreferChoices] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    setIsLoading(true);
    setPhase(mode === "learn" ? "teach" : "practice");
    setTeachIdx(0);
    setCurrentIndex(0);
    setSelectedOption(null);
    setTypedReading("");
    setTypingStatus("idle");
    setTypingMsg(null);
    createKanjiSession(mode, {
      category: state?.category,
      itemType: state?.itemType,
      kanjiIds: state?.kanjiIds,
      limit: state?.limit,
    })
      .then((res) => {
        setQueue(res.questions);
        if (mode === "learn" && res.questions.length === 0) {
          setPhase("practice");
        }
      })
      .finally(() => setIsLoading(false));
  }, [mode]);

  const teachDeck = queue.slice(0, Math.min(5, queue.length));
  const isFinished =
    !isLoading && phase === "practice" && queue.length > 0 && currentIndex >= queue.length;
  const currentQuestion = phase === "practice" && !isFinished ? queue[currentIndex] : undefined;

  const currentReadings = currentQuestion
    ? extractCleanReadings(currentQuestion.onyomi, currentQuestion.kunyomi)
    : [];

  const isReadingTypingCard =
    mode === "learn" &&
    !preferChoices &&
    Boolean(currentQuestion) &&
    currentQuestion?.item_type === "kanji" &&
    currentReadings.length > 0 &&
    currentIndex % 3 === 2;

  async function finalizeAnswer(isCorrect: boolean) {
    if (!currentQuestion) return;
    playFeedbackChime(isCorrect ? "correct" : "incorrect");
    setTotalAnswered((prev) => prev + 1);
    if (isCorrect) setCorrectCount((prev) => prev + 1);

    if (mode === "learn") {
      submitKanjiReview(currentQuestion.kanji_id, isCorrect).catch(() => {});
      if (!isCorrect) {
        setQueue((prev) => [...prev, currentQuestion]);
      }
    }
  }

  async function handleSelect(option: string) {
    if (!currentQuestion || selectedOption !== null) return;
    setSelectedOption(option);
    const isCorrect = option === currentQuestion.correct_answer;
    await finalizeAnswer(isCorrect);
  }

  async function handleCheckReading(rawOverride?: string) {
    if (!currentQuestion || selectedOption !== null) return;
    const res = checkJapaneseAnswer(rawOverride ?? typedReading, currentReadings, {
      scriptStrict: false,
      mode: "hiragana",
    });
    if (res.status === "incomplete") {
      setTypingStatus("incomplete");
      setTypingMsg("Finish typing a reading in kana before checking.");
      return;
    }
    const isCorrect = res.status === "correct";
    setTypingStatus(isCorrect ? "correct" : "incorrect");
    setTypingMsg(
      isCorrect
        ? `Correct reading! ${currentQuestion.character} (${currentQuestion.meaning}) — On: ${currentQuestion.onyomi || "—"} · Kun: ${currentQuestion.kunyomi || "—"}`
        : `You typed 「${res.given}」 — accepted readings: ${currentReadings.join(" / ")}.`
    );
    setSelectedOption(res.given);
    await finalizeAnswer(isCorrect);
  }

  function handleNext() {
    setSelectedOption(null);
    setTypedReading("");
    setTypingStatus("idle");
    setTypingMsg(null);
    setPreferChoices(false);
    setCurrentIndex((i) => i + 1);
  }

  useLearningShortcuts({
    enabled: !isLoading && !isFinished,
    isModalOpen: shortcutsOpen,
    optionCount:
      phase === "practice" && currentQuestion && !isReadingTypingCard
        ? currentQuestion.options.length
        : 0,
    feedbackVisible: phase === "practice" && selectedOption !== null,
    canContinueWhenNoFeedback: phase === "teach" && teachDeck.length > 0,
    onSelectOption: (idx) => {
      if (
        phase === "practice" &&
        currentQuestion &&
        !isReadingTypingCard &&
        selectedOption === null
      ) {
        const opt = currentQuestion.options[idx];
        if (opt !== undefined) void handleSelect(opt);
      }
    },
    onContinue: () => {
      if (phase === "teach") {
        if (teachIdx + 1 >= teachDeck.length) setPhase("practice");
        else setTeachIdx((i) => i + 1);
      } else if (selectedOption !== null) {
        handleNext();
      }
    },
    onPrev:
      phase === "teach" && teachIdx > 0 ? () => setTeachIdx((i) => i - 1) : undefined,
    onNext:
      phase === "teach" && teachIdx + 1 < teachDeck.length
        ? () => setTeachIdx((i) => i + 1)
        : undefined,
    onEscape: () => {
      if (shortcutsOpen) setShortcutsOpen(false);
    },
    onToggleHelp: () => setShortcutsOpen((v) => !v),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
        <PageHeader
          tone="pale"
          eyebrow={mode === "learn" ? "Teach & Active Recall" : "Kanji Knowledge Test"}
          title={`Kanji & Radicals ${mode === "learn" ? "Learn" : "Test"}`}
          actions={
            <Link to="/kanji">
              <Button variant="outline" size="sm">
                ← Back to Kanji
              </Button>
            </Link>
          }
        />

        {isLoading && <LoadingState message="Preparing kanji session..." />}

        {!isLoading && phase === "teach" && teachDeck.length > 0 && (() => {
          const item = teachDeck[teachIdx] ?? teachDeck[0];
          const isLast = teachIdx + 1 >= teachDeck.length;
          return (
            <Card tone="ivory" className="animate-soft-pop space-y-4 p-4 sm:space-y-5 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone="sage">
                  Study Card {teachIdx + 1} of {teachDeck.length}
                </Badge>
                <button
                  type="button"
                  onClick={() => setPhase("practice")}
                  className="text-xs font-bold text-slatejp underline hover:text-ink-heading"
                >
                  Skip Study Cards → Practice Now
                </button>
              </div>

              <div className="rounded-2xl border border-bluejp-soft bg-cream p-6 text-center">
                <div className="flex flex-wrap justify-center gap-2">
                  <Badge tone="pale">
                    {item.item_type === "radical" ? "Radical" : `JLPT N${item.jlpt_level ?? 5}`}
                  </Badge>
                  {item.stroke_count && (
                    <Badge tone="neutral">{item.stroke_count} strokes</Badge>
                  )}
                </div>
                <div className="mt-4 font-jp text-7xl font-extrabold text-ink-heading">
                  {item.character}
                </div>
                <div className="mt-2 text-xl font-extrabold text-slatejp">
                  {item.meaning}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-bluejp-soft bg-bluejp-pale/55 p-3.5 text-xs">
                  <div className="font-extrabold uppercase tracking-wider text-ink-label">
                    Readings
                  </div>
                  <div className="mt-1 font-jp text-ink-heading">
                    <strong>On&apos;yomi:</strong> {item.onyomi || "—"}
                  </div>
                  <div className="mt-0.5 font-jp text-ink-heading">
                    <strong>Kun&apos;yomi:</strong> {item.kunyomi || "—"}
                  </div>
                </div>
                <div className="rounded-xl border border-bluejp-soft bg-bluejp-pale/55 p-3.5 text-xs">
                  <div className="font-extrabold uppercase tracking-wider text-ink-label">
                    Radicals &amp; Words
                  </div>
                  {item.radicals && item.radicals.length > 0 && (
                    <div className="mt-1 font-jp text-ink-heading">
                      <strong>Parts:</strong> {item.radicals.join(", ")}
                    </div>
                  )}
                  {item.example_words && item.example_words.length > 0 && (
                    <div className="mt-0.5 font-jp text-ink-heading">
                      <strong>Words:</strong> {item.example_words.slice(0, 4).join("・")}
                    </div>
                  )}
                </div>
              </div>

              {item.mnemonic && (
                <div className="rounded-xl border border-champagne-border bg-champagne-soft p-3.5 text-xs text-ink-heading">
                  <span className="font-extrabold">Memory Story: </span>
                  {item.mnemonic}
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <Button
                  variant="outline"
                  disabled={teachIdx === 0}
                  onClick={() => setTeachIdx((i) => Math.max(0, i - 1))}
                >
                  ← Previous
                </Button>
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => {
                    if (isLast) setPhase("practice");
                    else setTeachIdx((i) => i + 1);
                  }}
                >
                  {isLast ? "Start Practice & Readings →" : "Next Kanji →"}
                </Button>
              </div>
            </Card>
          );
        })()}

        {phase === "practice" && queue.length > 0 && !isFinished && (
          <div className="mb-6 space-y-2">
            <div className="flex justify-between text-xs font-semibold text-ink-secondary">
              <span>
                Card {Math.min(currentIndex + 1, queue.length)} of {queue.length}
              </span>
              <span>
                Accuracy:{" "}
                {totalAnswered > 0
                  ? `${Math.round((correctCount / totalAnswered) * 100)}%`
                  : "—"}
              </span>
            </div>
            <ProgressBar
              value={Math.min(currentIndex, queue.length)}
              max={queue.length}
              tone="slate"
            />
          </div>
        )}

        {isFinished && (
          <Card tone="pale" className="animate-soft-pop p-10 text-center">
            <div className="mb-3 flex justify-center">
              <TulumiMascot
                mood={
                  totalAnswered === 0 || correctCount / totalAnswered >= 0.75
                    ? "celebrating"
                    : "encouraging"
                }
                stage="blooming"
                size={84}
              />
            </div>
            <Badge tone="sage">Session Complete</Badge>
            <h2 className="mt-3 text-2xl font-bold text-ink-heading">
              {mode === "learn" ? "Kanji session complete!" : "Kanji test complete!"}
            </h2>
            <p className="mt-1 text-xs font-semibold text-ink-secondary">
              {totalAnswered === 0 || correctCount / totalAnswered >= 0.75
                ? "Your kanji fluency is blooming!"
                : "Steady practice helps even unfamiliar kanji take root."}
            </p>
            <p className="mt-2 text-base text-ink-secondary">
              Score:{" "}
              <span className="font-bold text-slatejp">
                {correctCount} / {totalAnswered}
              </span>
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to="/kanji">
                <Button variant="outline">Back to Kanji</Button>
              </Link>
              <Link to="/arcade">
                <Button variant="secondary">Play Kanji Builder →</Button>
              </Link>
              <Link to="/">
                <Button>Dashboard</Button>
              </Link>
            </div>
          </Card>
        )}

        {currentQuestion && (
          <Card tone="ivory" className="animate-soft-pop p-6 sm:p-8">
            <p className="text-center text-xs font-bold uppercase tracking-wider text-ink-secondary">
              {isReadingTypingCard
                ? "Type a common reading (On'yomi or Kun'yomi) for this kanji"
                : currentQuestion.direction === "char_to_meaning"
                ? `Select the ${currentQuestion.item_type} meaning`
                : `Select the matching ${currentQuestion.item_type}`}
            </p>

            <div className="my-8 text-center">
              <span
                className={
                  isReadingTypingCard || currentQuestion.direction === "char_to_meaning"
                    ? "font-jp text-7xl font-bold text-slatejp"
                    : "text-3xl font-bold text-slatejp sm:text-4xl"
                }
              >
                {isReadingTypingCard ? currentQuestion.character : currentQuestion.prompt}
              </span>
              {isReadingTypingCard && (
                <div className="mt-2 text-sm font-bold text-ink-secondary">
                  Meaning: {currentQuestion.meaning}
                  {currentQuestion.example_words && currentQuestion.example_words.length > 0 && (
                    <span className="ml-2 font-jp text-xs text-ink-label">
                      · Words: {currentQuestion.example_words.slice(0, 3).join("・")}
                    </span>
                  )}
                </div>
              )}
            </div>

            {isReadingTypingCard ? (
              <div className="space-y-4">
                <JapaneseInput
                  value={typedReading}
                  onChange={(v) => {
                    setTypedReading(v);
                    if (typingStatus === "incomplete") {
                      setTypingStatus("idle");
                      setTypingMsg(null);
                    }
                  }}
                  onSubmit={(finalVal) => void handleCheckReading(finalVal)}
                  mode="hiragana"
                  allowModeSwitch
                  allowedModes={["hiragana", "katakana", "direct"]}
                  disabled={selectedOption !== null}
                  autoFocus
                  status={typingStatus}
                  helperText="Type any valid On'yomi or Kun'yomi reading using romaji"
                />
                {selectedOption === null && (
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setPreferChoices(true)}
                      className="text-xs font-bold text-slatejp underline hover:text-ink-heading"
                    >
                      Switch to meaning choices
                    </button>
                    <Button
                      variant="primary"
                      size="lg"
                      disabled={!typedReading.trim()}
                      onClick={() => void handleCheckReading()}
                    >
                      Check Reading
                    </Button>
                  </div>
                )}
                {typingMsg && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
                      typingStatus === "correct"
                        ? "border-sage-border bg-sage"
                        : typingStatus === "incomplete"
                        ? "border-champagne-border bg-champagne-soft"
                        : "border-tulip-border bg-tulip"
                    }`}
                  >
                    <span className="text-sm font-bold text-ink-heading">{typingMsg}</span>
                    {selectedOption !== null && <Button onClick={handleNext}>Next →</Button>}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {currentQuestion.options.map((option, optIdx) => {
                    const isCorrectOpt = option === currentQuestion.correct_answer;
                    const isPicked = selectedOption === option;
                    let style =
                      "border-bluejp-soft bg-cream/70 text-ink-heading hover:border-dusty hover:bg-bluejp-pale/65";
                    if (selectedOption !== null) {
                      if (isCorrectOpt)
                        style = "border-sage-border bg-sage text-ink-heading animate-correct-pulse";
                      else if (isPicked)
                        style = "border-tulip-border bg-tulip text-tulip-deep animate-incorrect-nudge";
                      else style = "border-warmgray bg-linen/70 text-ink-muted";
                    }
                    return (
                      <button
                        key={option}
                        type="button"
                        disabled={selectedOption !== null}
                        onClick={() => handleSelect(option)}
                        className={`relative flex items-center justify-center rounded-2xl border p-4 text-center font-jp text-base font-bold transition duration-150 ${style}`}
                      >
                        {selectedOption === null && optIdx < 4 && (
                          <KeyBadge k={String(optIdx + 1)} className="absolute left-3" />
                        )}
                        <span>{option}</span>
                        {selectedOption !== null && isCorrectOpt && (
                          <span aria-label="Correct answer" className="absolute right-3 text-base font-extrabold text-sage-deep">
                            ✓
                          </span>
                        )}
                        {selectedOption !== null && isPicked && !isCorrectOpt && (
                          <span aria-label="Incorrect selection" className="absolute right-3 text-base font-extrabold text-tulip-deep">
                            ✗
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedOption !== null && (
                  <div
                    className={`mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
                      selectedOption === currentQuestion.correct_answer
                        ? "border-sage-border bg-sage"
                        : "border-tulip-border bg-tulip"
                    }`}
                  >
                    <div className="text-sm">
                      <span
                        className={
                          selectedOption === currentQuestion.correct_answer
                            ? "font-extrabold text-sage-deep"
                            : "font-extrabold text-tulip-deep"
                        }
                      >
                        {selectedOption === currentQuestion.correct_answer
                          ? "Correct!"
                          : "Not quite"}
                      </span>
                      <span className="ml-2 font-jp font-semibold text-ink-heading">
                        {currentQuestion.character} = {currentQuestion.meaning}
                        {(currentQuestion.onyomi || currentQuestion.kunyomi) && (
                          <span className="ml-1.5 text-xs text-ink-secondary">
                            ({[currentQuestion.onyomi, currentQuestion.kunyomi].filter(Boolean).join(" · ")})
                          </span>
                        )}
                      </span>
                    </div>
                    <Button onClick={handleNext}>Next →</Button>
                  </div>
                )}
              </>
            )}
          </Card>
        )}
      </div>

      {!isLoading && !isFinished && (
        <div className="mx-auto max-w-2xl">
          <ShortcutsHintBar
            items={[
              { key: "1–4", label: "Choose" },
              { key: "Space", label: "Next" },
              { key: "← / →", label: "Study Cards" },
            ]}
            onOpenHelp={() => setShortcutsOpen(true)}
          />
        </div>
      )}

      <ShortcutsHelpModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </AppShell>
  );
}
