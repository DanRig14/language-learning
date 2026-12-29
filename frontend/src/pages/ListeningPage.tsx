import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  getAudioInventory,
  getUserAudioPreferences,
  updateUserAudioPreferences,
  type AudioInventoryResponse,
  type UserAudioPreference,
} from "../api/audio";
import {
  getListeningOverview,
  startQuickListeningPractice,
  submitQuickListeningPractice,
  type ListeningAnswerPayload,
  type ListeningExercise,
  type ListeningExerciseType,
  type ListeningLevelId,
  type ListeningOverviewResponse,
  type QuickPracticeSubmitResponse,
} from "../api/listening";
import { JapaneseInput } from "../components/JapaneseInput";
import { JapaneseAudioPlayer } from "../components/listening/JapaneseAudioPlayer";
import { ShadowingStudio } from "../components/listening/ShadowingStudio";
import { AppShell } from "../components/ui/AppShell";
import { checkJapaneseAnswer } from "../utils/answerCheck";
import { setCachedAudioPreferences } from "../utils/tulumiAudio";

function formatMinutes(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.round(seconds / 60);
  return `${mins} min`;
}

export function ListeningPage() {
  const [overview, setOverview] = useState<ListeningOverviewResponse | null>(null);
  const [audioInv, setAudioInv] = useState<AudioInventoryResponse | null>(null);
  const [audioPref, setAudioPref] = useState<UserAudioPreference | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<ListeningLevelId>("beginner");

  // Inline Quick Practice Drill state
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillType, setDrillType] = useState<ListeningExerciseType | null>(null);
  const [drillLabel, setDrillLabel] = useState<string>("");
  const [drillQuestions, setDrillQuestions] = useState<ListeningExercise[]>([]);
  const [drillIdx, setDrillIdx] = useState(0);
  const [drillSelected, setDrillSelected] = useState<string | null>(null);
  const [drillTyped, setDrillTyped] = useState("");
  const [drillChecked, setDrillChecked] = useState(false);
  const [drillCorrect, setDrillCorrect] = useState(false);
  const [drillAnswers, setDrillAnswers] = useState<ListeningAnswerPayload[]>([]);
  const [drillResult, setDrillResult] = useState<QuickPracticeSubmitResponse | null>(null);
  const drillStartRef = useRef<number>(Date.now());

  async function loadOverview() {
    setLoading(true);
    setError(null);
    try {
      const [data, inv, pref] = await Promise.all([
        getListeningOverview(),
        getAudioInventory().catch(() => null),
        getUserAudioPreferences().catch(() => null),
      ]);
      setOverview(data);
      setAudioInv(inv);
      if (pref) {
        setAudioPref(pref);
        setCachedAudioPreferences(pref);
      }
      setSelectedLevel(data.recommended_level);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Listening Hub.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  const filteredLessons = useMemo(() => {
    if (!overview) return [];
    return overview.lessons.filter((l) => l.level === selectedLevel);
  }, [overview, selectedLevel]);

  const recommendedLesson = useMemo(() => {
    if (!overview) return null;
    return (
      overview.lessons.find((l) => l.recommended) ??
      overview.lessons.find((l) => !l.completed && !l.locked) ??
      overview.lessons[0] ??
      null
    );
  }, [overview]);

  async function launchQuickDrill(exType: ListeningExerciseType, level = selectedLevel) {
    setDrillLoading(true);
    setDrillResult(null);
    try {
      const data = await startQuickListeningPractice({
        exercise_type: exType,
        level,
        count: 5,
      });
      setDrillType(data.exercise_type);
      setDrillLabel(data.exercise_label);
      setDrillQuestions(data.questions);
      setDrillIdx(0);
      setDrillSelected(null);
      setDrillTyped("");
      setDrillChecked(false);
      setDrillCorrect(false);
      setDrillAnswers([]);
      drillStartRef.current = Date.now();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start drill.");
    } finally {
      setDrillLoading(false);
    }
  }

  function closeDrill() {
    setDrillType(null);
    setDrillQuestions([]);
    setDrillResult(null);
  }

  const activeDrillQ = drillQuestions[drillIdx] ?? null;

  function checkDrillAnswer(overrideTyped?: string) {
    if (!activeDrillQ || drillChecked) return;
    const isTyping =
      activeDrillQ.type === "listen_type" || activeDrillQ.type === "dictation";
    let ok = false;
    let given = "";
    let expected = activeDrillQ.correct_answer ?? activeDrillQ.expected_japanese ?? "";

    if (isTyping) {
      const accepted =
        activeDrillQ.accepted_answers.length > 0
          ? activeDrillQ.accepted_answers
          : [expected];
      const verdict = checkJapaneseAnswer(overrideTyped ?? drillTyped, accepted, {
        scriptStrict: false,
        mode: "hiragana",
      });
      if (verdict.status === "incomplete") return;
      ok = verdict.status === "correct";
      given = verdict.given;
      expected = verdict.expected || expected;
    } else {
      if (!drillSelected) return;
      given = drillSelected;
      ok = drillSelected === activeDrillQ.correct_answer;
    }

    setDrillCorrect(ok);
    setDrillChecked(true);
    setDrillAnswers((prev) => [
      ...prev,
      {
        exercise_id: activeDrillQ.id,
        exercise_type: activeDrillQ.type,
        is_correct: ok,
        user_answer: given,
        expected_answer: expected,
        audio_text: activeDrillQ.audio_text,
        reading: activeDrillQ.reading,
        explanation: activeDrillQ.explanation,
        item_key: activeDrillQ.item_key,
        item_type: activeDrillQ.item_type,
      },
    ]);
  }

  async function nextDrillStep(latestAnswers?: ListeningAnswerPayload[]) {
    const all = latestAnswers ?? drillAnswers;
    if (drillIdx + 1 < drillQuestions.length) {
      setDrillIdx((prev) => prev + 1);
      setDrillSelected(null);
      setDrillTyped("");
      setDrillChecked(false);
      setDrillCorrect(false);
      return;
    }
    if (!drillType) return;
    const elapsed = Math.max(10, Math.round((Date.now() - drillStartRef.current) / 1000));
    const res = await submitQuickListeningPractice({
      exercise_type: drillType,
      level: selectedLevel,
      answers: all,
      listening_seconds: elapsed,
    });
    setDrillResult(res);
    loadOverview();
  }

  if (loading) {
    return (
      <AppShell>
        <div className="mx-auto max-w-5xl px-4 py-10">
          <div className="rounded-2xl border border-mist bg-ivory p-8 text-center">
            <p className="text-sm font-medium text-ink-soft">Loading Listening Studio…</p>
          </div>
        </div>
      </AppShell>
    );
  }

  if (error || !overview) {
    return (
      <AppShell>
        <div className="mx-auto max-w-5xl px-4 py-10">
          <div className="rounded-2xl border border-mist bg-ivory p-8 text-center">
            <p className="text-base font-semibold text-deep-slate">
              {error ?? "Could not load Listening Practice."}
            </p>
            <button
              type="button"
              onClick={loadOverview}
              className="mt-4 rounded-xl border border-dusty-blue/50 bg-pale-blue px-4 py-2 text-sm font-semibold text-deep-slate"
            >
              Try Again
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  // Active Quick Drill View
  if (drillType && (activeDrillQ || drillResult)) {
    return (
      <AppShell>
        <div className="mx-auto max-w-3xl">
        <div className="mb-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={closeDrill}
            className="rounded-xl border border-mist bg-ivory px-3.5 py-1.5 text-xs font-semibold text-deep-slate hover:bg-pale-blue/50"
          >
            ← Back to Listening Hub
          </button>
          <span className="rounded-full bg-pale-blue px-3 py-1 text-xs font-semibold text-deep-slate">
            {drillLabel} · {selectedLevel.toUpperCase()}
          </span>
        </div>

        {drillResult ? (
          <div className="rounded-2xl border border-mist bg-ivory p-6 shadow-card">
            <h2 className="text-2xl font-bold text-deep-slate">Quick Drill Complete!</h2>
            <p className="mt-1 text-sm text-ink-soft">
              {drillResult.correct_count} / {drillResult.total_questions} correct ({drillResult.accuracy_pct}%) · +{drillResult.xp_awarded} XP
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => launchQuickDrill(drillType, selectedLevel)}
                className="rounded-xl border border-dusty-blue/50 bg-pale-blue px-5 py-2.5 text-sm font-bold text-deep-slate hover:bg-soft-blue/80"
              >
                Practice Another Set
              </button>
              <button
                type="button"
                onClick={closeDrill}
                className="rounded-xl border border-mist bg-cream px-5 py-2.5 text-sm font-semibold text-deep-slate hover:bg-pale-blue/50"
              >
                Return to Hub
              </button>
            </div>
          </div>
        ) : activeDrillQ ? (
          <div className="rounded-2xl border border-mist bg-ivory p-6 shadow-card">
            <div className="mb-3 flex items-center justify-between text-xs font-semibold text-ink-soft">
              <span>
                Item {drillIdx + 1} of {drillQuestions.length}
              </span>
              <span>{drillLabel}</span>
            </div>
            <h2 className="text-lg font-bold text-deep-slate">{activeDrillQ.prompt}</h2>

            {activeDrillQ.type === "shadowing" ? (
              <div className="mt-4">
                <ShadowingStudio
                  japanese={activeDrillQ.audio_text}
                  reading={activeDrillQ.reading}
                  english={activeDrillQ.english}
                  segments={
                    activeDrillQ.segments.length > 0
                      ? activeDrillQ.segments
                      : [activeDrillQ.audio_text]
                  }
                  tip={activeDrillQ.explanation}
                  onComplete={() => {
                    const next = [
                      ...drillAnswers,
                      {
                        exercise_id: activeDrillQ.id,
                        exercise_type: "shadowing" as const,
                        is_correct: true,
                        user_answer: "completed",
                        expected_answer: activeDrillQ.audio_text,
                        audio_text: activeDrillQ.audio_text,
                        reading: activeDrillQ.reading,
                        explanation: activeDrillQ.explanation,
                        item_key: activeDrillQ.item_key,
                        item_type: activeDrillQ.item_type,
                      },
                    ];
                    setDrillAnswers(next);
                    nextDrillStep(next);
                  }}
                />
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <JapaneseAudioPlayer
                  text={activeDrillQ.audio_text}
                  reading={activeDrillQ.reading}
                  english={activeDrillQ.english}
                  lockTranscript={!drillChecked}
                  defaultShowTranscript={drillChecked}
                  compact
                />

                {activeDrillQ.type === "listen_type" || activeDrillQ.type === "dictation" ? (
                  <JapaneseInput
                    value={drillTyped}
                    onChange={setDrillTyped}
                    onSubmit={(v) => checkDrillAnswer(v)}
                    mode="hiragana"
                    allowModeSwitch
                    allowedModes={["hiragana", "katakana", "direct"]}
                    disabled={drillChecked}
                    autoFocus
                    status={!drillChecked ? "idle" : drillCorrect ? "correct" : "incorrect"}
                    placeholder="Type what you hear in romaji…"
                  />
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {activeDrillQ.options.map((opt) => {
                      const picked = drillSelected === opt;
                      const right = opt === activeDrillQ.correct_answer;
                      let cls =
                        "border-mist bg-cream/70 text-deep-slate hover:border-dusty-blue/60";
                      if (drillChecked) {
                        if (right) cls = "border-sage bg-sage/25 text-deep-slate font-semibold";
                        else if (picked) cls = "border-tulip bg-tulip/25 text-deep-slate";
                      } else if (picked) {
                        cls = "border-dusty-blue bg-pale-blue text-deep-slate font-semibold";
                      }
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={drillChecked}
                          onClick={() => setDrillSelected(opt)}
                          className={`rounded-xl border px-4 py-3 text-left text-sm transition ${cls}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                {drillChecked && (
                  <div
                    className={`rounded-xl border p-4 ${
                      drillCorrect
                        ? "border-sage/70 bg-sage/15"
                        : "border-tulip/70 bg-tulip/15"
                    }`}
                  >
                    <p className="text-sm font-bold text-deep-slate">
                      {drillCorrect ? "✓ Correct!" : "Review the spoken Japanese:"}
                    </p>
                    <p className="mt-1 font-jp text-base font-semibold text-deep-slate">
                      {activeDrillQ.audio_text}
                    </p>
                    <p className="text-sm text-ink">{activeDrillQ.english}</p>
                    {activeDrillQ.explanation && (
                      <p className="mt-1 text-xs text-ink-soft">{activeDrillQ.explanation}</p>
                    )}
                  </div>
                )}

                <div className="flex justify-end">
                  {!drillChecked ? (
                    <button
                      type="button"
                      disabled={
                        activeDrillQ.type === "listen_type" ||
                        activeDrillQ.type === "dictation"
                          ? !drillTyped.trim()
                          : !drillSelected
                      }
                      onClick={() => checkDrillAnswer()}
                      className="rounded-xl border border-dusty-blue/50 bg-pale-blue px-6 py-2.5 text-sm font-bold text-deep-slate hover:bg-soft-blue/80 disabled:opacity-50"
                    >
                      Check Answer
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => nextDrillStep()}
                      className="rounded-xl border border-dusty-blue/50 bg-pale-blue px-6 py-2.5 text-sm font-bold text-deep-slate hover:bg-soft-blue/80"
                    >
                      {drillIdx + 1 < drillQuestions.length ? "Next →" : "Finish Drill →"}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : null}
        </div>
      </AppShell>
    );
  }

  const { stats } = overview;

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-4 sm:space-y-6">
      {/* Hero Banner */}
      <section className="rounded-2xl border border-mist bg-ivory p-4 shadow-card sm:p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-4">
          <div>
            <span className="inline-block rounded-full bg-pale-blue px-2.5 py-0.5 text-[11px] font-semibold text-deep-slate sm:px-3 sm:py-1 sm:text-xs">
              Listening Studio · リスニング
            </span>
            <h1 className="text-fluid-title mt-2 font-bold text-deep-slate">
              Train Your Ear for Real Japanese
            </h1>
            <p className="mt-1 hidden max-w-2xl text-sm text-ink-soft sm:block">
              Build natural comprehension from crisp beginner greetings all the way to JLPT N1
              commentary—with speed controls, audio-only practice, dictation, and shadowing.
            </p>
          </div>
          {recommendedLesson && (
            <div className="w-full shrink-0 sm:w-auto">
              <Link
                to={`/listening/lesson/${recommendedLesson.slug}`}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-dusty-blue/60 bg-pale-blue px-4 py-2.5 text-xs font-bold text-deep-slate shadow-xs transition hover:bg-soft-blue/80 sm:w-auto sm:px-5 sm:py-3 sm:text-sm"
              >
                <span>▶</span>
                <span className="truncate">
                  {recommendedLesson.completed ? "Replay" : "Start"}: {recommendedLesson.title}
                </span>
              </Link>
            </div>
          )}
        </div>

        {/* Listening Progress Stats Strip (compact 3-across primary metrics on iPhone) */}
        <div className="mt-4 grid grid-cols-3 gap-2 sm:mt-5 sm:grid-cols-5 sm:gap-3">
          <div className="rounded-xl border border-mist/80 bg-cream/80 p-2.5 sm:p-3.5">
            <p className="text-[10px] font-medium text-ink-soft sm:text-xs">Accuracy</p>
            <p className="mt-0.5 text-base font-bold text-deep-slate sm:mt-1 sm:text-xl">
              {stats.overall_accuracy_pct}%
            </p>
          </div>
          <div className="rounded-xl border border-mist/80 bg-cream/80 p-2.5 sm:p-3.5">
            <p className="text-[10px] font-medium text-ink-soft sm:text-xs">Lessons</p>
            <p className="mt-0.5 text-base font-bold text-deep-slate sm:mt-1 sm:text-xl">
              {stats.completed_lessons_count}/{stats.total_lessons_count}
            </p>
          </div>
          <div className="hidden rounded-xl border border-mist/80 bg-cream/80 p-3.5 sm:block">
            <p className="text-xs font-medium text-ink-soft">Audio Words Known</p>
            <p className="mt-1 text-xl font-bold text-deep-slate">
              {stats.words_recognized_by_audio}
            </p>
          </div>
          <div className="hidden rounded-xl border border-mist/80 bg-cream/80 p-3.5 sm:block">
            <p className="text-xs font-medium text-ink-soft">Sentence Comp.</p>
            <p className="mt-1 text-xl font-bold text-deep-slate">
              {stats.sentence_comprehension_pct}%
            </p>
          </div>
          <div className="rounded-xl border border-mist/80 bg-cream/80 p-2.5 sm:p-3.5">
            <p className="text-[10px] font-medium text-ink-soft sm:text-xs">Time</p>
            <p className="mt-0.5 text-base font-bold text-deep-slate sm:mt-1 sm:text-xl">
              {formatMinutes(stats.total_listening_seconds)}
            </p>
          </div>
        </div>
      </section>

      {/* Weak Listening Areas (when data exists) */}
      {audioInv && audioPref && (
        <section className="rounded-2xl border border-mist bg-ivory p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-deep-slate">
                Native Japanese Voice Library ·{" "}
                {audioInv.total_native_assets.toLocaleString()} Verified Recordings
              </h2>
              <p className="mt-0.5 text-xs text-ink-soft">
                Real native human recordings ({audioInv.vocab_covered_count.toLocaleString()} vocab,{" "}
                {audioInv.kana_covered_count} kana, {audioInv.sentence_covered_count} sentences)
                play first; synthesized fallback is always clearly labeled.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-deep-slate">
                <span>Preferred Speaker:</span>
                <select
                  value={audioPref.preferred_speaker ?? ""}
                  onChange={async (e) => {
                    const nextSpeaker = e.target.value || "";
                    const updated = await updateUserAudioPreferences({
                      preferred_speaker: nextSpeaker,
                    });
                    setAudioPref(updated);
                    setCachedAudioPreferences(updated);
                  }}
                  className="rounded-lg border border-mist bg-cream px-2.5 py-1.5 text-xs font-semibold text-deep-slate"
                >
                  <option value="">Auto (Best Available Native)</option>
                  {audioInv.speakers.slice(0, 12).map((s) => (
                    <option key={`${s.source}-${s.speaker_name}`} value={s.speaker_name}>
                      {s.speaker_name} ({s.clip_count} clips)
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-xs font-semibold text-deep-slate">
                <span>Default Speed:</span>
                <select
                  value={audioPref.playback_speed}
                  onChange={async (e) => {
                    const updated = await updateUserAudioPreferences({
                      playback_speed: Number(e.target.value),
                    });
                    setAudioPref(updated);
                    setCachedAudioPreferences(updated);
                  }}
                  className="rounded-lg border border-mist bg-cream px-2 py-1.5 text-xs font-semibold text-deep-slate"
                >
                  <option value={0.75}>0.75×</option>
                  <option value={1}>1×</option>
                  <option value={1.25}>1.25×</option>
                  <option value={1.5}>1.5×</option>
                </select>
              </label>
            </div>
          </div>
        </section>
      )}

      {/* Weak Listening Areas (when data exists) */}
      {stats.weak_areas.length > 0 && (
        <section className="rounded-2xl border border-champagne/70 bg-champagne/15 p-5">
          <h2 className="text-sm font-bold text-deep-slate">
            Recommended Listening Focus Areas
          </h2>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {stats.weak_areas.map((w) => (
              <div
                key={w.exercise_type}
                className="flex items-center justify-between gap-3 rounded-xl border border-mist/80 bg-ivory px-4 py-3"
              >
                <div>
                  <p className="text-sm font-semibold text-deep-slate">{w.label}</p>
                  <p className="text-xs text-ink-soft">
                    {w.accuracy_pct}% accuracy across {w.attempts} questions
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    launchQuickDrill(w.exercise_type as ListeningExerciseType, selectedLevel)
                  }
                  className="rounded-lg border border-dusty-blue/50 bg-pale-blue px-3 py-1.5 text-xs font-semibold text-deep-slate hover:bg-soft-blue/70"
                >
                  Drill Now
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 6 Difficulty Levels Selector */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-deep-slate">
            Structured Listening Curriculum
          </h2>
          <Link
            to="/arcade"
            className="text-xs font-semibold text-dusty-blue hover:text-deep-slate"
          >
            Want timed listening games? Open Practice Arcade →
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {overview.levels.map((lvl) => {
            const active = selectedLevel === lvl.id;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setSelectedLevel(lvl.id)}
                className={`rounded-xl border p-3 text-left transition ${
                  active
                    ? "border-dusty-blue bg-pale-blue shadow-xs"
                    : "border-mist bg-ivory hover:border-dusty-blue/50 hover:bg-cream"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm font-bold text-deep-slate">{lvl.label}</span>
                  {lvl.recommended ? (
                    <span className="rounded-full bg-sage/30 px-1.5 py-0.5 text-[10px] font-bold text-deep-slate">
                      Next
                    </span>
                  ) : !lvl.unlocked ? (
                    <span className="text-xs text-ink-soft" title="Unlocks with progress">
                      🔒
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 font-jp text-xs text-ink-soft">{lvl.jp_label}</p>
                <p className="mt-2 text-[11px] font-semibold text-ink-soft">
                  {lvl.completed_lessons}/{lvl.total_lessons} lessons
                </p>
              </button>
            );
          })}
        </div>

        {/* Lessons List for Selected Level */}
        <div className="mt-4 grid gap-3.5 md:grid-cols-2">
          {filteredLessons.map((lesson) => (
            <div
              key={lesson.slug}
              className="flex flex-col justify-between rounded-2xl border border-mist bg-ivory p-5 shadow-card"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-semibold text-ink-soft">
                    Lesson {lesson.order_index} · {lesson.exercise_count} activities
                  </span>
                  {lesson.completed ? (
                    <span className="rounded-full bg-sage/30 px-2.5 py-0.5 text-xs font-bold text-deep-slate">
                      ✓ Passed · Best {lesson.best_score}%
                    </span>
                  ) : lesson.recommended ? (
                    <span className="rounded-full bg-pale-blue px-2.5 py-0.5 text-xs font-bold text-deep-slate">
                      Recommended
                    </span>
                  ) : lesson.locked ? (
                    <span className="rounded-full bg-cream-deep px-2.5 py-0.5 text-xs font-semibold text-ink-soft">
                      🔒 Unlock previous first
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-2.5 text-base font-bold text-deep-slate">
                  {lesson.title}
                </h3>
                <p className="font-jp text-xs text-ink-soft">{lesson.jp_title}</p>
                <p className="mt-2 text-sm text-ink-soft">{lesson.summary}</p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-mist/70 pt-3">
                <span className="text-xs font-semibold text-ink-soft">
                  ~{lesson.estimated_minutes} min · +{lesson.xp_reward} XP
                </span>
                <Link
                  to={`/listening/lesson/${lesson.slug}`}
                  className={`rounded-xl border px-4 py-2 text-xs font-bold transition ${
                    lesson.locked
                      ? "border-mist bg-cream text-ink-soft hover:bg-pale-blue/40 hover:text-deep-slate"
                      : "border-dusty-blue/50 bg-pale-blue text-deep-slate hover:bg-soft-blue/80"
                  }`}
                >
                  {lesson.completed
                    ? "Replay Lesson"
                    : lesson.locked
                    ? "Preview Lesson"
                    : "Start Lesson →"}
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Quick Practice Studio — All 8 Exercise Types */}
      <section className="rounded-2xl border border-mist bg-ivory p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-deep-slate">
              Focused Listening Drills (All 8 Modes)
            </h2>
            <p className="mt-0.5 text-xs text-ink-soft">
              Jump straight into a 5-item targeted drill at{" "}
              <span className="font-semibold text-deep-slate">
                {selectedLevel.toUpperCase()}
              </span>{" "}
              level—mixes curriculum dialogues with live vocabulary from your database.
            </p>
          </div>
          {drillLoading && (
            <span className="text-xs font-semibold text-ink-soft">Preparing audio drill…</span>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {overview.exercise_types.map((ex) => (
            <button
              key={ex.id}
              type="button"
              disabled={drillLoading}
              onClick={() => launchQuickDrill(ex.id, selectedLevel)}
              className="flex flex-col justify-between rounded-xl border border-mist/90 bg-cream/75 p-4 text-left transition hover:border-dusty-blue/60 hover:bg-pale-blue/40"
            >
              <div>
                <p className="font-jp text-[11px] font-semibold text-ink-soft">
                  {ex.jp_label}
                </p>
                <p className="mt-0.5 text-sm font-bold text-deep-slate">{ex.label}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
                  {ex.description}
                </p>
              </div>
              <span className="mt-3 inline-block text-xs font-bold text-deep-slate">
                Start Drill →
              </span>
            </button>
          ))}
        </div>
      </section>
      </div>
    </AppShell>
  );
}
