import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  createLearnSession,
  createTestSession,
  submitKanaReview,
  type KanaQuizQuestion,
  type KanaScript,
} from "../api/kana";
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
import { VolumeIcon } from "../components/ui/TulumiIcons";
import {
  KeyBadge,
  ShortcutsHelpModal,
  ShortcutsHintBar,
} from "../components/ui/KeyboardShortcutsUI";
import { useLearningShortcuts } from "../hooks/useLearningShortcuts";
import { playFeedbackChime } from "../utils/tulumiSfx";
import { checkJapaneseAnswer } from "../utils/answerCheck";
import { playTulumiJapanese } from "../utils/tulumiAudio";

interface QuizLocationState {
  kanaIds?: number[];
  batchNumber?: number;
}

function speakKana(text: string) {
  void playTulumiJapanese({ text, reading: text, audioType: "character", rate: 0.95 });
}

export function KanaQuizPage({ mode }: { mode: "learn" | "test" }) {
  const { script } = useParams<{ script: string }>();
  const location = useLocation();
  const state = (location.state as QuizLocationState | null) ?? null;

  const validScript: KanaScript =
    script === "katakana" ? "katakana" : "hiragana";
  const title = validScript === "hiragana" ? "Hiragana" : "Katakana";

  const [queue, setQueue] = useState<KanaQuizQuestion[]>([]);
  const [phase, setPhase] = useState<"teach" | "practice">(
    mode === "learn" ? "teach" : "practice"
  );
  const [teachIdx, setTeachIdx] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [typingStatus, setTypingStatus] = useState<"idle" | "correct" | "incorrect" | "incomplete">("idle");
  const [typingMessage, setTypingMessage] = useState<string | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    setIsLoading(true);
    setError(null);
    setPhase(mode === "learn" ? "teach" : "practice");
    setTeachIdx(0);
    setCurrentIndex(0);
    setSelectedOption(null);
    setTypedAnswer("");
    setTypingStatus("idle");
    setTypingMessage(null);
    setCorrectCount(0);
    setTotalAnswered(0);

    const request =
      mode === "learn"
        ? createLearnSession({
            script: validScript,
            kanaIds: state?.kanaIds,
            batchNumber: state?.batchNumber,
            optionCount: 4,
          })
        : createTestSession({
            script: validScript,
            optionCount: 4,
          });

    request
      .then((res) => {
        setQueue(res.questions);
        if (mode === "learn" && res.questions.length === 0) {
          setPhase("practice");
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to start session")
      )
      .finally(() => setIsLoading(false));
  }, [mode, validScript]);

  const uniqueTeachItems = queue
    .filter((q, idx, arr) => arr.findIndex((x) => x.kana_id === q.kana_id) === idx)
    .slice(0, 6);

  const isFinished =
    !isLoading && phase === "practice" && queue.length > 0 && currentIndex >= queue.length;
  const currentQuestion = phase === "practice" && !isFinished ? queue[currentIndex] : undefined;

  const isTypingCard =
    mode === "learn" &&
    Boolean(currentQuestion) &&
    currentQuestion?.direction === "romaji_to_char" &&
    currentIndex % 2 === 1;

  async function finalizeAnswer(isCorrect: boolean) {
    if (!currentQuestion) return;
    playFeedbackChime(isCorrect ? "correct" : "incorrect");
    setTotalAnswered((prev) => prev + 1);
    if (isCorrect) {
      setCorrectCount((prev) => prev + 1);
    }

    if (mode === "learn") {
      try {
        await submitKanaReview({
          kanaId: currentQuestion.kana_id,
          isCorrect,
        });
      } catch {
        // Keep session flowing
      }

      if (!isCorrect) {
        setQueue((prev) => [...prev, currentQuestion]);
      }
    }
  }

  async function handleSelectOption(option: string) {
    if (!currentQuestion || selectedOption !== null) return;
    setSelectedOption(option);
    const isCorrect = option === currentQuestion.correct_answer;
    await finalizeAnswer(isCorrect);
  }

  async function handleCheckTyping(rawOverride?: string) {
    if (!currentQuestion || selectedOption !== null) return;
    const res = checkJapaneseAnswer(rawOverride ?? typedAnswer, [currentQuestion.character], {
      scriptStrict: true,
      mode: validScript,
    });
    if (res.status === "incomplete") {
      setTypingStatus("incomplete");
      setTypingMessage("Finish typing a complete syllable in Japanese kana before checking.");
      return;
    }
    const isCorrect = res.status === "correct";
    setTypingStatus(isCorrect ? "correct" : "incorrect");
    setTypingMessage(
      isCorrect
        ? `Spot on! ${currentQuestion.character} = ${currentQuestion.romaji}`
        : `You typed 「${res.given}」 — expected 「${currentQuestion.character}」 (${currentQuestion.romaji}). Queued for another look.`
    );
    setSelectedOption(res.given);
    await finalizeAnswer(isCorrect);
  }

  function handleNext() {
    setSelectedOption(null);
    setTypedAnswer("");
    setTypingStatus("idle");
    setTypingMessage(null);
    setCurrentIndex((prev) => prev + 1);
  }

  useLearningShortcuts({
    enabled: !isLoading && !isFinished && !error,
    isModalOpen: shortcutsOpen,
    optionCount:
      phase === "practice" && currentQuestion && !isTypingCard
        ? currentQuestion.options.length
        : 0,
    feedbackVisible: phase === "practice" && selectedOption !== null,
    canContinueWhenNoFeedback: phase === "teach" && uniqueTeachItems.length > 0,
    onSelectOption: (idx) => {
      if (phase === "practice" && currentQuestion && !isTypingCard && selectedOption === null) {
        const opt = currentQuestion.options[idx];
        if (opt !== undefined) void handleSelectOption(opt);
      }
    },
    onContinue: () => {
      if (phase === "teach") {
        if (teachIdx + 1 >= uniqueTeachItems.length) setPhase("practice");
        else setTeachIdx((i) => i + 1);
      } else if (selectedOption !== null) {
        handleNext();
      }
    },
    onReplayAudio:
      phase === "teach" && uniqueTeachItems[teachIdx]
        ? () => speakKana(uniqueTeachItems[teachIdx].character)
        : currentQuestion
        ? () => speakKana(currentQuestion.character)
        : undefined,
    onPrev:
      phase === "teach" && teachIdx > 0 ? () => setTeachIdx((i) => i - 1) : undefined,
    onNext:
      phase === "teach" && teachIdx + 1 < uniqueTeachItems.length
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
          eyebrow={mode === "learn" ? "Teach & Active Recall Session" : "46-Character Check"}
          title={`${title} ${mode === "learn" ? "Learn" : "Test"}`}
          actions={
            <Link to={`/kana/${validScript}`}>
              <Button variant="outline" size="sm">
                ← Back to {title}
              </Button>
            </Link>
          }
        />

        {isLoading && <LoadingState message="Preparing kana session..." />}

        {error && (
          <Card tone="cream" className="border-umber/40 bg-umber-soft p-5 text-sm text-umber">
            {error}
          </Card>
        )}

        {/* STEP 1: TEACH INTRO CARDS (Learn mode) */}
        {!isLoading && !error && phase === "teach" && uniqueTeachItems.length > 0 && (() => {
          const item = uniqueTeachItems[teachIdx] ?? uniqueTeachItems[0];
          const isLastTeach = teachIdx + 1 >= uniqueTeachItems.length;
          return (
            <Card tone="ivory" className="animate-soft-pop space-y-4 p-4 sm:space-y-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone="sage">
                  Step 1: Meet the Characters ({teachIdx + 1}/{uniqueTeachItems.length})
                </Badge>
                <button
                  type="button"
                  onClick={() => setPhase("practice")}
                  className="text-xs font-bold text-slatejp underline hover:text-ink-heading"
                >
                  Skip Intro → Practice Now
                </button>
              </div>

              <div className="rounded-2xl border border-bluejp-soft bg-cream py-8 text-center">
                <div className="font-jp text-7xl font-extrabold text-ink-heading">
                  {item.character}
                </div>
                <div className="mt-3 text-2xl font-extrabold text-slatejp">
                  “{item.romaji}”
                </div>
                <p className="mt-2 text-xs font-semibold text-ink-secondary">
                  {title} syllable — listen and say it aloud before moving on.
                </p>
                <div className="mt-4 flex justify-center">
                  <Button size="sm" variant="subtle" onClick={() => speakKana(item.character)}>
                    <VolumeIcon size={14} />
                    <span>Listen</span>
                  </Button>
                </div>
              </div>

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
                    if (isLastTeach) setPhase("practice");
                    else setTeachIdx((i) => i + 1);
                  }}
                >
                  {isLastTeach ? "Start Active Practice →" : "Next Character →"}
                </Button>
              </div>
            </Card>
          );
        })()}

        {/* STEP 2: PRACTICE & TEST PROGRESS */}
        {phase === "practice" && queue.length > 0 && !isFinished && (
          <div className="mb-6 space-y-2">
            <div className="flex justify-between text-xs font-semibold text-ink-secondary">
              <span>
                Question {Math.min(currentIndex + 1, queue.length)} of {queue.length}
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
              tone="dusty"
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
              {mode === "learn" ? `${title} Practice Complete` : `${title} Test Complete`}
            </h2>
            <p className="mt-1 text-xs font-semibold text-ink-secondary">
              {totalAnswered === 0 || correctCount / totalAnswered >= 0.75
                ? "Your tulip is growing—every syllable strengthens your roots."
                : "Small steps lead to big progress. Review tricky characters anytime."}
            </p>
            <p className="mt-2 text-base text-ink-secondary">
              Score:{" "}
              <span className="font-bold text-slatejp">
                {correctCount} / {totalAnswered}
              </span>{" "}
              ({totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 100}%)
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to={`/kana/${validScript}`}>
                <Button variant="outline">Back to {title}</Button>
              </Link>
              <Link to="/arcade">
                <Button variant="secondary">Play Kana Arcade →</Button>
              </Link>
              <Link to="/">
                <Button>Dashboard</Button>
              </Link>
            </div>
          </Card>
        )}

        {currentQuestion && (
          <Card tone="ivory" className="animate-soft-pop p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <Badge tone={isTypingCard ? "champagne" : "pale"}>
                {isTypingCard
                  ? "Active Typing Recall"
                  : currentQuestion.direction === "char_to_romaji"
                  ? "Select the matching sound"
                  : "Select the matching character"}
              </Badge>
              <Button
                size="sm"
                variant="subtle"
                onClick={() => speakKana(currentQuestion.character)}
              >
                <VolumeIcon size={14} />
                <span>Listen</span>
              </Button>
            </div>

            <div className="my-10 text-center">
              <span className="font-jp text-6xl font-bold text-slatejp sm:text-7xl">
                {currentQuestion.prompt}
              </span>
            </div>

            {isTypingCard ? (
              <div className="space-y-4">
                <JapaneseInput
                  value={typedAnswer}
                  onChange={(v) => {
                    setTypedAnswer(v);
                    if (typingStatus === "incomplete") {
                      setTypingStatus("idle");
                      setTypingMessage(null);
                    }
                  }}
                  onSubmit={(finalVal) => void handleCheckTyping(finalVal)}
                  mode={validScript}
                  disabled={selectedOption !== null}
                  autoFocus
                  status={typingStatus}
                  helperText={`Type romaji to produce ${title}, then press Enter`}
                />
                {selectedOption === null && (
                  <div className="flex justify-end">
                    <Button
                      variant="primary"
                      size="lg"
                      disabled={!typedAnswer.trim()}
                      onClick={() => void handleCheckTyping()}
                    >
                      Check Answer
                    </Button>
                  </div>
                )}
                {typingMessage && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
                      typingStatus === "correct"
                        ? "border-sage-border bg-sage"
                        : typingStatus === "incomplete"
                        ? "border-champagne-border bg-champagne-soft"
                        : "border-tulip-border bg-tulip"
                    }`}
                  >
                    <span className="text-sm font-bold text-ink-heading">
                      {typingMessage}
                    </span>
                    {selectedOption !== null && (
                      <Button onClick={handleNext}>Next →</Button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {currentQuestion.options.map((option, optIdx) => {
                    const isCorrectOpt = option === currentQuestion.correct_answer;
                    const isPicked = selectedOption === option;
                    let cls =
                      "border-bluejp-soft bg-cream/70 text-ink-heading hover:border-dusty hover:bg-bluejp-pale/65";
                    if (selectedOption !== null) {
                      if (isCorrectOpt) {
                        cls = "border-sage-border bg-sage text-ink-heading animate-correct-pulse";
                      } else if (isPicked) {
                        cls = "border-tulip-border bg-tulip text-tulip-deep animate-incorrect-nudge";
                      } else {
                        cls = "border-warmgray bg-linen/70 text-ink-muted";
                      }
                    }
                    return (
                      <button
                        key={option}
                        type="button"
                        disabled={selectedOption !== null}
                        onClick={() => handleSelectOption(option)}
                        className={`relative flex items-center justify-center rounded-2xl border p-4 text-center font-jp text-xl font-bold transition duration-150 ${cls}`}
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
                          : "Not quite — queued for another look"}
                      </span>
                      <span className="ml-2 font-jp font-semibold text-ink-heading">
                        {currentQuestion.character} = {currentQuestion.romaji}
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

      {!isLoading && !error && !isFinished && (
        <div className="mx-auto max-w-2xl">
          <ShortcutsHintBar
            items={[
              { key: "1–4", label: "Choose" },
              { key: "Space", label: "Next" },
              { key: "R", label: "Audio" },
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
