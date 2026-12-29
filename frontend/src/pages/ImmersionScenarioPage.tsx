import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  getImmersionAttempt,
  respondToImmersionAttempt,
  saveImmersionVocab,
  startImmersionScenario,
  switchImmersionMode,
  type ImmersionAttemptDetail,
  type ImmersionMode,
  type ImmersionVocabItem,
  type InputMethod,
} from "../api/immersion";
import { JapaneseInput } from "../components/JapaneseInput";
import { AppShell } from "../components/ui/AppShell";
import {
  KeyBadge,
  ShortcutsHelpModal,
  ShortcutsHintBar,
} from "../components/ui/KeyboardShortcutsUI";
import { useJapaneseSpeechRecognition } from "../hooks/useJapaneseSpeechRecognition";
import { useLearningShortcuts } from "../hooks/useLearningShortcuts";
import { playTulumiJapanese, stopTulumiAudio } from "../utils/tulumiAudio";
import { playFeedbackChime } from "../utils/tulumiSfx";

const VERDICT_META: Record<string, { label: string; cls: string }> = {
  correct_natural: {
    label: "Natural & Clear",
    cls: "border-sage-border bg-sage text-sage-deep",
  },
  correct_slightly_unnatural: {
    label: "Accepted · Polish Tip",
    cls: "border-champagne-border bg-champagne-soft text-ink-heading",
  },
  understandable_grammar_error: {
    label: "Understandable · Grammar Tip",
    cls: "border-bluejp-soft bg-bluejp-pale text-ink-heading",
  },
  contextually_inappropriate: {
    label: "Off-Topic · Try Again",
    cls: "border-tulip-border bg-tulip text-ink-heading",
  },
  incorrect_unclear: {
    label: "Needs Japanese · Try Again",
    cls: "border-tulip-border bg-tulip text-ink-heading",
  },
};

export function ImmersionScenarioPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();

  const [attempt, setAttempt] = useState<ImmersionAttemptDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [responseText, setResponseText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [switchingMode, setSwitchingMode] = useState(false);

  // Audio & assistance controls
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [volume, setVolume] = useState<number>(1.0);
  const [audioStatus, setAudioStatus] = useState<string | null>(null);
  const [replaysThisTurn, setReplaysThisTurn] = useState<number>(0);

  const [showTranslation, setShowTranslation] = useState<boolean>(true);
  const [showReading, setShowReading] = useState<boolean>(true);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [showChoices, setShowChoices] = useState<boolean>(true);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);

  // Vocabulary inspector drawer state
  const [inspectedVocab, setInspectedVocab] = useState<ImmersionVocabItem | null>(null);
  const [savingWord, setSavingWord] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Reuse Tulumi's ja-JP speech recognition hook
  const speech = useJapaneseSpeechRecognition();

  useEffect(() => {
    if (speech.transcript) {
      setResponseText(speech.transcript);
    }
  }, [speech.transcript]);

  function applyModeDefaults(mode: ImmersionMode) {
    if (mode === "guided") {
      setShowTranslation(true);
      setShowReading(true);
      setShowChoices(true);
      setShowHint(true);
      setPlaybackSpeed(0.95);
    } else if (mode === "immersion") {
      setShowTranslation(false);
      setShowReading(true);
      setShowChoices(false);
      setShowHint(false);
      setPlaybackSpeed(1.0);
    } else {
      setShowTranslation(false);
      setShowReading(false);
      setShowChoices(false);
      setShowHint(false);
      setPlaybackSpeed(1.1);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!attemptId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await getImmersionAttempt(attemptId);
        if (!cancelled) {
          setAttempt(res);
          applyModeDefaults(res.mode);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load immersion scenario");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
      stopTulumiAudio();
    };
  }, [attemptId]);

  async function handlePlayNpcAudio(text: string, reading?: string, rateOverride?: number) {
    setAudioStatus("Playing…");
    setReplaysThisTurn((n) => n + 1);
    const preferredGender =
      attempt?.character_gender === "male"
        ? "male"
        : attempt?.character_gender === "female"
        ? "female"
        : "any";
    const outcome = await playTulumiJapanese({
      text,
      reading,
      audioType: "sentence",
      rate: rateOverride ?? playbackSpeed,
      volume,
      preferredGender,
    });
    setAudioStatus(
      outcome.played
        ? outcome.isNativeHuman
          ? `Native recording (${outcome.sourceLabel})`
          : "Japanese speech synthesis"
        : "Audio unavailable on this device"
    );
  }

  async function handleSwitchMode(nextMode: ImmersionMode) {
    if (!attemptId || !attempt || attempt.mode === nextMode) return;
    setSwitchingMode(true);
    try {
      const updated = await switchImmersionMode(attemptId, nextMode);
      setAttempt(updated);
      applyModeDefaults(nextMode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to switch mode");
    } finally {
      setSwitchingMode(false);
    }
  }

  async function handleSendResponse(text: string, method: InputMethod) {
    if (!attemptId || !text.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    stopTulumiAudio();
    try {
      const res = await respondToImmersionAttempt(attemptId, {
        response_text: text.trim(),
        input_method: method,
        listening_replays_delta: replaysThisTurn,
      });
      setAttempt(res.attempt);
      setResponseText("");
      setReplaysThisTurn(0);
      speech.reset();
      if (res.attempt.status === "completed") {
        playFeedbackChime("complete");
      } else {
        playFeedbackChime(res.turn.passed_stage ? "correct" : "incorrect");
      }
      // Auto-play the NPC's reaction so the dialogue feels alive
      void playTulumiJapanese({
        text: res.turn.npc_reaction_japanese,
        audioType: "sentence",
        rate: playbackSpeed,
        volume,
        preferredGender:
          res.attempt.character_gender === "male" ? "male" : "female",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not evaluate response");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveVocab(item: ImmersionVocabItem) {
    if (!attempt) return;
    setSavingWord(item.word);
    setSavedNotice(null);
    try {
      const res = await saveImmersionVocab({
        scenario_slug: attempt.scenario_slug,
        word: item.word,
        reading: item.reading,
        meaning: item.meaning,
      });
      setSavedNotice(
        res.already_existed_in_srs
          ? `「${res.word}」 is already in your SRS deck.`
          : `Saved 「${res.word}」 to your Vocabulary SRS deck!`
      );
      setAttempt((prev) => {
        if (!prev || !prev.current_stage) return prev;
        return {
          ...prev,
          current_stage: {
            ...prev.current_stage,
            vocab: prev.current_stage.vocab.map((v) =>
              v.word === item.word ? { ...v, saved_to_srs: true } : v
            ),
          },
        };
      });
      if (inspectedVocab?.word === item.word) {
        setInspectedVocab({ ...inspectedVocab, saved_to_srs: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save vocabulary");
    } finally {
      setSavingWord(null);
    }
  }

  async function handleReplay(mode: ImmersionMode, stageIndex?: number) {
    if (!attempt) return;
    try {
      const next = await startImmersionScenario(attempt.scenario_slug, mode, stageIndex);
      navigate(`/immersion/attempt/${next.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start replay");
    }
  }

  const stage = attempt?.current_stage ?? null;

  useLearningShortcuts({
    enabled: Boolean(attempt && attempt.status === "in_progress" && stage),
    isModalOpen: shortcutsOpen,
    optionCount: showChoices && stage ? stage.options.length : 0,
    isBusy: submitting,
    onSelectOption: (idx) => {
      if (showChoices && stage && !submitting) {
        const opt = stage.options[idx];
        if (opt) void handleSendResponse(opt.jp, "choice");
      }
    },
    onReplayAudio:
      stage ? () => void handlePlayNpcAudio(stage.npc_jp, stage.npc_reading) : undefined,
    onToggleHint: () => setShowHint((v) => !v),
    onEscape: () => {
      if (shortcutsOpen) setShortcutsOpen(false);
    },
    onToggleHelp: () => setShortcutsOpen((v) => !v),
  });

  if (loading) {
    return (
      <AppShell>
        <div className="rounded-3xl border border-warmgray bg-ivory p-10 text-center text-sm font-bold text-ink-secondary">
          Entering environment…
        </div>
      </AppShell>
    );
  }

  if (!attempt) {
    return (
      <AppShell>
        <div className="rounded-3xl border border-tulip-border bg-ivory p-8 text-center">
          <p className="text-sm font-bold text-ink-heading">{error ?? "Scenario not found"}</p>
          <Link
            to="/immersion"
            className="mt-4 inline-block rounded-xl border border-slatejp bg-bluejp-pale px-4 py-2 text-xs font-extrabold text-ink-heading"
          >
            Back to Immersion World
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Scene Banner + Live Mode Switcher */}
        <section className="rounded-3xl border border-bluejp-soft bg-ivory p-5 shadow-layered">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/immersion"
                  className="rounded-lg border border-warmgray bg-cream px-2.5 py-1 text-[11px] font-extrabold text-ink-secondary hover:text-ink-heading"
                >
                  ← Immersion World
                </Link>
                <button
                  type="button"
                  onClick={() => void handleReplay(attempt.mode)}
                  className="rounded-lg border border-warmgray bg-cream px-2.5 py-1 text-[11px] font-extrabold text-ink-secondary hover:text-ink-heading"
                >
                  ↺ Restart
                </button>
                <span className="rounded-lg border border-bluejp-soft bg-bluejp-mist px-2.5 py-1 text-[11px] font-extrabold text-ink-heading">
                  {attempt.location_tag} · {attempt.jlpt_code}
                </span>
              </div>
              <h1 className="text-xl font-extrabold text-ink-heading sm:text-2xl">
                {attempt.scenario_title}{" "}
                <span className="font-jp text-base font-bold text-ink-secondary">
                  ({attempt.scenario_jp_title})
                </span>
              </h1>
              <p className="max-w-2xl text-xs text-ink-secondary">{attempt.background_context}</p>
            </div>

            {/* Mode Switcher without losing progress */}
            <div className="flex flex-col items-start gap-1.5 sm:items-end">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                Learning Mode (Switch Anytime)
              </span>
              <div className="flex gap-1.5">
                {(["guided", "immersion", "challenge"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={switchingMode}
                    onClick={() => void handleSwitchMode(m)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold capitalize transition ${
                      attempt.mode === m
                        ? "border-slatejp bg-bluejp-pale text-ink-heading shadow-subtle"
                        : "border-warmgray bg-cream text-ink-secondary hover:text-ink-heading"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Character Bar & Progress */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warmgray bg-cream p-3 text-xs">
            <div>
              <span className="font-extrabold text-ink-heading">
                Speaking with: {attempt.character_name} ({attempt.character_jp_name})
              </span>
              <span className="ml-2 text-ink-secondary">— {attempt.character_personality}</span>
            </div>
            <div className="font-extrabold text-ink-heading">
              Stage {Math.min(attempt.current_stage_index + 1, attempt.total_stages)} /{" "}
              {attempt.total_stages}
            </div>
          </div>
        </section>

        {error && (
          <div className="rounded-2xl border border-tulip-border bg-tulip/50 px-4 py-3 text-xs font-bold text-ink-heading">
            {error}
          </div>
        )}

        {savedNotice && (
          <div className="rounded-2xl border border-sage-border bg-sage/50 px-4 py-2.5 text-xs font-extrabold text-sage-deep">
            {savedNotice}
          </div>
        )}

        {/* Main Two-Column Scene Layout */}
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          {/* LEFT: Conversation Log + Active Stage OR Performance Report */}
          <div className="space-y-4">
            {/* Past Conversation Turns */}
            {attempt.turns.length > 0 && (
              <div className="space-y-2.5 rounded-2xl border border-warmgray bg-ivory p-3 shadow-layered sm:space-y-3 sm:rounded-3xl sm:p-4">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                  Conversation History
                </div>
                {attempt.turns.map((turn) => {
                  const meta = VERDICT_META[turn.evaluation_verdict] ?? {
                    label: turn.evaluation_verdict,
                    cls: "border-warmgray bg-cream text-ink-heading",
                  };
                  return (
                    <div key={turn.id} className="space-y-2 border-b border-warmgray/70 pb-3 last:border-b-0 last:pb-0">
                      <div className="rounded-2xl border border-warmgray bg-cream px-3.5 py-2.5 text-xs">
                        <span className="font-extrabold text-ink-muted">
                          {attempt.character_name}:{" "}
                        </span>
                        <span className="font-jp font-bold text-ink-heading">{turn.npc_japanese}</span>
                      </div>

                      <div className="ml-4 rounded-2xl border border-bluejp-soft bg-bluejp-mist/70 px-3.5 py-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-jp text-sm font-extrabold text-ink-heading">
                            You: {turn.learner_response}
                          </span>
                          <span className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${meta.cls}`}>
                            {meta.label} · {turn.score}%
                          </span>
                        </div>
                        <p className="mt-1 text-ink-secondary">{turn.feedback}</p>
                        {(turn.more_natural_alternative || turn.corrected_japanese) && (
                          <div className="mt-1.5 rounded-lg border border-warmgray bg-ivory px-2.5 py-1.5 text-[11px]">
                            <span className="font-extrabold text-ink-heading">
                              Natural phrasing:{" "}
                            </span>
                            <span className="font-jp font-bold text-ink-heading">
                              {turn.more_natural_alternative ?? turn.corrected_japanese}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-warmgray bg-cream px-3.5 py-2.5 text-xs">
                        <div>
                          <span className="font-extrabold text-ink-muted">
                            {attempt.character_name}:{" "}
                          </span>
                          <span className="font-jp font-bold text-ink-heading">
                            {turn.npc_reaction_japanese}
                          </span>
                          {showTranslation && (
                            <div className="mt-0.5 text-[11px] text-ink-secondary">
                              {turn.npc_reaction_english}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handlePlayNpcAudio(turn.npc_reaction_japanese)}
                          aria-label="Replay character reaction"
                          className="shrink-0 rounded-lg border border-bluejp-soft bg-ivory px-2 py-1 text-[11px] font-bold text-ink-heading hover:bg-bluejp-pale"
                        >
                          🔊
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ACTIVE INTERACTION STAGE */}
            {attempt.status === "in_progress" && stage && (
              <section className="rounded-3xl border border-bluejp-soft bg-ivory p-5 shadow-layered space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-lg border border-dusty-border bg-bluejp-pale px-2.5 py-0.5 text-xs font-extrabold text-ink-heading">
                    Stage {stage.index + 1}: {stage.title}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setShowReading((v) => !v)}
                      className="rounded-lg border border-warmgray bg-cream px-2 py-1 font-bold text-ink-secondary"
                    >
                      {showReading ? "Hide Furigana" : "Show Furigana"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowTranslation((v) => !v)}
                      className="rounded-lg border border-warmgray bg-cream px-2 py-1 font-bold text-ink-secondary"
                    >
                      {showTranslation ? "Hide English" : "Show English"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowHint((v) => !v)}
                      className="rounded-lg border border-warmgray bg-cream px-2 py-1 font-bold text-ink-secondary"
                    >
                      {showHint ? "Hide Hint" : "Show Hint"}
                    </button>
                  </div>
                </div>

                {/* NPC Dialogue Bubble + Audio Player */}
                <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist/80 p-4 space-y-2.5">
                  <div className="text-xs font-extrabold text-ink-muted">
                    {attempt.character_jp_name}
                  </div>
                  <p className="font-jp text-lg font-extrabold leading-relaxed text-ink-heading">
                    {stage.npc_jp}
                  </p>
                  {showReading && (
                    <p className="font-jp text-xs text-ink-secondary">{stage.npc_reading}</p>
                  )}
                  {attempt.mode === "guided" && showReading && (
                    <p className="text-[11px] italic text-ink-muted">{stage.npc_romaji}</p>
                  )}
                  {showTranslation && (
                    <p className="border-t border-bluejp-soft pt-2 text-xs font-bold text-ink-secondary">
                      {stage.npc_en}
                    </p>
                  )}

                  {/* Audio Controls */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handlePlayNpcAudio(stage.npc_jp, stage.npc_reading)}
                      className="rounded-xl border border-slatejp bg-ivory px-3.5 py-1.5 text-xs font-extrabold text-ink-heading hover:bg-bluejp-pale"
                    >
                      ▶ Play Dialogue ({playbackSpeed.toFixed(1)}x)
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePlayNpcAudio(stage.npc_jp, stage.npc_reading, 0.8)}
                      className="rounded-xl border border-warmgray bg-cream px-3 py-1.5 text-xs font-bold text-ink-heading"
                    >
                      Slow (0.8x)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopTulumiAudio();
                        setAudioStatus(null);
                      }}
                      className="rounded-xl border border-warmgray bg-cream px-2.5 py-1.5 text-xs font-bold text-ink-secondary hover:text-ink-heading"
                    >
                      ■ Stop
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleSaveVocab({
                          word: stage.npc_jp,
                          reading: stage.npc_reading,
                          meaning: stage.npc_en,
                          saved_to_srs: false,
                        })
                      }
                      className="rounded-xl border border-sage-border bg-sage/50 px-2.5 py-1.5 text-[11px] font-extrabold text-sage-deep hover:bg-sage"
                    >
                      + Save Phrase
                    </button>
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-ink-secondary">
                      Vol
                      <input
                        type="range"
                        min={0.2}
                        max={1}
                        step={0.1}
                        value={volume}
                        onChange={(e) => setVolume(Number(e.target.value))}
                        className="w-16"
                      />
                    </label>
                    {audioStatus && (
                      <span className="text-[11px] text-ink-muted">{audioStatus}</span>
                    )}
                  </div>
                </div>

                {/* Hint & Grammar Tip */}
                {showHint && (
                  <div className="rounded-2xl border border-champagne-border bg-champagne-soft p-3 text-xs space-y-1">
                    <div className="font-extrabold text-ink-heading">Hint: {stage.hint}</div>
                    <div className="text-ink-secondary">Grammar: {stage.grammar_tip}</div>
                  </div>
                )}

                {/* Free-Form Japanese Text Input (Romaji IME) + Speech Recognition */}
                <div className="space-y-3 rounded-2xl border border-warmgray bg-cream p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-ink-heading">
                      Respond in Japanese (Type with Romaji IME or Speak)
                    </span>
                    <div className="flex items-center gap-2">
                      {speech.supported ? (
                        <button
                          type="button"
                          onClick={() =>
                            speech.isListening
                              ? speech.stopListening()
                              : void speech.startListening()
                          }
                          className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold ${
                            speech.isListening
                              ? "border-tulip-border bg-tulip text-ink-heading"
                              : "border-dusty-border bg-ivory text-ink-heading hover:bg-bluejp-pale"
                          }`}
                        >
                          {speech.isListening ? "■ Stop Mic (ja-JP)" : "🎙 Speak Japanese"}
                        </button>
                      ) : (
                        <span className="text-[11px] text-ink-muted">
                          Mic unavailable in this browser — type below
                        </span>
                      )}
                    </div>
                  </div>

                  {speech.interimTranscript && (
                    <div className="rounded-xl border border-bluejp-soft bg-ivory px-3 py-1.5 font-jp text-xs text-ink-secondary">
                      Hearing: {speech.interimTranscript}
                    </div>
                  )}
                  {speech.error && (
                    <div className="text-[11px] font-bold text-ink-heading">{speech.error}</div>
                  )}
                  {speech.supported && (
                    <p className="text-[10px] text-ink-muted">
                      Note: Speech-to-text transcribes your Japanese words and does not measure pitch accent or pronunciation quality.
                    </p>
                  )}

                  <JapaneseInput
                    value={responseText}
                    onChange={setResponseText}
                    onSubmit={(val) =>
                      void handleSendResponse(val, speech.transcript ? "speech" : "text")
                    }
                    allowModeSwitch
                    allowedModes={["hiragana", "katakana", "direct"]}
                    placeholder="Type romaji (e.g. futari desu) or Japanese…"
                    disabled={submitting}
                    size="md"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowChoices((v) => !v)}
                      className="text-xs font-extrabold text-ink-secondary underline hover:text-ink-heading"
                    >
                      {showChoices ? "Hide Suggested Responses" : "Need Help? Show Suggested Responses"}
                    </button>
                    <button
                      type="button"
                      disabled={submitting || !responseText.trim()}
                      onClick={() =>
                        void handleSendResponse(
                          responseText,
                          speech.transcript ? "speech" : "text"
                        )
                      }
                      className="rounded-xl border border-slatejp bg-bluejp-pale px-5 py-2 text-xs font-extrabold text-ink-heading hover:bg-dusty disabled:opacity-50"
                    >
                      {submitting ? "Evaluating…" : "Send Response →"}
                    </button>
                  </div>
                </div>

                {/* Structured Suggested Responses */}
                {showChoices && stage.options.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                      Suggested Responses (or type your own alternative above)
                    </div>
                    <div className="grid gap-2">
                      {stage.options.map((opt, idx) => (
                        <button
                          key={idx}
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleSendResponse(opt.jp, "choice")}
                          className="flex items-start justify-between gap-2 rounded-2xl border border-warmgray bg-cream px-4 py-3 text-left transition hover:border-slatejp hover:bg-bluejp-mist"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-jp text-sm font-extrabold text-ink-heading">
                              {opt.jp}
                            </div>
                            {showReading && (
                              <div className="font-jp text-[11px] text-ink-secondary">
                                {opt.reading}
                              </div>
                            )}
                            {showTranslation && (
                              <div className="mt-0.5 text-xs text-ink-muted">{opt.en}</div>
                            )}
                          </div>
                          {idx < 4 && <KeyBadge k={String(idx + 1)} className="mt-0.5" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* END-OF-SCENARIO PERFORMANCE REPORT */}
            {attempt.status === "completed" && attempt.summary_report && (
              <section className="rounded-3xl border border-sage-border bg-ivory p-6 shadow-layered space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="rounded-lg border border-sage-border bg-sage px-2.5 py-1 text-xs font-extrabold text-sage-deep">
                      Scenario Complete · +{attempt.summary_report.xp_awarded} XP
                    </span>
                    <h2 className="mt-2 text-xl font-extrabold text-ink-heading">
                      Immersion Performance Report
                    </h2>
                    {attempt.summary_report.improved_over_previous && (
                      <p className="text-xs font-extrabold text-sage-deep">
                        New personal best! Improved over your previous{" "}
                        {attempt.summary_report.previous_best_score}% score.
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleReplay(
                          attempt.mode === "guided"
                            ? "immersion"
                            : attempt.mode === "immersion"
                            ? "challenge"
                            : "challenge"
                        )
                      }
                      className="rounded-xl border border-slatejp bg-bluejp-pale px-4 py-2 text-xs font-extrabold text-ink-heading hover:bg-dusty"
                    >
                      {attempt.mode === "guided"
                        ? "Replay in Immersion Mode →"
                        : "Replay in Challenge Mode →"}
                    </button>
                    <Link
                      to="/immersion"
                      className="rounded-xl border border-warmgray bg-cream px-4 py-2 text-xs font-extrabold text-ink-heading"
                    >
                      Explore More Scenes
                    </Link>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl border border-warmgray bg-cream p-3.5">
                    <div className="text-[11px] font-bold uppercase text-ink-muted">Objectives</div>
                    <div className="mt-1 text-lg font-extrabold text-ink-heading">
                      {attempt.summary_report.objectives_completed} /{" "}
                      {attempt.summary_report.objectives_total}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-warmgray bg-cream p-3.5">
                    <div className="text-[11px] font-bold uppercase text-ink-muted">Accuracy</div>
                    <div className="mt-1 text-lg font-extrabold text-ink-heading">
                      {attempt.summary_report.accuracy_pct}%
                    </div>
                  </div>
                  <div className="rounded-2xl border border-warmgray bg-cream p-3.5">
                    <div className="text-[11px] font-bold uppercase text-ink-muted">Naturalness</div>
                    <div className="mt-1 text-lg font-extrabold text-ink-heading">
                      {attempt.summary_report.naturalness_score}%
                    </div>
                  </div>
                  <div className="rounded-2xl border border-warmgray bg-cream p-3.5">
                    <div className="text-[11px] font-bold uppercase text-ink-muted">Politeness</div>
                    <div className="mt-1 text-lg font-extrabold text-ink-heading">
                      {attempt.summary_report.politeness_score}%
                    </div>
                  </div>
                </div>

                {attempt.summary_report.example_corrections.length > 0 && (
                  <div className="rounded-2xl border border-warmgray bg-cream p-4 space-y-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                      Key Phrasing Upgrades
                    </h3>
                    {attempt.summary_report.example_corrections.map((c, idx) => (
                      <div key={idx} className="rounded-xl border border-warmgray bg-ivory p-3 text-xs">
                        <div className="font-jp text-ink-secondary">
                          Your response: <strong className="text-ink-heading">{c.your_response}</strong>
                        </div>
                        {c.better_alternative && (
                          <div className="mt-1 font-jp text-ink-heading">
                            More natural:{" "}
                            <strong className="text-sage-deep">{c.better_alternative}</strong>
                          </div>
                        )}
                        <div className="mt-1 text-ink-secondary">{c.note}</div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist/70 p-4 text-xs space-y-1.5">
                  <div className="font-extrabold text-ink-heading">Next Recommendations</div>
                  {attempt.summary_report.recommendations.map((r, i) => (
                    <div key={i} className="text-ink-secondary">
                      • {r}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* RIGHT SIDEBAR: Objectives, Context Memory, & Tap-to-Discover Vocabulary */}
          <aside className="space-y-4">
            {/* Objectives Checklist */}
            <div className="rounded-3xl border border-warmgray bg-ivory p-4 shadow-layered">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                Scenario Objectives
              </h2>
              <ul className="mt-3 space-y-2">
                {attempt.objectives.map((obj, idx) => (
                  <li
                    key={obj.id}
                    className={`rounded-xl border p-2.5 text-xs ${
                      obj.completed
                        ? "border-sage-border bg-sage/45 text-ink-heading"
                        : "border-warmgray bg-cream text-ink-secondary"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-extrabold">
                      <span>
                        {obj.completed ? "✓ " : `${idx + 1}. `}
                        {obj.title}
                      </span>
                      {attempt.status === "completed" && (
                        <button
                          type="button"
                          onClick={() => void handleReplay(attempt.mode, idx)}
                          className="text-[10px] underline text-ink-heading"
                        >
                          Practice
                        </button>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px]">{obj.description}</div>
                  </li>
                ))}
              </ul>
            </div>

            {/* Character Context Memory */}
            {Object.keys(attempt.context_memory).length > 0 && (
              <div className="rounded-3xl border border-bluejp-soft bg-bluejp-mist/70 p-4">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                  Character Remembers
                </h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {Object.entries(attempt.context_memory).map(([k, v]) => (
                    <span
                      key={k}
                      className="rounded-lg border border-bluejp-soft bg-ivory px-2.5 py-1 font-jp text-xs font-extrabold text-ink-heading"
                    >
                      {v}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Tap-to-Discover Vocabulary & SRS Save */}
            {stage && stage.vocab.length > 0 && (
              <div className="rounded-3xl border border-warmgray bg-ivory p-4 shadow-layered">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                  Vocabulary Discovery (Tap to Inspect)
                </h2>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {stage.vocab.map((v) => (
                    <button
                      key={v.word}
                      type="button"
                      onClick={() => setInspectedVocab(v)}
                      className={`rounded-xl border px-3 py-1.5 font-jp text-xs font-extrabold transition ${
                        inspectedVocab?.word === v.word
                          ? "border-slatejp bg-bluejp-pale text-ink-heading"
                          : "border-warmgray bg-cream text-ink-heading hover:border-dusty-border"
                      }`}
                    >
                      {v.word} {v.saved_to_srs ? "★" : ""}
                    </button>
                  ))}
                </div>

                {inspectedVocab && (
                  <div className="mt-3 rounded-2xl border border-bluejp-soft bg-cream p-3 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-jp text-base font-extrabold text-ink-heading">
                          {inspectedVocab.word}
                        </div>
                        <div className="font-jp text-[11px] text-ink-secondary">
                          {inspectedVocab.reading}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void playTulumiJapanese({
                            text: inspectedVocab.word,
                            reading: inspectedVocab.reading,
                            audioType: "word",
                          })
                        }
                        className="rounded-lg border border-warmgray bg-ivory px-2.5 py-1 text-[11px] font-extrabold text-ink-heading"
                      >
                        🔊 Hear
                      </button>
                    </div>
                    <p className="text-ink-heading">{inspectedVocab.meaning}</p>
                    <button
                      type="button"
                      disabled={savingWord === inspectedVocab.word || inspectedVocab.saved_to_srs}
                      onClick={() => void handleSaveVocab(inspectedVocab)}
                      className="w-full rounded-xl border border-sage-border bg-sage px-3 py-1.5 text-xs font-extrabold text-sage-deep disabled:opacity-60"
                    >
                      {inspectedVocab.saved_to_srs
                        ? "Saved to SRS Deck ✓"
                        : savingWord === inspectedVocab.word
                        ? "Saving…"
                        : "+ Save to Vocabulary SRS"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>

        {attempt.status === "in_progress" && stage && (
          <ShortcutsHintBar
            items={[
              { key: "1–3", label: "Suggested Reply" },
              { key: "R", label: "Replay Audio" },
              { key: "H", label: "Hint" },
            ]}
            onOpenHelp={() => setShortcutsOpen(true)}
          />
        )}
      </div>

      <ShortcutsHelpModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </AppShell>
  );
}
