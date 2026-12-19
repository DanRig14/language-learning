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
import { playTulumiJapanese } from "../utils/tulumiAudio";
import { useTulumiAudioState } from "../utils/useTulumiAudioState";
import { Badge, Button, Card, LoadingState } from "../components/ui/Primitives";

type LessonStepId = "vowels" | "group1" | "group2" | "vocab" | "quiz";
type GroupSubStage = "teach" | "practice";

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

  const [step, setStep] = useState<LessonStepId>("vowels");

  // Group 1 (first 5 kana) teach & short recognition practice state
  const [g1Sub, setG1Sub] = useState<GroupSubStage>("teach");
  const [g1CharIdx, setG1CharIdx] = useState(0);
  const [g1Viewed, setG1Viewed] = useState<number[]>([0]);
  const [g1PracIdx, setG1PracIdx] = useState(0);
  const [g1Feedback, setG1Feedback] = useState<KanaPracticeCheckResult | null>(null);
  const [g1Busy, setG1Busy] = useState(false);

  // Group 2 (next 5+ kana) teach & short recognition practice state
  const [g2Sub, setG2Sub] = useState<GroupSubStage>("teach");
  const [g2CharIdx, setG2CharIdx] = useState(0);
  const [g2Viewed, setG2Viewed] = useState<number[]>([0]);
  const [g2PracIdx, setG2PracIdx] = useState(0);
  const [g2Feedback, setG2Feedback] = useState<KanaPracticeCheckResult | null>(null);
  const [g2Busy, setG2Busy] = useState(false);

  // Step 5: Final Kana Quiz (5-8 randomized recognition questions)
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState<KanaPracticeCheckResult | null>(null);
  const [quizBusy, setQuizBusy] = useState(false);
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [completeResult, setCompleteResult] = useState<KanaAssessmentSubmitResult | null>(null);

  async function loadLesson() {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchKanaCourseLesson(validScript, slug);
      setLesson(data);
      setShowRomaji(data.show_kana_romaji);
      setStep(data.is_vocab_unit ? "vocab" : "vowels");
      setG1Sub("teach");
      setG1CharIdx(0);
      setG1Viewed([0]);
      setG1PracIdx(0);
      setG1Feedback(null);
      setG2Sub("teach");
      setG2CharIdx(0);
      setG2Viewed([0]);
      setG2PracIdx(0);
      setG2Feedback(null);
      setQuizIdx(0);
      setQuizFeedback(null);
      setQuizCorrect(0);
      setQuizFinished(false);
      setCompleteResult(null);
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

  const group1Chars: KanaCourseCharacter[] = useMemo(
    () => (lesson ? lesson.characters.slice(0, 5) : []),
    [lesson]
  );
  const group2Chars: KanaCourseCharacter[] = useMemo(
    () => (lesson ? lesson.characters.slice(5) : []),
    [lesson]
  );
  const group1Practice: KanaExercise[] = useMemo(
    () => lesson?.group1_practice ?? lesson?.practice_exercises.slice(0, 5) ?? [],
    [lesson]
  );
  const group2Practice: KanaExercise[] = useMemo(
    () => lesson?.group2_practice ?? [],
    [lesson]
  );
  const vowelReview: KanaCourseCharacter[] = useMemo(
    () => lesson?.vowel_review ?? [],
    [lesson]
  );

  const steps = useMemo(() => {
    if (!lesson) return [];
    if (lesson.is_vocab_unit) {
      return [
        { id: "vocab" as LessonStepId, label: "1. Words" },
        { id: "quiz" as LessonStepId, label: "2. Final Review" },
      ];
    }
    const list: Array<{ id: LessonStepId; label: string }> = [
      { id: "vowels", label: "1. Vowels" },
      { id: "group1", label: `2. First ${group1Chars.length}` },
    ];
    if (group2Chars.length > 0) {
      list.push({ id: "group2", label: `3. Next ${group2Chars.length}` });
    }
    if (lesson.vocab.length > 0) {
      list.push({
        id: "vocab",
        label: `${list.length + 1}. Vocab (${lesson.vocab.length})`,
      });
    }
    list.push({ id: "quiz", label: `${list.length + 1}. Final Quiz` });
    return list;
  }, [lesson, group1Chars.length, group2Chars.length]);

  const g1AllViewed =
    Boolean(lesson?.completed) || g1Viewed.length >= Math.max(1, group1Chars.length);
  const g2AllViewed =
    group2Chars.length === 0 ||
    Boolean(lesson?.completed) ||
    g2Viewed.length >= group2Chars.length;

  function selectG1Char(idx: number) {
    setG1CharIdx(idx);
    setG1Viewed((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
  }

  function selectG2Char(idx: number) {
    setG2CharIdx(idx);
    setG2Viewed((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
  }

  async function handleCheckGroupPractice(
    group: 1 | 2,
    ex: KanaExercise,
    answer: string
  ) {
    if (!lesson) return;
    const isBusy = group === 1 ? g1Busy : g2Busy;
    const hasFb = group === 1 ? g1Feedback : g2Feedback;
    if (isBusy || hasFb) return;
    if (group === 1) setG1Busy(true);
    else setG2Busy(true);
    try {
      const res = await checkKanaPracticeAnswer(validScript, lesson.slug, {
        exercise_id: ex.id,
        kind: ex.kind,
        target_kana: ex.target_kana,
        user_answer: answer,
      });
      if (group === 1) setG1Feedback(res);
      else setG2Feedback(res);
      speakKana(ex.audio_text, ex.is_vocab);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check answer");
    } finally {
      if (group === 1) setG1Busy(false);
      else setG2Busy(false);
    }
  }

  function advanceGroupPractice(group: 1 | 2) {
    if (!lesson) return;
    if (group === 1) {
      setG1Feedback(null);
      if (g1PracIdx + 1 < group1Practice.length) {
        setG1PracIdx((i) => i + 1);
      } else if (group2Chars.length > 0) {
        setStep("group2");
        setG2Sub("teach");
        setG2CharIdx(0);
      } else if (lesson.vocab.length > 0) {
        setStep("vocab");
      } else {
        setStep("quiz");
      }
    } else {
      setG2Feedback(null);
      if (g2PracIdx + 1 < group2Practice.length) {
        setG2PracIdx((i) => i + 1);
      } else if (lesson.vocab.length > 0) {
        setStep("vocab");
      } else {
        setStep("quiz");
      }
    }
  }

  async function handleQuizAnswer(answer: string) {
    if (!lesson || quizBusy || quizFeedback) return;
    const q = lesson.assessment_questions[quizIdx];
    if (!q) return;
    setQuizBusy(true);
    try {
      const res = await checkKanaPracticeAnswer(validScript, lesson.slug, {
        exercise_id: q.id,
        kind: q.kind,
        target_kana: q.target_kana,
        user_answer: answer,
      });
      setQuizFeedback(res);
      if (res.is_correct) setQuizCorrect((c) => c + 1);
      speakKana(q.audio_text, q.is_vocab);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check answer");
    } finally {
      setQuizBusy(false);
    }
  }

  async function advanceQuiz() {
    if (!lesson) return;
    setQuizFeedback(null);
    const total = lesson.assessment_questions.length;
    if (quizIdx + 1 < total) {
      setQuizIdx((i) => i + 1);
      return;
    }
    setQuizFinished(true);
    setCompleting(true);
    try {
      const score = total > 0 ? Math.round((quizCorrect / total) * 100) : 100;
      const res = await completeKanaCourseLesson(validScript, lesson.slug, score);
      setCompleteResult(res);
      setLesson((prev) =>
        prev
          ? { ...prev, completed: true, status: "completed", best_score: res.best_score }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save progress");
    } finally {
      setCompleting(false);
    }
  }

  function renderTeachGroup(
    groupNum: 1 | 2,
    chars: KanaCourseCharacter[],
    activeIdx: number,
    viewed: number[],
    onSelect: (idx: number) => void,
    allViewed: boolean,
    onStartPractice: () => void
  ) {
    const ch = chars[activeIdx];
    if (!ch) return null;
    const stepLabel =
      groupNum === 1
        ? `Step 2 · First ${chars.length} New Kana`
        : `Step 3 · Next ${chars.length} New Kana`;
    return (
      <Card tone="ivory" className="p-4 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Badge tone="dusty">{stepLabel}</Badge>
          <span className="text-[11px] font-bold text-ink-muted">
            {viewed.length} / {chars.length} viewed
          </span>
        </div>

        {/* Character Pills */}
        <div className="mb-4 flex flex-wrap gap-1.5">
          {chars.map((item, idx) => {
            const isSeen = viewed.includes(idx);
            return (
              <button
                key={item.kana}
                type="button"
                onClick={() => onSelect(idx)}
                className={`min-h-[42px] min-w-[44px] rounded-xl border px-3 font-jp text-lg font-extrabold transition ${
                  idx === activeIdx
                    ? "border-slatejp bg-dusty text-ink-heading shadow-sm"
                    : isSeen
                      ? "border-sage/70 bg-sage-soft/60 text-ink-heading"
                      : "border-warmgray bg-cream text-ink-secondary hover:bg-bluejp-pale"
                }`}
              >
                {item.kana}
              </button>
            );
          })}
        </div>

        {/* Prominent Character + Audio */}
        <div className="flex flex-col items-center rounded-2xl border border-bluejp-soft bg-bluejp-pale/50 px-4 py-4 text-center sm:py-6">
          <span className="font-jp text-6xl font-extrabold leading-none text-ink-heading sm:text-8xl">
            {ch.kana}
          </span>
          {showRomaji && (
            <span className="mt-2.5 rounded-full border border-dusty-border bg-ivory px-4 py-0.5 text-base font-extrabold text-ink-heading sm:text-lg">
              {ch.romaji}
            </span>
          )}
          <button
            type="button"
            onClick={() => speakKana(ch.kana, false)}
            className={`mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-5 text-sm font-extrabold text-ink-heading shadow-sm transition ${
              audioState.isPlaying && audioState.activeText === ch.kana
                ? "border-slatejp bg-dusty"
                : "border-slatejp/40 bg-ivory hover:bg-cream"
            }`}
          >
            {audioState.isLoading && audioState.activeText === ch.kana
              ? "🔊 Loading..."
              : audioState.isPlaying && audioState.activeText === ch.kana
                ? "🔊 Playing..."
                : "🔊 Listen"}
          </button>
          {audioState.error && (
            <p className="mt-2 text-xs font-semibold text-ink-secondary">
              {audioState.error}
            </p>
          )}
        </div>

        {/* Concise Pronunciation & Visual Recognition Tip */}
        <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
          <div className="rounded-2xl border border-warmgray bg-cream p-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-dusty-deep">
              Pronunciation
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-heading sm:text-sm">
              {ch.sound_tip}
            </p>
          </div>
          <div className="rounded-2xl border border-warmgray bg-cream p-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-dusty-deep">
              Visual Shape Tip
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-heading sm:text-sm">
              {ch.mnemonic}
            </p>
          </div>
        </div>

        {ch.lookalikes.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-warmgray bg-cream px-3 py-2.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-dusty-deep">
              Compare:
            </span>
            <span className="rounded-lg border border-slatejp bg-bluejp-pale px-2.5 py-0.5 font-jp text-lg font-extrabold text-ink-heading">
              {ch.kana}
            </span>
            <span className="text-xs font-bold text-ink-muted">vs</span>
            {ch.lookalikes.map((la) => (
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

        <div className="mt-4 flex items-center justify-between gap-2">
          <Button
            variant="outline"
            disabled={activeIdx === 0}
            onClick={() => onSelect(Math.max(0, activeIdx - 1))}
          >
            ← Prev
          </Button>
          {activeIdx + 1 < chars.length ? (
            <Button onClick={() => onSelect(activeIdx + 1)}>
              Next Kana →
            </Button>
          ) : (
            <Button disabled={!allViewed} onClick={onStartPractice}>
              {allViewed
                ? `Practice These ${chars.length} Kana →`
                : `View All ${chars.length} First`}
            </Button>
          )}
        </div>
      </Card>
    );
  }

  function renderPracticeExercise(
    badgeLabel: string,
    ex: KanaExercise,
    idx: number,
    total: number,
    feedback: KanaPracticeCheckResult | null,
    busy: boolean,
    onAnswer: (opt: string) => void,
    onNext: () => void,
    nextLabel: string
  ) {
    return (
      <Card tone="ivory" className="space-y-4 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <Badge tone="dusty">
            {badgeLabel} · {idx + 1} / {total}
          </Badge>
          <span className="text-xs font-bold text-ink-secondary">
            Kana Recognition
          </span>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-cream">
          <div
            className="h-full rounded-full bg-dusty transition-all"
            style={{
              width: `${Math.round(((idx + (feedback ? 1 : 0)) / Math.max(1, total)) * 100)}%`,
            }}
          />
        </div>

        <p className="text-center text-base font-extrabold text-ink-heading">
          {showRomaji ? ex.prompt : ex.prompt_without_romaji}
        </p>

        <div className="flex flex-col items-center gap-2.5">
          {(ex.kind === "kana_to_sound" || ex.kind === "vocab_read") && (
            <div className="rounded-2xl border border-bluejp-soft bg-bluejp-pale/60 px-7 py-3.5 font-jp text-6xl font-extrabold text-ink-heading">
              {ex.target_kana}
            </div>
          )}
          <button
            type="button"
            onClick={() => speakKana(ex.audio_text, ex.is_vocab)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-dusty-border bg-cream px-5 text-sm font-extrabold text-ink-heading hover:bg-bluejp-pale"
          >
            {audioState.isLoading && audioState.activeText === ex.audio_text
              ? "🔊 Loading..."
              : audioState.isPlaying && audioState.activeText === ex.audio_text
                ? "🔊 Playing..."
                : "🔊 Listen"}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          {ex.options.map((opt) => {
            const isCorrectOpt = feedback && opt === feedback.expected_answer;
            return (
              <button
                key={opt}
                type="button"
                disabled={Boolean(feedback) || busy}
                onClick={() => onAnswer(opt)}
                className={`min-h-[54px] rounded-2xl border px-3 py-2.5 text-center transition ${
                  ex.kind === "audio_to_kana" ||
                  ex.kind === "sound_to_kana" ||
                  ex.kind === "lookalike_pick"
                    ? "font-jp text-2xl font-extrabold"
                    : "text-base font-extrabold"
                } ${
                  isCorrectOpt
                    ? "border-sage bg-sage-soft text-ink-heading"
                    : "border-warmgray bg-cream text-ink-heading hover:border-slatejp hover:bg-bluejp-pale"
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>

        {feedback && (
          <div
            className={`rounded-2xl border p-3.5 ${
              feedback.is_correct
                ? "border-sage bg-sage-soft"
                : "border-terracotta bg-terracotta-soft"
            }`}
          >
            <p className="text-sm font-extrabold text-ink-heading">
              {feedback.is_correct
                ? "Correct!"
                : `Answer: ${feedback.expected_answer}`}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              {feedback.explanation}
            </p>
            <div className="mt-3 flex justify-end">
              <Button onClick={onNext}>{nextLabel}</Button>
            </div>
          </div>
        )}
      </Card>
    );
  }

  return (
    <div className="min-h-dvh-safe bg-cream pb-safe text-ink">
      <header className="sticky top-0 z-20 border-b border-warmgray bg-ivory/95 pt-safe backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          <Link
            to={`/kana/${validScript}`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-warmgray bg-cream px-3 text-xs font-extrabold text-ink-heading hover:bg-bluejp-pale"
          >
            ← {scriptLabel}
          </Link>

          <p className="min-w-0 flex-1 truncate text-center text-xs font-extrabold text-ink-heading sm:text-sm">
            {lesson ? `Lesson ${lesson.lesson_number}: ${lesson.title}` : `${scriptLabel} Lesson`}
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

        {lesson && (
          <div className="mx-auto flex max-w-3xl items-center gap-1.5 overflow-x-auto px-3 pb-2 sm:px-4">
            {steps.map((s) => {
              const isActive = step === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStep(s.id)}
                  className={`min-h-[32px] shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                    isActive
                      ? "border-slatejp bg-dusty text-ink-heading shadow-sm"
                      : "border-warmgray bg-cream text-ink-secondary hover:bg-bluejp-pale"
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-3xl px-3 py-3.5 sm:px-4 sm:py-6">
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

        {loading || !lesson ? (
          <LoadingState message={`Loading ${scriptLabel} lesson...`} />
        ) : (
          <>
            {/* STEP 1: QUICK VOWEL REVIEW */}
            {step === "vowels" && (
              <Card tone="ivory" className="space-y-4 p-4 sm:p-6">
                <div>
                  <Badge tone="sage">Step 1 · Quick Vowel Review</Badge>
                  <h2 className="mt-2 text-lg font-extrabold text-ink-heading sm:text-xl">
                    Warm Up: {scriptLabel} Vowels
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-secondary sm:text-sm">
                    Tap each vowel to hear its crisp Japanese sound before learning today&apos;s new kana.
                  </p>
                </div>

                <div className="grid grid-cols-5 gap-2 sm:gap-3">
                  {vowelReview.map((v) => (
                    <button
                      key={v.kana}
                      type="button"
                      onClick={() => speakKana(v.kana, false)}
                      className={`flex min-h-[88px] flex-col items-center justify-center rounded-2xl border p-2 text-center transition ${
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
                  <Button
                    onClick={() => {
                      setStep("group1");
                      setG1Sub("teach");
                      setG1CharIdx(0);
                    }}
                  >
                    Start Step 2: Learn First {group1Chars.length} Kana →
                  </Button>
                </div>
              </Card>
            )}

            {/* STEP 2: FIRST 5 NEW KANA + SHORT RECOGNITION PRACTICE */}
            {step === "group1" &&
              (g1Sub === "teach"
                ? renderTeachGroup(
                    1,
                    group1Chars,
                    g1CharIdx,
                    g1Viewed,
                    selectG1Char,
                    g1AllViewed,
                    () => {
                      setG1Sub("practice");
                      setG1PracIdx(0);
                      setG1Feedback(null);
                    }
                  )
                : group1Practice[g1PracIdx] &&
                  renderPracticeExercise(
                    "Step 2 Practice",
                    group1Practice[g1PracIdx],
                    g1PracIdx,
                    group1Practice.length,
                    g1Feedback,
                    g1Busy,
                    (opt) =>
                      void handleCheckGroupPractice(1, group1Practice[g1PracIdx], opt),
                    () => advanceGroupPractice(1),
                    g1PracIdx + 1 < group1Practice.length
                      ? "Next Question →"
                      : group2Chars.length > 0
                        ? `Continue to Step 3: Next ${group2Chars.length} Kana →`
                        : lesson.vocab.length > 0
                          ? "Continue to Step 4: Vocabulary →"
                          : "Continue to Final Kana Quiz →"
                  ))}

            {/* STEP 3: NEXT 5 NEW KANA + SHORT RECOGNITION PRACTICE */}
            {step === "group2" &&
              (g2Sub === "teach"
                ? renderTeachGroup(
                    2,
                    group2Chars,
                    g2CharIdx,
                    g2Viewed,
                    selectG2Char,
                    g2AllViewed,
                    () => {
                      setG2Sub("practice");
                      setG2PracIdx(0);
                      setG2Feedback(null);
                    }
                  )
                : group2Practice[g2PracIdx] &&
                  renderPracticeExercise(
                    "Step 3 Practice",
                    group2Practice[g2PracIdx],
                    g2PracIdx,
                    group2Practice.length,
                    g2Feedback,
                    g2Busy,
                    (opt) =>
                      void handleCheckGroupPractice(2, group2Practice[g2PracIdx], opt),
                    () => advanceGroupPractice(2),
                    g2PracIdx + 1 < group2Practice.length
                      ? "Next Question →"
                      : lesson.vocab.length > 0
                        ? "Continue to Step 4: Vocabulary →"
                        : "Continue to Final Kana Quiz →"
                  ))}

            {/* STEP 4: VOCABULARY PRACTICE (MAX 3 TAUGHT-KANA WORDS) */}
            {step === "vocab" && (
              <Card tone="ivory" className="space-y-4 p-4 sm:p-6">
                <div>
                  <Badge tone="sage">
                    {lesson.is_vocab_unit
                      ? "Final Vocabulary Unit"
                      : "Step 4 · Vocabulary Practice"}
                  </Badge>
                  <h2 className="mt-2 text-lg font-extrabold text-ink-heading sm:text-xl">
                    {lesson.is_vocab_unit
                      ? `Read ${lesson.vocab.length} Everyday ${scriptLabel} Words`
                      : `${lesson.vocab.length} Simple Words Using Only Your Learned Kana`}
                  </h2>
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
                  <Button
                    onClick={() => {
                      setStep("quiz");
                      setQuizIdx(0);
                      setQuizFeedback(null);
                      setQuizCorrect(0);
                      setQuizFinished(false);
                    }}
                  >
                    Start Step 5: Final Kana Quiz ({lesson.assessment_questions.length}Q) →
                  </Button>
                </div>
              </Card>
            )}

            {/* STEP 5: FINAL KANA QUIZ (5-8 RANDOMIZED QUESTIONS) */}
            {step === "quiz" && (
              <>
                {!quizFinished && lesson.assessment_questions[quizIdx] ? (
                  renderPracticeExercise(
                    "Step 5 · Final Kana Quiz",
                    lesson.assessment_questions[quizIdx],
                    quizIdx,
                    lesson.assessment_questions.length,
                    quizFeedback,
                    quizBusy,
                    (opt) => void handleQuizAnswer(opt),
                    () => void advanceQuiz(),
                    quizIdx + 1 < lesson.assessment_questions.length
                      ? "Next Question →"
                      : completing
                        ? "Saving Progress..."
                        : "Finish Lesson →"
                  )
                ) : (
                  <Card tone="ivory" className="space-y-4 p-4 sm:p-6">
                    <div className="rounded-2xl border border-sage bg-sage-soft p-5 text-center">
                      <Badge tone="sage">Lesson {lesson.lesson_number} Complete!</Badge>
                      <h2 className="mt-2 text-2xl font-extrabold text-ink-heading">
                        Final Kana Quiz: {quizCorrect} /{" "}
                        {lesson.assessment_questions.length} Correct
                      </h2>
                      {completeResult && completeResult.xp_gained > 0 && (
                        <p className="mt-1 text-sm font-bold text-ink-secondary">
                          +{completeResult.xp_gained} XP earned · Progress saved
                        </p>
                      )}
                    </div>

                    {lesson.characters.length > 0 && (
                      <div className="grid grid-cols-5 gap-2">
                        {lesson.characters.map((ch) => (
                          <button
                            key={ch.kana}
                            type="button"
                            onClick={() => speakKana(ch.kana, false)}
                            className="flex flex-col items-center rounded-xl border border-warmgray bg-cream p-2 text-center hover:border-slatejp hover:bg-bluejp-pale"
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
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-2">
                        <Link to={`/kana/${validScript}`}>
                          <Button variant="outline">All {scriptLabel} Lessons</Button>
                        </Link>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setQuizIdx(0);
                            setQuizFeedback(null);
                            setQuizCorrect(0);
                            setQuizFinished(false);
                          }}
                        >
                          Retake Final Quiz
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
          </>
        )}
      </main>
    </div>
  );
}
