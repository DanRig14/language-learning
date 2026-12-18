import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  checkKanaPracticeAnswer,
  fetchKanaCourseLesson,
  submitKanaAssessment,
  updateKanaPreferences,
  type KanaAssessmentAnswer,
  type KanaAssessmentSubmitResult,
  type KanaCourseLessonDetail,
  type KanaExercise,
  type KanaPracticeCheckResult,
  type KanaScript,
} from "../api/kana";
import { playTulumiJapanese } from "../utils/tulumiAudio";
import { Badge, Button, Card, LoadingState } from "../components/ui/Primitives";

type LessonPhase = "teach" | "practice" | "test" | "vocab";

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

  const [phase, setPhase] = useState<LessonPhase>("teach");

  // Teach state
  const [teachIndex, setTeachIndex] = useState(0);

  // Practice state
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [practiceInput, setPracticeInput] = useState("");
  const [practiceFeedback, setPracticeFeedback] =
    useState<KanaPracticeCheckResult | null>(null);
  const [practiceBusy, setPracticeBusy] = useState(false);
  const [practiceCorrectCount, setPracticeCorrectCount] = useState(0);
  const [practiceMissedIds, setPracticeMissedIds] = useState<string[]>([]);

  // Test (Assessment) state
  const [testIndex, setTestIndex] = useState(0);
  const [testInput, setTestInput] = useState("");
  const [testAnswers, setTestAnswers] = useState<
    Record<string, KanaAssessmentAnswer>
  >({});
  const [testSubmitting, setTestSubmitting] = useState(false);
  const [testResult, setTestResult] =
    useState<KanaAssessmentSubmitResult | null>(null);

  // Vocab state (Part D: 2-3 words after passing test)
  const [vocabStage, setVocabStage] = useState<"cards" | "drill" | "done">(
    "cards"
  );
  const [vocabDrillIdx, setVocabDrillIdx] = useState(0);
  const [vocabFeedback, setVocabFeedback] =
    useState<KanaPracticeCheckResult | null>(null);
  const [vocabBusy, setVocabBusy] = useState(false);

  async function loadLesson() {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchKanaCourseLesson(validScript, slug);
      setLesson(data);
      setShowRomaji(data.show_kana_romaji);
      setPhase("teach");
      setTeachIndex(0);
      setPracticeIndex(0);
      setPracticeInput("");
      setPracticeFeedback(null);
      setPracticeCorrectCount(0);
      setPracticeMissedIds([]);
      setTestIndex(0);
      setTestInput("");
      setTestAnswers({});
      setTestResult(null);
      setVocabStage("cards");
      setVocabDrillIdx(0);
      setVocabFeedback(null);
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
      // Keep local state responsive even if network hiccups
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

  const phases: Array<{ id: LessonPhase; label: string }> = useMemo(() => {
    if (!lesson) return [];
    if (lesson.is_vocab_unit) {
      return [
        { id: "teach", label: "1. Words" },
        { id: "practice", label: "2. Practice" },
        { id: "test", label: "3. Final Test" },
      ];
    }
    const base: Array<{ id: LessonPhase; label: string }> = [
      { id: "teach", label: "1. Teach" },
      { id: "practice", label: "2. Practice" },
      { id: "test", label: "3. Mastery Test" },
    ];
    if (lesson.vocab.length > 0) {
      base.push({ id: "vocab", label: "4. Vocabulary" });
    }
    return base;
  }, [lesson]);

  // Auto-play audio for audio-centric exercises
  const currentPractice: KanaExercise | undefined =
    phase === "practice" ? lesson?.practice_exercises[practiceIndex] : undefined;
  const currentTest: KanaExercise | undefined =
    phase === "test" && !testResult
      ? lesson?.assessment_questions[testIndex]
      : undefined;

  useEffect(() => {
    const ex = currentPractice ?? currentTest;
    if (!ex) return;
    if (
      ex.kind === "audio_to_kana" ||
      (!showRomaji &&
        (ex.kind === "sound_to_kana" || ex.kind === "lookalike_pick"))
    ) {
      speakKana(ex.audio_text, ex.is_vocab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, practiceIndex, testIndex, testResult]);

  async function submitPracticeAnswer(answer: string) {
    if (!lesson || !currentPractice || practiceBusy || practiceFeedback) return;
    const trimmed = answer.trim();
    if (!trimmed) return;
    setPracticeBusy(true);
    try {
      const res = await checkKanaPracticeAnswer(validScript, lesson.slug, {
        exercise_id: currentPractice.id,
        kind: currentPractice.kind,
        target_kana: currentPractice.target_kana,
        user_answer: trimmed,
      });
      setPracticeFeedback(res);
      if (res.is_correct) {
        setPracticeCorrectCount((c) => c + 1);
      } else {
        setPracticeMissedIds((prev) =>
          prev.includes(currentPractice.id)
            ? prev
            : [...prev, currentPractice.id]
        );
      }
      speakKana(currentPractice.audio_text, currentPractice.is_vocab);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check answer");
    } finally {
      setPracticeBusy(false);
    }
  }

  function advancePractice() {
    if (!lesson) return;
    setPracticeFeedback(null);
    setPracticeInput("");
    if (practiceIndex + 1 < lesson.practice_exercises.length) {
      setPracticeIndex((i) => i + 1);
    } else {
      setPhase("test");
      setTestIndex(0);
      setTestInput("");
      setTestAnswers({});
      setTestResult(null);
    }
  }

  function recordTestAnswer(answer: string) {
    if (!lesson || !currentTest) return;
    const trimmed = answer.trim();
    if (!trimmed) return;
    const nextAnswers: Record<string, KanaAssessmentAnswer> = {
      ...testAnswers,
      [currentTest.id]: {
        exercise_id: currentTest.id,
        kind: currentTest.kind,
        target_kana: currentTest.target_kana,
        user_answer: trimmed,
      },
    };
    setTestAnswers(nextAnswers);
    setTestInput("");

    if (testIndex + 1 < lesson.assessment_questions.length) {
      setTestIndex((i) => i + 1);
    } else {
      void finishAssessment(nextAnswers);
    }
  }

  async function finishAssessment(
    finalMap: Record<string, KanaAssessmentAnswer>
  ) {
    if (!lesson) return;
    setTestSubmitting(true);
    setError(null);
    try {
      const orderedAnswers = lesson.assessment_questions
        .map((q) => finalMap[q.id])
        .filter(Boolean);
      const res = await submitKanaAssessment(
        validScript,
        lesson.slug,
        orderedAnswers
      );
      setTestResult(res);
      if (res.passed) {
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
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to submit assessment"
      );
    } finally {
      setTestSubmitting(false);
    }
  }

  function startRetakeTest() {
    setTestResult(null);
    setTestAnswers({});
    setTestIndex(0);
    setTestInput("");
  }

  async function submitVocabDrillAnswer(answer: string) {
    if (!lesson || vocabBusy || vocabFeedback) return;
    const ex = lesson.vocab_exercises[vocabDrillIdx];
    if (!ex) return;
    setVocabBusy(true);
    try {
      const res = await checkKanaPracticeAnswer(validScript, lesson.slug, {
        exercise_id: ex.id,
        kind: ex.kind,
        target_kana: ex.target_kana,
        user_answer: answer,
      });
      setVocabFeedback(res);
      speakKana(ex.audio_text, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to check word");
    } finally {
      setVocabBusy(false);
    }
  }

  function advanceVocabDrill() {
    if (!lesson) return;
    setVocabFeedback(null);
    if (vocabDrillIdx + 1 < lesson.vocab_exercises.length) {
      setVocabDrillIdx((i) => i + 1);
    } else {
      setVocabStage("done");
    }
  }

  const teachItemsCount = lesson
    ? lesson.is_vocab_unit
      ? lesson.vocab.length
      : lesson.characters.length
    : 0;

  return (
    <div className="min-h-dvh-safe bg-cream pb-safe text-ink">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-20 border-b border-warmgray bg-ivory/95 pt-safe backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <Link
            to={`/kana/${validScript}`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-warmgray bg-cream px-3 text-xs font-extrabold text-ink-heading hover:bg-bluejp-pale"
          >
            ← {scriptLabel}
          </Link>

          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-xs font-extrabold text-ink-heading sm:text-sm">
              {lesson
                ? `Lesson ${lesson.lesson_number}: ${lesson.title}`
                : `${scriptLabel} Lesson`}
            </p>
          </div>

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

        {/* Phase Stepper */}
        {lesson && (
          <div className="mx-auto flex max-w-3xl items-center gap-1.5 overflow-x-auto px-4 pb-2.5">
            {phases.map((p) => {
              const isActive = phase === p.id;
              const canJump =
                p.id === "teach" ||
                p.id === "practice" ||
                p.id === "test" ||
                (p.id === "vocab" && (lesson.completed || testResult?.passed));
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!canJump}
                  onClick={() => canJump && setPhase(p.id)}
                  className={`min-h-[34px] shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition ${
                    isActive
                      ? "border-slatejp bg-dusty text-ink-heading shadow-sm"
                      : canJump
                        ? "border-warmgray bg-cream text-ink-secondary hover:bg-bluejp-pale"
                        : "cursor-not-allowed border-warmgray/60 bg-cream/50 text-ink-muted"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6">
        {error && (
          <Card
            tone="cream"
            className="mb-5 border-terracotta/50 bg-terracotta-soft p-4 text-sm font-semibold text-ink-heading"
          >
            <p>{error}</p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => void loadLesson()}>
                Retry
              </Button>
              <Link to={`/kana/${validScript}`}>
                <Button size="sm" variant="ghost">
                  Back to {scriptLabel} Course
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {loading || !lesson ? (
          <LoadingState message={`Loading ${scriptLabel} lesson...`} />
        ) : (
          <>
            {/* ============================================================ */}
            {/* PART A: TEACH                                                */}
            {/* ============================================================ */}
            {phase === "teach" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-dusty-deep">
                      {lesson.is_vocab_unit
                        ? "Final Vocabulary Review"
                        : `Part 1 · Teach (${teachIndex + 1} of ${teachItemsCount})`}
                    </p>
                    <p className="text-sm text-ink-secondary">{lesson.subtitle}</p>
                  </div>
                  {lesson.best_score !== null && (
                    <Badge tone="sage">Best Score: {lesson.best_score}%</Badge>
                  )}
                </div>

                {lesson.is_vocab_unit ? (
                  <Card tone="ivory" className="p-5 sm:p-6">
                    <div className="grid gap-3 sm:grid-cols-2">
                      {lesson.vocab.map((v) => (
                        <div
                          key={v.word}
                          className="flex flex-col justify-between rounded-2xl border border-warmgray bg-cream p-4"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-jp text-2xl font-extrabold text-ink-heading">
                                {v.word}
                              </p>
                              {showRomaji && (
                                <p className="mt-0.5 text-xs font-bold text-dusty-deep">
                                  {v.romaji}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => speakKana(v.word, true)}
                              className="min-h-[40px] rounded-xl border border-bluejp-soft bg-ivory px-3 text-xs font-extrabold text-ink-heading hover:bg-bluejp-pale"
                            >
                              🔊 Play
                            </button>
                          </div>
                          <p className="mt-2 text-sm font-bold text-ink-heading">
                            {v.meaning}
                          </p>
                          {showRomaji && (
                            <p className="mt-1 text-xs text-ink-secondary">
                              {v.breakdown}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="mt-6 flex justify-end">
                      <Button onClick={() => setPhase("practice")}>
                        Continue to Practice →
                      </Button>
                    </div>
                  </Card>
                ) : (
                  (() => {
                    const ch = lesson.characters[teachIndex];
                    if (!ch) return null;
                    return (
                      <Card tone="ivory" className="p-5 sm:p-7">
                        {/* Character Pills Navigation */}
                        <div className="mb-5 flex flex-wrap gap-2">
                          {lesson.characters.map((item, idx) => (
                            <button
                              key={item.kana}
                              type="button"
                              onClick={() => setTeachIndex(idx)}
                              className={`min-h-[42px] min-w-[44px] rounded-xl border px-3 font-jp text-lg font-extrabold transition ${
                                idx === teachIndex
                                  ? "border-slatejp bg-dusty text-ink-heading shadow-sm"
                                  : "border-warmgray bg-cream text-ink-secondary hover:bg-bluejp-pale"
                              }`}
                            >
                              {item.kana}
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-col items-center rounded-2xl border border-bluejp-soft bg-bluejp-pale/50 px-4 py-7 text-center">
                          <span className="font-jp text-7xl font-extrabold leading-none text-ink-heading sm:text-8xl">
                            {ch.kana}
                          </span>
                          {showRomaji && (
                            <span className="mt-3 rounded-full border border-dusty-border bg-ivory px-4 py-1 text-lg font-extrabold text-ink-heading">
                              {ch.romaji}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => speakKana(ch.kana, false)}
                            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slatejp/40 bg-ivory px-5 text-sm font-extrabold text-ink-heading shadow-sm hover:bg-cream"
                          >
                            🔊 Listen to Pronunciation
                          </button>
                        </div>

                        <div className="mt-5 grid gap-3 sm:grid-cols-2">
                          <div className="rounded-2xl border border-warmgray bg-cream p-4">
                            <p className="text-[11px] font-extrabold uppercase tracking-wider text-dusty-deep">
                              Pronunciation Tip
                            </p>
                            <p className="mt-1.5 text-sm leading-relaxed text-ink-heading">
                              {ch.sound_tip}
                            </p>
                          </div>
                          <div className="rounded-2xl border border-warmgray bg-cream p-4">
                            <p className="text-[11px] font-extrabold uppercase tracking-wider text-dusty-deep">
                              Memory Hook
                            </p>
                            <p className="mt-1.5 text-sm leading-relaxed text-ink-heading">
                              {ch.mnemonic}
                            </p>
                          </div>
                        </div>

                        {ch.lookalikes.length > 0 && (
                          <div className="mt-4 rounded-2xl border border-warmgray bg-cream p-4">
                            <p className="text-[11px] font-extrabold uppercase tracking-wider text-dusty-deep">
                              Watch Out for Lookalikes
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <span className="rounded-xl border border-slatejp bg-bluejp-pale px-3 py-1.5 font-jp text-xl font-extrabold text-ink-heading">
                                {ch.kana}
                              </span>
                              <span className="text-xs font-bold text-ink-muted">
                                vs
                              </span>
                              {ch.lookalikes.map((la) => (
                                <button
                                  key={la}
                                  type="button"
                                  onClick={() => speakKana(la, false)}
                                  className="min-h-[40px] rounded-xl border border-warmgray bg-ivory px-3 py-1.5 font-jp text-xl font-bold text-ink-heading hover:bg-bluejp-pale"
                                >
                                  {la} 🔊
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="mt-6 flex items-center justify-between gap-3">
                          <Button
                            variant="outline"
                            disabled={teachIndex === 0}
                            onClick={() =>
                              setTeachIndex((i) => Math.max(0, i - 1))
                            }
                          >
                            ← Previous
                          </Button>
                          {teachIndex + 1 < lesson.characters.length ? (
                            <Button
                              onClick={() => setTeachIndex((i) => i + 1)}
                            >
                              Next Character →
                            </Button>
                          ) : (
                            <Button onClick={() => setPhase("practice")}>
                              Start Guided Practice →
                            </Button>
                          )}
                        </div>
                      </Card>
                    );
                  })()
                )}
              </div>
            )}

            {/* ============================================================ */}
            {/* PART B: PRACTICE                                             */}
            {/* ============================================================ */}
            {phase === "practice" && currentPractice && (
              <Card tone="ivory" className="p-5 sm:p-7">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone="dusty">
                      Practice {practiceIndex + 1} /{" "}
                      {lesson.practice_exercises.length}
                    </Badge>
                    {currentPractice.is_cumulative && (
                      <Badge tone="champagne">Cumulative Review</Badge>
                    )}
                  </div>
                  <span className="text-xs font-bold text-ink-secondary">
                    {practiceCorrectCount} correct so far
                  </span>
                </div>

                {/* Progress bar */}
                <div className="mb-6 h-2 w-full overflow-hidden rounded-full bg-cream">
                  <div
                    className="h-full rounded-full bg-dusty transition-all"
                    style={{
                      width: `${Math.round(
                        ((practiceIndex + (practiceFeedback ? 1 : 0)) /
                          Math.max(1, lesson.practice_exercises.length)) *
                          100
                      )}%`,
                    }}
                  />
                </div>

                <p className="text-center text-base font-extrabold text-ink-heading sm:text-lg">
                  {showRomaji
                    ? currentPractice.prompt
                    : currentPractice.prompt_without_romaji}
                </p>

                {/* Central stimulus */}
                <div className="my-5 flex flex-col items-center gap-3">
                  {(currentPractice.kind === "kana_to_sound" ||
                    currentPractice.kind === "recall_type" ||
                    currentPractice.kind === "vocab_read") && (
                    <div className="rounded-2xl border border-bluejp-soft bg-bluejp-pale/60 px-8 py-5 font-jp text-6xl font-extrabold text-ink-heading">
                      {currentPractice.target_kana}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      speakKana(
                        currentPractice.audio_text,
                        currentPractice.is_vocab
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-dusty-border bg-cream px-5 text-sm font-extrabold text-ink-heading hover:bg-bluejp-pale"
                  >
                    🔊 Play Audio
                  </button>
                </div>

                {/* Options or Recall Input */}
                {currentPractice.kind === "recall_type" ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submitPracticeAnswer(practiceInput);
                    }}
                    className="mx-auto max-w-sm space-y-3"
                  >
                    <input
                      type="text"
                      autoFocus
                      disabled={Boolean(practiceFeedback) || practiceBusy}
                      value={practiceInput}
                      onChange={(e) => setPracticeInput(e.target.value)}
                      placeholder="Type the reading (e.g. ka, shi)..."
                      className="min-h-[48px] w-full rounded-xl border border-warmgray bg-cream px-4 text-center text-lg font-bold text-ink-heading focus:border-slatejp focus:outline-none"
                    />
                    {!practiceFeedback && (
                      <Button
                        type="submit"
                        className="w-full"
                        disabled={!practiceInput.trim() || practiceBusy}
                      >
                        Check Answer
                      </Button>
                    )}
                  </form>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {currentPractice.options.map((opt) => {
                      const isPickedCorrect =
                        practiceFeedback &&
                        opt === practiceFeedback.expected_answer;
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={Boolean(practiceFeedback) || practiceBusy}
                          onClick={() => void submitPracticeAnswer(opt)}
                          className={`min-h-[56px] rounded-2xl border px-4 py-3 text-center transition ${
                            currentPractice.kind === "audio_to_kana" ||
                            currentPractice.kind === "sound_to_kana" ||
                            currentPractice.kind === "lookalike_pick"
                              ? "font-jp text-2xl font-extrabold"
                              : "text-base font-extrabold"
                          } ${
                            isPickedCorrect
                              ? "border-sage bg-sage-soft text-ink-heading"
                              : "border-warmgray bg-cream text-ink-heading hover:border-slatejp hover:bg-bluejp-pale"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                {practiceFeedback && (
                  <div
                    className={`mt-5 rounded-2xl border p-4 ${
                      practiceFeedback.is_correct
                        ? "border-sage bg-sage-soft"
                        : "border-terracotta bg-terracotta-soft"
                    }`}
                  >
                    <p className="text-sm font-extrabold text-ink-heading">
                      {practiceFeedback.is_correct
                        ? "Correct!"
                        : `Not quite — answer: ${practiceFeedback.expected_answer}`}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {practiceFeedback.explanation}
                    </p>
                    <div className="mt-4 flex justify-end">
                      <Button onClick={advancePractice}>
                        {practiceIndex + 1 < lesson.practice_exercises.length
                          ? "Next Exercise →"
                          : "Proceed to Mastery Test →"}
                      </Button>
                    </div>
                  </div>
                )}

                {practiceMissedIds.length > 0 && !practiceFeedback && (
                  <p className="mt-4 text-center text-xs text-ink-muted">
                    {practiceMissedIds.length} item(s) missed in practice — take
                    your time before the 85% Mastery Test.
                  </p>
                )}
              </Card>
            )}

            {/* ============================================================ */}
            {/* PART C: TEST (>= 85% MASTERY GATE)                           */}
            {/* ============================================================ */}
            {phase === "test" && !testResult && currentTest && (
              <Card tone="ivory" className="p-5 sm:p-7">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="slate">
                    Mastery Test · Question {testIndex + 1} /{" "}
                    {lesson.assessment_questions.length}
                  </Badge>
                  <Badge tone="champagne">
                    Pass ≥ {lesson.passing_score}% to unlock next lesson
                  </Badge>
                </div>

                <div className="mb-6 h-2 w-full overflow-hidden rounded-full bg-cream">
                  <div
                    className="h-full rounded-full bg-slatejp transition-all"
                    style={{
                      width: `${Math.round(
                        (testIndex /
                          Math.max(1, lesson.assessment_questions.length)) *
                          100
                      )}%`,
                    }}
                  />
                </div>

                <p className="text-center text-base font-extrabold text-ink-heading sm:text-lg">
                  {showRomaji
                    ? currentTest.prompt
                    : currentTest.prompt_without_romaji}
                </p>

                <div className="my-5 flex flex-col items-center gap-3">
                  {(currentTest.kind === "kana_to_sound" ||
                    currentTest.kind === "recall_type" ||
                    currentTest.kind === "vocab_read") && (
                    <div className="rounded-2xl border border-bluejp-soft bg-bluejp-pale/60 px-8 py-5 font-jp text-6xl font-extrabold text-ink-heading">
                      {currentTest.target_kana}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      speakKana(currentTest.audio_text, currentTest.is_vocab)
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-dusty-border bg-cream px-5 text-sm font-extrabold text-ink-heading hover:bg-bluejp-pale"
                  >
                    🔊 Play Audio
                  </button>
                </div>

                {currentTest.kind === "recall_type" ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      recordTestAnswer(testInput);
                    }}
                    className="mx-auto max-w-sm space-y-3"
                  >
                    <input
                      type="text"
                      autoFocus
                      disabled={testSubmitting}
                      value={testInput}
                      onChange={(e) => setTestInput(e.target.value)}
                      placeholder="Type the reading..."
                      className="min-h-[48px] w-full rounded-xl border border-warmgray bg-cream px-4 text-center text-lg font-bold text-ink-heading focus:border-slatejp focus:outline-none"
                    />
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={!testInput.trim() || testSubmitting}
                    >
                      {testIndex + 1 === lesson.assessment_questions.length
                        ? "Submit Mastery Test"
                        : "Next Question →"}
                    </Button>
                  </form>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {currentTest.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        disabled={testSubmitting}
                        onClick={() => recordTestAnswer(opt)}
                        className={`min-h-[56px] rounded-2xl border border-warmgray bg-cream px-4 py-3 text-center text-ink-heading transition hover:border-slatejp hover:bg-bluejp-pale ${
                          currentTest.kind === "audio_to_kana" ||
                          currentTest.kind === "sound_to_kana" ||
                          currentTest.kind === "lookalike_pick"
                            ? "font-jp text-2xl font-extrabold"
                            : "text-base font-extrabold"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
              </Card>
            )}

            {/* ASSESSMENT RESULTS */}
            {phase === "test" && testResult && (
              <Card tone="ivory" className="p-5 sm:p-7">
                <div
                  className={`rounded-2xl border p-5 text-center ${
                    testResult.passed
                      ? "border-sage bg-sage-soft"
                      : "border-terracotta bg-terracotta-soft"
                  }`}
                >
                  <p className="text-xs font-extrabold uppercase tracking-wider text-ink-secondary">
                    {testResult.passed
                      ? "Mastery Achieved!"
                      : "Keep Practicing — Mastery Required"}
                  </p>
                  <p className="mt-2 text-4xl font-extrabold text-ink-heading">
                    {testResult.score}%
                  </p>
                  <p className="mt-1 text-sm font-semibold text-ink-secondary">
                    {testResult.correct_count} / {testResult.total_count} correct
                    · Passing threshold: {testResult.passing_score}%
                    {testResult.xp_gained > 0
                      ? ` · +${testResult.xp_gained} XP`
                      : ""}
                  </p>
                </div>

                {/* Weak Characters Review when any missed */}
                {testResult.weak_characters.length > 0 && (
                  <div className="mt-5">
                    <h3 className="text-sm font-extrabold text-ink-heading">
                      Characters to Review ({testResult.weak_characters.length})
                    </h3>
                    <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                      {testResult.weak_characters.map((wc) => (
                        <div
                          key={wc.kana}
                          className="rounded-2xl border border-warmgray bg-cream p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-jp text-2xl font-extrabold text-ink-heading">
                                {wc.kana}
                              </span>
                              {showRomaji && (
                                <span className="rounded-lg bg-bluejp-pale px-2 py-0.5 text-xs font-extrabold text-ink-heading">
                                  {wc.romaji}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => speakKana(wc.kana, false)}
                              className="min-h-[36px] rounded-xl border border-warmgray bg-ivory px-2.5 text-xs font-bold text-ink-heading hover:bg-bluejp-pale"
                            >
                              🔊 Play
                            </button>
                          </div>
                          <p className="mt-1.5 text-xs text-ink-secondary">
                            {wc.mnemonic}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                  <Button variant="outline" onClick={startRetakeTest}>
                    {testResult.passed
                      ? "Retake Test for Higher Score"
                      : "Retake Mastery Test"}
                  </Button>

                  {testResult.passed ? (
                    !lesson.is_vocab_unit && lesson.vocab.length > 0 ? (
                      <Button
                        onClick={() => {
                          setPhase("vocab");
                          setVocabStage("cards");
                        }}
                      >
                        Unlock Lesson Vocabulary ({lesson.vocab.length} words) →
                      </Button>
                    ) : lesson.next_lesson_slug ? (
                      <Button
                        onClick={() =>
                          navigate(
                            `/kana/${validScript}/lesson/${lesson.next_lesson_slug}`
                          )
                        }
                      >
                        Continue to Next Lesson →
                      </Button>
                    ) : (
                      <Link to={`/kana/${validScript}`}>
                        <Button>Back to {scriptLabel} Course →</Button>
                      </Link>
                    )
                  ) : (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setPhase("teach");
                        setTeachIndex(0);
                      }}
                    >
                      Review Lesson Characters
                    </Button>
                  )}
                </div>
              </Card>
            )}

            {/* ============================================================ */}
            {/* PART D: 2-3 VOCABULARY WORDS (ONLY ALREADY-TAUGHT KANA)      */}
            {/* ============================================================ */}
            {phase === "vocab" && (
              <Card tone="ivory" className="p-5 sm:p-7">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Badge tone="sage">Part 4 · Real Japanese Words</Badge>
                    <h2 className="mt-2 text-lg font-extrabold text-ink-heading">
                      Read {lesson.vocab.length} Words Using Only Your Learned
                      Kana
                    </h2>
                  </div>
                </div>

                {vocabStage === "cards" && (
                  <>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {lesson.vocab.map((v) => (
                        <div
                          key={v.word}
                          className="flex flex-col justify-between rounded-2xl border border-bluejp-soft bg-cream p-4"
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
                              >
                                🔊
                              </button>
                            </div>
                            {showRomaji && (
                              <p className="mt-1 text-xs font-bold text-dusty-deep">
                                {v.romaji}
                              </p>
                            )}
                            <p className="mt-2 text-sm font-extrabold text-ink-heading">
                              {v.meaning}
                            </p>
                          </div>
                          {showRomaji && (
                            <p className="mt-2 border-t border-warmgray pt-2 text-[11px] text-ink-secondary">
                              {v.breakdown}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="mt-6 flex flex-wrap justify-between gap-3">
                      {lesson.vocab_exercises.length > 0 ? (
                        <Button
                          onClick={() => {
                            setVocabStage("drill");
                            setVocabDrillIdx(0);
                            setVocabFeedback(null);
                          }}
                        >
                          Practice Reading These Words →
                        </Button>
                      ) : null}
                      {lesson.next_lesson_slug ? (
                        <Button
                          variant={
                            lesson.vocab_exercises.length > 0
                              ? "outline"
                              : "primary"
                          }
                          onClick={() =>
                            navigate(
                              `/kana/${validScript}/lesson/${lesson.next_lesson_slug}`
                            )
                          }
                        >
                          Next Lesson →
                        </Button>
                      ) : (
                        <Link to={`/kana/${validScript}`}>
                          <Button variant="outline">
                            Finish {scriptLabel} Course
                          </Button>
                        </Link>
                      )}
                    </div>
                  </>
                )}

                {vocabStage === "drill" &&
                  lesson.vocab_exercises[vocabDrillIdx] && (
                    <div className="space-y-4">
                      <p className="text-xs font-extrabold text-ink-secondary">
                        Word Check {vocabDrillIdx + 1} /{" "}
                        {lesson.vocab_exercises.length}
                      </p>
                      <div className="flex flex-col items-center gap-3">
                        <div className="rounded-2xl border border-bluejp-soft bg-bluejp-pale/60 px-8 py-5 font-jp text-5xl font-extrabold text-ink-heading">
                          {lesson.vocab_exercises[vocabDrillIdx].target_kana}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            speakKana(
                              lesson.vocab_exercises[vocabDrillIdx].audio_text,
                              true
                            )
                          }
                          className="min-h-[42px] rounded-xl border border-warmgray bg-cream px-4 text-xs font-extrabold text-ink-heading hover:bg-bluejp-pale"
                        >
                          🔊 Listen
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        {lesson.vocab_exercises[vocabDrillIdx].options.map(
                          (opt) => (
                            <button
                              key={opt}
                              type="button"
                              disabled={Boolean(vocabFeedback) || vocabBusy}
                              onClick={() => void submitVocabDrillAnswer(opt)}
                              className={`min-h-[52px] rounded-2xl border px-4 py-3 text-sm font-extrabold text-ink-heading transition ${
                                vocabFeedback &&
                                opt === vocabFeedback.expected_answer
                                  ? "border-sage bg-sage-soft"
                                  : "border-warmgray bg-cream hover:border-slatejp hover:bg-bluejp-pale"
                              }`}
                            >
                              {opt}
                            </button>
                          )
                        )}
                      </div>
                      {vocabFeedback && (
                        <div
                          className={`rounded-2xl border p-4 ${
                            vocabFeedback.is_correct
                              ? "border-sage bg-sage-soft"
                              : "border-terracotta bg-terracotta-soft"
                          }`}
                        >
                          <p className="text-sm font-extrabold text-ink-heading">
                            {vocabFeedback.is_correct
                              ? "Great reading!"
                              : `Meaning: ${vocabFeedback.expected_answer}`}
                          </p>
                          <p className="mt-1 text-xs text-ink-secondary">
                            {vocabFeedback.explanation}
                          </p>
                          <div className="mt-3 flex justify-end">
                            <Button onClick={advanceVocabDrill}>
                              {vocabDrillIdx + 1 < lesson.vocab_exercises.length
                                ? "Next Word →"
                                : "Finish Lesson →"}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                {vocabStage === "done" && (
                  <div className="rounded-2xl border border-sage bg-sage-soft p-6 text-center">
                    <p className="text-lg font-extrabold text-ink-heading">
                      Lesson {lesson.lesson_number} Complete!
                    </p>
                    <p className="mt-1 text-sm text-ink-secondary">
                      You mastered the characters and read real Japanese words.
                    </p>
                    <div className="mt-5 flex flex-wrap justify-center gap-3">
                      <Link to={`/kana/${validScript}`}>
                        <Button variant="outline">
                          All {scriptLabel} Lessons
                        </Button>
                      </Link>
                      {lesson.next_lesson_slug && (
                        <Button
                          onClick={() =>
                            navigate(
                              `/kana/${validScript}/lesson/${lesson.next_lesson_slug}`
                            )
                          }
                        >
                          Start Next Lesson →
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </Card>
            )}
          </>
        )}
      </main>
    </div>
  );
}
