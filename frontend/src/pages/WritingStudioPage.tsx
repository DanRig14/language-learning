import { useEffect, useState } from "react";
import { saveListeningVocab } from "../api/listening";
import {
  checkSentenceConstruction,
  checkVocabSpelling,
  createJournalEntry,
  deleteJournalEntry,
  evaluateGuidedWriting,
  getWritingOverview,
  listJournalEntries,
  submitHandwriting,
  type GuidedWritingEvaluateResponse,
  type GuidedWritingPrompt,
  type HandwritingSubmitResponse,
  type JournalEntry,
  type SentenceCheckResponse,
  type VocabSpellingSubmitResponse,
  type WritingOverviewResponse,
} from "../api/writing";
import { JapaneseInput } from "../components/JapaneseInput";
import { AudioPlayButton } from "../components/audio/AudioPlayButton";
import { AppShell } from "../components/ui/AppShell";
import { StrokeCanvas } from "../components/writing/StrokeCanvas";
import {
  HIRAGANA_STROKES,
  KANJI_STROKES,
  KATAKANA_STROKES,
  type CharacterStrokeSpec,
} from "../data/strokeOrderData";

type WritingTab =
  | "kana"
  | "kanji"
  | "vocab"
  | "sentences"
  | "guided"
  | "journal";

const TABS: Array<{ id: WritingTab; label: string; jp: string }> = [
  { id: "kana", label: "Kana Handwriting", jp: "かな書字" },
  { id: "kanji", label: "Kanji Handwriting", jp: "漢字書字" },
  { id: "vocab", label: "Vocab Writing", jp: "語彙記述" },
  { id: "sentences", label: "Sentence Builder", jp: "文づくり" },
  { id: "guided", label: "Guided Writing", jp: "作文練習" },
  { id: "journal", label: "Japanese Journal", jp: "日本語日記" },
];

export function WritingStudioPage() {
  const [overview, setOverview] = useState<WritingOverviewResponse | null>(null);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<WritingTab>("kana");

  // Kana & Kanji handwriting state
  const [kanaScript, setKanaScript] = useState<"hiragana" | "katakana">("hiragana");
  const [kanaIdx, setKanaIdx] = useState(0);
  const [kanjiIdx, setKanjiIdx] = useState(0);
  const [hwMode, setHwMode] = useState<"guided" | "independent">("guided");
  const [hwResult, setHwResult] = useState<HandwritingSubmitResponse | null>(null);

  // Vocabulary Writing state
  const [vocabIdx, setVocabIdx] = useState(0);
  const [vocabMode, setVocabMode] = useState<"audio_dictation" | "meaning_to_jp">("audio_dictation");
  const [vocabInput, setVocabInput] = useState("");
  const [vocabResult, setVocabResult] = useState<VocabSpellingSubmitResponse | null>(null);

  // Sentence Construction state
  const [sentIdx, setSentIdx] = useState(0);
  const [arrangedTokens, setArrangedTokens] = useState<number[]>([]);
  const [blankChoice, setBlankChoice] = useState<string | null>(null);
  const [freeSentInput, setFreeSentInput] = useState("");
  const [sentResult, setSentResult] = useState<SentenceCheckResponse | null>(null);

  // Guided Writing state
  const [activePrompt, setActivePrompt] = useState<GuidedWritingPrompt | null>(null);
  const [guidedText, setGuidedText] = useState("");
  const [guidedResult, setGuidedResult] = useState<GuidedWritingEvaluateResponse | null>(null);
  const [guidedBusy, setGuidedBusy] = useState(false);
  const [savedVocab, setSavedVocab] = useState<Record<string, boolean>>({});

  // Journal state
  const [journalTitle, setJournalTitle] = useState("");
  const [journalPromptSlug, setJournalPromptSlug] = useState<string | null>("journal-today");
  const [journalContent, setJournalContent] = useState("");
  const [journalSaving, setJournalSaving] = useState(false);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [ov, entries] = await Promise.all([
        getWritingOverview(),
        listJournalEntries().catch(() => []),
      ]);
      setOverview(ov);
      setJournalEntries(entries);
      if (!activePrompt && ov.guided_prompts.length > 0) {
        setActivePrompt(ov.guided_prompts[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Writing Studio.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const kanaList: CharacterStrokeSpec[] =
    kanaScript === "hiragana" ? HIRAGANA_STROKES : KATAKANA_STROKES;
  const activeKana = kanaList[kanaIdx] ?? kanaList[0];
  const activeKanji = KANJI_STROKES[kanjiIdx] ?? KANJI_STROKES[0];

  async function handleHandwritingComplete(
    spec: CharacterStrokeSpec,
    summary: { strokeCount: number; correctStrokes: number; wrongOrderCount: number }
  ) {
    try {
      const res = await submitHandwriting({
        character: spec.character,
        script_type: spec.scriptType,
        mode: hwMode,
        stroke_count: summary.strokeCount,
        correct_strokes: summary.correctStrokes,
        wrong_order_count: summary.wrongOrderCount,
        level: spec.level,
      });
      setHwResult(res);
      void loadAll();
    } catch {
      // Ignore silent failure
    }
  }

  async function handleCheckVocab() {
    if (!overview || !vocabInput.trim()) return;
    const item = overview.vocab_drills[vocabIdx];
    if (!item) return;
    const res = await checkVocabSpelling({
      vocab_id: item.vocab_id,
      mode: vocabMode,
      user_input: vocabInput,
    });
    setVocabResult(res);
    void loadAll();
  }

  async function handleCheckSentence() {
    if (!overview) return;
    const item = overview.sentence_items[sentIdx];
    if (!item) return;
    let answer = "";
    if (item.kind === "arrange") {
      answer = arrangedTokens.map((i) => item.tokens[i]).join("");
    } else if (item.kind === "fill_blank") {
      answer = blankChoice ?? "";
    } else {
      answer = freeSentInput;
    }
    if (!answer.trim()) return;
    const res = await checkSentenceConstruction({
      item_id: item.id,
      user_answer: answer,
    });
    setSentResult(res);
    void loadAll();
  }

  async function handleEvaluateGuided() {
    if (!guidedText.trim() || guidedBusy) return;
    setGuidedBusy(true);
    try {
      const res = await evaluateGuidedWriting({
        prompt_slug: activePrompt?.slug ?? null,
        level: activePrompt?.level ?? "n5",
        text_japanese: guidedText,
      });
      setGuidedResult(res);
      void loadAll();
    } finally {
      setGuidedBusy(false);
    }
  }

  async function handleSaveJournal() {
    if (!journalTitle.trim() || !journalContent.trim() || journalSaving) return;
    setJournalSaving(true);
    try {
      const created = await createJournalEntry({
        title: journalTitle,
        prompt_slug: journalPromptSlug,
        level: "n5",
        content_japanese: journalContent,
      });
      setJournalEntries((prev) => [created, ...prev]);
      setJournalTitle("");
      setJournalContent("");
      void loadAll();
    } finally {
      setJournalSaving(false);
    }
  }

  async function handleDeleteJournal(entryId: string) {
    await deleteJournalEntry(entryId);
    setJournalEntries((prev) => prev.filter((e) => e.id !== entryId));
    void loadAll();
  }

  async function handleSaveVocabSrs(word: string, reading: string, meaning: string, jlpt: number) {
    await saveListeningVocab({ word, reading, meaning, jlpt_level: jlpt });
    setSavedVocab((prev) => ({ ...prev, [word]: true }));
  }

  if (loading) {
    return (
      <AppShell>
        <div className="mx-auto max-w-5xl px-4 py-10">
          <div className="rounded-2xl border border-warmgray bg-ivory p-8 text-center">
            <p className="text-sm font-semibold text-ink-secondary">
              Loading Writing Studio…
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
              {error ?? "Could not load Writing Studio."}
            </p>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="mt-4 rounded-xl border border-dusty-border bg-bluejp-pale px-4 py-2 text-sm font-bold text-ink-heading"
            >
              Retry
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  const activeVocab = overview.vocab_drills[vocabIdx] ?? overview.vocab_drills[0];
  const activeSent = overview.sentence_items[sentIdx] ?? overview.sentence_items[0];

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:py-8">
        {/* Hero & Separate Writing Skill Stats */}
        <section className="rounded-2xl border border-warmgray bg-ivory p-6 shadow-layered">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-block rounded-full border border-bluejp-soft bg-bluejp-pale px-3 py-1 text-xs font-bold text-ink-heading">
              Writing Studio · 書く・作文
            </span>
            <span className="rounded-full border border-sage-border bg-sage px-3 py-1 text-xs font-bold text-sage-deep">
              Recommended next: {overview.stats.recommended_stage}
            </span>
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold text-ink-heading sm:text-3xl">
            Master Japanese Handwriting, Sentences &amp; Composition
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-ink-secondary">
            Progress from hiragana and katakana stroke order to N5 kanji handwriting, audio-driven
            vocabulary spelling, sentence construction, guided writing feedback, and your personal
            Japanese journal.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-warmgray bg-cream p-3.5">
              <div className="text-xs font-semibold text-ink-secondary">Handwriting Mastered</div>
              <div className="mt-1 text-xl font-extrabold text-ink-heading">
                {overview.stats.handwriting_mastered} chars
              </div>
            </div>
            <div className="rounded-xl border border-warmgray bg-cream p-3.5">
              <div className="text-xs font-semibold text-ink-secondary">Spelling Accuracy</div>
              <div className="mt-1 text-xl font-extrabold text-ink-heading">
                {overview.stats.spelling_accuracy_pct}%
              </div>
            </div>
            <div className="rounded-xl border border-warmgray bg-cream p-3.5">
              <div className="text-xs font-semibold text-ink-secondary">Sentence Accuracy</div>
              <div className="mt-1 text-xl font-extrabold text-ink-heading">
                {overview.stats.sentence_accuracy_pct}%
              </div>
            </div>
            <div className="rounded-xl border border-warmgray bg-cream p-3.5">
              <div className="text-xs font-semibold text-ink-secondary">Journal Entries</div>
              <div className="mt-1 text-xl font-extrabold text-ink-heading">
                {overview.stats.journal_entries_count}
              </div>
            </div>
          </div>
        </section>

        {/* 6 Writing Mode Tabs — Single-Line Horizontal Scroll on Mobile */}
        <nav
          aria-label="Writing Studio modes"
          className="no-scrollbar flex gap-1.5 overflow-x-auto rounded-2xl border border-warmgray bg-ivory p-1.5 shadow-subtle sm:flex-wrap sm:gap-2 sm:p-2"
        >
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setHwResult(null);
                }}
                className={`flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-bold transition sm:px-3.5 sm:py-2 ${
                  active
                    ? "border-greenjp-border bg-greenjp-soft text-greenjp-deep shadow-subtle"
                    : "border-transparent text-ink-secondary hover:bg-cream hover:text-ink-heading"
                }`}
              >
                <span>{t.label}</span>
                <span className="hidden font-jp text-[11px] opacity-80 sm:inline">{t.jp}</span>
              </button>
            );
          })}
        </nav>

        {/* TAB 1: KANA HANDWRITING */}
        {tab === "kana" && activeKana && (
          <section className="grid gap-4 rounded-2xl border border-warmgray bg-ivory p-4 shadow-layered sm:gap-6 sm:p-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div className="flex flex-wrap items-center gap-2">
                {(["hiragana", "katakana"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setKanaScript(s);
                      setKanaIdx(0);
                      setHwResult(null);
                    }}
                    className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold capitalize ${
                      kanaScript === s
                        ? "border-dusty-border bg-bluejp-pale text-ink-heading"
                        : "border-warmgray bg-cream text-ink-secondary"
                    }`}
                  >
                    {s}
                  </button>
                ))}
                <div className="ml-auto inline-flex rounded-xl border border-warmgray bg-linen p-0.5">
                  {(["guided", "independent"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setHwMode(m);
                        setHwResult(null);
                      }}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize ${
                        hwMode === m
                          ? "bg-bluejp-pale text-ink-heading"
                          : "text-ink-secondary"
                      }`}
                    >
                      {m === "guided" ? "Trace" : "Test"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-jp text-5xl font-extrabold text-ink-heading">
                      {activeKana.character}
                    </div>
                    <div className="mt-1 text-sm font-bold text-ink-secondary">
                      Sound: <span className="text-ink-heading">{activeKana.reading}</span> ·{" "}
                      {activeKana.strokes.length} stroke{activeKana.strokes.length > 1 ? "s" : ""}
                    </div>
                  </div>
                  <AudioPlayButton
                    text={activeKana.character}
                    reading={activeKana.character}
                    audioType="character"
                    label="Hear"
                    size="sm"
                  />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
                  {activeKana.tip}
                </p>
              </div>

              {/* Character Picker Grid */}
              <div className="grid grid-cols-5 gap-2">
                {kanaList.map((k, idx) => (
                  <button
                    key={k.character}
                    type="button"
                    onClick={() => {
                      setKanaIdx(idx);
                      setHwResult(null);
                    }}
                    className={`rounded-xl border py-2 text-center font-jp text-lg font-bold transition ${
                      idx === kanaIdx
                        ? "border-dusty-border bg-bluejp-pale text-ink-heading shadow-subtle"
                        : "border-warmgray bg-cream text-ink-secondary hover:text-ink-heading"
                    }`}
                  >
                    {k.character}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4 lg:col-span-7">
              <StrokeCanvas
                spec={activeKana}
                mode={hwMode}
                onComplete={(summary) => void handleHandwritingComplete(activeKana, summary)}
              />
              {hwResult && hwResult.character === activeKana.character && (
                <div className="rounded-xl border border-sage-border bg-sage p-3.5 text-center text-xs font-bold text-sage-deep">
                  {hwResult.feedback} (+{hwResult.xp_awarded} XP · Score {hwResult.score_pct}%)
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 2: KANJI HANDWRITING */}
        {tab === "kanji" && activeKanji && (
          <section className="grid gap-4 rounded-2xl border border-warmgray bg-ivory p-4 shadow-layered sm:gap-6 sm:p-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full border border-bluejp-soft bg-bluejp-pale px-3 py-1 text-xs font-bold uppercase text-ink-heading">
                  JLPT {activeKanji.level} · {activeKanji.strokes.length} Strokes
                </span>
                <div className="inline-flex rounded-xl border border-warmgray bg-linen p-0.5">
                  {(["guided", "independent"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setHwMode(m);
                        setHwResult(null);
                      }}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize ${
                        hwMode === m
                          ? "bg-bluejp-pale text-ink-heading"
                          : "text-ink-secondary"
                      }`}
                    >
                      {m === "guided" ? "Guided Trace" : "Independent Test"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-jp text-5xl font-extrabold text-ink-heading">
                      {activeKanji.character}
                    </div>
                    <div className="mt-1 text-base font-extrabold text-ink-heading">
                      {activeKanji.meaning}
                    </div>
                    <div className="mt-0.5 font-jp text-xs text-ink-secondary">
                      On: {activeKanji.onyomi} · Kun: {activeKanji.kunyomi}
                    </div>
                  </div>
                  <AudioPlayButton
                    text={activeKanji.character}
                    reading={activeKanji.kunyomi?.split(/[・\s]/)[0] || activeKanji.reading}
                    audioType="word"
                    label="Hear"
                    size="sm"
                  />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
                  {activeKanji.tip}
                </p>
              </div>

              <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
                {KANJI_STROKES.map((k, idx) => (
                  <button
                    key={k.character}
                    type="button"
                    onClick={() => {
                      setKanjiIdx(idx);
                      setHwResult(null);
                    }}
                    className={`rounded-xl border py-2 text-center font-jp text-lg font-bold transition ${
                      idx === kanjiIdx
                        ? "border-dusty-border bg-bluejp-pale text-ink-heading shadow-subtle"
                        : "border-warmgray bg-cream text-ink-secondary hover:text-ink-heading"
                    }`}
                  >
                    {k.character}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4 lg:col-span-7">
              <StrokeCanvas
                spec={activeKanji}
                mode={hwMode}
                onComplete={(summary) => void handleHandwritingComplete(activeKanji, summary)}
              />
              {hwResult && hwResult.character === activeKanji.character && (
                <div className="rounded-xl border border-sage-border bg-sage p-3.5 text-center text-xs font-bold text-sage-deep">
                  {hwResult.feedback} (+{hwResult.xp_awarded} XP · Score {hwResult.score_pct}%)
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 3: VOCABULARY WRITING */}
        {tab === "vocab" && activeVocab && (
          <section className="space-y-4 rounded-2xl border border-warmgray bg-ivory p-6 shadow-layered">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-warmgray bg-linen p-1">
                <button
                  type="button"
                  onClick={() => {
                    setVocabMode("audio_dictation");
                    setVocabResult(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    vocabMode === "audio_dictation"
                      ? "bg-bluejp-pale text-ink-heading"
                      : "text-ink-secondary"
                  }`}
                >
                  🔊 Listen &amp; Write
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVocabMode("meaning_to_jp");
                    setVocabResult(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    vocabMode === "meaning_to_jp"
                      ? "bg-bluejp-pale text-ink-heading"
                      : "text-ink-secondary"
                  }`}
                >
                  Meaning → Japanese
                </button>
              </div>
              <span className="text-xs font-bold text-ink-secondary">
                Word {vocabIdx + 1} / {overview.vocab_drills.length}
              </span>
            </div>

            <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist p-5 text-center">
              {vocabMode === "audio_dictation" ? (
                <div className="space-y-3">
                  <p className="text-sm font-bold text-ink-heading">
                    Listen to the Japanese word and write it accurately in kana or kanji:
                  </p>
                  <AudioPlayButton
                    text={activeVocab.word}
                    reading={activeVocab.reading}
                    audioType="word"
                    label="Play Word Audio"
                    size="md"
                    showSlowOption
                  />
                </div>
              ) : (
                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                    Write the Japanese word for:
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-ink-heading">
                    {activeVocab.meaning}
                  </div>
                </div>
              )}
            </div>

            <JapaneseInput
              value={vocabInput}
              onChange={setVocabInput}
              onSubmit={() => void handleCheckVocab()}
              mode="hiragana"
              allowModeSwitch
              allowedModes={["hiragana", "katakana", "direct"]}
              status={
                !vocabResult
                  ? "idle"
                  : vocabResult.correct
                  ? "correct"
                  : "incorrect"
              }
              placeholder="Type romaji to write in kana (or switch to JP Keyboard for kanji)…"
            />

            {vocabResult && (
              <div
                className={`rounded-xl border p-4 text-sm font-semibold ${
                  vocabResult.correct
                    ? "border-sage-border bg-sage text-sage-deep"
                    : "border-tulip-border bg-tulip text-tulip-deep"
                }`}
              >
                <p>{vocabResult.feedback}</p>
                {vocabResult.xp_awarded > 0 && (
                  <p className="mt-1 text-xs">+{vocabResult.xp_awarded} XP earned</p>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={!vocabInput.trim()}
                onClick={() => void handleCheckVocab()}
                className="rounded-xl border border-dusty-border bg-dusty px-5 py-2.5 text-sm font-bold text-ink-heading hover:bg-dusty-hover disabled:opacity-50"
              >
                Check Spelling
              </button>
              <button
                type="button"
                onClick={() => {
                  setVocabInput("");
                  setVocabResult(null);
                  setVocabIdx((i) => (i + 1) % overview.vocab_drills.length);
                }}
                className="rounded-xl border border-warmgray bg-cream px-4 py-2.5 text-xs font-bold text-ink-heading hover:bg-bluejp-pale"
              >
                Next Word →
              </button>
            </div>
          </section>
        )}

        {/* TAB 4: SENTENCE CONSTRUCTION */}
        {tab === "sentences" && activeSent && (
          <section className="space-y-4 rounded-2xl border border-warmgray bg-ivory p-6 shadow-layered">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full border border-bluejp-soft bg-bluejp-pale px-3 py-0.5 text-xs font-bold uppercase text-ink-heading">
                {activeSent.level} ·{" "}
                {activeSent.kind === "arrange"
                  ? "Arrange Word Order"
                  : activeSent.kind === "fill_blank"
                  ? "Fill Missing Particle"
                  : "Free Construction (No Word Bank)"}
              </span>
              <span className="text-xs font-bold text-ink-secondary">
                Exercise {sentIdx + 1} / {overview.sentence_items.length}
              </span>
            </div>

            <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist p-5">
              <div className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                Build this sentence in Japanese:
              </div>
              <p className="mt-1.5 text-xl font-extrabold text-ink-heading">
                {activeSent.english}
              </p>
              {activeSent.sentence_template && (
                <p className="mt-2 font-jp text-lg font-bold text-dusty-deep">
                  {activeSent.sentence_template}
                </p>
              )}
            </div>

            {activeSent.kind === "arrange" && (
              <div className="space-y-3">
                <div className="min-h-[52px] rounded-xl border-2 border-dashed border-bluejp-soft bg-cream p-3">
                  {arrangedTokens.length === 0 ? (
                    <span className="text-xs text-ink-muted">
                      Tap the Japanese blocks below in the right order…
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {arrangedTokens.map((tokIdx, pos) => (
                        <button
                          key={`${tokIdx}-${pos}`}
                          type="button"
                          onClick={() =>
                            setArrangedTokens((prev) => prev.filter((_, p) => p !== pos))
                          }
                          className="rounded-lg border border-dusty-border bg-bluejp-pale px-3 py-1.5 font-jp text-sm font-bold text-ink-heading"
                        >
                          {activeSent.tokens[tokIdx]} ×
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeSent.tokens.map((tok, idx) => {
                    const used = arrangedTokens.includes(idx);
                    return (
                      <button
                        key={`${tok}-${idx}`}
                        type="button"
                        disabled={used}
                        onClick={() => setArrangedTokens((prev) => [...prev, idx])}
                        className="rounded-xl border border-warmgray bg-ivory px-3.5 py-2 font-jp text-sm font-bold text-ink-heading transition hover:bg-bluejp-pale disabled:opacity-35"
                      >
                        {tok}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeSent.kind === "fill_blank" && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {activeSent.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setBlankChoice(opt)}
                    className={`rounded-xl border py-3 font-jp text-lg font-bold transition ${
                      blankChoice === opt
                        ? "border-dusty-border bg-dusty text-ink-heading shadow-subtle"
                        : "border-warmgray bg-cream text-ink-heading hover:bg-bluejp-pale"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}

            {activeSent.kind === "free_construct" && (
              <JapaneseInput
                value={freeSentInput}
                onChange={setFreeSentInput}
                onSubmit={() => void handleCheckSentence()}
                mode="hiragana"
                allowModeSwitch
                allowedModes={["hiragana", "katakana", "direct"]}
                placeholder="Write the complete Japanese sentence using romaji…"
              />
            )}

            {sentResult && (
              <div
                className={`rounded-xl border p-4 text-sm ${
                  sentResult.correct
                    ? "border-sage-border bg-sage text-sage-deep"
                    : "border-tulip-border bg-tulip text-tulip-deep"
                }`}
              >
                <p className="font-bold">
                  {sentResult.correct ? "✓ Grammatically accurate!" : "Review the correct structure:"}
                </p>
                <p className="mt-1 font-jp text-base font-extrabold text-ink-heading">
                  {sentResult.expected_japanese}
                </p>
                <p className="mt-1.5 text-xs text-ink-secondary">
                  {sentResult.grammar_explanation}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => void handleCheckSentence()}
                className="rounded-xl border border-dusty-border bg-dusty px-5 py-2.5 text-sm font-bold text-ink-heading hover:bg-dusty-hover"
              >
                Check Sentence
              </button>
              <button
                type="button"
                onClick={() => {
                  setArrangedTokens([]);
                  setBlankChoice(null);
                  setFreeSentInput("");
                  setSentResult(null);
                  setSentIdx((i) => (i + 1) % overview.sentence_items.length);
                }}
                className="rounded-xl border border-warmgray bg-cream px-4 py-2.5 text-xs font-bold text-ink-heading hover:bg-bluejp-pale"
              >
                Next Sentence →
              </button>
            </div>
          </section>
        )}

        {/* TAB 5: GUIDED JAPANESE WRITING */}
        {tab === "guided" && activePrompt && (
          <section className="space-y-4 rounded-2xl border border-warmgray bg-ivory p-6 shadow-layered">
            <div className="flex flex-wrap gap-2">
              {overview.guided_prompts.map((p) => (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => {
                    setActivePrompt(p);
                    setGuidedResult(null);
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    activePrompt.slug === p.slug
                      ? "border-dusty-border bg-bluejp-pale text-ink-heading"
                      : "border-warmgray bg-cream text-ink-secondary hover:text-ink-heading"
                  }`}
                >
                  {p.title}
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold text-ink-heading">
                  {activePrompt.title} ·{" "}
                  <span className="font-jp">{activePrompt.jp_title}</span>
                </h2>
                <span className="rounded-full border border-bluejp-soft bg-ivory px-2.5 py-0.5 text-xs font-bold uppercase text-ink-heading">
                  {activePrompt.level}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-ink-secondary">{activePrompt.instruction}</p>

              <div className="mt-3 flex flex-wrap gap-2">
                {activePrompt.suggested_vocab.map((v) => (
                  <div
                    key={v.word}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-warmgray bg-ivory px-2.5 py-1 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setGuidedText((prev) => `${prev}${v.word}`)}
                      className="font-jp font-bold text-ink-heading hover:underline"
                      title="Click to insert into your writing"
                    >
                      {v.word}
                    </button>
                    <span className="text-ink-secondary">({v.meaning})</span>
                    <button
                      type="button"
                      disabled={savedVocab[v.word]}
                      onClick={() =>
                        void handleSaveVocabSrs(v.word, v.reading, v.meaning, v.jlpt)
                      }
                      className="rounded bg-sage px-1.5 py-0.5 text-[10px] font-bold text-sage-deep"
                    >
                      {savedVocab[v.word] ? "✓" : "+SRS"}
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs text-ink-secondary">
                <span className="font-bold text-ink-heading">Grammar hints:</span>
                {activePrompt.grammar_patterns.map((gp) => (
                  <span key={gp} className="rounded bg-cream px-2 py-0.5 font-jp font-semibold text-ink-heading">
                    {gp}
                  </span>
                ))}
              </div>
            </div>

            <textarea
              rows={4}
              value={guidedText}
              onChange={(e) => setGuidedText(e.target.value)}
              placeholder="Write your own Japanese sentences here (e.g. わたしは毎日にほんごをべんきょうします。)…"
              className="w-full rounded-2xl border border-bluejp-soft bg-cream p-4 font-jp text-base text-ink-heading placeholder:text-ink-muted focus:border-dusty-border"
            />

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!guidedText.trim() || guidedBusy}
                onClick={() => void handleEvaluateGuided()}
                className="rounded-xl border border-dusty-border bg-dusty px-5 py-2.5 text-sm font-bold text-ink-heading hover:bg-dusty-hover disabled:opacity-50"
              >
                {guidedBusy ? "Evaluating…" : "Evaluate My Writing (+20 XP)"}
              </button>
            </div>

            {guidedResult && (
              <div className="space-y-3 rounded-2xl border border-bluejp-soft bg-bluejp-mist/80 p-5">
                <p className="text-sm font-bold text-ink-heading">
                  {guidedResult.encouragement} (+{guidedResult.xp_awarded} XP)
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-warmgray bg-ivory p-3.5">
                    <div className="text-[11px] font-bold uppercase text-ink-muted">
                      Your Original Writing
                    </div>
                    <p className="mt-1 font-jp text-base font-semibold text-ink-heading">
                      {guidedResult.original_sentence}
                    </p>
                  </div>
                  <div className="rounded-xl border border-sage-border bg-sage/60 p-3.5">
                    <div className="text-[11px] font-bold uppercase text-sage-deep">
                      Corrected Japanese
                    </div>
                    <p className="mt-1 font-jp text-base font-bold text-ink-heading">
                      {guidedResult.corrected_sentence}
                    </p>
                  </div>
                </div>

                {guidedResult.mistakes.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold uppercase text-ink-secondary">
                      Explanations
                    </div>
                    {guidedResult.mistakes.map((m, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-champagne-border bg-champagne-soft p-3 text-xs"
                      >
                        <div className="font-bold text-champagne-deep">{m.issue}</div>
                        <p className="mt-0.5 text-ink">{m.explanation}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <div className="text-xs font-extrabold uppercase text-ink-secondary">
                    More Natural Alternatives
                  </div>
                  <ul className="mt-1.5 space-y-1.5">
                    {guidedResult.natural_alternatives.map((alt, i) => (
                      <li
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warmgray bg-ivory px-3.5 py-2 font-jp text-sm text-ink-heading"
                      >
                        <span>{alt}</span>
                        <AudioPlayButton text={alt} audioType="sentence" label="Hear" size="xs" showSourceTag={false} />
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 6: JAPANESE JOURNAL */}
        {tab === "journal" && (
          <section className="space-y-5">
            <div className="space-y-4 rounded-2xl border border-warmgray bg-ivory p-6 shadow-layered">
              <div className="flex flex-wrap gap-2">
                {overview.journal_prompts.map((jp) => (
                  <button
                    key={jp.slug}
                    type="button"
                    onClick={() => {
                      setJournalPromptSlug(jp.slug);
                      if (!journalTitle) setJournalTitle(jp.title);
                    }}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                      journalPromptSlug === jp.slug
                        ? "border-dusty-border bg-bluejp-pale text-ink-heading"
                        : "border-warmgray bg-cream text-ink-secondary"
                    }`}
                  >
                    {jp.title}
                  </button>
                ))}
              </div>

              {overview.journal_prompts
                .filter((p) => p.slug === journalPromptSlug)
                .map((p) => (
                  <div key={p.slug} className="rounded-xl border border-bluejp-soft bg-bluejp-mist p-3.5">
                    <div className="font-jp text-base font-bold text-ink-heading">
                      {p.jp_prompt}
                    </div>
                    <div className="text-xs text-ink-secondary">{p.en_prompt}</div>
                  </div>
                ))}

              <input
                type="text"
                value={journalTitle}
                onChange={(e) => setJournalTitle(e.target.value)}
                placeholder="Journal entry title (e.g. きょうのにっき)…"
                className="w-full rounded-xl border border-bluejp-soft bg-cream px-4 py-2.5 text-sm font-bold text-ink-heading placeholder:text-ink-muted"
              />

              <textarea
                rows={4}
                value={journalContent}
                onChange={(e) => setJournalContent(e.target.value)}
                placeholder="Write your Japanese journal entry here… Corrections & natural tips will be saved automatically!"
                className="w-full rounded-2xl border border-bluejp-soft bg-cream p-4 font-jp text-base text-ink-heading placeholder:text-ink-muted"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!journalTitle.trim() || !journalContent.trim() || journalSaving}
                  onClick={() => void handleSaveJournal()}
                  className="rounded-xl border border-dusty-border bg-dusty px-5 py-2.5 text-sm font-bold text-ink-heading hover:bg-dusty-hover disabled:opacity-50"
                >
                  {journalSaving ? "Saving & Checking…" : "Save Journal Entry (+20 XP)"}
                </button>
              </div>
            </div>

            {/* Saved Entries & Correction History */}
            <div className="space-y-3">
              <h2 className="text-base font-extrabold text-ink-heading">
                Saved Journal Entries &amp; Correction History ({journalEntries.length})
              </h2>
              {journalEntries.length === 0 ? (
                <div className="rounded-2xl border border-warmgray bg-ivory p-6 text-center text-sm text-ink-secondary">
                  No journal entries yet. Write your first Japanese entry above!
                </div>
              ) : (
                journalEntries.map((entry) => (
                  <article
                    key={entry.id}
                    className="space-y-2.5 rounded-2xl border border-warmgray bg-ivory p-5 shadow-subtle"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-extrabold text-ink-heading">
                          {entry.title}
                        </h3>
                        <p className="text-[11px] text-ink-muted">
                          {new Date(entry.created_at).toLocaleDateString()} · {entry.character_count} chars
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteJournal(entry.id)}
                        className="rounded-lg border border-tulip-border bg-tulip px-2.5 py-1 text-[11px] font-bold text-tulip-deep"
                      >
                        Delete
                      </button>
                    </div>
                    <p className="font-jp text-base text-ink-heading">
                      {entry.content_japanese}
                    </p>
                    {entry.corrected_japanese &&
                      entry.corrected_japanese !== entry.content_japanese && (
                        <div className="rounded-xl border border-sage-border bg-sage/50 p-3 text-xs">
                          <span className="font-bold text-sage-deep">Corrected: </span>
                          <span className="font-jp font-semibold text-ink-heading">
                            {entry.corrected_japanese}
                          </span>
                        </div>
                      )}
                  </article>
                ))
              )}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
