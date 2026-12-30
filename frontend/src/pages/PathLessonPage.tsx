import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  completePathLesson,
  fetchPathLesson,
  saveLessonSessionState,
  type CompleteLessonResponse,
  type PathLesson,
  type PathLessonDetailResponse,
  type PathLessonExample,
  type PathQuizQuestion,
} from "../api/engagement";
import { logMistake } from "../api/phases";
import { TulumiMark, TulumiMascot } from "../components/brand/TulumiBrand";
import {
  KanaMnemonicIllustration,
  getKanaMnemonicInfo,
} from "../components/kana/KanaMnemonicIllustration";
import { LessonWarmupCard } from "../components/path/LessonWarmupCard";
import {
  Badge,
  Button,
  Card,
  LoadingState,
} from "../components/ui/Primitives";
import {
  CheckIcon,
  CloseIcon,
  VolumeIcon,
} from "../components/ui/TulumiIcons";
import {
  KeyBadge,
  ShortcutsHelpModal,
  ShortcutsHintBar,
} from "../components/ui/KeyboardShortcutsUI";
import { useLearningShortcuts } from "../hooks/useLearningShortcuts";
import { playFeedbackChime } from "../utils/tulumiSfx";

type SlideItem =
  | { kind: "intro" }
  | {
      kind: "info";
      infoIndex: number;
      heading: string;
      body: string;
      highlight?: string;
      bullets: string[];
      tip?: string;
    }
  | { kind: "example"; exampleIndex: number; example: PathLessonExample }
  | { kind: "practice"; practiceIndex: number; question: PathQuizQuestion }
  | { kind: "mini_review" }
  | { kind: "assessment"; assessmentIndex: number; question: PathQuizQuestion }
  | { kind: "completion" };

const QUESTION_TYPE_LABELS: Record<string, string> = {
  multiple_choice: "Multiple Choice",
  character_recognition: "Tap the Right Character",
  kana_recognition: "Kana Recognition",
  kanji_recognition: "Kanji Recognition",
  jp_to_en: "Japanese → English",
  en_to_jp: "English → Japanese",
  fill_blank: "Fill in the Blank",
  particle_selection: "Choose the Particle",
  sentence_order: "Build the Sentence",
  reading_comprehension: "Short Reading",
  matching: "Match Pairs",
  grammar_identification: "Identify the Pattern",
  correct_sentence: "Spot & Fix Error",
};

import { playTulumiJapanese } from "../utils/tulumiAudio";
import { useTulumiAudioState } from "../utils/useTulumiAudioState";

function canUseSpeechSynthesis(): boolean {
  return typeof window !== "undefined";
}

function speakJapanese(text: string, rate = 0.95) {
  if (!text.trim()) return;
  void playTulumiJapanese({ text, rate });
}

/**
 * Interleave Introduction -> [Info Slide / Example Slide -> Practice Question] -> Mini Review -> Final Assessment -> Completion
 * so every lesson alternates teaching and active practice one focused screen at a time.
 */
function buildLessonSlides(lesson: PathLesson): SlideItem[] {
  const slides: SlideItem[] = [{ kind: "intro" }];

  // Break explanation sections into concise info slides
  const infoSlides: Array<Extract<SlideItem, { kind: "info" }>> = [];
  (lesson.explanation_sections ?? []).forEach((sec, sIdx) => {
    const bullets = sec.bullets ?? [];
    if (bullets.length <= 3) {
      infoSlides.push({
        kind: "info",
        infoIndex: infoSlides.length,
        heading: sec.heading,
        body: sec.body,
        bullets,
        tip: lesson.key_points[sIdx] || undefined,
      });
    } else {
      // Split large bullet groups across smaller info cards so no card overwhelms the screen
      for (let i = 0; i < bullets.length; i += 3) {
        const slice = bullets.slice(i, i + 3);
        const isFirst = i === 0;
        infoSlides.push({
          kind: "info",
          infoIndex: infoSlides.length,
          heading: isFirst ? sec.heading : `${sec.heading} (Part ${Math.floor(i / 3) + 1})`,
          body: isFirst ? sec.body : "Focus on each item below and listen to the pronunciation:",
          highlight: slice[0]?.split(/[—=(:]/)[0]?.trim(),
          bullets: slice,
          tip: !isFirst ? lesson.key_points[sIdx] : undefined,
        });
      }
    }
  });

  const examples = lesson.examples ?? [];
  const practice = lesson.practice ?? [];

  // Interleave info slides, worked examples, and practice questions
  let infoPtr = 0;
  let exPtr = 0;
  let prPtr = 0;

  while (infoPtr < infoSlides.length || exPtr < examples.length || prPtr < practice.length) {
    if (infoPtr < infoSlides.length) {
      slides.push(infoSlides[infoPtr]);
      infoPtr += 1;
    }
    if (exPtr < examples.length) {
      slides.push({
        kind: "example",
        exampleIndex: exPtr,
        example: examples[exPtr],
      });
      exPtr += 1;
    }
    if (prPtr < practice.length) {
      slides.push({
        kind: "practice",
        practiceIndex: prPtr,
        question: practice[prPtr],
      });
      prPtr += 1;
    }
    // Once all teaching cards finish, show remaining worked examples interleaved with remaining practice
    if (infoPtr >= infoSlides.length && exPtr >= examples.length && prPtr < practice.length) {
      slides.push({
        kind: "practice",
        practiceIndex: prPtr,
        question: practice[prPtr],
      });
      prPtr += 1;
    }
  }

  slides.push({ kind: "mini_review" });
  slides.push({ kind: "completion" });
  return slides;
}

function StepSentenceOrder({
  q,
  chosen,
  disabled,
  onChange,
}: {
  q: PathQuizQuestion;
  chosen?: string;
  disabled: boolean;
  onChange: (val: string) => void;
}) {
  const tiles = q.tiles ?? [];
  const [picked, setPicked] = useState<number[]>([]);

  useEffect(() => {
    if (!chosen) setPicked([]);
  }, [chosen]);

  function pickTile(idx: number) {
    if (disabled || picked.includes(idx)) return;
    const next = [...picked, idx];
    setPicked(next);
    if (next.length === tiles.length) {
      onChange(next.map((i) => tiles[i]).join(" / "));
    } else {
      onChange("");
    }
  }

  function removeAt(pos: number) {
    if (disabled) return;
    const next = picked.filter((_, i) => i !== pos);
    setPicked(next);
    onChange("");
  }

  return (
    <div className="mt-4 space-y-3">
      <div className="min-h-[56px] rounded-2xl border-2 border-dashed border-bluejp-muted bg-ivory p-3.5">
        {picked.length === 0 ? (
          <span className="text-xs font-medium text-ink-muted">
            Tap tiles in order to construct the Japanese sentence...
          </span>
        ) : (
          <div className="flex flex-wrap gap-2">
            {picked.map((tileIdx, pos) => (
              <button
                key={`${tileIdx}-${pos}`}
                type="button"
                disabled={disabled}
                onClick={() => removeAt(pos)}
                className="rounded-xl border border-slatejp bg-bluejp-pale px-3 py-1.5 font-jp text-sm font-extrabold text-ink-heading shadow-xs"
              >
                {tiles[tileIdx]}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tiles.map((tile, idx) => {
          const used = picked.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              disabled={disabled || used}
              onClick={() => pickTile(idx)}
              className={`rounded-xl border px-3.5 py-2 font-jp text-sm transition ${
                used
                  ? "border-warmgray bg-grayblue/50 text-ink-muted line-through opacity-50"
                  : "border-bluejp-muted bg-ivory font-bold text-ink-heading shadow-xs hover:-translate-y-0.5 hover:bg-bluejp-pale"
              }`}
            >
              {tile}
            </button>
          );
        })}
        {picked.length > 0 && !disabled && (
          <button
            type="button"
            onClick={() => {
              setPicked([]);
              onChange("");
            }}
            className="ml-auto text-xs font-bold text-ink-label hover:underline"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

function StepMatching({
  q,
  chosen,
  disabled,
  onChange,
}: {
  q: PathQuizQuestion;
  chosen?: string;
  disabled: boolean;
  onChange: (val: string) => void;
}) {
  const pairs = q.pairs ?? [];
  const shuffledRight = useMemo(() => {
    const items = pairs.map((p) => p.right);
    if (items.length <= 1) return items;
    const rotated = [...items.slice(1), items[0]];
    if (rotated.length >= 4) {
      return [rotated[1], rotated[0], ...rotated.slice(2).reverse()];
    }
    return rotated;
  }, [pairs]);

  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matched, setMatched] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!chosen) {
      setSelectedLeft(null);
      setMatched({});
    }
  }, [chosen]);

  function handleRight(rightVal: string) {
    if (disabled || !selectedLeft) return;
    const next: Record<string, string> = {};
    for (const [l, r] of Object.entries(matched)) {
      if (r !== rightVal) next[l] = r;
    }
    next[selectedLeft] = rightVal;
    setMatched(next);
    setSelectedLeft(null);

    if (Object.keys(next).length === pairs.length) {
      onChange(pairs.map((p) => `${p.left}=${next[p.left] ?? ""}`).join(" | "));
    } else {
      onChange("");
    }
  }

  return (
    <div className="mt-4 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
            1. Japanese
          </div>
          {pairs.map((p) => {
            const isSel = selectedLeft === p.left;
            const paired = matched[p.left];
            return (
              <button
                key={p.left}
                type="button"
                disabled={disabled}
                onClick={() => setSelectedLeft(p.left)}
                className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left font-jp text-sm transition ${
                  isSel
                    ? "border-slatejp bg-dusty font-extrabold text-ink-heading shadow-xs"
                    : paired
                    ? "border-dusty-border bg-bluejp-pale font-bold text-ink-heading"
                    : "border-bluejp-soft bg-ivory font-semibold text-ink-heading hover:bg-bluejp-pale/50"
                }`}
              >
                <span>{p.left}</span>
                {paired && (
                  <span className="ml-2 truncate text-[11px] font-semibold text-ink-label">
                    → {paired}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
            2. Match Meaning
          </div>
          {shuffledRight.map((rightVal) => {
            const used = Object.values(matched).includes(rightVal);
            return (
              <button
                key={rightVal}
                type="button"
                disabled={disabled}
                onClick={() => handleRight(rightVal)}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-left font-jp text-sm font-semibold transition ${
                  selectedLeft
                    ? "border-dusty bg-cream text-ink-heading hover:bg-bluejp-pale"
                    : used
                    ? "border-bluejp-soft bg-bluejp-mist text-ink-secondary"
                    : "border-bluejp-soft bg-ivory text-ink-heading"
                }`}
              >
                {rightVal}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-ink-secondary">
        <span>
          {Object.keys(matched).length} / {pairs.length} paired
        </span>
        {Object.keys(matched).length > 0 && !disabled && (
          <button
            type="button"
            onClick={() => {
              setSelectedLeft(null);
              setMatched({});
              onChange("");
            }}
            className="font-bold text-ink-label hover:underline"
          >
            Reset Pairs
          </button>
        )}
      </div>
    </div>
  );
}

export function PathLessonPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<PathLessonDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [stepIdx, setStepIdx] = useState(0);
  const [resumedStepBanner, setResumedStepBanner] = useState<number | null>(null);

  // Practice state: track confirmed submission per practice question index for Part E feedback
  const [practiceAnswers, setPracticeAnswers] = useState<Record<number, string>>({});
  const [draftPracticeOption, setDraftPracticeOption] = useState<string>("");
  const [awardedSteps, setAwardedSteps] = useState<number[]>([]);
  const [sessionXpToast, setSessionXpToast] = useState<number>(0);

  // Final Assessment state: one question per screen, NO pre-submission reveal
  const [assessmentAnswers, setAssessmentAnswers] = useState<Record<number, string>>({});
  const [submitResult, setSubmitResult] = useState<CompleteLessonResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Reading toggle on Example slides
  const [showReading, setShowReading] = useState(true);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [showPracticeHint, setShowPracticeHint] = useState(false);

  const speechSupported = useMemo(() => canUseSpeechSynthesis(), []);
  const audioState = useTulumiAudioState();

  const slides = useMemo(() => {
    if (!detail?.lesson) return [];
    return buildLessonSlides(detail.lesson);
  }, [detail]);

  const loadLesson = useCallback(async () => {
    if (!slug) {
      setError("Missing lesson identifier.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPathLesson(slug);
      setDetail(res);
      setSubmitResult(null);
      setSessionXpToast(0);

      const builtSlides = buildLessonSlides(res.lesson);
      const saved = res.session_state;
      if (saved && saved.current_step > 0 && saved.current_step < builtSlides.length) {
        setStepIdx(saved.current_step);
        setResumedStepBanner(saved.current_step);
      } else {
        setStepIdx(0);
        setResumedStepBanner(null);
      }
      setPracticeAnswers(saved?.practice_answers ?? {});
      setAssessmentAnswers(saved?.assessment_answers ?? {});
      setAwardedSteps(saved?.awarded_practice_steps ?? []);
      setDraftPracticeOption("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load lesson.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadLesson();
  }, [loadLesson]);

  const currentSlide = slides[stepIdx] ?? null;

  // Keep draft option synced when navigating between practice slides
  useEffect(() => {
    setShowPracticeHint(false);
    if (currentSlide?.kind === "practice") {
      setDraftPracticeOption(practiceAnswers[currentSlide.practiceIndex] ?? "");
    } else {
      setDraftPracticeOption("");
    }
  }, [stepIdx, currentSlide, practiceAnswers]);

  const persistTimerRef = useRef<number | null>(null);

  const persistProgress = useCallback(
    async (
      nextStep: number,
      nextPractice: Record<number, string>,
      nextAssessment: Record<number, string>,
      newlyAwardedIndex?: number
    ) => {
      if (!detail?.lesson || slides.length === 0) return;
      try {
        const res = await saveLessonSessionState(detail.lesson.slug, {
          current_step: nextStep,
          total_steps: slides.length,
          practice_answers: nextPractice,
          assessment_answers: nextAssessment,
          newly_awarded_practice_index: newlyAwardedIndex ?? null,
        });
        setAwardedSteps(res.session_state.awarded_practice_steps);
        if (res.xp_gained > 0) {
          setSessionXpToast((prev) => prev + res.xp_gained);
        }
      } catch {
        // Non-blocking save; state remains active locally
      }
    },
    [detail, slides.length]
  );

  // Sync mid-lesson state cleanly whenever step advances
  useEffect(() => {
    if (!detail?.lesson || loading || detail.lesson.status === "locked") return;
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = window.setTimeout(() => {
      void persistProgress(stepIdx, practiceAnswers, assessmentAnswers);
    }, 180);
    return () => {
      if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    };
  }, [stepIdx]);

  function goToStep(next: number) {
    const bounded = Math.max(0, Math.min(slides.length - 1, next));
    setStepIdx(bounded);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleExitLesson() {
    if (detail?.lesson && detail.lesson.status !== "locked") {
      await persistProgress(stepIdx, practiceAnswers, assessmentAnswers);
    }
    navigate("/path");
  }

  async function handleCheckPractice(practiceIndex: number, q: PathQuizQuestion) {
    if (!draftPracticeOption) return;
    const isCorrect = draftPracticeOption === q.correct_answer;
    playFeedbackChime(isCorrect ? "correct" : "incorrect");
    const nextPractice = { ...practiceAnswers, [practiceIndex]: draftPracticeOption };
    setPracticeAnswers(nextPractice);

    const shouldAward = isCorrect && !awardedSteps.includes(practiceIndex);
    if (!isCorrect && detail?.lesson) {
      const qType = q.question_type || "grammar";
      const mappedType =
        qType.includes("kana") || qType.includes("character")
          ? "kana"
          : qType.includes("kanji")
          ? "kanji"
          : qType.includes("jp_to_en") || qType.includes("en_to_jp")
          ? "sentence"
          : "grammar";
      void logMistake({
        item_type: mappedType,
        item_key: `lesson:${detail.lesson.slug}:p${practiceIndex}`,
        source_item_id: `${detail.lesson.slug}:p${practiceIndex}`,
        prompt: q.question,
        japanese: q.reading_hint || q.correct_answer,
        reading: q.reading_hint || "",
        expected_answer: q.correct_answer,
        user_answer: draftPracticeOption,
        explanation: q.explanation || "",
        jlpt_level: detail.chapter_number <= 8 ? 5 : 4,
        category: detail.lesson.slug,
      }).catch(() => {
        /* non-blocking: never interrupt lesson flow if logging fails */
      });
    }
    await persistProgress(
      stepIdx,
      nextPractice,
      assessmentAnswers,
      shouldAward ? practiceIndex : undefined
    );
  }

  function handleRetryPractice(practiceIndex: number) {
    const next = { ...practiceAnswers };
    delete next[practiceIndex];
    setPracticeAnswers(next);
    setDraftPracticeOption("");
  }

  async function handleCompleteLessonFromReview() {
    if (!detail?.lesson || submitting) return;
    const practiceList = detail.lesson.practice ?? [];
    setSubmitting(true);
    try {
      const right = practiceList.filter(
        (q, idx) => practiceAnswers[idx] === q.correct_answer
      ).length;
      const score =
        practiceList.length > 0
          ? Math.round((right / practiceList.length) * 100)
          : 100;
      const passedTypes = Array.from(
        new Set([
          ...practiceList
            .filter((q, idx) => practiceAnswers[idx] === q.correct_answer)
            .map((q) => q.question_type),
          ...(detail.lesson.quiz ?? [])
            .filter((q, idx) => assessmentAnswers[idx] === q.correct_answer)
            .map((q) => q.question_type),
        ])
      );
      const missedItems = [
        ...practiceList
          .map((q, idx) => ({ q, user: practiceAnswers[idx] ?? "" }))
          .filter(({ q, user }) => user && user !== q.correct_answer),
        ...(detail.lesson.quiz ?? [])
          .map((q, idx) => ({ q, user: assessmentAnswers[idx] ?? "" }))
          .filter(({ q, user }) => user && user !== q.correct_answer),
      ].slice(0, 12).map(({ q, user }) => ({
        prompt: q.question,
        expected_answer: q.correct_answer,
        user_answer: user,
        question_type: q.question_type,
        reading: q.reading_hint ?? "",
        explanation: q.explanation,
      }));
      const res = await completePathLesson(detail.lesson.slug, score, {
        question_types_passed: passedTypes,
        missed_questions: missedItems,
      });
      playFeedbackChime("complete");
      setSubmitResult(res);
      goToStep(slides.length - 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not complete lesson."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const lesson = detail?.lesson ?? null;
  const totalLessonSteps = Math.max(1, slides.length - 1);
  const progressPct = Math.min(100, Math.round((stepIdx / totalLessonSteps) * 100));

  const assessmentQuestions = lesson?.quiz ?? [];
  const missedAssessmentItems = useMemo(() => {
    if (!submitResult || !lesson) return [];
    return assessmentQuestions
      .map((q, idx) => ({ q, idx, userAns: assessmentAnswers[idx] || "" }))
      .filter((item) => item.userAns !== item.q.correct_answer);
  }, [submitResult, lesson, assessmentQuestions, assessmentAnswers]);

  const practiceCorrectCount = useMemo(() => {
    const list = lesson?.practice ?? [];
    return list.filter((q, idx) => practiceAnswers[idx] === q.correct_answer).length;
  }, [lesson, practiceAnswers]);

  const activePracticeQ =
    currentSlide?.kind === "practice" ? currentSlide.question : null;
  const isPracticeMc =
    Boolean(activePracticeQ) &&
    activePracticeQ?.question_type !== "sentence_order" &&
    activePracticeQ?.question_type !== "matching";
  const isPracticeSubmitted =
    currentSlide?.kind === "practice" &&
    Boolean(practiceAnswers[currentSlide.practiceIndex]);

  useLearningShortcuts({
    enabled: Boolean(lesson && !loading && lesson.status !== "locked"),
    isModalOpen: shortcutsOpen,
    optionCount: isPracticeMc ? activePracticeQ?.options.length ?? 0 : 0,
    hasSelectedAnswer: Boolean(
      currentSlide?.kind === "practice" && !isPracticeSubmitted && draftPracticeOption
    ),
    feedbackVisible: isPracticeSubmitted,
    canContinueWhenNoFeedback:
      currentSlide?.kind === "intro" ||
      currentSlide?.kind === "info" ||
      currentSlide?.kind === "example",
    isBusy: submitting,
    onSelectOption: (idx) => {
      if (currentSlide?.kind === "practice" && !isPracticeSubmitted && activePracticeQ) {
        const opt = activePracticeQ.options[idx];
        if (opt !== undefined) setDraftPracticeOption(opt);
      }
    },
    onSubmit: () => {
      if (
        currentSlide?.kind === "practice" &&
        !isPracticeSubmitted &&
        draftPracticeOption &&
        activePracticeQ
      ) {
        void handleCheckPractice(currentSlide.practiceIndex, activePracticeQ);
      }
    },
    onContinue: () => {
      if (stepIdx + 1 < slides.length) goToStep(stepIdx + 1);
    },
    onReplayAudio:
      currentSlide?.kind === "example"
        ? () => speakJapanese(currentSlide.example.japanese)
        : currentSlide?.kind === "practice" && activePracticeQ
        ? () =>
            speakJapanese(
              activePracticeQ.passage ||
                activePracticeQ.reading_hint ||
                activePracticeQ.correct_answer
            )
        : currentSlide?.kind === "info" && currentSlide.highlight
        ? () => speakJapanese(currentSlide.highlight!)
        : undefined,
    onToggleHint:
      currentSlide?.kind === "practice" && activePracticeQ?.hint
        ? () => setShowPracticeHint((v) => !v)
        : undefined,
    onPrev:
      currentSlide?.kind !== "practice" && stepIdx > 0
        ? () => goToStep(stepIdx - 1)
        : undefined,
    onNext:
      (currentSlide?.kind === "info" || currentSlide?.kind === "example") &&
      stepIdx + 1 < slides.length
        ? () => goToStep(stepIdx + 1)
        : undefined,
    onEscape: () => {
      if (shortcutsOpen) setShortcutsOpen(false);
      else void handleExitLesson();
    },
    onToggleHelp: () => setShortcutsOpen((v) => !v),
  });

  return (
    <div className="min-h-dvh-safe bg-cream text-ink">
      {/* Focused Full-Screen Top Lesson Bar (iPhone Safe-Area Aware) */}
      <header
        style={{ paddingTop: "env(safe-area-inset-top)" }}
        className="sticky top-0 z-30 border-b border-warmgray bg-ivory/95 backdrop-blur-md"
      >
        <div className="mx-auto flex max-w-3xl items-center gap-2.5 px-3.5 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
          <button
            type="button"
            onClick={handleExitLesson}
            aria-label="Exit lesson"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-bluejp-soft bg-cream px-2.5 text-xs font-bold text-ink-heading transition hover:border-dusty-border hover:bg-bluejp-pale sm:px-3"
          >
            <CloseIcon size={16} />
            <span className="hidden sm:inline">Exit</span>
          </button>

          <TulumiMark size={28} />

          {/* Single-Lesson Progress Bar */}
          <div className="flex flex-1 items-center gap-2.5">
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-grayblue">
              <div
                className="h-full rounded-full bg-greenjp-bright transition-all duration-500 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="shrink-0 text-xs font-extrabold text-ink-heading">
              {progressPct}%
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {sessionXpToast > 0 && (
              <Badge tone="sage">+{sessionXpToast} XP</Badge>
            )}
            {slides.length > 0 && (
              <span className="hidden text-xs font-bold text-ink-label sm:inline">
                {stepIdx + 1}/{slides.length}
              </span>
            )}
          </div>
        </div>
      </header>

      <main
        style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
        className="mx-auto max-w-3xl px-2.5 pt-2.5 sm:px-6 sm:pt-8"
      >
      {loading ? (
        <LoadingState message="Preparing your interactive Tulumi lesson..." />
      ) : error || !detail || !lesson ? (
        <Card tone="ivory" className="mx-auto max-w-xl p-8 text-center">
          <div className="flex justify-center">
            <TulumiMascot mood="encouraging" stage="sprout" size={82} />
          </div>
          <h1 className="mt-3 text-xl font-extrabold text-ink-heading">
            Unable to open this lesson
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            {error || "The requested lesson could not be loaded."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Button variant="primary" onClick={loadLesson}>
              Retry
            </Button>
            <Link to="/path">
              <Button variant="outline">← Back to Learning Path</Button>
            </Link>
          </div>
        </Card>
      ) : lesson.status === "locked" ? (
        <Card tone="champagne" className="mx-auto max-w-xl p-8 text-center">
          <div className="flex justify-center">
            <TulumiMascot mood="encouraging" stage="seed" size={82} />
          </div>
          <h1 className="mt-3 text-xl font-extrabold text-ink-heading">
            Lesson Locked
          </h1>
          <p className="mt-2 text-sm text-ink-secondary">
            {detail.prerequisite_title
              ? `Finish "${detail.prerequisite_title}" first to unlock "${lesson.title}".`
              : `Finish the previous island assessment to unlock "${lesson.title}".`}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {detail.prev_lesson_slug && (
              <Link to={`/path/lesson/${encodeURIComponent(detail.prev_lesson_slug)}`}>
                <Button variant="primary">Open Prerequisite Lesson →</Button>
              </Link>
            )}
            <Link to="/path">
              <Button variant="outline">← Back to Learning Path</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="flex flex-col gap-3 sm:gap-5">
          {/* Subtle Current Lesson Context Strip + Calm 3-Stage Phase Indicator */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 px-1 sm:gap-2">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-[0.13em] text-ink-label">
                Island {detail.chapter_number} · {detail.chapter_title}
              </div>
              <div className="text-base font-extrabold text-ink-heading">
                {lesson.title}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone={
                  currentSlide?.kind === "assessment"
                    ? "champagne"
                    : currentSlide?.kind === "completion"
                    ? "sage"
                    : "pale"
                }
              >
                {currentSlide?.kind === "intro"
                  ? "Overview"
                  : currentSlide?.kind === "mini_review"
                  ? "Part 2 · Quick Review"
                  : currentSlide?.kind === "assessment"
                  ? "Part 3 · Final Check"
                  : currentSlide?.kind === "completion"
                  ? "Completed"
                  : "Part 1 · Learn & Practice"}
              </Badge>
              <span className="text-xs font-bold text-ink-label">
                Step {stepIdx + 1} of {slides.length}
              </span>
            </div>
          </div>

          {resumedStepBanner !== null && stepIdx === resumedStepBanner && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-champagne-border bg-champagne-soft px-4 py-2.5 text-xs font-bold text-ink-heading">
              <span>
                Resumed right where you left off (Step {resumedStepBanner + 1}).
              </span>
              <button
                type="button"
                onClick={() => {
                  setResumedStepBanner(null);
                  goToStep(0);
                }}
                className="underline hover:text-slatejp"
              >
                Restart from Beginning
              </button>
            </div>
          )}

          {/* FOCUSED SINGLE-SCREEN BODY */}
          {currentSlide?.kind === "intro" && (
            <Card tone="pale" className="animate-soft-pop space-y-5 p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="champagne">
                      Lesson Overview · ~{lesson.estimated_minutes} min · Pass ≥ {lesson.passing_score}%
                    </Badge>
                    <Badge
                      tone={
                        detail.chapter_number === 1
                          ? "pink"
                          : detail.chapter_number === 2
                          ? "yellow"
                          : detail.chapter_number === 3
                          ? "slate"
                          : detail.chapter_number === 8 || detail.chapter_number === 12
                          ? "teal"
                          : "purple"
                      }
                    >
                      {detail.chapter_number === 1
                        ? "Kana Lesson"
                        : detail.chapter_number === 2
                        ? "Vocabulary Lesson"
                        : detail.chapter_number === 3
                        ? "Kanji Lesson"
                        : detail.chapter_number === 8 || detail.chapter_number === 12
                        ? "Reading Lesson"
                        : "Grammar Lesson"}
                    </Badge>
                    {detail.prerequisite_title && (
                      <Badge tone="blue">
                        Builds on: {detail.prerequisite_title}
                      </Badge>
                    )}
                  </div>
                  <h2 className="mt-2 text-2xl font-extrabold text-ink-heading">
                    {lesson.title}
                  </h2>
                  <p className="mt-1 text-sm font-medium text-ink-secondary">
                    {lesson.summary}
                  </p>
                </div>
                <TulumiMascot mood="welcoming" stage="sprout" size={88} />
              </div>

              {lesson.introduction && (
                <div className="rounded-2xl border border-bluejp-muted bg-ivory p-4 text-sm leading-relaxed text-ink">
                  {lesson.introduction}
                </div>
              )}

              <div className="rounded-2xl border border-sage-border bg-sage p-4">
                <div className="text-xs font-extrabold uppercase tracking-wider text-sage-deep">
                  By the end of this lesson you will be able to:
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm font-medium text-ink-heading">
                  {(lesson.objectives ?? []).map((o, i) => (
                    <li key={i}>{o}</li>
                  ))}
                </ul>
              </div>

              <LessonWarmupCard lessonSlug={lesson.slug} />

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="text-xs font-semibold text-ink-secondary">
                  <div className="font-bold text-ink-label">
                    {(lesson.examples ?? []).length} examples · {(lesson.practice ?? []).length} practice steps · {lesson.quiz.length}-question check
                  </div>
                  <div className="mt-0.5">
                    Go at your own pace — progress saves automatically if you exit early.
                  </div>
                </div>
                <Button variant="primary" size="lg" onClick={() => goToStep(stepIdx + 1)}>
                  Start Lesson →
                </Button>
              </div>
            </Card>
          )}

          {currentSlide?.kind === "info" && (
            <Card tone="ivory" className="animate-soft-pop space-y-5 p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone="pale">Concept Guide</Badge>
                {speechSupported && currentSlide.highlight && (
                  <Button
                    size="sm"
                    variant="subtle"
                    onClick={() => speakJapanese(currentSlide.highlight!)}
                  >
                    <VolumeIcon size={14} />
                    <span>Listen</span>
                  </Button>
                )}
              </div>

              {currentSlide.highlight && (
                <div className="rounded-2xl border-2 border-bluejp-soft bg-bluejp-pale/65 py-5 text-center">
                  <div className="font-jp text-4xl font-extrabold text-ink-heading sm:text-5xl">
                    {currentSlide.highlight}
                  </div>
                </div>
              )}

              <div>
                <h2 className="font-jp text-xl font-extrabold text-ink-heading">
                  {currentSlide.heading}
                </h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">
                  {currentSlide.body}
                </p>
              </div>

              {currentSlide.bullets.length > 0 && (
                <div className="space-y-2">
                  {currentSlide.bullets.map((b, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-3 rounded-xl border border-bluejp-soft bg-cream px-4 py-2.5 font-jp text-sm font-semibold text-ink-heading"
                    >
                      <span>{b}</span>
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => speakJapanese(b.split(/[—=(:]/)[0] || b)}
                          aria-label="Listen to pronunciation"
                          className="shrink-0 rounded-lg border border-bluejp-soft bg-ivory p-1.5 text-ink-label hover:bg-bluejp-pale"
                        >
                          <VolumeIcon size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {currentSlide.tip && (
                <div className="rounded-2xl border border-champagne-border bg-champagne-soft p-3.5 text-xs font-semibold text-ink-heading">
                  <span className="font-extrabold">Memory Tip: </span>
                  {currentSlide.tip}
                </div>
              )}

              <div className="flex justify-between pt-2">
                <Button
                  variant="outline"
                  disabled={stepIdx === 0}
                  onClick={() => goToStep(stepIdx - 1)}
                >
                  ← Back
                </Button>
                <Button variant="primary" size="lg" onClick={() => goToStep(stepIdx + 1)}>
                  Got it · Continue →
                </Button>
              </div>
            </Card>
          )}

          {currentSlide?.kind === "example" && (
            <Card tone="ivory" className="animate-soft-pop space-y-3 p-4 sm:space-y-5 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone="sage">
                  Example {currentSlide.exampleIndex + 1} / {(lesson.examples ?? []).length}
                </Badge>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowReading((v) => !v)}
                  >
                    Readings: {showReading ? "ON" : "OFF"}
                  </Button>
                  {speechSupported && (
                    <Button
                      size="sm"
                      variant={
                        audioState.activeText === currentSlide.example.japanese &&
                        audioState.isPlaying
                          ? "primary"
                          : "subtle"
                      }
                      onClick={() => speakJapanese(currentSlide.example.japanese)}
                    >
                      <VolumeIcon size={14} />
                      <span>
                        {audioState.activeText === currentSlide.example.japanese &&
                        audioState.isLoading
                          ? "Loading..."
                          : audioState.activeText === currentSlide.example.japanese &&
                              audioState.isPlaying
                            ? "Playing..."
                            : "Listen"}
                      </span>
                    </Button>
                  )}
                </div>
              </div>

              {audioState.error && (
                <p className="rounded-xl border border-terracotta/40 bg-terracotta-soft px-3 py-2 text-xs font-semibold text-ink-heading">
                  {audioState.error}
                </p>
              )}

              <div className="rounded-2xl border-2 border-bluejp-soft bg-cream px-4 py-4 text-center sm:p-6">
                <div className="font-jp text-4xl font-extrabold leading-snug text-ink-heading sm:text-5xl">
                  {currentSlide.example.japanese}
                </div>
                {showReading && (
                  <div className="mt-1.5 font-jp text-base font-bold text-slatejp sm:mt-2">
                    {currentSlide.example.reading}
                  </div>
                )}
                <div className="mt-2 text-base font-extrabold text-ink sm:mt-3 sm:text-lg">
                  {currentSlide.example.english}
                </div>
              </div>

              {(() => {
                const kanaMnemonic = getKanaMnemonicInfo(currentSlide.example.japanese);
                if (!kanaMnemonic) return null;
                return (
                  <div
                    data-testid="kana-mnemonic-card"
                    className="flex items-center gap-3.5 rounded-2xl border-2 border-bluejp-soft bg-bluejp-pale/45 p-3.5 sm:gap-4 sm:p-4"
                  >
                    <KanaMnemonicIllustration kana={kanaMnemonic.kana} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-ink-heading sm:text-sm">
                        Mnemonic: {kanaMnemonic.title}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-ink-secondary sm:text-sm">
                        {kanaMnemonic.explanation}
                      </p>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-2 sm:space-y-2.5">
                <div className="rounded-xl border border-bluejp-soft bg-bluejp-pale/55 p-3 text-xs text-ink-heading sm:p-3.5 sm:text-sm">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label sm:text-[11px]">
                    Breakdown
                  </div>
                  <div className="mt-0.5 font-jp font-semibold">
                    {currentSlide.example.breakdown}
                  </div>
                </div>
                {currentSlide.example.explanation && (
                  <div className="rounded-xl border border-warmgray bg-ivory p-3 text-xs text-ink-secondary sm:p-3.5 sm:text-sm">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label sm:text-[11px]">
                      Why It Works
                    </div>
                    <p className="mt-0.5 leading-relaxed text-ink">
                      {currentSlide.example.explanation}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex justify-between gap-2 pt-1 sm:pt-2">
                <Button variant="outline" onClick={() => goToStep(stepIdx - 1)}>
                  ← Back
                </Button>
                <Button variant="primary" size="lg" onClick={() => goToStep(stepIdx + 1)}>
                  Continue →
                </Button>
              </div>
            </Card>
          )}

          {currentSlide?.kind === "practice" && (() => {
            const pIdx = currentSlide.practiceIndex;
            const pq = currentSlide.question;
            const confirmedAnswer = practiceAnswers[pIdx];
            const isSubmitted = Boolean(confirmedAnswer);
            const isCorrect = isSubmitted && confirmedAnswer === pq.correct_answer;
            const isOrder = pq.question_type === "sentence_order" && (pq.tiles?.length ?? 0) > 0;
            const isMatch = pq.question_type === "matching" && (pq.pairs?.length ?? 0) > 0;
            const isBigCharTap =
              (pq.question_type === "kana_recognition" ||
                pq.question_type === "kanji_recognition") &&
              pq.options.every((o) => o.length <= 4);

            return (
              <Card tone="ivory" className="animate-soft-pop space-y-3.5 p-4 sm:space-y-5 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="dusty">
                      Practice {pIdx + 1} of {(lesson.practice ?? []).length}
                    </Badge>
                    <Badge tone="neutral">
                      {QUESTION_TYPE_LABELS[pq.question_type] ?? pq.question_type}
                    </Badge>
                  </div>
                  {speechSupported && (
                    <Button
                      size="sm"
                      variant="subtle"
                      onClick={() =>
                        speakJapanese(
                          pq.passage || pq.reading_hint || pq.correct_answer
                        )
                      }
                    >
                      <VolumeIcon size={14} />
                      <span>Play Audio</span>
                    </Button>
                  )}
                </div>

                {pq.passage && (
                  <div className="whitespace-pre-line rounded-2xl border border-bluejp-soft bg-cream p-4 font-jp text-lg font-bold leading-relaxed text-ink-heading">
                    {pq.passage}
                  </div>
                )}

                <div>
                  <h2 className="whitespace-pre-line font-jp text-xl font-extrabold text-ink-heading">
                    {pq.question}
                  </h2>
                  {pq.reading_hint && (
                    <p className="mt-1 font-jp text-xs font-bold text-ink-label">
                      Reading hint: {pq.reading_hint}
                    </p>
                  )}
                  {!isSubmitted && pq.hint && (
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() => setShowPracticeHint((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-warmgray bg-cream px-2.5 py-1 text-xs font-bold text-ink-secondary hover:border-slatejp hover:text-ink-heading"
                      >
                        <KeyBadge k="H" />
                        <span>{showPracticeHint ? "Hide Hint" : "Show Hint"}</span>
                      </button>
                      {showPracticeHint && (
                        <p className="mt-1.5 rounded-xl border border-champagne-border bg-champagne-soft px-3 py-2 text-xs font-semibold text-ink-heading">
                          {pq.hint}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {isOrder ? (
                  <StepSentenceOrder
                    q={pq}
                    chosen={draftPracticeOption}
                    disabled={isSubmitted}
                    onChange={setDraftPracticeOption}
                  />
                ) : isMatch ? (
                  <StepMatching
                    q={pq}
                    chosen={draftPracticeOption}
                    disabled={isSubmitted}
                    onChange={setDraftPracticeOption}
                  />
                ) : (
                  <div
                    className={`grid gap-3 ${
                      isBigCharTap ? "grid-cols-2 sm:grid-cols-4" : "sm:grid-cols-2"
                    }`}
                  >
                    {pq.options.map((opt, optIdx) => {
                      const isPicked =
                        (isSubmitted ? confirmedAnswer : draftPracticeOption) === opt;
                      const isExpected = opt === pq.correct_answer;

                      let cls =
                        "border-warmgray bg-ivory text-ink-heading hover:border-bluejp-border hover:bg-bluejp-mist";
                      if (isSubmitted) {
                        if (isExpected) {
                          cls =
                            "border-greenjp-border bg-greenjp-soft font-extrabold text-greenjp-deep shadow-sm animate-correct-pulse";
                        } else if (isPicked) {
                          cls =
                            "border-coraljp-border bg-coraljp-soft font-bold text-coraljp-text animate-incorrect-nudge";
                        }
                      } else if (isPicked) {
                        cls =
                          "border-bluejp-border bg-bluejp-pale font-extrabold text-bluejp-deep shadow-sm";
                      }

                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={isSubmitted}
                          onClick={() => setDraftPracticeOption(opt)}
                          className={`flex min-h-[48px] items-center justify-between gap-2 rounded-2xl border px-3.5 transition ${
                            isBigCharTap
                              ? "py-3.5 text-center font-jp text-3xl font-extrabold sm:py-5"
                              : "py-2.5 text-left font-jp text-sm font-bold sm:py-3.5"
                          } ${cls}`}
                        >
                          <span className="flex items-center gap-2 min-w-0 flex-1 justify-start">
                            {!isSubmitted && optIdx < 4 && (
                              <KeyBadge k={String(optIdx + 1)} />
                            )}
                            <span className={isBigCharTap ? "flex-1 text-center" : ""}>
                              {opt}
                            </span>
                          </span>
                          {isSubmitted && isExpected && (
                            <span aria-label="Correct answer" className="shrink-0 text-base font-extrabold text-sage-deep">
                              ✓
                            </span>
                          )}
                          {isSubmitted && isPicked && !isExpected && (
                            <span aria-label="Your incorrect selection" className="shrink-0 text-base font-extrabold text-tulip-deep">
                              ✗
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Bottom Answer Feedback Banner OR Check Action */}
                {!isSubmitted ? (
                  <div className="flex items-center justify-between border-t border-warmgray pt-4">
                    <Button variant="outline" onClick={() => goToStep(stepIdx - 1)}>
                      ← Back
                    </Button>
                    <Button
                      variant="primary"
                      size="lg"
                      disabled={!draftPracticeOption}
                      onClick={() => handleCheckPractice(pIdx, pq)}
                    >
                      Check Answer
                    </Button>
                  </div>
                ) : (
                  <div
                    className={`rounded-2xl border-2 p-4 ${
                      isCorrect
                        ? "border-sage-border bg-sage text-ink-heading"
                        : "border-tulip-border bg-tulip text-ink-heading"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-extrabold">
                        {isCorrect
                          ? "Nice work! You got it."
                          : `Not quite — and that's completely normal! Correct answer: ${pq.correct_answer}`}
                      </span>
                      {!isCorrect && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRetryPractice(pIdx)}
                        >
                          Try Again
                        </Button>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink">
                      {pq.explanation}
                    </p>
                    {!isCorrect && pq.hint && (
                      <p className="mt-1 text-xs font-bold text-ink-label">
                        Hint: {pq.hint}
                      </p>
                    )}

                    <div className="mt-4 flex justify-end">
                      <Button
                        variant="primary"
                        size="lg"
                        onClick={() => goToStep(stepIdx + 1)}
                      >
                        Continue →
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })()}

          {currentSlide?.kind === "mini_review" && (
            <Card tone="champagne" className="animate-soft-pop space-y-5 p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <Badge tone="champagne">Part 4 · Lesson Review</Badge>
                  <h2 className="mt-2 text-2xl font-extrabold text-ink-heading">
                    Review What You Learned
                  </h2>
                  <p className="mt-1 text-sm text-ink-secondary">
                    You completed {practiceCorrectCount} / {(lesson.practice ?? []).length} interactive practice exercises accurately. Review the key takeaways below, then continue to the next step—the formal assessment happens once at the end of Island {detail.chapter_number}.
                  </p>
                </div>
                <TulumiMascot mood="happy" stage="growing" size={84} />
              </div>

              {lesson.lesson_summary && (
                <div className="rounded-2xl border border-champagne-border bg-ivory p-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                    Lesson Summary
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-heading">
                    {lesson.lesson_summary}
                  </p>
                </div>
              )}

              {(lesson.concept_review ?? []).length > 0 && (
                <div className="rounded-2xl border border-champagne-border bg-ivory p-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                    Key Concepts &amp; Takeaways
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(lesson.concept_review ?? []).map((c, idx) => (
                      <span
                        key={idx}
                        className="rounded-xl border border-bluejp-soft bg-cream px-3 py-1.5 font-jp text-xs font-bold text-ink-heading"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(lesson.vocab_notes ?? []).length > 0 && (
                <div className="rounded-2xl border border-bluejp-soft bg-ivory p-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                    Words &amp; Expressions to Remember
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(lesson.vocab_notes ?? []).slice(0, 6).map((note, idx) => (
                      <span
                        key={idx}
                        className="rounded-xl border border-warmgray bg-cream px-3 py-1 font-jp text-xs font-semibold text-ink-heading"
                      >
                        {note}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-bluejp-soft bg-bluejp-pale/50 p-4 text-xs font-semibold text-ink-heading">
                <span className="font-extrabold">Up Next: </span>
                {detail.next_lesson_slug
                  ? `Continue to the next lesson in Island ${detail.chapter_number}, or revisit any explanation above anytime.`
                  : `You have reached the end of Island ${detail.chapter_number}! Complete this lesson to unlock the comprehensive ~20-minute Island ${detail.chapter_number} Final Assessment.`}
              </div>

              <div className="flex flex-wrap justify-between gap-2 pt-2">
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => goToStep(0)}>
                    Revisit Explanations
                  </Button>
                  <Button variant="outline" onClick={() => goToStep(stepIdx - 1)}>
                    ← Back to Practice
                  </Button>
                </div>
                <Button
                  variant="primary"
                  size="lg"
                  disabled={submitting}
                  onClick={() => void handleCompleteLessonFromReview()}
                >
                  <CheckIcon size={16} />
                  <span>
                    {submitting ? "Saving Progress..." : "Complete Lesson & Continue →"}
                  </span>
                </Button>
              </div>
            </Card>
          )}

          {currentSlide?.kind === "assessment" && (() => {
            const aIdx = currentSlide.assessmentIndex;
            const aq = currentSlide.question;
            const picked = assessmentAnswers[aIdx] ?? "";
            const isLastQ = aIdx + 1 === assessmentQuestions.length;
            const isOrder = aq.question_type === "sentence_order" && (aq.tiles?.length ?? 0) > 0;
            const isMatch = aq.question_type === "matching" && (aq.pairs?.length ?? 0) > 0;

            return (
              <Card tone="ivory" className="animate-soft-pop space-y-3.5 p-4 sm:space-y-5 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="champagne">
                      Final Assessment · Question {aIdx + 1} / {assessmentQuestions.length}
                    </Badge>
                    <Badge tone="neutral">
                      {QUESTION_TYPE_LABELS[aq.question_type] ?? aq.question_type}
                    </Badge>
                  </div>
                  {speechSupported && (
                    <Button
                      size="sm"
                      variant="subtle"
                      onClick={() =>
                        speakJapanese(aq.passage || aq.reading_hint || aq.correct_answer)
                      }
                    >
                      <VolumeIcon size={14} />
                      <span>Play Audio</span>
                    </Button>
                  )}
                </div>

                {aq.passage && (
                  <div className="whitespace-pre-line rounded-2xl border border-bluejp-soft bg-cream p-4 font-jp text-lg font-bold leading-relaxed text-ink-heading">
                    {aq.passage}
                  </div>
                )}

                <div>
                  <h2 className="whitespace-pre-line font-jp text-xl font-extrabold text-ink-heading">
                    {aq.question}
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-ink-secondary">
                    Feedback and final score appear after you submit all {assessmentQuestions.length} assessment questions.
                  </p>
                </div>

                {isOrder ? (
                  <StepSentenceOrder
                    q={aq}
                    chosen={picked}
                    disabled={false}
                    onChange={(val) =>
                      setAssessmentAnswers((prev) => ({ ...prev, [aIdx]: val }))
                    }
                  />
                ) : isMatch ? (
                  <StepMatching
                    q={aq}
                    chosen={picked}
                    disabled={false}
                    onChange={(val) =>
                      setAssessmentAnswers((prev) => ({ ...prev, [aIdx]: val }))
                    }
                  />
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {aq.options.map((opt) => {
                      const active = picked === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setAssessmentAnswers((prev) => ({ ...prev, [aIdx]: opt }))
                          }
                          className={`rounded-2xl border px-4 py-3.5 text-left font-jp text-sm font-bold transition ${
                            active
                              ? "border-slatejp bg-dusty text-ink-heading shadow-sm"
                              : "border-bluejp-soft bg-cream text-ink-heading hover:bg-bluejp-pale/60"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-warmgray pt-4">
                  <Button variant="outline" onClick={() => goToStep(stepIdx - 1)}>
                    ← Previous
                  </Button>

                  {!isLastQ ? (
                    <Button
                      variant="primary"
                      size="lg"
                      disabled={!picked}
                      onClick={() => goToStep(stepIdx + 1)}
                    >
                      Next Question →
                    </Button>
                  ) : (
                    <Button
                      variant="champagne"
                      size="lg"
                      disabled={!picked || submitting}
                      onClick={() => void handleCompleteLessonFromReview()}
                    >
                      <CheckIcon size={16} />
                      <span>
                        {submitting ? "Grading Assessment..." : "Submit Final Assessment"}
                      </span>
                    </Button>
                  )}
                </div>
              </Card>
            );
          })()}

          {currentSlide?.kind === "completion" && (
            <Card
              tone={
                submitResult
                  ? submitResult.passed
                    ? "sage"
                    : "tulip"
                  : "pale"
              }
              className="animate-soft-pop space-y-6 p-6 sm:p-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <Badge tone={submitResult?.passed ? "sage" : "champagne"}>
                    {submitResult
                      ? submitResult.passed
                        ? `Passed ${submitResult.score}% · Lesson Complete!`
                        : `Score: ${submitResult.score}% · ${submitResult.passing_score}% Needed`
                      : lesson.completed
                      ? `Completed · Best ${lesson.score ?? 100}%`
                      : "Assessment Summary"}
                  </Badge>
                  <h2 className="mt-2 text-2xl font-extrabold text-ink-heading">
                    {submitResult?.passed
                      ? "Your Japanese is blooming!"
                      : submitResult
                      ? "Almost there—review these concepts and try again"
                      : lesson.title}
                  </h2>
                  {lesson.lesson_summary && (
                    <p className="mt-1 text-sm text-ink-secondary">
                      {lesson.lesson_summary}
                    </p>
                  )}
                </div>
                <TulumiMascot
                  mood={
                    submitResult
                      ? submitResult.passed
                        ? "celebrating"
                        : "encouraging"
                      : "happy"
                  }
                  stage={submitResult?.passed ? "full_bloom" : "blooming"}
                  size={96}
                />
              </div>

              {submitResult && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-bluejp-soft bg-ivory p-4 text-center">
                    <div className="text-xs font-bold text-ink-label">Practice Accuracy</div>
                    <div className="mt-1 text-2xl font-extrabold text-ink-heading">
                      {submitResult.score}%
                    </div>
                  </div>
                  <div className="rounded-2xl border border-bluejp-soft bg-ivory p-4 text-center">
                    <div className="text-xs font-bold text-ink-label">Practice Completed</div>
                    <div className="mt-1 text-2xl font-extrabold text-ink-heading">
                      {practiceCorrectCount} / {(lesson.practice ?? []).length}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-bluejp-soft bg-ivory p-4 text-center">
                    <div className="text-xs font-bold text-ink-label">XP Earned</div>
                    <div className="mt-1 text-2xl font-extrabold text-ink-heading">
                      +{submitResult.xp_gained + sessionXpToast} XP
                    </div>
                  </div>
                </div>
              )}

              {/* Honest Mastery State (distinct from Lesson Completion) */}
              {submitResult?.mastery && (
                <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist/75 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
                      Mastery Status
                    </span>
                    <Badge
                      tone={
                        submitResult.mastery.state === "mastered"
                          ? "champagne"
                          : submitResult.mastery.state === "needs_reinforcement"
                          ? "coral"
                          : submitResult.mastery.state === "provisional_mastery"
                          ? "dusty"
                          : "sage"
                      }
                    >
                      {submitResult.mastery.label}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-ink-heading">
                    {submitResult.mastery.next_review_hint}
                  </p>
                  {submitResult.mastery.requirements_remaining.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-ink-secondary">
                      {submitResult.mastery.requirements_remaining.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Concepts Covered */}
              {(lesson.concept_review ?? []).length > 0 && (
                <div className="rounded-2xl border border-bluejp-soft bg-ivory p-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                    {submitResult?.mastery?.state === "mastered"
                      ? "Concepts Mastered"
                      : "Concepts Practiced in This Lesson"}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(lesson.concept_review ?? []).map((c, idx) => (
                      <span
                        key={idx}
                        className="rounded-xl border border-sage-border bg-sage px-3 py-1 font-jp text-xs font-bold text-ink-heading"
                      >
                        ✓ {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Detailed Explanations for Any Missed Assessment Questions */}
              {missedAssessmentItems.length > 0 && (
                <div className="space-y-2.5 rounded-2xl border border-tulip-border bg-ivory p-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-tulip-deep">
                    Concepts &amp; Questions to Review ({missedAssessmentItems.length})
                  </div>
                  {missedAssessmentItems.map((m) => (
                    <div
                      key={m.idx}
                      className="rounded-xl border border-bluejp-soft bg-cream p-3 text-xs"
                    >
                      <div className="font-jp font-bold text-ink-heading">
                        Q{m.idx + 1}: {m.q.question}
                      </div>
                      <div className="mt-1 text-tulip-deep">
                        Your answer: {m.userAns || "—"} ·{" "}
                        <span className="font-extrabold text-sage-deep">
                          Correct: {m.q.correct_answer}
                        </span>
                      </div>
                      <p className="mt-1 text-ink-secondary">{m.q.explanation}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Link directly to Review Studio when mistakes need reinforcement */}
              {((lesson.practice ?? []).length > practiceCorrectCount ||
                missedAssessmentItems.length > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bluejp-border bg-bluejp-pale/70 p-4">
                  <div className="text-xs font-semibold text-ink-heading">
                    Missed questions were saved to your Mistake Notebook so you can reinforce them later.
                  </div>
                  <Link to="/review">
                    <Button variant="outline" size="sm">
                      Open Review Studio →
                    </Button>
                  </Link>
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-3 pt-2">
                <Link to="/path">
                  <Button variant="outline">← Back to Learning Path</Button>
                </Link>
                <div className="flex flex-wrap gap-2">
                  {detail.next_lesson_slug ? (
                    <Button
                      variant="primary"
                      size="lg"
                      onClick={() =>
                        navigate(
                          `/path/lesson/${encodeURIComponent(detail.next_lesson_slug!)}`
                        )
                      }
                    >
                      Continue to Next Lesson →
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="lg"
                      onClick={() =>
                        navigate(`/path/island/${detail.chapter_number}/assessment`)
                      }
                    >
                      Take Island {detail.chapter_number} Final Assessment (~20 min) →
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          )}
        </div>
      )}
      </main>

      {lesson && !loading && lesson.status !== "locked" && (
        <div className="mx-auto max-w-3xl px-2.5 pb-6 sm:px-6">
          <ShortcutsHintBar
            items={[
              { key: "1–4", label: "Choose" },
              { key: "Enter", label: "Check / Next" },
              { key: "Space", label: "Continue" },
              { key: "R", label: "Audio" },
              { key: "H", label: "Hint" },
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
