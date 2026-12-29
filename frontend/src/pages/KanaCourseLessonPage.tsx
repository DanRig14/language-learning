import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  checkKanaPracticeAnswer,
  completeKanaCourseLesson,
  fetchKanaCourseLesson,
  updateKanaPreferences,
  type KanaAssessmentSubmitResult,
  type KanaCourseCharacter,
  type KanaCourseLessonDetail,
  type KanaExercise,
  type KanaPracticeCheckResult,
  type KanaScript,
} from "../api/kana";
import {
  KanaMnemonicIllustration,
  getKanaMnemonicInfo,
} from "../components/kana/KanaMnemonicIllustration";
import { playTulumiJapanese } from "../utils/tulumiAudio";
import { useTulumiAudioState } from "../utils/useTulumiAudioState";
import { Badge, Button, Card, LoadingState } from "../components/ui/Primitives";
import {
  KeyBadge,
  ShortcutsHelpModal,
  ShortcutsHintBar,
} from "../components/ui/KeyboardShortcutsUI";
import { useLearningShortcuts } from "../hooks/useLearningShortcuts";
import { playFeedbackChime } from "../utils/tulumiSfx";

type LessonSlide =
  | {
      key: string;
      phase: "review";
      phaseLabel: string;
      type: "vowel_warmup";
      vowels: KanaCourseCharacter[];
    }
  | {
      key: string;
      phase: "review";
      phaseLabel: string;
      type: "prev_review_quiz";
      exercise: KanaExercise;
      qNum: number;
      qTotal: number;
    }
  | {
      key: string;
      phase: "teach";
      phaseLabel: string;
      type: "char_teach";
      character: KanaCourseCharacter;
      charIndex: number;
      charTotal: number;
      groupLabel: string;
    }
  | {
      key: string;
      phase: "teach";
      phaseLabel: string;
      type: "char_quiz";
      character: KanaCourseCharacter;
      exercise: KanaExercise;
      qNum: number;
      qTotal: number;
      charIndex: number;
      charTotal: number;
    }
  | {
      key: string;
      phase: "vocab";
      phaseLabel: string;
      type: "vocab_teach";
    }
  | {
      key: string;
      phase: "vocab";
      phaseLabel: string;
      type: "vocab_quiz";
      exercise: KanaExercise;
    }
  | {
      key: string;
      phase: "final";
      phaseLabel: string;
      type: "final_quiz";
      exercise: KanaExercise;
      qNum: number;
      qTotal: number;
    }
  | {
      key: string;
      phase: "complete";
      phaseLabel: string;
      type: "complete";
    };

export function KanaCourseLessonPage() {
  const { script, slug } = useParams<{ script: string; slug: string }>();
  const navigate = useNavigate();

  const validScript: KanaScript =
    script === "katakana" ? "katakana" : "hiragana";
  const scriptLabel = validScript === "hiragana" ? "Hiragana" : "Katakana";

  const [lesson, setLesson] = useState<KanaCourseLessonDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showRomaji, setShowRomaji] = useState(true);
  const audioState = useTulumiAudioState();

  // Linear step-by-step slide state
  const [slideIdx, setSlideIdx] = useState(0);
  const [feedback, setFeedback] = useState<KanaPracticeCheckResult | null>(null);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showHintMnemonic, setShowHintMnemonic] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Final 6-question review score & completion state
  const [finalCorrect, setFinalCorrect] = useState(0);
  const [completing, setCompleting] = useState(false);
  const [completeResult, setCompleteResult] =
    useState<KanaAssessmentSubmitResult | null>(null);
  const [reviewChar, setReviewChar] = useState<KanaCourseCharacter | null>(null);

  async function loadLesson() {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchKanaCourseLesson(validScript, slug);
      setLesson(data);
      setShowRomaji(data.show_kana_romaji);
      setSlideIdx(0);
      setFeedback(null);
      setSelectedOption(null);
      setShowHintMnemonic(false);
      setFinalCorrect(0);
      setCompleteResult(null);
      setReviewChar(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load lesson");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadLesson();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validScript, slug]);

  async function handleToggleRomaji() {
    const next = !showRomaji;
    setShowRomaji(next);
    try {
      await updateKanaPreferences(next);
    } catch {
      // keep responsive
    }
  }

  function speakKana(text: string, isWord = false) {
    void playTulumiJapanese({
      text,
      reading: text,
      audioType: isWord ? "word" : "character",
      rate: 0.9,
    });
  }

  // Lookup map for revisiting mnemonics during feedback or completion
  const charLookup = useMemo(() => {
    const map = new Map<string, KanaCourseCharacter>();
    if (!lesson) return map;
    for (const c of lesson.characters) map.set(c.kana, c);
    for (const c of lesson.vowel_review ?? []) {
      if (!map.has(c.kana)) map.set(c.kana, c);
    }
    return map;
  }, [lesson]);

  // Build the exact alternating Teach -> Questions -> Teach -> Questions slide deck
  const slides: LessonSlide[] = useMemo(() => {
    if (!lesson) return [];
    const list: LessonSlide[] = [];

    if (lesson.is_vocab_unit) {
      list.push({
        key: "vocab-unit-teach",
        phase: "vocab",
        phaseLabel: "Vocabulary Unit",
        type: "vocab_teach",
      });
      lesson.assessment_questions.forEach((ex, i) => {
        list.push({
          key: `final-${ex.id}-${i}`,
          phase: "final",
          phaseLabel: `Final Review (${i + 1}/${lesson.assessment_questions.length})`,
          type: "final_quiz",
          exercise: ex,
          qNum: i + 1,
          qTotal: lesson.assessment_questions.length,
        });
      });
      list.push({
        key: "complete",
        phase: "complete",
        phaseLabel: "Lesson Complete",
        type: "complete",
      });
      return list;
    }

    // Step 1: Previous-lesson review (3Q for Lesson 2+) OR 5-vowel warm-up (Lesson 1)
    const prevQs = lesson.prev_review_questions ?? [];
    if (prevQs.length > 0) {
      prevQs.forEach((ex, i) => {
        list.push({
          key: `prev-${ex.id}-${i}`,
          phase: "review",
          phaseLabel: `Warm-Up Review (${i + 1}/${prevQs.length})`,
          type: "prev_review_quiz",
          exercise: ex,
          qNum: i + 1,
          qTotal: prevQs.length,
        });
      });
    } else if ((lesson.vowel_review ?? []).length > 0) {
      list.push({
        key: "vowel-warmup",
        phase: "review",
        phaseLabel: "Vowel Warm-Up",
        type: "vowel_warmup",
        vowels: lesson.vowel_review ?? [],
      });
    }

    // Steps 2..N: Teach 1 kana -> 1-2 immediate questions -> Teach next kana -> ...
    const charSteps =
      lesson.char_steps && lesson.char_steps.length > 0
        ? lesson.char_steps
        : lesson.characters.map((character) => ({ character, questions: [] }));

    const totalChars = charSteps.length;
    charSteps.forEach((stepItem, idx) => {
      const groupLabel =
        totalChars <= 5
          ? `New Kana ${idx + 1} of ${totalChars}`
          : idx < 5
            ? `Group 1 · Kana ${idx + 1} of ${totalChars}`
            : `Group 2 · Kana ${idx + 1} of ${totalChars}`;

      list.push({
        key: `teach-${stepItem.character.kana}-${idx}`,
        phase: "teach",
        phaseLabel: `Learn ${stepItem.character.kana} (${idx + 1}/${totalChars})`,
        type: "char_teach",
        character: stepItem.character,
        charIndex: idx,
        charTotal: totalChars,
        groupLabel,
      });

      stepItem.questions.forEach((ex, qi) => {
        list.push({
          key: `charq-${stepItem.character.kana}-${ex.id}-${qi}`,
          phase: "teach",
          phaseLabel: `Practice ${stepItem.character.kana} (${qi + 1}/${stepItem.questions.length})`,
          type: "char_quiz",
          character: stepItem.character,
          exercise: ex,
          qNum: qi + 1,
          qTotal: stepItem.questions.length,
          charIndex: idx,
          charTotal: totalChars,
        });
      });
    });

    // Step: 3 Simple Vocabulary Words + 1 Vocabulary Recognition Question
    if (lesson.vocab.length > 0) {
      list.push({
        key: "vocab-teach",
        phase: "vocab",
        phaseLabel: `Vocabulary (${lesson.vocab.length} words)`,
        type: "vocab_teach",
      });
      const vq = lesson.vocab_exercises[0];
      if (vq) {
        list.push({
          key: `vocab-quiz-${vq.id}`,
          phase: "vocab",
          phaseLabel: "Vocabulary Check",
          type: "vocab_quiz",
          exercise: vq,
        });
      }
    }

    // Final 6 Randomized Kana Questions
    const finalQs = lesson.assessment_questions;
    finalQs.forEach((ex, i) => {
      list.push({
        key: `final-${ex.id}-${i}`,
        phase: "final",
        phaseLabel: `Final Review (${i + 1}/${finalQs.length})`,
        type: "final_quiz",
        exercise: ex,
        qNum: i + 1,
        qTotal: finalQs.length,
      });
    });

    list.push({
      key: "complete",
      phase: "complete",
      phaseLabel: "Lesson Complete",
      type: "complete",
    });

    return list;
  }, [lesson]);

  const currentSlide = slides[slideIdx];
  const progressPct =
    slides.length > 1
      ? Math.min(100, Math.round((slideIdx / (slides.length - 1)) * 100))
      : 0;

  async function saveLessonCompletion(correctCount: number) {
    if (!lesson) return;
    setCompleting(true);
    try {
      const total = lesson.assessment_questions.length;
      const score = total > 0 ? Math.round((correctCount / total) * 100) : 100;
      const res = await completeKanaCourseLesson(validScript, lesson.slug, score);
      playFeedbackChime("complete");
      setCompleteResult(res);
      setLesson((prev) =>
        prev
          ? {
              ...prev,
              completed: true,
              status: "completed",
              best_score: res.best_score,
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save progress");
    } finally {
      setCompleting(false);
    }
  }

  function goToSlide(nextIdx: number, updatedFinalCorrect?: number) {
    setFeedback(null);
    setSelectedOption(null);
    setShowHintMnemonic(false);
    const bounded = Math.max(0, Math.min(slides.length - 1, nextIdx));
    setSlideIdx(bounded);
    const target = slides[bounded];
    if (target?.type === "complete") {
      void saveLessonCompletion(updatedFinalCorrect ?? finalCorrect);
    }
  }

  async function handleAnswer(ex: KanaExercise, option: string) {
    if (!lesson || busy || feedback) return;
    setBusy(true);
    setSelectedOption(option);
    try {
      const res = await checkKanaPracticeAnswer(validScript, lesson.slug, {
        exercise_id: ex.id,
        kind: ex.kind,
        target_kana: ex.target_kana,
        user_answer: option,
      });
      setFeedback(res);
      playFeedbackChime(res.is_correct ? "correct" : "incorrect");
      if (currentSlide?.type === "final_quiz" && res.is_correct) {
        setFinalCorrect((c) => c + 1);
      }
      speakKana(ex.audio_text, ex.is_vocab);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check answer");
    } finally {
      setBusy(false);
    }
  }

  function jumpToFinalReview() {
    const firstFinalIdx = slides.findIndex((s) => s.type === "final_quiz");
    if (firstFinalIdx >= 0) {
      setFinalCorrect(0);
      setCompleteResult(null);
      goToSlide(firstFinalIdx, 0);
    }
  }

  const isQuizSlide =
    currentSlide?.type === "prev_review_quiz" ||
    currentSlide?.type === "char_quiz" ||
    currentSlide?.type === "vocab_quiz" ||
    currentSlide?.type === "final_quiz";
  const activeExercise = isQuizSlide ? currentSlide.exercise : null;
  const activeAudioText =
    activeExercise?.audio_text ??
    (currentSlide?.type === "char_teach" ? currentSlide.character.kana : null);
  const canToggleHintOnSlide =
    currentSlide?.type === "char_quiz" ||
    (Boolean(feedback) &&
      (currentSlide?.type === "prev_review_quiz" ||
        currentSlide?.type === "final_quiz"));

  useLearningShortcuts({
    enabled: Boolean(lesson && !loading),
    isModalOpen: shortcutsOpen,
    optionCount: isQuizSlide && activeExercise ? activeExercise.options.length : 0,
    feedbackVisible: Boolean(isQuizSlide && feedback),
    canContinueWhenNoFeedback:
      currentSlide?.type === "vowel_warmup" ||
      currentSlide?.type === "char_teach" ||
      currentSlide?.type === "vocab_teach",
    isBusy: busy || completing,
    onSelectOption: (idx) => {
      if (isQuizSlide && activeExercise && !feedback && !busy) {
        const opt = activeExercise.options[idx];
        if (opt !== undefined) void handleAnswer(activeExercise, opt);
      }
    },
    onContinue: () => {
      if (slideIdx + 1 < slides.length) goToSlide(slideIdx + 1);
    },
    onReplayAudio: activeAudioText
      ? () => speakKana(activeAudioText, Boolean(activeExercise?.is_vocab))
      : undefined,
    onToggleHint: canToggleHintOnSlide
      ? () => setShowHintMnemonic((v) => !v)
      : undefined,
    onPrev:
      !isQuizSlide && slideIdx > 0 ? () => goToSlide(slideIdx - 1) : undefined,
    onNext:
      !isQuizSlide &&
      currentSlide?.type !== "complete" &&
      slideIdx + 1 < slides.length
        ? () => goToSlide(slideIdx + 1)
        : undefined,
    onEscape: () => {
      if (shortcutsOpen) setShortcutsOpen(false);
      else navigate(`/kana/${validScript}`);
    },
    onToggleHelp: () => setShortcutsOpen((v) => !v),
  });

  function renderQuizCard(
    badgeText: string,
    subLabel: string,
    ex: KanaExercise,
    options: {
      allowPreAnswerMnemonic?: KanaCourseCharacter;
      allowPostAnswerMnemonic?: KanaCourseCharacter | undefined;
      nextLabel: string;
    }
  ) {
    const isKanaOptions =
      ex.kind === "audio_to_kana" ||
      ex.kind === "sound_to_kana" ||
      ex.kind === "lookalike_pick";

    const hintChar =
      options.allowPreAnswerMnemonic ??
      (feedback ? options.allowPostAnswerMnemonic : undefined);

    return (
      <Card tone="ivory" className="space-y-4 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <Badge tone="dusty">{badgeText}</Badge>
          <span className="text-xs font-bold text-ink-secondary">{subLabel}</span>
        </div>

        <p className="text-center text-base font-extrabold text-ink-heading sm:text-lg">
          {showRomaji ? ex.prompt : ex.prompt_without_romaji}
        </p>

        {/* Prompt Display + Audio */}
        <div className="flex flex-col items-center gap-2.5">
          {(ex.kind === "kana_to_sound" || ex.kind === "vocab_read") && (
            <div className="rounded-2xl border border-bluejp-soft bg-bluejp-pale/60 px-7 py-3.5 font-jp text-6xl font-extrabold text-ink-heading">
              {ex.target_kana}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => speakKana(ex.audio_text, ex.is_vocab)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-5 text-sm font-extrabold text-ink-heading shadow-sm transition ${
                audioState.isPlaying && audioState.activeText === ex.audio_text
                  ? "border-slatejp bg-dusty"
                  : "border-dusty-border bg-cream hover:bg-bluejp-pale"
              }`}
            >
              {audioState.isLoading && audioState.activeText === ex.audio_text
                ? "🔊 Loading..."
                : audioState.isPlaying && audioState.activeText === ex.audio_text
                  ? "🔊 Playing..."
                  : "🔊 Listen"}
            </button>

            {/* Optional mnemonic hint toggle:
                - Available during immediate char_quiz practice (pre-answer)
                - Hidden by default during prev_review & final_quiz (only available after answering) */}
            {hintChar && (
              <button
                type="button"
                onClick={() => setShowHintMnemonic((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-warmgray bg-cream px-3.5 text-xs font-extrabold text-ink-secondary transition hover:border-slatejp hover:text-ink-heading"
              >
                {showHintMnemonic ? "Hide Mnemonic" : "💡 Mnemonic Hint"}
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Mnemonic Reminder Card */}
        {hintChar && showHintMnemonic && (
          <div className="flex items-center gap-3 rounded-2xl border border-bluejp-soft bg-cream p-3">
            <KanaMnemonicIllustration kana={hintChar.kana} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-dusty-deep">
                Memory Cue · {hintChar.kana}
                {showRomaji ? ` (${hintChar.romaji})` : ""}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-heading">
                {hintChar.mnemonic}
              </p>
            </div>
          </div>
        )}

        {/* Answer Options Grid */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          {ex.options.map((opt, optIdx) => {
            const isCorrectOpt = feedback && opt === feedback.expected_answer;
            const isWrongPicked =
              feedback &&
              !feedback.is_correct &&
              selectedOption === opt &&
              opt !== feedback.expected_answer;

            return (
              <button
                key={opt}
                type="button"
                disabled={Boolean(feedback) || busy}
                onClick={() => void handleAnswer(ex, opt)}
                className={`relative flex min-h-[56px] items-center justify-center rounded-2xl border px-3 py-2.5 text-center transition ${
                  isKanaOptions
                    ? "font-jp text-2xl font-extrabold sm:text-3xl"
                    : "text-base font-extrabold"
                } ${
                  isCorrectOpt
                    ? "border-sage bg-sage-soft text-ink-heading animate-correct-pulse"
                    : isWrongPicked
                      ? "border-terracotta bg-terracotta-soft text-ink-heading animate-incorrect-nudge"
                      : "border-warmgray bg-cream text-ink-heading hover:border-slatejp hover:bg-bluejp-pale"
                }`}
              >
                {!feedback && optIdx < 4 && (
                  <KeyBadge k={String(optIdx + 1)} className="absolute left-2.5 top-2.5" />
                )}
                <span>{opt}</span>
                {isCorrectOpt && (
                  <span aria-label="Correct answer" className="absolute right-2.5 text-sm font-extrabold text-sage-deep">
                    ✓
                  </span>
                )}
                {isWrongPicked && (
                  <span aria-label="Incorrect selection" className="absolute right-2.5 text-sm font-extrabold text-tulip-deep">
                    ✗
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Immediate Feedback Banner */}
        {feedback && (
          <div
            className={`rounded-2xl border p-3 ${
              feedback.is_correct
                ? "border-greenjp-border bg-greenjp-soft text-greenjp-deep"
                : "border-coraljp-border bg-coraljp-soft text-coraljp-text"
            }`}
          >
            <p className="text-sm font-extrabold text-ink-heading">
              {feedback.is_correct
                ? "Correct!"
                : `Not quite — Answer: ${feedback.expected_answer}`}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              {feedback.explanation}
            </p>
            <div className="mt-3 flex justify-end">
              <Button onClick={() => goToSlide(slideIdx + 1)}>
                {options.nextLabel}
              </Button>
            </div>
          </div>
        )}
      </Card>
    );
  }

  return (
    <div className="min-h-dvh-safe bg-cream pb-safe text-ink">
      {/* Compact Sticky Header with Single Lesson Progress Bar */}
      <header
        style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}
        className="sticky top-0 z-20 border-b border-warmgray bg-ivory/95 backdrop-blur"
      >
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-2.5">
          <Link
            to={`/kana/${validScript}`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-warmgray bg-cream px-3 text-xs font-extrabold text-ink-heading hover:bg-bluejp-pale"
          >
            ← {scriptLabel}
          </Link>

          <p className="min-w-0 flex-1 truncate text-center text-xs font-extrabold text-ink-heading sm:text-sm">
            {lesson
              ? `Lesson ${lesson.lesson_number}: ${lesson.title}`
              : `${scriptLabel} Lesson`}
          </p>

          <button
            type="button"
            onClick={() => void handleToggleRomaji()}
            className={`min-h-[40px] shrink-0 rounded-xl border px-3 text-xs font-extrabold transition ${
              !showRomaji
                ? "border-slatejp bg-bluejp-pale text-ink-heading"
                : "border-warmgray bg-cream text-ink-secondary hover:text-ink-heading"
            }`}
          >
            {showRomaji ? "Romaji: ON" : "Romaji: OFF"}
          </button>
        </div>

        {lesson && currentSlide && (
          <div className="mx-auto max-w-3xl px-3 pb-2.5 sm:px-4">
            <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-ink-secondary">
              <span>{currentSlide.phaseLabel}</span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-cream">
              <div
                className="h-full rounded-full bg-dusty transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </header>

      <main
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
        className="mx-auto max-w-3xl px-3 py-2.5 sm:px-4 sm:py-5"
      >
        {error && (
          <Card
            tone="cream"
            className="mb-4 border-terracotta/50 bg-terracotta-soft p-4 text-sm font-semibold text-ink-heading"
          >
            <p>{error}</p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => void loadLesson()}>
                Retry
              </Button>
              <Link to={`/kana/${validScript}`}>
                <Button size="sm" variant="ghost">
                  Back to {scriptLabel}
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {loading || !lesson || !currentSlide ? (
          <LoadingState message={`Loading ${scriptLabel} lesson...`} />
        ) : (
          <>
            {/* LESSON 1: QUICK 5-VOWEL WARM-UP */}
            {currentSlide.type === "vowel_warmup" && (
              <Card tone="ivory" className="space-y-4 p-4 sm:p-6">
                <div>
                  <Badge tone="sage">Step 1 · Quick Vowel Warm-Up</Badge>
                  <h2 className="mt-2 text-lg font-extrabold text-ink-heading sm:text-xl">
                    Meet the 5 {scriptLabel} Vowels
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-secondary sm:text-sm">
                    Every Japanese syllable builds on these 5 pure vowel sounds. Tap each one to hear it, then we&apos;ll learn and practice them one by one.
                  </p>
                </div>

                <div className="grid grid-cols-5 gap-2 sm:gap-3">
                  {currentSlide.vowels.map((v) => (
                    <button
                      key={v.kana}
                      type="button"
                      onClick={() => speakKana(v.kana, false)}
                      className={`flex min-h-[86px] flex-col items-center justify-center rounded-2xl border p-2 text-center transition ${
                        audioState.isPlaying && audioState.activeText === v.kana
                          ? "border-slatejp bg-dusty shadow-sm"
                          : "border-bluejp-soft bg-cream hover:border-slatejp hover:bg-bluejp-pale"
                      }`}
                    >
                      <span className="font-jp text-3xl font-extrabold text-ink-heading sm:text-4xl">
                        {v.kana}
                      </span>
                      {showRomaji && (
                        <span className="mt-1 text-xs font-extrabold text-dusty-deep">
                          {v.romaji}
                        </span>
                      )}
                      <span className="mt-0.5 text-[10px] text-ink-muted">🔊</span>
                    </button>
                  ))}
                </div>

                <div className="flex justify-end pt-1">
                  <Button onClick={() => goToSlide(slideIdx + 1)}>
                    Start Learning Kana →
                  </Button>
                </div>
              </Card>
            )}

            {/* LESSON 2+: 3 RANDOMIZED PREVIOUS-LESSON REVIEW QUESTIONS (MNEMONICS HIDDEN) */}
            {currentSlide.type === "prev_review_quiz" &&
              renderQuizCard(
                `Warm-Up Review · ${currentSlide.qNum} / ${currentSlide.qTotal}`,
                "Previous Lesson Recall",
                currentSlide.exercise,
                {
                  allowPostAnswerMnemonic: charLookup.get(
                    currentSlide.exercise.target_kana
                  ),
                  nextLabel:
                    currentSlide.qNum < currentSlide.qTotal
                      ? "Next Review Question →"
                      : "Start New Kana →",
                }
              )}

            {/* TEACH SINGLE CHARACTER (WITH COLORFUL MNEMONIC ILLUSTRATION) */}
            {currentSlide.type === "char_teach" && (
              <Card tone="ivory" className="space-y-4 p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="dusty">{currentSlide.groupLabel}</Badge>
                  <span className="text-xs font-bold text-ink-muted">
                    Learn, then practice immediately
                  </span>
                </div>

                {/* Prominent Kana + Colorful Mnemonic Illustration Side by Side */}
                <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-bluejp-soft bg-bluejp-pale/45 px-4 py-4 sm:flex-row sm:gap-8 sm:py-6">
                  <div className="flex flex-col items-center text-center">
                    <span className="font-jp text-7xl font-extrabold leading-none text-ink-heading sm:text-8xl">
                      {currentSlide.character.kana}
                    </span>
                    {showRomaji && (
                      <span className="mt-2.5 rounded-full border border-dusty-border bg-ivory px-4 py-0.5 text-base font-extrabold text-ink-heading sm:text-lg">
                        {currentSlide.character.romaji}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => speakKana(currentSlide.character.kana, false)}
                      className={`mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-5 text-sm font-extrabold text-ink-heading shadow-sm transition ${
                        audioState.isPlaying &&
                        audioState.activeText === currentSlide.character.kana
                          ? "border-slatejp bg-dusty"
                          : "border-slatejp/40 bg-ivory hover:bg-cream"
                      }`}
                    >
                      {audioState.isLoading &&
                      audioState.activeText === currentSlide.character.kana
                        ? "🔊 Loading..."
                        : audioState.isPlaying &&
                            audioState.activeText === currentSlide.character.kana
                          ? "🔊 Playing..."
                          : "🔊 Listen"}
                    </button>
                  </div>

                  {/* Original Colorful Mnemonic Illustration */}
                  <div className="flex flex-col items-center">
                    <KanaMnemonicIllustration
                      kana={currentSlide.character.kana}
                      size="md"
                    />
                  </div>
                </div>

                {audioState.error && (
                  <p className="text-center text-xs font-semibold text-ink-secondary">
                    {audioState.error}
                  </p>
                )}

                {/* Mnemonic & Pronunciation Cards */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div
                    data-testid="kana-mnemonic-card"
                    className="rounded-2xl border border-warmgray bg-cream p-3.5"
                  >
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-dusty-deep">
                      Mnemonic:{" "}
                      {getKanaMnemonicInfo(currentSlide.character.kana)?.title ??
                        "Memory Cue"}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-heading sm:text-sm">
                      {currentSlide.character.mnemonic}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-warmgray bg-cream p-3.5">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-dusty-deep">
                      Pronunciation
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-heading sm:text-sm">
                      {currentSlide.character.sound_tip}
                    </p>
                  </div>
                </div>

                {/* Lookalikes Comparison */}
                {currentSlide.character.lookalikes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-warmgray bg-cream px-3 py-2.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-dusty-deep">
                      Watch out:
                    </span>
                    <span className="rounded-lg border border-slatejp bg-bluejp-pale px-2.5 py-0.5 font-jp text-lg font-extrabold text-ink-heading">
                      {currentSlide.character.kana}
                    </span>
                    <span className="text-xs font-bold text-ink-muted">vs</span>
                    {currentSlide.character.lookalikes.map((la) => (
                      <button
                        key={la}
                        type="button"
                        onClick={() => speakKana(la, false)}
                        className="min-h-[36px] rounded-lg border border-warmgray bg-ivory px-2.5 py-0.5 font-jp text-lg font-bold text-ink-heading hover:bg-bluejp-pale"
                      >
                        {la} 🔊
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  {slideIdx > 0 ? (
                    <Button
                      variant="outline"
                      onClick={() => goToSlide(slideIdx - 1)}
                    >
                      ← Back
                    </Button>
                  ) : (
                    <span />
                  )}
                  <Button onClick={() => goToSlide(slideIdx + 1)}>
                    Practice {currentSlide.character.kana} →
                  </Button>
                </div>
              </Card>
            )}

            {/* IMMEDIATE 1-2 QUESTIONS FOR THE JUST-TAUGHT CHARACTER */}
            {currentSlide.type === "char_quiz" &&
              renderQuizCard(
                `Quick Check · ${currentSlide.character.kana} (${currentSlide.qNum}/${currentSlide.qTotal})`,
                `Kana ${currentSlide.charIndex + 1} of ${currentSlide.charTotal}`,
                currentSlide.exercise,
                {
                  allowPreAnswerMnemonic: currentSlide.character,
                  allowPostAnswerMnemonic: currentSlide.character,
                  nextLabel:
                    currentSlide.qNum < currentSlide.qTotal
                      ? "Next Question →"
                      : currentSlide.charIndex + 1 < currentSlide.charTotal
                        ? "Next New Kana →"
                        : lesson.vocab.length > 0
                          ? "Continue to Vocabulary →"
                          : "Start Final 6Q Review →",
                }
              )}

            {/* VOCABULARY TEACH (3 SIMPLE WORDS USING ONLY LEARNED KANA) */}
            {currentSlide.type === "vocab_teach" && (
              <Card tone="ivory" className="space-y-4 p-4 sm:p-6">
                <div>
                  <Badge tone="sage">
                    {lesson.is_vocab_unit
                      ? "Final Vocabulary Unit"
                      : "Quick Vocabulary"}
                  </Badge>
                  <h2 className="mt-2 text-lg font-extrabold text-ink-heading sm:text-xl">
                    {lesson.is_vocab_unit
                      ? `Read ${lesson.vocab.length} Everyday ${scriptLabel} Words`
                      : `${lesson.vocab.length} Simple Words Using Your Learned Kana`}
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-secondary sm:text-sm">
                    Tap the speaker to hear each word read naturally.
                  </p>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  {lesson.vocab.map((v) => (
                    <div
                      key={v.word}
                      className="flex flex-col justify-between rounded-2xl border border-bluejp-soft bg-cream p-3.5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-jp text-3xl font-extrabold text-ink-heading">
                            {v.word}
                          </p>
                          <button
                            type="button"
                            onClick={() => speakKana(v.word, true)}
                            className="min-h-[38px] rounded-xl border border-warmgray bg-ivory px-2.5 text-xs font-extrabold text-ink-heading hover:bg-bluejp-pale"
                            aria-label={`Play ${v.word}`}
                          >
                            🔊
                          </button>
                        </div>
                        {showRomaji && (
                          <p className="mt-0.5 text-xs font-bold text-dusty-deep">
                            {v.romaji}
                          </p>
                        )}
                        <p className="mt-1.5 text-sm font-extrabold text-ink-heading">
                          {v.meaning}
                        </p>
                      </div>
                      {showRomaji && (
                        <p className="mt-2 border-t border-warmgray pt-1.5 text-[11px] text-ink-secondary">
                          {v.breakdown}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex justify-end pt-1">
                  <Button onClick={() => goToSlide(slideIdx + 1)}>
                    {lesson.is_vocab_unit
                      ? `Start Final Review (${lesson.assessment_questions.length}Q) →`
                      : lesson.vocab_exercises.length > 0
                        ? "Quick Vocabulary Question →"
                        : `Start Final Review (${lesson.assessment_questions.length}Q) →`}
                  </Button>
                </div>
              </Card>
            )}

            {/* 1 SHORT VOCABULARY RECOGNITION QUESTION */}
            {currentSlide.type === "vocab_quiz" &&
              renderQuizCard(
                "Vocabulary Check",
                "1 Quick Question",
                currentSlide.exercise,
                {
                  nextLabel: `Start Final Review (${lesson.assessment_questions.length}Q) →`,
                }
              )}

            {/* FINAL 6 RANDOMIZED KANA QUESTIONS (MNEMONICS HIDDEN BY DEFAULT) */}
            {currentSlide.type === "final_quiz" &&
              renderQuizCard(
                `Final Review · ${currentSlide.qNum} / ${currentSlide.qTotal}`,
                "Independent Recall",
                currentSlide.exercise,
                {
                  allowPostAnswerMnemonic: charLookup.get(
                    currentSlide.exercise.target_kana
                  ),
                  nextLabel:
                    currentSlide.qNum < currentSlide.qTotal
                      ? "Next Question →"
                      : completing
                        ? "Saving Progress..."
                        : "Finish Lesson →",
                }
              )}

            {/* COMPLETION SCREEN + MNEMONIC REVISIT GRID */}
            {currentSlide.type === "complete" && (
              <Card tone="ivory" className="space-y-4 p-4 sm:p-6">
                <div className="rounded-2xl border border-sage bg-sage-soft p-5 text-center">
                  <Badge tone="sage">
                    Lesson {lesson.lesson_number} Complete!
                  </Badge>
                  <h2 className="mt-2 text-2xl font-extrabold text-ink-heading">
                    Final Review: {finalCorrect} /{" "}
                    {lesson.assessment_questions.length} Correct
                  </h2>
                  {completeResult && completeResult.xp_gained > 0 && (
                    <p className="mt-1 text-sm font-bold text-ink-secondary">
                      +{completeResult.xp_gained} XP earned · Progress saved
                    </p>
                  )}
                </div>

                {lesson.characters.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-xs font-bold text-ink-secondary">
                      Tap any character to hear it and revisit its mnemonic:
                    </p>
                    <div className="grid grid-cols-5 gap-2">
                      {lesson.characters.map((ch) => {
                        const isSelected = reviewChar?.kana === ch.kana;
                        return (
                          <button
                            key={ch.kana}
                            type="button"
                            onClick={() => {
                              setReviewChar(ch);
                              speakKana(ch.kana, false);
                            }}
                            className={`flex flex-col items-center rounded-xl border p-2 text-center transition ${
                              isSelected
                                ? "border-slatejp bg-bluejp-pale shadow-sm"
                                : "border-warmgray bg-cream hover:border-slatejp hover:bg-bluejp-pale"
                            }`}
                          >
                            <span className="font-jp text-2xl font-extrabold text-ink-heading">
                              {ch.kana}
                            </span>
                            {showRomaji && (
                              <span className="text-[11px] font-bold text-dusty-deep">
                                {ch.romaji}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {reviewChar && (
                      <div className="flex items-center gap-3 rounded-2xl border border-bluejp-soft bg-cream p-3.5">
                        <KanaMnemonicIllustration kana={reviewChar.kana} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-ink-heading">
                            {reviewChar.kana}
                            {showRomaji ? ` · ${reviewChar.romaji}` : ""}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
                            {reviewChar.mnemonic}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-2">
                    <Link to={`/kana/${validScript}`}>
                      <Button variant="outline">All {scriptLabel} Lessons</Button>
                    </Link>
                    <Button variant="outline" onClick={jumpToFinalReview}>
                      Retake Final Review
                    </Button>
                  </div>
                  {lesson.next_lesson_slug ? (
                    <Button
                      onClick={() =>
                        navigate(
                          `/kana/${validScript}/lesson/${lesson.next_lesson_slug}`
                        )
                      }
                    >
                      Next Lesson →
                    </Button>
                  ) : (
                    <Link to="/path/island/1/assessment">
                      <Button>Take Kana Island Final Assessment →</Button>
                    </Link>
                  )}
                </div>
              </Card>
            )}
          </>
        )}
      </main>

      {lesson && !loading && (
        <div className="mx-auto max-w-3xl px-3 pb-6 sm:px-4">
          <ShortcutsHintBar
            items={[
              { key: "1–4", label: "Choose" },
              { key: "Space", label: "Continue" },
              { key: "R", label: "Audio" },
              { key: "H", label: "Mnemonic" },
            ]}
            onOpenHelp={() => setShortcutsOpen(true)}
          />
        </div>
      )}

      <ShortcutsHelpModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}
