import { useEffect, useState } from "react";
import { saveListeningVocab } from "../api/listening";
import {
  evaluateSpeakingAttempt,
  getSpeakingOverview,
  sendConversationTurn,
  type ConversationScenario,
  type ConversationTurnResponse,
  type PicturePrompt,
  type PronunciationItem,
  type QaPrompt,
  type RoleplayCharacter,
  type SpeakingEvaluateResponse,
  type SpeakingFeedback,
  type SpeakingMode,
  type SpeakingOverviewResponse,
} from "../api/speaking";
import { JapaneseInput } from "../components/JapaneseInput";
import { AudioPlayButton } from "../components/audio/AudioPlayButton";
import { JapaneseAudioPlayer } from "../components/listening/JapaneseAudioPlayer";
import { ShadowingStudio } from "../components/listening/ShadowingStudio";
import { PictureSceneCanvas } from "../components/speaking/PictureSceneCanvas";
import { AppShell } from "../components/ui/AppShell";
import { useJapaneseSpeechRecognition } from "../hooks/useJapaneseSpeechRecognition";
import { playTulumiJapanese } from "../utils/tulumiAudio";

interface ChatMessage {
  sender: "ai" | "user";
  japanese: string;
  reading?: string;
  english?: string;
  feedback?: SpeakingFeedback;
  score?: number;
}

const MODE_TABS: Array<{ id: SpeakingMode; label: string; jp: string }> = [
  { id: "pronunciation", label: "Pronunciation", jp: "発音" },
  { id: "conversation", label: "AI Conversation", jp: "会話" },
  { id: "roleplay", label: "Roleplay", jp: "ロールプレイ" },
  { id: "picture", label: "Picture Speaking", jp: "描写" },
  { id: "qa", label: "Q & A", jp: "質問応答" },
  { id: "shadowing", label: "Shadowing", jp: "シャドーイング" },
];

function FeedbackCard({
  feedback,
  score,
  xpAwarded,
}: {
  feedback: SpeakingFeedback;
  score?: number;
  xpAwarded?: number;
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-bluejp-soft bg-bluejp-mist/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold text-ink-heading">
          Speaking Feedback
        </span>
        <div className="flex items-center gap-2">
          {typeof score === "number" && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold text-ink-heading ${
                score >= 70
                  ? "border border-sage-border bg-sage"
                  : "border border-tulip-border bg-tulip"
              }`}
            >
              Match: {score}%
            </span>
          )}
          {typeof xpAwarded === "number" && xpAwarded > 0 && (
            <span className="rounded-full border border-champagne-border bg-champagne-soft px-2.5 py-0.5 text-xs font-bold text-champagne-deep">
              +{xpAwarded} XP
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-2.5 text-xs sm:grid-cols-2">
        <div className="rounded-xl border border-warmgray bg-ivory p-3">
          <div className="font-bold text-ink-heading">Grammar &amp; Particles</div>
          <p className="mt-1 text-ink-secondary">{feedback.grammar}</p>
        </div>
        <div className="rounded-xl border border-warmgray bg-ivory p-3">
          <div className="font-bold text-ink-heading">Vocabulary</div>
          <p className="mt-1 text-ink-secondary">{feedback.vocabulary}</p>
        </div>
        <div className="rounded-xl border border-warmgray bg-ivory p-3">
          <div className="font-bold text-ink-heading">Word Choice &amp; Register</div>
          <p className="mt-1 text-ink-secondary">{feedback.word_choice}</p>
        </div>
        <div className="rounded-xl border border-warmgray bg-ivory p-3">
          <div className="font-bold text-ink-heading">Sentence Structure</div>
          <p className="mt-1 text-ink-secondary">{feedback.sentence_structure}</p>
        </div>
        <div className="rounded-xl border border-warmgray bg-ivory p-3">
          <div className="font-bold text-ink-heading">Transcript Clarity</div>
          <p className="mt-1 text-ink-secondary">{feedback.pronunciation}</p>
        </div>
        <div className="rounded-xl border border-warmgray bg-ivory p-3">
          <div className="font-bold text-ink-heading">Fluency</div>
          <p className="mt-1 text-ink-secondary">{feedback.fluency}</p>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-ink-muted">
        {feedback.limitation_note}
      </p>
    </div>
  );
}

export function SpeakingStudioPage() {
  const [overview, setOverview] = useState<SpeakingOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<SpeakingMode>("pronunciation");

  const speech = useJapaneseSpeechRecognition();
  const [typedFallback, setTypedFallback] = useState("");
  const [showTypingFallback, setShowTypingFallback] = useState(false);

  // Pronunciation state
  const [pronIdx, setPronIdx] = useState(0);
  const [evalLoading, setEvalLoading] = useState(false);
  const [evalResult, setEvalResult] = useState<SpeakingEvaluateResponse | null>(null);

  // Conversation / Roleplay state
  const [activeScenario, setActiveScenario] = useState<ConversationScenario | null>(null);
  const [activeCharacter, setActiveCharacter] = useState<RoleplayCharacter | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnHint, setTurnHint] = useState<string | null>(null);
  const [chatDone, setChatDone] = useState(false);
  const [sendingTurn, setSendingTurn] = useState(false);
  const [savedVocab, setSavedVocab] = useState<Record<string, boolean>>({});

  // Picture Speaking state
  const [activePic, setActivePic] = useState<PicturePrompt | null>(null);
  const [picResult, setPicResult] = useState<SpeakingEvaluateResponse | null>(null);

  // Q&A state
  const [qaIdx, setQaIdx] = useState(0);
  const [qaResult, setQaResult] = useState<SpeakingEvaluateResponse | null>(null);

  // Shadowing state
  const [shadIdx, setShadIdx] = useState(0);

  async function loadOverview() {
    setLoading(true);
    setError(null);
    try {
      const data = await getSpeakingOverview();
      setOverview(data);
      if (!activePic && data.picture_prompts.length > 0) {
        setActivePic(data.picture_prompts[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Speaking Studio.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
  }, []);

  function switchMode(next: SpeakingMode) {
    speech.reset();
    setTypedFallback("");
    setEvalResult(null);
    setPicResult(null);
    setQaResult(null);
    setMode(next);
  }

  const effectiveSpoken = (speech.transcript || typedFallback).trim();

  async function handleSaveVocab(word: string, reading: string, meaning: string, jlpt: number) {
    try {
      await saveListeningVocab({ word, reading, meaning, jlpt_level: jlpt });
      setSavedVocab((prev) => ({ ...prev, [word]: true }));
    } catch {
      // Ignore
    }
  }

  async function submitPronunciation(item: PronunciationItem) {
    if (!effectiveSpoken) return;
    setEvalLoading(true);
    try {
      const res = await evaluateSpeakingAttempt({
        mode: "pronunciation",
        item_id: item.id,
        level: item.level,
        recognized_text: effectiveSpoken,
        target_japanese: item.japanese,
        target_reading: item.reading,
        expected_particles: item.expected_particles,
        speaking_seconds: speech.elapsedSeconds || 4,
      });
      setEvalResult(res);
      void loadOverview();
    } finally {
      setEvalLoading(false);
    }
  }

  function startConversation(sc: ConversationScenario) {
    speech.reset();
    setTypedFallback("");
    setActiveScenario(sc);
    setActiveCharacter(null);
    setTurnIndex(0);
    setChatDone(false);
    setTurnHint("Press the microphone and reply in Japanese!");
    setChatHistory([
      {
        sender: "ai",
        japanese: sc.opening_japanese,
        reading: sc.opening_reading,
        english: sc.opening_english,
      },
    ]);
    void playTulumiJapanese({
      text: sc.opening_japanese,
      reading: sc.opening_reading,
      audioType: "sentence",
    });
  }

  function startRoleplay(ch: RoleplayCharacter) {
    speech.reset();
    setTypedFallback("");
    setActiveCharacter(ch);
    setActiveScenario(null);
    setTurnIndex(0);
    setChatDone(false);
    setTurnHint(`Speak with ${ch.name} (${ch.register} Japanese).`);
    setChatHistory([
      {
        sender: "ai",
        japanese: ch.opening_japanese,
        reading: ch.opening_reading,
        english: ch.opening_english,
      },
    ]);
    void playTulumiJapanese({
      text: ch.opening_japanese,
      reading: ch.opening_reading,
      audioType: "sentence",
    });
  }

  async function submitChatTurn() {
    if (!effectiveSpoken || sendingTurn) return;
    const isRoleplay = Boolean(activeCharacter);
    const id = activeCharacter ? activeCharacter.id : activeScenario?.slug;
    if (!id) return;

    const userText = effectiveSpoken;
    setSendingTurn(true);
    try {
      const res: ConversationTurnResponse = await sendConversationTurn({
        mode: isRoleplay ? "roleplay" : "conversation",
        slug_or_character_id: id,
        turn_index: turnIndex,
        user_transcript: userText,
        speaking_seconds: speech.elapsedSeconds || 6,
      });

      setChatHistory((prev) => [
        ...prev,
        {
          sender: "user",
          japanese: userText,
          feedback: res.feedback,
          score: res.turn_score,
        },
        {
          sender: "ai",
          japanese: res.reply_japanese,
          reading: res.reply_reading,
          english: res.reply_english,
        },
      ]);
      setTurnIndex((prev) => prev + 1);
      setTurnHint(res.hint);
      setChatDone(res.is_final_turn);
      speech.reset();
      setTypedFallback("");

      void playTulumiJapanese({
        text: res.reply_japanese,
        reading: res.reply_reading,
        audioType: "sentence",
      });
      if (res.is_final_turn) void loadOverview();
    } finally {
      setSendingTurn(false);
    }
  }

  async function submitPictureDescription(pic: PicturePrompt) {
    if (!effectiveSpoken) return;
    setEvalLoading(true);
    try {
      const res = await evaluateSpeakingAttempt({
        mode: "picture",
        item_id: pic.slug,
        level: pic.level,
        recognized_text: effectiveSpoken,
        target_japanese: pic.model_japanese,
        target_reading: pic.model_reading,
        expected_keywords: pic.target_vocab,
        speaking_seconds: speech.elapsedSeconds || 8,
      });
      setPicResult(res);
      void loadOverview();
    } finally {
      setEvalLoading(false);
    }
  }

  async function submitQaAnswer(qa: QaPrompt) {
    if (!effectiveSpoken) return;
    setEvalLoading(true);
    try {
      const res = await evaluateSpeakingAttempt({
        mode: "qa",
        item_id: qa.id,
        level: qa.level,
        recognized_text: effectiveSpoken,
        target_japanese: qa.sample_answer_japanese,
        expected_keywords: qa.expected_keywords,
        speaking_seconds: speech.elapsedSeconds || 5,
      });
      setQaResult(res);
      void loadOverview();
    } finally {
      setEvalLoading(false);
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="mx-auto max-w-5xl px-4 py-10">
          <div className="rounded-2xl border border-warmgray bg-ivory p-8 text-center">
            <p className="text-sm font-semibold text-ink-secondary">
              Loading Speaking Studio…
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  if (error || !overview) {
    return (
      <AppShell>
        <div className="mx-auto max-w-5xl px-4 py-10">
          <div className="rounded-2xl border border-warmgray bg-ivory p-8 text-center">
            <p className="text-base font-bold text-ink-heading">
              {error ?? "Could not load Speaking Studio."}
            </p>
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="mt-4 rounded-xl border border-dusty-border bg-bluejp-pale px-4 py-2 text-sm font-bold text-ink-heading"
            >
              Retry
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  const activePron = overview.pronunciation_items[pronIdx] ?? overview.pronunciation_items[0];
  const activeQa = overview.qa_prompts[qaIdx] ?? overview.qa_prompts[0];
  const activeShad = overview.shadowing_drills[shadIdx] ?? overview.shadowing_drills[0];

  const MicControlBar = ({
    onSubmit,
    submitLabel,
    busy,
  }: {
    onSubmit: () => void;
    submitLabel: string;
    busy?: boolean;
  }) => (
    <div className="space-y-3 rounded-2xl border border-bluejp-soft bg-cream/85 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {!speech.isListening ? (
            <button
              type="button"
              onClick={() => void speech.startListening()}
              className="inline-flex items-center gap-2 rounded-xl border border-tulip-border bg-tulip px-4 py-2.5 text-sm font-bold text-ink-heading shadow-subtle transition hover:bg-tulip-tile"
            >
              <span>🎙</span>
              <span>Speak Japanese (ja-JP)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={speech.stopListening}
              className="inline-flex animate-pulse items-center gap-2 rounded-xl border border-tulip-border bg-tulip-tile px-4 py-2.5 text-sm font-bold text-ink-heading"
            >
              <span>⏹</span>
              <span>Listening… Tap to Stop</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowTypingFallback((v) => !v)}
            className="rounded-xl border border-warmgray bg-ivory px-3 py-2 text-xs font-semibold text-ink-secondary hover:text-ink-heading"
          >
            {showTypingFallback ? "Hide Typing Fallback" : "No Mic? Type Japanese"}
          </button>
        </div>

        <button
          type="button"
          disabled={!effectiveSpoken || busy}
          onClick={onSubmit}
          className="rounded-xl border border-dusty-border bg-dusty px-5 py-2.5 text-sm font-bold text-ink-heading shadow-subtle transition hover:bg-dusty-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Evaluating…" : submitLabel}
        </button>
      </div>

      {/* Live Recognized Speech Box */}
      {(speech.transcript || speech.interimTranscript || speech.isListening) && (
        <div className="rounded-xl border border-bluejp-soft bg-ivory px-3.5 py-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">
            Recognized Japanese (ja-JP)
          </div>
          <p className="mt-1 font-jp text-lg font-semibold text-ink-heading">
            {speech.transcript || speech.interimTranscript || "Speak clearly into your microphone…"}
          </p>
        </div>
      )}

      {/* Playback of Learner's Own Voice */}
      {speech.recordingUrl && (
        <div className="rounded-xl border border-warmgray bg-ivory p-3">
          <div className="mb-1 text-xs font-bold text-ink-heading">
            Your Recording (compare side-by-side with the native speaker):
          </div>
          <audio controls src={speech.recordingUrl} className="w-full" />
        </div>
      )}

      {speech.error && (
        <div className="rounded-xl border border-tulip-border bg-tulip/70 px-3.5 py-2 text-xs font-semibold text-tulip-deep">
          {speech.error}
        </div>
      )}

      {(showTypingFallback || !speech.supported) && (
        <div className="pt-1">
          <JapaneseInput
            value={typedFallback}
            onChange={setTypedFallback}
            onSubmit={onSubmit}
            mode="hiragana"
            allowModeSwitch
            allowedModes={["hiragana", "katakana", "direct"]}
            placeholder="Fallback: type your spoken Japanese response using romaji…"
            size="md"
          />
        </div>
      )}

      <p className="text-[11px] text-ink-muted">
        Uses browser Japanese (`ja-JP`) speech recognition + local recording playback.
        {!speech.supported && " Your browser does not support Web Speech API; use Chrome/Safari/Edge or the typing fallback."}
      </p>
    </div>
  );

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-4 sm:space-y-6">
        {/* Hero Header + Speaking Stats */}
        <section className="rounded-2xl border border-warmgray bg-ivory p-4 shadow-layered sm:p-6">
          <span className="inline-block rounded-full border border-bluejp-soft bg-bluejp-pale px-2.5 py-0.5 text-[11px] font-bold text-ink-heading sm:px-3 sm:py-1 sm:text-xs">
            Speaking Studio · 会話スタジオ
          </span>
          <h1 className="text-fluid-title mt-2 font-extrabold text-ink-heading">
            Speak Real Japanese Aloud
          </h1>
          <p className="mt-1 hidden max-w-2xl text-sm text-ink-secondary sm:block">
            Practice pronunciation against native Japanese speakers, hold multi-turn AI
            conversations and roleplays, describe visual scenes, and answer spoken questions.
          </p>

          <div className="mt-3.5 grid grid-cols-2 gap-2 sm:mt-5 sm:grid-cols-4 sm:gap-3">
            <div className="rounded-xl border border-warmgray bg-cream p-2.5 sm:p-3.5">
              <div className="text-[11px] font-semibold text-ink-secondary sm:text-xs">Sessions</div>
              <div className="mt-0.5 text-lg font-extrabold text-ink-heading sm:mt-1 sm:text-xl">
                {overview.stats.total_sessions}
              </div>
            </div>
            <div className="rounded-xl border border-warmgray bg-cream p-2.5 sm:p-3.5">
              <div className="text-[11px] font-semibold text-ink-secondary sm:text-xs">Avg. Match</div>
              <div className="mt-0.5 text-lg font-extrabold text-ink-heading sm:mt-1 sm:text-xl">
                {overview.stats.avg_match_score}%
              </div>
            </div>
            <div className="rounded-xl border border-warmgray bg-cream p-2.5 sm:p-3.5">
              <div className="text-[11px] font-semibold text-ink-secondary sm:text-xs">Mastered</div>
              <div className="mt-0.5 text-lg font-extrabold text-ink-heading sm:mt-1 sm:text-xl">
                {overview.stats.spoken_items_mastered}
              </div>
            </div>
            <div className="rounded-xl border border-warmgray bg-cream p-2.5 sm:p-3.5">
              <div className="text-[11px] font-semibold text-ink-secondary sm:text-xs">Scenarios</div>
              <div className="mt-0.5 text-lg font-extrabold text-ink-heading sm:mt-1 sm:text-xl">
                {overview.stats.completed_scenarios}
              </div>
            </div>
          </div>
        </section>

        {/* 6 Mode Tabs — Single-Line Horizontal Scroll on Mobile */}
        <nav
          aria-label="Speaking Studio modes"
          className="no-scrollbar flex gap-1.5 overflow-x-auto rounded-2xl border border-warmgray bg-ivory p-1.5 shadow-subtle sm:flex-wrap sm:gap-2 sm:p-2"
        >
          {MODE_TABS.map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchMode(tab.id)}
                className={`flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-bold transition sm:px-3.5 sm:py-2 ${
                  active
                    ? "border-greenjp-border bg-greenjp-soft text-greenjp-deep shadow-subtle"
                    : "border-transparent text-ink-secondary hover:bg-cream hover:text-ink-heading"
                }`}
              >
                <span>{tab.label}</span>
                <span className="hidden font-jp text-[11px] opacity-80 sm:inline">{tab.jp}</span>
              </button>
            );
          })}
        </nav>

        {/* MODE 1: PRONUNCIATION PRACTICE */}
        {mode === "pronunciation" && activePron && (
          <section className="space-y-4 rounded-2xl border border-warmgray bg-ivory p-4 shadow-layered sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-bluejp-soft bg-bluejp-pale px-3 py-0.5 text-xs font-bold uppercase text-ink-heading">
                  {activePron.level}
                </span>
                {activePron.from_studied_vocab && (
                  <span className="rounded-full border border-sage-border bg-sage px-3 py-0.5 text-xs font-bold text-sage-deep">
                    From Your Studied Vocab
                  </span>
                )}
              </div>
              <span className="text-xs font-bold text-ink-secondary">
                Phrase {pronIdx + 1} / {overview.pronunciation_items.length}
              </span>
            </div>

            <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist/70 p-5 text-center">
              <p className="font-jp text-2xl font-extrabold text-ink-heading sm:text-3xl">
                {activePron.japanese}
              </p>
              {activePron.reading !== activePron.japanese && (
                <p className="mt-1 font-jp text-sm text-ink-secondary">
                  {activePron.reading}
                </p>
              )}
              <p className="mt-2 text-sm font-semibold text-ink">{activePron.english}</p>
              <p className="mt-1.5 text-xs text-ink-secondary">
                Focus: {activePron.focus}
              </p>
            </div>

            <JapaneseAudioPlayer
              text={activePron.japanese}
              reading={activePron.reading}
              english={activePron.english}
              label="Reference Native Audio · Listen First"
              compact
            />

            <MicControlBar
              onSubmit={() => void submitPronunciation(activePron)}
              submitLabel="Check Spoken Japanese"
              busy={evalLoading}
            />

            {evalResult && (
              <FeedbackCard
                feedback={evalResult.feedback}
                score={evalResult.match_score}
                xpAwarded={evalResult.xp_awarded}
              />
            )}

            <div className="flex items-center justify-between border-t border-warmgray pt-4">
              <button
                type="button"
                onClick={() => {
                  speech.reset();
                  setTypedFallback("");
                  setEvalResult(null);
                  setPronIdx((i) =>
                    i === 0 ? overview.pronunciation_items.length - 1 : i - 1
                  );
                }}
                className="rounded-xl border border-warmgray bg-cream px-4 py-2 text-xs font-bold text-ink-heading hover:bg-bluejp-pale"
              >
                ← Previous Phrase
              </button>
              <button
                type="button"
                onClick={() => {
                  speech.reset();
                  setTypedFallback("");
                  setEvalResult(null);
                  setPronIdx((i) => (i + 1) % overview.pronunciation_items.length);
                }}
                className="rounded-xl border border-dusty-border bg-bluejp-pale px-4 py-2 text-xs font-bold text-ink-heading hover:bg-dusty"
              >
                Next Phrase →
              </button>
            </div>
          </section>
        )}

        {/* MODE 2: AI CONVERSATION (9 Scenarios) */}
        {mode === "conversation" && (
          <section className="space-y-5">
            {!activeScenario ? (
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {overview.conversation_scenarios.map((sc) => (
                  <div
                    key={sc.slug}
                    className="flex flex-col justify-between rounded-2xl border border-warmgray bg-ivory p-5 shadow-layered"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-bluejp-soft bg-bluejp-pale px-2.5 py-0.5 text-[11px] font-bold uppercase text-ink-heading">
                          {sc.level} · {sc.register}
                        </span>
                        {sc.completed && (
                          <span className="rounded-full border border-sage-border bg-sage px-2 py-0.5 text-[11px] font-bold text-sage-deep">
                            ✓ Done
                          </span>
                        )}
                      </div>
                      <h2 className="mt-2.5 text-base font-extrabold text-ink-heading">
                        {sc.title}
                      </h2>
                      <p className="font-jp text-xs text-ink-secondary">{sc.jp_title}</p>
                      <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                        {sc.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => startConversation(sc)}
                      className="mt-4 w-full rounded-xl border border-dusty-border bg-bluejp-pale py-2 text-xs font-bold text-ink-heading transition hover:bg-dusty"
                    >
                      Start Conversation →
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-4 rounded-2xl border border-warmgray bg-ivory p-6 shadow-layered">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warmgray pb-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-ink-heading">
                      {activeScenario.title} ·{" "}
                      <span className="font-jp">{activeScenario.jp_title}</span>
                    </h2>
                    <p className="text-xs text-ink-secondary">
                      Level: {activeScenario.level.toUpperCase()} · Register:{" "}
                      {activeScenario.register}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveScenario(null)}
                    className="rounded-xl border border-warmgray bg-cream px-3 py-1.5 text-xs font-bold text-ink-heading"
                  >
                    ← All Scenarios
                  </button>
                </div>

                {/* Useful Vocabulary Strip with Save to SRS */}
                {activeScenario.key_vocab.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {activeScenario.key_vocab.map((v) => {
                      const isSaved = v.saved_to_srs || savedVocab[v.word];
                      return (
                        <div
                          key={v.word}
                          className="inline-flex items-center gap-2 rounded-xl border border-bluejp-soft bg-cream px-3 py-1.5 text-xs"
                        >
                          <span className="font-jp font-bold text-ink-heading">
                            {v.word}
                          </span>
                          <span className="text-ink-secondary">({v.meaning})</span>
                          <button
                            type="button"
                            disabled={isSaved}
                            onClick={() =>
                              void handleSaveVocab(v.word, v.reading, v.meaning, v.jlpt)
                            }
                            className="rounded-md border border-sage-border bg-sage px-1.5 py-0.5 text-[10px] font-bold text-sage-deep disabled:opacity-70"
                          >
                            {isSaved ? "✓ SRS" : "+ SRS"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Chat Transcript */}
                <div className="space-y-3">
                  {chatHistory.map((msg, i) => (
                    <div key={i} className="space-y-2">
                      <div
                        className={`rounded-2xl border p-4 ${
                          msg.sender === "ai"
                            ? "border-bluejp-soft bg-bluejp-mist"
                            : "ml-6 border-sage-border bg-sage/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold uppercase text-ink-muted">
                            {msg.sender === "ai" ? "Tulumi Partner" : "You (Spoken)"}
                          </span>
                          {msg.sender === "ai" && (
                            <AudioPlayButton
                              text={msg.japanese}
                              reading={msg.reading}
                              audioType="sentence"
                              label="Replay"
                              size="xs"
                              showSourceTag={false}
                            />
                          )}
                        </div>
                        <p className="mt-1 font-jp text-base font-bold text-ink-heading">
                          {msg.japanese}
                        </p>
                        {msg.english && (
                          <p className="mt-1 text-xs text-ink-secondary">{msg.english}</p>
                        )}
                      </div>
                      {msg.feedback && (
                        <FeedbackCard feedback={msg.feedback} score={msg.score} />
                      )}
                    </div>
                  ))}
                </div>

                {turnHint && !chatDone && (
                  <div className="rounded-xl border border-champagne-border bg-champagne-soft px-3.5 py-2 text-xs font-semibold text-champagne-deep">
                    💡 {turnHint}
                  </div>
                )}

                {!chatDone ? (
                  <MicControlBar
                    onSubmit={() => void submitChatTurn()}
                    submitLabel="Send Spoken Reply →"
                    busy={sendingTurn}
                  />
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sage-border bg-sage p-4">
                    <span className="text-sm font-extrabold text-sage-deep">
                      ✓ Conversation completed! Great speaking practice.
                    </span>
                    <button
                      type="button"
                      onClick={() => startConversation(activeScenario)}
                      className="rounded-xl border border-dusty-border bg-ivory px-4 py-2 text-xs font-bold text-ink-heading"
                    >
                      Practice Again
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* MODE 3: ROLEPLAY (6 Characters) */}
        {mode === "roleplay" && (
          <section className="space-y-5">
            {!activeCharacter ? (
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {overview.roleplay_characters.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex flex-col justify-between rounded-2xl border border-warmgray bg-ivory p-5 shadow-layered"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-2xl">{ch.avatar_emoji}</span>
                        <span className="rounded-full border border-bluejp-soft bg-bluejp-pale px-2.5 py-0.5 text-[11px] font-bold uppercase text-ink-heading">
                          {ch.register} · {ch.level}
                        </span>
                      </div>
                      <h2 className="mt-2.5 text-base font-extrabold text-ink-heading">
                        {ch.name} — {ch.role}
                      </h2>
                      <p className="font-jp text-xs text-ink-secondary">{ch.jp_name}</p>
                      <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                        {ch.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => startRoleplay(ch)}
                      className="mt-4 w-full rounded-xl border border-dusty-border bg-bluejp-pale py-2 text-xs font-bold text-ink-heading transition hover:bg-dusty"
                    >
                      Roleplay with {ch.name} →
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-4 rounded-2xl border border-warmgray bg-ivory p-6 shadow-layered">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warmgray pb-3">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{activeCharacter.avatar_emoji}</span>
                    <div>
                      <h2 className="text-lg font-extrabold text-ink-heading">
                        {activeCharacter.name} ({activeCharacter.role})
                      </h2>
                      <p className="text-xs text-ink-secondary">
                        Register: {activeCharacter.register} · Level:{" "}
                        {activeCharacter.level.toUpperCase()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveCharacter(null)}
                    className="rounded-xl border border-warmgray bg-cream px-3 py-1.5 text-xs font-bold text-ink-heading"
                  >
                    ← All Characters
                  </button>
                </div>

                <div className="space-y-3">
                  {chatHistory.map((msg, i) => (
                    <div key={i} className="space-y-2">
                      <div
                        className={`rounded-2xl border p-4 ${
                          msg.sender === "ai"
                            ? "border-bluejp-soft bg-bluejp-mist"
                            : "ml-6 border-sage-border bg-sage/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold uppercase text-ink-muted">
                            {msg.sender === "ai" ? activeCharacter.name : "You (Spoken)"}
                          </span>
                          {msg.sender === "ai" && (
                            <AudioPlayButton
                              text={msg.japanese}
                              reading={msg.reading}
                              audioType="sentence"
                              label="Replay"
                              size="xs"
                              showSourceTag={false}
                            />
                          )}
                        </div>
                        <p className="mt-1 font-jp text-base font-bold text-ink-heading">
                          {msg.japanese}
                        </p>
                        {msg.english && (
                          <p className="mt-1 text-xs text-ink-secondary">{msg.english}</p>
                        )}
                      </div>
                      {msg.feedback && (
                        <FeedbackCard feedback={msg.feedback} score={msg.score} />
                      )}
                    </div>
                  ))}
                </div>

                {turnHint && !chatDone && (
                  <div className="rounded-xl border border-champagne-border bg-champagne-soft px-3.5 py-2 text-xs font-semibold text-champagne-deep">
                    💡 {turnHint}
                  </div>
                )}

                {!chatDone ? (
                  <MicControlBar
                    onSubmit={() => void submitChatTurn()}
                    submitLabel={`Reply to ${activeCharacter.name} →`}
                    busy={sendingTurn}
                  />
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sage-border bg-sage p-4">
                    <span className="text-sm font-extrabold text-sage-deep">
                      ✓ Roleplay complete with {activeCharacter.name}!
                    </span>
                    <button
                      type="button"
                      onClick={() => startRoleplay(activeCharacter)}
                      className="rounded-xl border border-dusty-border bg-ivory px-4 py-2 text-xs font-bold text-ink-heading"
                    >
                      Replay Roleplay
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* MODE 4: PICTURE SPEAKING */}
        {mode === "picture" && activePic && (
          <section className="space-y-4 rounded-2xl border border-warmgray bg-ivory p-6 shadow-layered">
            <div className="flex flex-wrap gap-2">
              {overview.picture_prompts.map((pic) => (
                <button
                  key={pic.slug}
                  type="button"
                  onClick={() => {
                    setActivePic(pic);
                    setPicResult(null);
                    speech.reset();
                    setTypedFallback("");
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    activePic.slug === pic.slug
                      ? "border-dusty-border bg-bluejp-pale text-ink-heading"
                      : "border-warmgray bg-cream text-ink-secondary hover:text-ink-heading"
                  }`}
                >
                  {pic.title}
                </button>
              ))}
            </div>

            <PictureSceneCanvas sceneId={activePic.scene_id} />

            <div>
              <h2 className="text-lg font-extrabold text-ink-heading">
                {activePic.title} · <span className="font-jp">{activePic.jp_title}</span>
              </h2>
              <p className="mt-1 text-sm text-ink-secondary">{activePic.prompt}</p>
              <p className="mt-1.5 text-xs font-semibold text-dusty-deep">
                Grammar tip: {activePic.grammar_hint}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {activePic.target_vocab.map((w) => (
                  <span
                    key={w}
                    className="rounded-lg border border-bluejp-soft bg-cream px-2.5 py-1 font-jp text-xs font-bold text-ink-heading"
                  >
                    {w}
                  </span>
                ))}
              </div>
            </div>

            <MicControlBar
              onSubmit={() => void submitPictureDescription(activePic)}
              submitLabel="Evaluate Description"
              busy={evalLoading}
            />

            {picResult && (
              <div className="space-y-3">
                <FeedbackCard
                  feedback={picResult.feedback}
                  score={picResult.match_score}
                  xpAwarded={picResult.xp_awarded}
                />
                <div className="rounded-2xl border border-sage-border bg-sage/50 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase text-sage-deep">
                      Model Description
                    </span>
                    <AudioPlayButton
                      text={activePic.model_japanese}
                      reading={activePic.model_reading}
                      audioType="sentence"
                      label="Hear Model"
                      size="xs"
                    />
                  </div>
                  <p className="mt-1.5 font-jp text-base font-bold text-ink-heading">
                    {activePic.model_japanese}
                  </p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    {activePic.model_english}
                  </p>
                </div>
              </div>
            )}
          </section>
        )}

        {/* MODE 5: SPOKEN QUESTION & ANSWER */}
        {mode === "qa" && activeQa && (
          <section className="space-y-4 rounded-2xl border border-warmgray bg-ivory p-6 shadow-layered">
            <div className="flex items-center justify-between">
              <span className="rounded-full border border-bluejp-soft bg-bluejp-pale px-3 py-0.5 text-xs font-bold uppercase text-ink-heading">
                {activeQa.level} · Spoken Q&amp;A
              </span>
              <span className="text-xs font-bold text-ink-secondary">
                Question {qaIdx + 1} / {overview.qa_prompts.length}
              </span>
            </div>

            <JapaneseAudioPlayer
              text={activeQa.question_japanese}
              reading={activeQa.question_reading}
              english={activeQa.question_english}
              label="Listen to the Question, Then Answer Aloud"
              defaultShowTranscript
              compact
            />

            <MicControlBar
              onSubmit={() => void submitQaAnswer(activeQa)}
              submitLabel="Submit Spoken Answer"
              busy={evalLoading}
            />

            {qaResult && (
              <div className="space-y-3">
                <FeedbackCard
                  feedback={qaResult.feedback}
                  score={qaResult.match_score}
                  xpAwarded={qaResult.xp_awarded}
                />
                <div className="rounded-xl border border-bluejp-soft bg-cream p-3.5 text-xs">
                  <div className="font-bold text-ink-heading">Sample Natural Answer:</div>
                  <p className="mt-1 font-jp text-sm font-bold text-ink-heading">
                    {activeQa.sample_answer_japanese}
                  </p>
                  <p className="mt-0.5 text-ink-secondary">
                    {activeQa.sample_answer_english}
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-warmgray pt-4">
              <button
                type="button"
                onClick={() => {
                  speech.reset();
                  setTypedFallback("");
                  setQaResult(null);
                  setQaIdx((i) => (i === 0 ? overview.qa_prompts.length - 1 : i - 1));
                }}
                className="rounded-xl border border-warmgray bg-cream px-4 py-2 text-xs font-bold text-ink-heading"
              >
                ← Previous Question
              </button>
              <button
                type="button"
                onClick={() => {
                  speech.reset();
                  setTypedFallback("");
                  setQaResult(null);
                  setQaIdx((i) => (i + 1) % overview.qa_prompts.length);
                }}
                className="rounded-xl border border-dusty-border bg-bluejp-pale px-4 py-2 text-xs font-bold text-ink-heading"
              >
                Next Question →
              </button>
            </div>
          </section>
        )}

        {/* MODE 6: SHADOWING */}
        {mode === "shadowing" && activeShad && (
          <section className="space-y-4 rounded-2xl border border-warmgray bg-ivory p-6 shadow-layered">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full border border-bluejp-soft bg-bluejp-pale px-3 py-0.5 text-xs font-bold uppercase text-ink-heading">
                {activeShad.level} · Shadowing
              </span>
              <div className="flex gap-1.5">
                {overview.shadowing_drills.map((d, i) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setShadIdx(i)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                      shadIdx === i
                        ? "border-dusty-border bg-bluejp-pale text-ink-heading"
                        : "border-warmgray bg-cream text-ink-secondary"
                    }`}
                  >
                    #{i + 1} ({d.level.toUpperCase()})
                  </button>
                ))}
              </div>
            </div>

            <ShadowingStudio
              japanese={activeShad.japanese}
              reading={activeShad.reading}
              english={activeShad.english}
              segments={activeShad.segments}
              tip={activeShad.tip}
            />
          </section>
        )}
      </div>
    </AppShell>
  );
}
