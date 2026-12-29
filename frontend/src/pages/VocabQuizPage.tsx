import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  fetchEngagementSummary,
  updateEngagementSettings,
} from "../api/engagement";
import {
  createVocabSession,
  submitVocabReview,
  type VocabQuizQuestion,
} from "../api/vocabKanji";
import { JapaneseInput } from "../components/JapaneseInput";
import { VocabDisplayToggle } from "../components/VocabDisplayToggle";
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
import {
  formatVocabDisplay,
  type VocabDisplayMode,
} from "../utils/vocabDisplay";

import { playTulumiJapanese } from "../utils/tulumiAudio";

interface VocabLocationState {
  category?: string;
  vocabIds?: number[];
  limit?: number;
}

function speakJapanese(text: string, reading?: string) {
  if (!text) return;
  void playTulumiJapanese({ text, reading, audioType: "word", rate: 0.95 });
}

export function VocabQuizPage({ mode }: { mode: "learn" | "test" }) {
  const location = useLocation();
  const state = (location.state as VocabLocationState | null) ?? null;

  const [queue, setQueue] = useState<VocabQuizQuestion[]>([]);
  const [phase, setPhase] = useState<"teach" | "practice">(
    mode === "learn" ? "teach" : "practice"
  );
  const [teachIdx, setTeachIdx] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [typingStatus, setTypingStatus] = useState<"idle" | "correct" | "incorrect" | "incomplete">("idle");
  const [typingMsg, setTypingMsg] = useState<string | null>(null);
  const [preferChoices, setPreferChoices] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [displayMode, setDisplayMode] = useState<VocabDisplayMode>("kana_first");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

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
    setPhase(mode === "learn" ? "teach" : "practice");
    setTeachIdx(0);
    setCurrentIndex(0);
    setSelectedOption(null);
    setTypedAnswer("");
    setTypingStatus("idle");
    setTypingMsg(null);
    createVocabSession(mode, {
      category: state?.category,
      vocabIds: state?.vocabIds,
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

  const isTypingCard =
    mode === "learn" &&
    !preferChoices &&
    Boolean(currentQuestion) &&
    currentQuestion?.direction === "meaning_to_word";

  async function finalizeAnswer(isCorrect: boolean) {
    if (!currentQuestion) return;
    playFeedbackChime(isCorrect ? "correct" : "incorrect");
    setTotalAnswered((prev) => prev + 1);
    if (isCorrect) setCorrectCount((prev) => prev + 1);

    if (mode === "learn") {
      const practicedSkill = isTypingCard
        ? "recall"
        : currentQuestion.direction === "word_to_meaning"
        ? "recognition"
        : "meaning";
      submitVocabReview(currentQuestion.vocab_id, isCorrect, practicedSkill).catch(() => {});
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

  async function handleCheckTyped(rawOverride?: string) {
    if (!currentQuestion || selectedOption !== null) return;
    const accepted = [currentQuestion.reading, currentQuestion.word].filter(Boolean);
    const res = checkJapaneseAnswer(rawOverride ?? typedAnswer, accepted, {
      scriptStrict: false,
      mode: "hiragana",
    });
    if (res.status === "incomplete") {
      setTypingStatus("incomplete");
      setTypingMsg("Finish typing in Japanese kana before checking.");
      return;
    }
    const isCorrect = res.status === "correct";
    setTypingStatus(isCorrect ? "correct" : "incorrect");
    setTypingMsg(
      isCorrect
        ? `Great recall! ${currentQuestion.word} (${currentQuestion.reading}) = ${currentQuestion.meaning}`
        : `You typed 「${res.given}」 — expected ${currentQuestion.reading} (${currentQuestion.word}).`
    );
    setSelectedOption(res.given);
    await finalizeAnswer(isCorrect);
  }

  function handleNext() {
    setSelectedOption(null);
    setTypedAnswer("");
    setTypingStatus("idle");
    setTypingMsg(null);
    setPreferChoices(false);
    setCurrentIndex((i) => i + 1);
  }

  useLearningShortcuts({
    enabled: !isLoading && !isFinished,
    isModalOpen: shortcutsOpen,
    optionCount:
      phase === "practice" && currentQuestion && !isTypingCard
        ? currentQuestion.options.length
        : 0,
    feedbackVisible: phase === "practice" && selectedOption !== null,
    canContinueWhenNoFeedback: phase === "teach" && teachDeck.length > 0,
    onSelectOption: (idx) => {
      if (phase === "practice" && currentQuestion && !isTypingCard && selectedOption === null) {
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
    onReplayAudio:
      phase === "teach" && teachDeck[teachIdx]
        ? () => speakJapanese(teachDeck[teachIdx].reading || teachDeck[teachIdx].word)
        : currentQuestion
        ? () => speakJapanese(currentQuestion.reading || currentQuestion.word)
        : undefined,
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
          eyebrow={mode === "learn" ? "Teach & Active Recall" : "Vocabulary Quiz"}
          title={`Vocabulary ${mode === "learn" ? "Learn" : "Test"}`}
          actions={
            <Link to="/vocab">
              <Button variant="outline" size="sm">
                ← Back to Vocab
              </Button>
            </Link>
          }
        />

        {isLoading && <LoadingState message="Preparing vocabulary session..." />}

        {!isLoading && phase === "teach" && teachDeck.length > 0 && (() => {
          const item = teachDeck[teachIdx] ?? teachDeck[0];
          const fmt = formatVocabDisplay(
            item.word,
            item.reading,
            item.jlpt_level ?? 5,
            displayMode
          );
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

              <div className="flex justify-center">
                <VocabDisplayToggle mode={displayMode} onChange={handleModeChange} />
              </div>

              <div className="rounded-2xl border border-bluejp-soft bg-cream p-6 text-center">
                <div className="flex justify-center gap-2">
                  {item.jlpt_level && <Badge tone="pale">JLPT N{item.jlpt_level}</Badge>}
                  {item.part_of_speech && <Badge tone="neutral">{item.part_of_speech}</Badge>}
                </div>
                <div className="mt-4 font-jp text-4xl font-extrabold text-ink-heading sm:text-5xl">
                  {fmt.primary}
                </div>
                {fmt.secondary && (
                  <div className="mt-1.5 font-jp text-sm font-bold text-slatejp">
                    {fmt.secondaryLabel ? `${fmt.secondaryLabel}: ` : ""}
                    {fmt.secondary}
                  </div>
                )}
                <div className="mt-3 text-xl font-extrabold text-ink">
                  {item.meaning}
                </div>
                <div className="mt-4 flex justify-center">
                  <Button
                    size="sm"
                    variant="subtle"
                    onClick={() => speakJapanese(item.reading || item.word)}
                  >
                    <VolumeIcon size={14} />
                    <span>Listen</span>
                  </Button>
                </div>
              </div>

              {item.example_ja && (
                <div className="rounded-2xl border border-bluejp-soft bg-bluejp-pale/55 p-4 text-sm">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
                    In Context
                  </div>
                  <div className="mt-1 font-jp font-bold text-ink-heading">
                    {item.example_ja}
                  </div>
                  {item.example_en && (
                    <div className="mt-0.5 text-xs font-medium text-ink-secondary">
                      {item.example_en}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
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
                  {isLast ? "Start Practice & Typing →" : "Next Word →"}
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
              {mode === "learn" ? "Vocab session complete!" : "Vocab test complete!"}
            </h2>
            <p className="mt-1 text-xs font-semibold text-ink-secondary">
              {totalAnswered === 0 || correctCount / totalAnswered >= 0.75
                ? "One more word, one more step—your vocabulary garden is growing."
                : "Small steps lead to big progress. Your missed words will return right on schedule."}
            </p>
            <p className="mt-2 text-base text-ink-secondary">
              Score:{" "}
              <span className="font-bold text-slatejp">
                {correctCount} / {totalAnswered}
              </span>
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to="/vocab">
                <Button variant="outline">Back to Vocab</Button>
              </Link>
              <Link to="/arcade">
                <Button variant="secondary">Play Vocab Arcade →</Button>
              </Link>
              <Link to="/">
                <Button>Dashboard</Button>
              </Link>
            </div>
          </Card>
        )}

        {currentQuestion && (
          <Card tone="ivory" className="animate-soft-pop p-6 sm:p-8">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <VocabDisplayToggle mode={displayMode} onChange={handleModeChange} />
              <Button
                size="sm"
                variant="subtle"
                onClick={() => speakJapanese(currentQuestion.reading || currentQuestion.word)}
              >
                <VolumeIcon size={14} />
                <span>Listen</span>
              </Button>
            </div>

            <p className="text-center text-xs font-bold uppercase tracking-wider text-ink-secondary">
              {isTypingCard
                ? "Type the Japanese word using romaji"
                : currentQuestion.direction === "word_to_meaning"
                ? "Select the English meaning"
                : "Select the Japanese word"}
            </p>

            <div className="my-8 text-center">
              {currentQuestion.direction === "word_to_meaning" ? (
                (() => {
                  const fmt = formatVocabDisplay(
                    currentQuestion.word,
                    currentQuestion.reading,
                    currentQuestion.jlpt_level ?? 5,
                    displayMode
                  );
                  return (
                    <>
                      <span className="font-jp text-4xl font-bold text-slatejp sm:text-5xl">
                        {fmt.primary}
                      </span>
                      {fmt.secondary && (
                        <div className="mt-2 font-jp text-sm font-medium text-ink-secondary">
                          {fmt.secondaryLabel ? `${fmt.secondaryLabel}: ` : ""}
                          {fmt.secondary}
                        </div>
                      )}
                    </>
                  );
                })()
              ) : (
                <span className="text-3xl font-bold text-slatejp sm:text-4xl">
                  {currentQuestion.prompt}
                </span>
              )}
            </div>

            {isTypingCard ? (
              <div className="space-y-4">
                <JapaneseInput
                  value={typedAnswer}
                  onChange={(v) => {
                    setTypedAnswer(v);
                    if (typingStatus === "incomplete") {
                      setTypingStatus("idle");
                      setTypingMsg(null);
                    }
                  }}
                  onSubmit={(finalVal) => void handleCheckTyped(finalVal)}
                  mode="hiragana"
                  allowModeSwitch
                  allowedModes={["hiragana", "katakana", "direct"]}
                  disabled={selectedOption !== null}
                  autoFocus
                  status={typingStatus}
                  helperText="Press Enter to check your Japanese recall"
                />
                {selectedOption === null && (
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setPreferChoices(true)}
                      className="text-xs font-bold text-slatejp underline hover:text-ink-heading"
                    >
                      Need a hint? Show multiple choice
                    </button>
                    <Button
                      variant="primary"
                      size="lg"
                      disabled={!typedAnswer.trim()}
                      onClick={() => void handleCheckTyped()}
                    >
                      Check Answer
                    </Button>
                  </div>
                )}
                {typingMsg && (
                  <div
                    className={`rounded-2xl border p-4 ${
                      typingStatus === "correct"
                        ? "border-sage-border bg-sage"
                        : typingStatus === "incomplete"
                        ? "border-champagne-border bg-champagne-soft"
                        : "border-tulip-border bg-tulip"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-sm font-bold text-ink-heading">{typingMsg}</span>
                      {selectedOption !== null && <Button onClick={handleNext}>Next →</Button>}
                    </div>
                    {currentQuestion.example_ja && selectedOption !== null && (
                      <div className="mt-2 rounded-xl bg-ivory/85 px-3 py-2 text-xs">
                        <div className="font-jp font-bold text-ink-heading">{currentQuestion.example_ja}</div>
                        <div className="text-ink-secondary">{currentQuestion.example_en}</div>
                      </div>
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
                    className={`mt-6 space-y-2 rounded-2xl border p-4 ${
                      selectedOption === currentQuestion.correct_answer
                        ? "border-sage-border bg-sage"
                        : "border-tulip-border bg-tulip"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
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
                          {currentQuestion.word} ({currentQuestion.reading}) ={" "}
                          {currentQuestion.meaning}
                        </span>
                      </div>
                      <Button onClick={handleNext}>Next →</Button>
                    </div>
                    {currentQuestion.example_ja && (
                      <div className="rounded-xl bg-ivory/85 px-3 py-2 text-xs">
                        <div className="font-jp font-bold text-ink-heading">{currentQuestion.example_ja}</div>
                        <div className="text-ink-secondary">{currentQuestion.example_en}</div>
                      </div>
                    )}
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
