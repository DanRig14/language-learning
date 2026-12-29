import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  getListeningLesson,
  saveListeningVocab,
  submitListeningLesson,
  type ListeningAnswerPayload,
  type ListeningExercise,
  type ListeningLessonDetailResponse,
  type ListeningLessonSubmitResponse,
} from "../api/listening";
import { JapaneseInput } from "../components/JapaneseInput";
import { AudioPlayButton } from "../components/audio/AudioPlayButton";
import { JapaneseAudioPlayer } from "../components/listening/JapaneseAudioPlayer";
import { ShadowingStudio } from "../components/listening/ShadowingStudio";
import { AppShell } from "../components/ui/AppShell";
import { checkJapaneseAnswer, normalizeJapanese } from "../utils/answerCheck";
import { toHiragana } from "../utils/romajiIme";

const PARTICLES = ["は", "が", "を", "に", "で", "へ", "と", "も", "の", "か", "から", "まで"];

function analyzeDictationDiff(givenRaw: string, expectedRaw: string): string | null {
  const given = toHiragana(normalizeJapanese(givenRaw));
  const expected = toHiragana(normalizeJapanese(expectedRaw));
  if (!given || !expected || given === expected) return null;

  const missingParticles = PARTICLES.filter(
    (p) => expected.includes(p) && !given.includes(p)
  );
  if (missingParticles.length > 0) {
    return `Check the particle${missingParticles.length > 1 ? "s" : ""}: ${missingParticles.join("、")}.`;
  }
  if (expected.includes("っ") && !given.includes("っ")) {
    return "Watch for the small っ (double consonant pause) in this sentence.";
  }
  if (given.length < expected.length - 2) {
    return "Part of the sentence is missing—replay at 0.75× speed to catch every syllable.";
  }
  return "Compare each kana carefully with the expected sentence below.";
}

type LessonPhase = "prep" | "first_listen" | "exercises" | "summary";

export function ListeningLessonPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [lesson, setLesson] = useState<ListeningLessonDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [phase, setPhase] = useState<LessonPhase>("prep");
  const [savedVocabWords, setSavedVocabWords] = useState<Record<string, boolean>>({});
  const [savingWord, setSavingWord] = useState<string | null>(null);

  // Exercise state
  const [exIdx, setExIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [checked, setChecked] = useState(false);
  const [isCurrentCorrect, setIsCurrentCorrect] = useState(false);
  const [dictationHint, setDictationHint] = useState<string | null>(null);
  const [answers, setAnswers] = useState<ListeningAnswerPayload[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ListeningLessonSubmitResponse | null>(null);

  const startedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setError(null);
    getListeningLesson(slug)
      .then((data) => {
        if (!active) return;
        setLesson(data);
        const initialSaved: Record<string, boolean> = {};
        for (const v of data.key_vocab) {
          if (v.saved_to_srs) initialSaved[v.word] = true;
        }
        setSavedVocabWords(initialSaved);
        setPhase("prep");
        setExIdx(0);
        setAnswers([]);
        setResult(null);
        startedAtRef.current = Date.now();
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load listening lesson.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const currentExercise: ListeningExercise | null = useMemo(() => {
    if (!lesson || exIdx >= lesson.exercises.length) return null;
    return lesson.exercises[exIdx];
  }, [lesson, exIdx]);

  const totalSteps = lesson ? lesson.exercises.length + 2 : 1;
  const currentStepNum =
    phase === "prep"
      ? 1
      : phase === "first_listen"
      ? 2
      : phase === "exercises"
      ? 3 + exIdx
      : totalSteps;
  const progressPct = Math.min(100, Math.round((currentStepNum / totalSteps) * 100));

  async function handleSaveVocab(word: string, reading: string, meaning: string, jlpt: number) {
    setSavingWord(word);
    try {
      await saveListeningVocab({ word, reading, meaning, jlpt_level: jlpt });
      setSavedVocabWords((prev) => ({ ...prev, [word]: true }));
    } catch {
      // Ignore silent failure
    } finally {
      setSavingWord(null);
    }
  }

  function resetQuestionState() {
    setSelectedOption(null);
    setTypedAnswer("");
    setChecked(false);
    setIsCurrentCorrect(false);
    setDictationHint(null);
  }

  function handleCheckAnswer(overrideTyped?: string) {
    if (!currentExercise || checked) return;
    const isTypingMode =
      currentExercise.type === "listen_type" || currentExercise.type === "dictation";

    let correct = false;
    let givenValue = "";
    let expectedValue = currentExercise.correct_answer ?? currentExercise.expected_japanese ?? "";

    if (isTypingMode) {
      const raw = overrideTyped ?? typedAnswer;
      const accepted =
        currentExercise.accepted_answers.length > 0
          ? currentExercise.accepted_answers
          : [expectedValue];
      const verdict = checkJapaneseAnswer(raw, accepted, {
        scriptStrict: false,
        mode: "hiragana",
      });
      if (verdict.status === "incomplete") {
        setDictationHint("Finish typing in Japanese kana before checking (press Space/Enter or complete the syllable).");
        return;
      }
      correct = verdict.status === "correct";
      givenValue = verdict.given;
      expectedValue = verdict.expected || expectedValue;
      if (!correct && currentExercise.type === "dictation") {
        setDictationHint(analyzeDictationDiff(givenValue, expectedValue));
      } else {
        setDictationHint(null);
      }
    } else {
      if (!selectedOption) return;
      givenValue = selectedOption;
      correct = selectedOption === currentExercise.correct_answer;
    }

    setIsCurrentCorrect(correct);
    setChecked(true);
    setAnswers((prev) => [
      ...prev,
      {
        exercise_id: currentExercise.id,
        exercise_type: currentExercise.type,
        is_correct: correct,
        user_answer: givenValue,
        expected_answer: expectedValue,
        audio_text: currentExercise.audio_text,
        reading: currentExercise.reading,
        explanation: currentExercise.explanation,
        item_key: currentExercise.item_key,
        item_type: currentExercise.item_type,
      },
    ]);
  }

  function handleShadowingDone() {
    if (!currentExercise) return;
    const nextAnswers: ListeningAnswerPayload[] = [
      ...answers,
      {
        exercise_id: currentExercise.id,
        exercise_type: "shadowing",
        is_correct: true,
        user_answer: "completed",
        expected_answer: currentExercise.audio_text,
        audio_text: currentExercise.audio_text,
        reading: currentExercise.reading,
        explanation: currentExercise.explanation,
        item_key: currentExercise.item_key,
        item_type: currentExercise.item_type,
      },
    ];
    setAnswers(nextAnswers);
    advanceExercise(nextAnswers);
  }

  async function advanceExercise(latestAnswers?: ListeningAnswerPayload[]) {
    if (!lesson) return;
    const allAnswers = latestAnswers ?? answers;
    if (exIdx + 1 < lesson.exercises.length) {
      setExIdx((prev) => prev + 1);
      resetQuestionState();
      return;
    }

    // Submit completed lesson
    setSubmitting(true);
    const elapsedSec = Math.max(15, Math.round((Date.now() - startedAtRef.current) / 1000));
    try {
      const res = await submitListeningLesson(lesson.slug, {
        answers: allAnswers,
        listening_seconds: elapsedSec,
      });
      setResult(res);
      setPhase("summary");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit lesson results.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="mx-auto max-w-3xl px-4 py-12">
          <div className="rounded-2xl border border-mist bg-ivory p-8 text-center">
            <p className="text-sm font-medium text-ink-soft">Loading listening lesson…</p>
          </div>
        </div>
      </AppShell>
    );
  }

  if (error || !lesson) {
    return (
      <AppShell>
        <div className="mx-auto max-w-3xl px-4 py-12">
          <div className="rounded-2xl border border-mist bg-ivory p-8 text-center">
            <p className="text-base font-semibold text-deep-slate">
              {error ?? "Lesson not found."}
            </p>
            <button
              type="button"
              onClick={() => navigate("/listening")}
              className="mt-4 rounded-xl border border-dusty-blue/50 bg-pale-blue px-4 py-2 text-sm font-semibold text-deep-slate hover:bg-soft-blue/70"
            >
              Back to Listening Hub
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
      {/* Top Lesson Progress Bar */}
      <div className="mb-3.5 flex items-center gap-2.5 sm:mb-6 sm:gap-4">
        <Link
          to="/listening"
          className="rounded-xl border border-mist bg-ivory px-3 py-1.5 text-xs font-semibold text-deep-slate transition hover:bg-pale-blue/50"
        >
          ← Exit
        </Link>
        <div className="flex-1">
          <div className="mb-1 flex items-center justify-between text-xs font-semibold text-ink-soft">
            <span>
              {lesson.title} · <span className="font-jp">{lesson.jp_title}</span>
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-cream-deep">
            <div
              className="h-full rounded-full bg-dusty-blue transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* STAGE 1: INTRO + KEY VOCAB + GRAMMAR PREP */}
      {phase === "prep" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-mist bg-ivory p-4 shadow-card sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-pale-blue px-3 py-1 text-xs font-semibold uppercase text-deep-slate">
                {lesson.level}
              </span>
              <span className="rounded-full bg-cream px-3 py-1 text-xs font-semibold text-ink-soft">
                ~{lesson.estimated_minutes} min · Pass ≥ {lesson.passing_score}%
              </span>
              <span className="rounded-full bg-champagne/30 px-3 py-1 text-xs font-semibold text-deep-slate">
                +{lesson.xp_reward} XP
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-bold text-deep-slate">{lesson.title}</h1>
            <p className="mt-0.5 font-jp text-base text-ink-soft">{lesson.jp_title}</p>
            <p className="mt-3 text-sm leading-relaxed text-ink">{lesson.intro}</p>
          </div>

          {/* Pre-teach Key Vocabulary */}
          <div className="rounded-2xl border border-mist bg-ivory p-5 shadow-card">
            <h2 className="text-base font-bold text-deep-slate">
              1. Key Words to Listen For
            </h2>
            <p className="mt-0.5 text-xs text-ink-soft">
              Preview the sound of each word and save any unfamiliar words directly to your Vocabulary SRS deck.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {lesson.key_vocab.map((v) => {
                const isSaved = Boolean(savedVocabWords[v.word]);
                return (
                  <div
                    key={v.word}
                    className="flex items-start justify-between gap-3 rounded-xl border border-mist/80 bg-cream/80 p-3.5"
                  >
                    <div>
                      <p className="font-jp text-lg font-semibold text-deep-slate">
                        {v.word}
                      </p>
                      {v.reading !== v.word && (
                        <p className="font-jp text-xs text-ink-soft">{v.reading}</p>
                      )}
                      <p className="mt-1 text-sm text-ink">{v.meaning}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <AudioPlayButton
                        text={v.word}
                        reading={v.reading}
                        audioType="word"
                        label="Hear"
                        size="xs"
                      />
                      <button
                        type="button"
                        disabled={isSaved || savingWord === v.word}
                        onClick={() => handleSaveVocab(v.word, v.reading, v.meaning, v.jlpt)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                          isSaved
                            ? "border-sage/60 bg-sage/20 text-deep-slate"
                            : "border-dusty-blue/40 bg-pale-blue/70 text-deep-slate hover:bg-soft-blue/70"
                        }`}
                      >
                        {isSaved
                          ? "✓ In SRS"
                          : savingWord === v.word
                          ? "Saving…"
                          : "+ Save SRS"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Grammar Focus */}
          {lesson.grammar_focus.length > 0 && (
            <div className="rounded-2xl border border-mist bg-ivory p-5 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-deep-slate">
                  2. Listening Grammar Focus
                </h2>
                <Link
                  to="/grammar"
                  className="text-xs font-semibold text-dusty-blue hover:text-deep-slate"
                >
                  Open Grammar Guide →
                </Link>
              </div>
              <div className="mt-3 space-y-2.5">
                {lesson.grammar_focus.map((g) => (
                  <div
                    key={g.pattern}
                    className="rounded-xl border border-mist/80 bg-cream/70 p-3.5"
                  >
                    <p className="font-jp text-sm font-bold text-deep-slate">{g.pattern}</p>
                    <p className="mt-1 text-sm text-ink">{g.explanation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setPhase("first_listen")}
              className="rounded-xl border border-dusty-blue/50 bg-pale-blue px-6 py-3 text-sm font-bold text-deep-slate shadow-xs transition hover:bg-soft-blue/80"
            >
              Start First Listen (No Transcript) →
            </button>
          </div>
        </div>
      )}

      {/* STAGE 2: FIRST LISTEN WITHOUT TRANSCRIPT */}
      {phase === "first_listen" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-mist bg-ivory p-4 shadow-card sm:p-6">
            <span className="rounded-full bg-sage/25 px-3 py-1 text-xs font-semibold text-deep-slate">
              Step 2 · Active First Listen
            </span>
            <h2 className="mt-3 text-xl font-bold text-deep-slate">
              Listen to the Full Dialogue First
            </h2>
            <p className="mt-1.5 text-sm text-ink-soft">
              Try listening once or twice without reading the transcript. Focus on catching the
              key words you just previewed, who is speaking, and the overall situation.
            </p>
          </div>

          <JapaneseAudioPlayer
            text={lesson.dialogue.map((d) => d.japanese).join(" ")}
            dialogue={lesson.dialogue}
            lockTranscript
            label="Full Lesson Dialogue · First Listen"
          />

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPhase("prep")}
              className="rounded-xl border border-mist bg-ivory px-4 py-2.5 text-sm font-semibold text-deep-slate hover:bg-cream"
            >
              ← Back to Vocab
            </button>
            <button
              type="button"
              onClick={() => {
                setPhase("exercises");
                setExIdx(0);
                resetQuestionState();
              }}
              className="rounded-xl border border-dusty-blue/50 bg-pale-blue px-6 py-3 text-sm font-bold text-deep-slate shadow-xs transition hover:bg-soft-blue/80"
            >
              Begin Listening Exercises ({lesson.exercises.length}) →
            </button>
          </div>
        </div>
      )}

      {/* STAGE 3: INTERACTIVE EXERCISES & ASSESSMENT */}
      {phase === "exercises" && currentExercise && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-mist bg-ivory p-4 shadow-card sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-pale-blue px-3 py-1 text-xs font-semibold text-deep-slate">
                  Question {exIdx + 1} of {lesson.exercises.length}
                </span>
                <span className="rounded-full bg-cream px-3 py-1 text-xs font-semibold text-ink-soft">
                  {currentExercise.stage === "assessment" ? "Assessment" : "Practice"}
                </span>
              </div>
              <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                {currentExercise.type.replace(/_/g, " ")}
              </span>
            </div>

            <h2 className="mt-3 text-lg font-bold text-deep-slate">
              {currentExercise.prompt}
            </h2>

            {/* Shadowing Mode */}
            {currentExercise.type === "shadowing" ? (
              <div className="mt-4">
                <ShadowingStudio
                  japanese={currentExercise.audio_text}
                  reading={currentExercise.reading}
                  english={currentExercise.english}
                  segments={
                    currentExercise.segments.length > 0
                      ? currentExercise.segments
                      : [currentExercise.audio_text]
                  }
                  tip={currentExercise.explanation}
                  onComplete={handleShadowingDone}
                />
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {/* Audio Player: locked during blind_listening and before checking typing/choice */}
                <JapaneseAudioPlayer
                  text={currentExercise.audio_text}
                  reading={currentExercise.reading}
                  english={currentExercise.english}
                  dialogue={
                    currentExercise.type === "conversation_comprehension" &&
                    currentExercise.dialogue_indices.length > 0
                      ? currentExercise.dialogue_indices
                          .map((i) => lesson.dialogue[i])
                          .filter(Boolean)
                      : undefined
                  }
                  lockTranscript={
                    !checked &&
                    (currentExercise.type === "blind_listening" ||
                      currentExercise.type === "listen_type" ||
                      currentExercise.type === "dictation" ||
                      currentExercise.type === "listen_choose_jp")
                  }
                  defaultShowTranscript={checked}
                  label={
                    currentExercise.type === "blind_listening"
                      ? "Listening Without Assistance"
                      : "Listen Carefully"
                  }
                  compact
                />

                {/* Typing / Dictation Input */}
                {currentExercise.type === "listen_type" ||
                currentExercise.type === "dictation" ? (
                  <div className="space-y-3">
                    <JapaneseInput
                      value={typedAnswer}
                      onChange={setTypedAnswer}
                      onSubmit={(val) => handleCheckAnswer(val)}
                      mode="hiragana"
                      allowModeSwitch
                      allowedModes={["hiragana", "katakana", "direct"]}
                      disabled={checked}
                      autoFocus
                      status={
                        !checked
                          ? "idle"
                          : isCurrentCorrect
                          ? "correct"
                          : "incorrect"
                      }
                      placeholder={
                        currentExercise.type === "dictation"
                          ? "Type the full sentence in romaji (e.g. watashi ha gakusei desu)…"
                          : "Type what you hear using romaji…"
                      }
                      helperText="Type English letters (romaji) to convert live into Japanese kana."
                    />
                    {dictationHint && (
                      <p className="rounded-xl border border-champagne/70 bg-champagne/20 px-3.5 py-2 text-xs font-medium text-deep-slate">
                        💡 {dictationHint}
                      </p>
                    )}
                  </div>
                ) : (
                  /* Multiple Choice Options */
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {currentExercise.options.map((opt) => {
                      const isSelected = selectedOption === opt;
                      const isRightOption = opt === currentExercise.correct_answer;
                      let style =
                        "border-mist bg-cream/70 text-deep-slate hover:border-dusty-blue/60 hover:bg-pale-blue/40";
                      if (checked) {
                        if (isRightOption) {
                          style = "border-sage bg-sage/25 text-deep-slate font-semibold";
                        } else if (isSelected && !isRightOption) {
                          style = "border-tulip bg-tulip/25 text-deep-slate";
                        } else {
                          style = "border-mist/60 bg-cream/40 text-ink-soft";
                        }
                      } else if (isSelected) {
                        style = "border-dusty-blue bg-pale-blue text-deep-slate font-semibold";
                      }

                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={checked}
                          onClick={() => setSelectedOption(opt)}
                          className={`rounded-xl border px-4 py-3.5 text-left text-sm transition ${style} ${
                            currentExercise.type === "listen_choose_jp"
                              ? "font-jp text-base"
                              : ""
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Feedback Panel */}
                {checked && (
                  <div
                    className={`rounded-xl border p-4 ${
                      isCurrentCorrect
                        ? "border-sage/70 bg-sage/15"
                        : "border-tulip/70 bg-tulip/15"
                    }`}
                  >
                    <p className="text-sm font-bold text-deep-slate">
                      {isCurrentCorrect ? "✓ Correct!" : "Not quite — let's review it"}
                    </p>
                    <p className="mt-1.5 font-jp text-base font-semibold text-deep-slate">
                      {currentExercise.audio_text}
                    </p>
                    {currentExercise.reading &&
                      currentExercise.reading !== currentExercise.audio_text && (
                        <p className="font-jp text-xs text-ink-soft">
                          {currentExercise.reading}
                        </p>
                      )}
                    <p className="mt-1 text-sm text-ink">{currentExercise.english}</p>
                    {currentExercise.explanation && (
                      <p className="mt-2 text-xs leading-relaxed text-ink-soft">
                        {currentExercise.explanation}
                      </p>
                    )}
                  </div>
                )}

                {/* Action Button */}
                <div className="flex justify-end pt-1">
                  {!checked ? (
                    <button
                      type="button"
                      disabled={
                        currentExercise.type === "listen_type" ||
                        currentExercise.type === "dictation"
                          ? !typedAnswer.trim()
                          : !selectedOption
                      }
                      onClick={() => handleCheckAnswer()}
                      className="rounded-xl border border-dusty-blue/50 bg-pale-blue px-6 py-2.5 text-sm font-bold text-deep-slate shadow-xs transition hover:bg-soft-blue/80 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Check Answer
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => advanceExercise()}
                      className="rounded-xl border border-dusty-blue/50 bg-pale-blue px-6 py-2.5 text-sm font-bold text-deep-slate shadow-xs transition hover:bg-soft-blue/80"
                    >
                      {submitting
                        ? "Saving progress…"
                        : exIdx + 1 < lesson.exercises.length
                        ? "Next Question →"
                        : "Finish Lesson →"}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STAGE 4: SUMMARY & FULL TRANSCRIPT REVIEW */}
      {phase === "summary" && result && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-mist bg-ivory p-4 shadow-card sm:p-6">
            <span
              className={`inline-block rounded-full px-3 py-1 text-xs font-bold text-deep-slate ${
                result.passed ? "bg-sage/30" : "bg-tulip/25"
              }`}
            >
              {result.passed
                ? result.first_completion
                  ? "Lesson Passed & Unlocked Next!"
                  : "Lesson Passed (Replay)"
                : `Keep Practicing · Need ${result.passing_score}% to Pass`}
            </span>
            <h1 className="mt-3 text-2xl font-bold text-deep-slate">
              {result.passed ? "Great Listening Work!" : "Almost There!"}
            </h1>
            <p className="mt-1 text-sm text-ink-soft">
              {lesson.title} · {result.correct_count} / {result.total_questions} correct
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-mist/80 bg-cream p-3.5">
                <p className="text-xs font-medium text-ink-soft">Accuracy</p>
                <p className="mt-1 text-xl font-bold text-deep-slate">
                  {result.accuracy_pct}%
                </p>
              </div>
              <div className="rounded-xl border border-mist/80 bg-cream p-3.5">
                <p className="text-xs font-medium text-ink-soft">Best Score</p>
                <p className="mt-1 text-xl font-bold text-deep-slate">
                  {result.best_score}%
                </p>
              </div>
              <div className="rounded-xl border border-mist/80 bg-cream p-3.5">
                <p className="text-xs font-medium text-ink-soft">XP Earned</p>
                <p className="mt-1 text-xl font-bold text-deep-slate">
                  +{result.xp_awarded} XP
                </p>
              </div>
              <div className="rounded-xl border border-mist/80 bg-cream p-3.5">
                <p className="text-xs font-medium text-ink-soft">Mistakes Logged</p>
                <p className="mt-1 text-xl font-bold text-deep-slate">
                  {result.mistakes_logged}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/listening"
                className="rounded-xl border border-dusty-blue/50 bg-pale-blue px-5 py-2.5 text-sm font-bold text-deep-slate hover:bg-soft-blue/80"
              >
                Back to Listening Hub
              </Link>
              <button
                type="button"
                onClick={() => {
                  setPhase("first_listen");
                  setExIdx(0);
                  setAnswers([]);
                  setResult(null);
                  resetQuestionState();
                  startedAtRef.current = Date.now();
                }}
                className="rounded-xl border border-mist bg-cream px-5 py-2.5 text-sm font-semibold text-deep-slate hover:bg-pale-blue/50"
              >
                Replay Lesson
              </button>
              {result.mistakes_logged > 0 && (
                <Link
                  to="/review"
                  className="rounded-xl border border-tulip/60 bg-tulip/20 px-5 py-2.5 text-sm font-semibold text-deep-slate hover:bg-tulip/35"
                >
                  Review Mistakes →
                </Link>
              )}
            </div>
          </div>

          {/* Full Dialogue Transcript with Furigana & Translation */}
          <div className="rounded-2xl border border-mist bg-ivory p-5 shadow-card">
            <h2 className="mb-3 text-base font-bold text-deep-slate">
              Full Dialogue Transcript Review
            </h2>
            <JapaneseAudioPlayer
              text={lesson.dialogue.map((d) => d.japanese).join(" ")}
              dialogue={lesson.dialogue}
              defaultShowTranscript
              label="Replay Dialogue with Transcript & Furigana"
            />
          </div>
        </div>
      )}
      </div>
    </AppShell>
  );
}
