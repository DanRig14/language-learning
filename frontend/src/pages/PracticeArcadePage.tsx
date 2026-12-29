import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  type ArcadeAnswerRecord,
  type ArcadeGameSummary,
  type ArcadeOverviewResponse,
  type ArcadeQuestion,
  type ArcadeSessionResponse,
  type ArcadeSubmitResponse,
  type DifficultyTier,
  fetchArcadeOverview,
  saveItemToSrs,
  startArcadeSession,
  submitArcadeSession,
} from "../api/arcade";
import { JapaneseInput } from "../components/JapaneseInput";
import { TulumiMascot } from "../components/brand/TulumiBrand";
import { AppShell } from "../components/ui/AppShell";
import {
  Badge,
  Button,
  Card,
  LoadingState,
  PageHeader,
  ProgressBar,
  SectionHeader,
} from "../components/ui/Primitives";
import {
  ArcadeIcon,
  CheckIcon,
  CloseIcon,
  LockIcon,
  PlayIcon,
  StarIcon,
  TrophyIcon,
  VolumeIcon,
} from "../components/ui/TulumiIcons";
import { checkJapaneseAnswer } from "../utils/answerCheck";
import {
  KeyBadge,
  ShortcutsHelpModal,
  ShortcutsHintBar,
} from "../components/ui/KeyboardShortcutsUI";
import { useLearningShortcuts } from "../hooks/useLearningShortcuts";
import { playFeedbackChime } from "../utils/tulumiSfx";

const DIFFICULTIES: Array<{ tier: number; id: DifficultyTier; label: string }> = [
  { tier: 1, id: "beginner", label: "Beginner" },
  { tier: 2, id: "easy", label: "Easy" },
  { tier: 3, id: "medium", label: "Medium" },
  { tier: 4, id: "hard", label: "Hard" },
  { tier: 5, id: "challenge", label: "Challenge" },
];

import { playTulumiJapanese } from "../utils/tulumiAudio";

function speakJapaneseText(text: string, rate = 0.95): boolean {
  if (!text.trim()) return false;
  void playTulumiJapanese({ text, rate });
  return true;
}

function hasJapaneseSpeechSupport(): boolean {
  return typeof window !== "undefined";
}

/* ==================== MEMORY MATCH BOARD ==================== */
function MemoryBoardActivity({
  question,
  onComplete,
}: {
  question: ArcadeQuestion;
  onComplete: (records: ArcadeAnswerRecord[], score: number, streak: number) => void;
}) {
  const cards = useMemo(() => {
    const list: Array<{
      uid: string;
      pairIdx: number;
      side: "left" | "right";
      text: string;
      isJp: boolean;
    }> = [];
    question.pairs.forEach((p, idx) => {
      list.push({ uid: `L-${idx}`, pairIdx: idx, side: "left", text: p.left, isJp: true });
      list.push({ uid: `R-${idx}`, pairIdx: idx, side: "right", text: p.right, isJp: false });
    });
    // Deterministic-safe shuffle once per mount
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }, [question]);

  const [flipped, setFlipped] = useState<string[]>([]);
  const [matchedPairs, setMatchedPairs] = useState<Set<number>>(new Set());
  const [moves, setMoves] = useState(0);
  const [wrongPairs, setWrongPairs] = useState<Set<number>>(new Set());
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [busy, setBusy] = useState(false);

  function handleFlip(uid: string, pairIdx: number) {
    if (busy || flipped.includes(uid) || matchedPairs.has(pairIdx)) return;
    const nextFlipped = [...flipped, uid];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      setMoves((m) => m + 1);
      const first = cards.find((c) => c.uid === nextFlipped[0])!;
      const second = cards.find((c) => c.uid === nextFlipped[1])!;
      if (first.pairIdx === second.pairIdx && first.side !== second.side) {
        const nextMatched = new Set(matchedPairs);
        nextMatched.add(first.pairIdx);
        setMatchedPairs(nextMatched);
        setFlipped([]);
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        setBestStreak((b) => Math.max(b, nextStreak));

        if (nextMatched.size === question.pairs.length) {
          const records: ArcadeAnswerRecord[] = question.pairs.map((p, idx) => ({
            item_type: p.item_type,
            item_id: p.item_id,
            skill: "recognition",
            is_correct: !wrongPairs.has(idx),
            expected_answer: p.right,
            user_answer: p.right,
            prompt: `Memory pair: ${p.left}`,
            japanese: p.left,
            reading: p.reading,
            explanation: `${p.left} = ${p.right}`,
            jlpt_level: question.jlpt_level,
          }));
          const score = Math.max(200, question.pairs.length * 150 - Math.max(0, moves - question.pairs.length) * 20);
          window.setTimeout(() => onComplete(records, score, Math.max(bestStreak, nextStreak)), 450);
        }
      } else {
        setBusy(true);
        setStreak(0);
        setWrongPairs((prev) => {
          const n = new Set(prev);
          n.add(first.pairIdx);
          n.add(second.pairIdx);
          return n;
        });
        window.setTimeout(() => {
          setFlipped([]);
          setBusy(false);
        }, 700);
      }
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-ink-label">
        <span>
          Matched: {matchedPairs.size} / {question.pairs.length} pairs
        </span>
        <span>Moves: {moves} · Streak: {streak}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map((card) => {
          const isMatched = matchedPairs.has(card.pairIdx);
          const isShown = isMatched || flipped.includes(card.uid);
          return (
            <button
              key={card.uid}
              type="button"
              disabled={isMatched}
              onClick={() => handleFlip(card.uid, card.pairIdx)}
              className={`flex min-h-[96px] items-center justify-center rounded-2xl border p-3 text-center transition duration-200 ${
                isMatched
                  ? "border-sage-border bg-sage text-ink-heading"
                  : isShown
                  ? "border-slatejp bg-bluejp-pale text-ink-heading shadow-sm"
                  : "border-bluejp-soft bg-cream text-ink-label hover:-translate-y-0.5 hover:border-dusty hover:bg-ivory"
              }`}
            >
              {isShown ? (
                <span className={card.isJp ? "font-jp text-xl font-extrabold" : "text-sm font-bold"}>
                  {card.text}
                </span>
              ) : (
                <span className="font-jp text-lg font-extrabold text-dusty-deep">?</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ==================== VOCAB MATCH PAIRS ==================== */
function MatchPairsActivity({
  question,
  onComplete,
}: {
  question: ArcadeQuestion;
  onComplete: (records: ArcadeAnswerRecord[]) => void;
}) {
  const rightChoices = useMemo(() => {
    const arr = question.pairs.map((p, idx) => ({ idx, text: p.right }));
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [question]);

  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [missed, setMissed] = useState<Set<number>>(new Set());
  const [flashWrong, setFlashWrong] = useState<string | null>(null);

  function handleRightPick(rightIdx: number) {
    if (selectedLeft === null || matched.has(rightIdx)) return;
    if (selectedLeft === rightIdx) {
      const next = new Set(matched);
      next.add(rightIdx);
      setMatched(next);
      setSelectedLeft(null);
      setFlashWrong(null);
      if (next.size === question.pairs.length) {
        const records: ArcadeAnswerRecord[] = question.pairs.map((p, idx) => ({
          item_type: p.item_type,
          item_id: p.item_id,
          skill: "recognition",
          is_correct: !missed.has(idx),
          expected_answer: p.right,
          user_answer: p.right,
          prompt: `Match ${p.left}`,
          japanese: p.left,
          reading: p.reading,
          explanation: `${p.left} (${p.reading}) = ${p.right}`,
          jlpt_level: question.jlpt_level,
        }));
        window.setTimeout(() => onComplete(records), 300);
      }
    } else {
      setMissed((prev) => new Set(prev).add(selectedLeft));
      setFlashWrong(`Not quite — try matching 「${question.pairs[selectedLeft].left}」 again.`);
    }
  }

  return (
    <div className="space-y-4">
      {flashWrong && (
        <div className="rounded-xl border border-tulip-border bg-tulip px-3.5 py-2 text-xs font-bold text-tulip-deep">
          {flashWrong}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
            1. Select Japanese
          </div>
          {question.pairs.map((p, idx) => {
            const isDone = matched.has(idx);
            const isSel = selectedLeft === idx;
            return (
              <button
                key={idx}
                type="button"
                disabled={isDone}
                onClick={() => setSelectedLeft(idx)}
                className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left font-jp text-base font-bold transition ${
                  isDone
                    ? "border-sage-border bg-sage text-ink-heading opacity-70"
                    : isSel
                    ? "border-slatejp bg-dusty text-ink-heading shadow-sm"
                    : "border-bluejp-soft bg-cream text-ink-heading hover:bg-bluejp-pale"
                }`}
              >
                <span>{p.left}</span>
                {isDone && <CheckIcon size={15} />}
              </button>
            );
          })}
        </div>
        <div className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
            2. Match Meaning / Reading
          </div>
          {rightChoices.map((r) => {
            const isDone = matched.has(r.idx);
            return (
              <button
                key={r.idx}
                type="button"
                disabled={isDone || selectedLeft === null}
                onClick={() => handleRightPick(r.idx)}
                className={`w-full rounded-xl border px-4 py-3 text-left text-sm font-bold transition ${
                  isDone
                    ? "border-sage-border bg-sage text-ink-heading opacity-70"
                    : selectedLeft !== null
                    ? "border-bluejp-muted bg-ivory text-ink-heading hover:bg-bluejp-pale"
                    : "border-warmgray bg-cream/70 text-ink-secondary"
                }`}
              >
                {r.text}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ==================== MAIN PRACTICE ARCADE PAGE ==================== */
export function PracticeArcadePage() {
  const [overview, setOverview] = useState<ArcadeOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Setup modal/drawer state
  const [selectedGame, setSelectedGame] = useState<ArcadeGameSummary | null>(null);
  const [difficulty, setDifficulty] = useState<DifficultyTier>("beginner");
  const [script, setScript] = useState<"hiragana" | "katakana" | "both">("hiragana");
  const [timed, setTimed] = useState(false);
  const [jlptFilter, setJlptFilter] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);

  // Active game session state
  const [session, setSession] = useState<ArcadeSessionResponse | null>(null);
  const [queue, setQueue] = useState<ArcadeQuestion[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [typedValue, setTypedValue] = useState("");
  const [pickedOption, setPickedOption] = useState<string | null>(null);
  const [pickedTiles, setPickedTiles] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<{
    status: "correct" | "incorrect" | "incomplete";
    message: string;
    explanation: string;
  } | null>(null);

  const [answers, setAnswers] = useState<ArcadeAnswerRecord[]>([]);
  const [requeuedIds, setRequeuedIds] = useState<Set<string>>(new Set());
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [submitResult, setSubmitResult] = useState<ArcadeSubmitResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [audioWarning, setAudioWarning] = useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const questionStartRef = useRef<number>(Date.now());

  async function loadOverview() {
    try {
      setError(null);
      const data = await fetchArcadeOverview();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Practice Arcade.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
  }, []);

  // Countdown timer for timed mode
  useEffect(() => {
    if (!session || !session.timed || secondsLeft === null || submitResult) return;
    if (secondsLeft <= 0) {
      void finishSession(answers, score, bestStreak);
      return;
    }
    const id = window.setTimeout(() => setSecondsLeft((s) => (s !== null ? s - 1 : null)), 1000);
    return () => window.clearTimeout(id);
  }, [session, secondsLeft, submitResult]);

  const currentQ = queue[qIndex] ?? null;

  // Auto-play audio on listening questions
  useEffect(() => {
    if (!currentQ) return;
    questionStartRef.current = Date.now();
    setSavedNotice(null);
    if (currentQ.format === "listen_choice" || currentQ.format === "listen_type") {
      if (!hasJapaneseSpeechSupport()) {
        setAudioWarning("Your browser does not support Japanese speech playback. Try Chrome or Safari for Listening Challenge.");
      } else {
        setAudioWarning(null);
        speakJapaneseText(currentQ.audio_text, 0.9);
      }
    }
  }, [currentQ?.id, qIndex]);

  function openSetup(game: ArcadeGameSummary) {
    setSelectedGame(game);
    setDifficulty(game.unlocked_difficulty);
    setTimed(false);
    setJlptFilter(null);
  }

  async function launchGame() {
    if (!selectedGame) return;
    setStarting(true);
    setError(null);
    try {
      const res = await startArcadeSession({
        game_id: selectedGame.game_id,
        difficulty,
        script,
        timed: selectedGame.supports_timed ? timed : false,
        question_count: selectedGame.game_id === "memory_match" ? 6 : 10,
        jlpt_level: jlptFilter,
      });
      setSession(res);
      setQueue(res.questions);
      setQIndex(0);
      setTypedValue("");
      setPickedOption(null);
      setPickedTiles([]);
      setFeedback(null);
      setAnswers([]);
      setRequeuedIds(new Set());
      setStreak(0);
      setBestStreak(0);
      setScore(0);
      setSubmitResult(null);
      setSecondsLeft(res.time_limit_seconds);
      setSelectedGame(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start game.");
    } finally {
      setStarting(false);
    }
  }

  async function finishSession(
    finalAnswers: ArcadeAnswerRecord[],
    finalScore: number,
    finalBestStreak: number
  ) {
    if (!session || submitting || submitResult) return;
    setSubmitting(true);
    try {
      const res = await submitArcadeSession({
        game_id: session.game_id,
        difficulty: session.difficulty,
        timed: session.timed,
        score: finalScore,
        best_streak: finalBestStreak,
        answers: finalAnswers,
      });
      playFeedbackChime("complete");
      setSubmitResult(res);
      void loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save session.");
    } finally {
      setSubmitting(false);
    }
  }

  function recordOutcome(
    q: ArcadeQuestion,
    isCorrect: boolean,
    userAnswer: string,
    message: string
  ) {
    playFeedbackChime(isCorrect ? "correct" : "incorrect");
    const elapsed = Math.max(200, Date.now() - questionStartRef.current);
    const isRepeat = requeuedIds.has(q.id);

    // Only count first attempt toward official mastery/XP so re-queued retries reinforce learning honestly
    if (!isRepeat) {
      setAnswers((prev) => [
        ...prev,
        {
          item_type: q.item_type,
          item_id: q.item_id,
          skill: q.skill,
          is_correct: isCorrect,
          user_answer: userAnswer,
          expected_answer: q.correct_answer,
          prompt: q.prompt,
          japanese: q.prompt_jp || q.correct_answer,
          reading: q.reading_hint,
          explanation: q.explanation,
          jlpt_level: q.jlpt_level,
          response_ms: elapsed,
        },
      ]);
    }

    if (isCorrect) {
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      setBestStreak((b) => Math.max(b, nextStreak));
      setScore((s) => s + 100 + Math.min(100, nextStreak * 15));
    } else {
      setStreak(0);
      // Bring missed item back once later in the session for active retrieval
      if (!isRepeat) {
        setRequeuedIds((prev) => new Set(prev).add(q.id));
        setQueue((prev) => [...prev, { ...q, id: `${q.id}-retry` }]);
      }
    }

    setFeedback({
      status: isCorrect ? "correct" : "incorrect",
      message,
      explanation: q.explanation,
    });
  }

  function handleSelectOption(opt: string) {
    if (!currentQ || feedback) return;
    setPickedOption(opt);
    const isCorrect = opt === currentQ.correct_answer;
    recordOutcome(
      currentQ,
      isCorrect,
      opt,
      isCorrect
        ? "Nice work! That's right."
        : `Not quite — correct answer: ${currentQ.correct_answer}`
    );
  }

  function handleCheckTyped(rawOverride?: string) {
    if (!currentQ || feedback) return;
    const raw = rawOverride ?? typedValue;
    const result = checkJapaneseAnswer(raw, currentQ.accepted_answers.length ? currentQ.accepted_answers : [currentQ.correct_answer], {
      scriptStrict: currentQ.script_strict,
      mode: currentQ.input_mode === "katakana" ? "katakana" : "hiragana",
    });

    if (result.status === "incomplete") {
      setFeedback({
        status: "incomplete",
        message: "Finish typing in Japanese kana before checking (leftover English letters can't be graded).",
        explanation: "Type complete syllables like 'ka', 'shi', 'tsu', or 'nn' for ん.",
      });
      return;
    }

    const isCorrect = result.status === "correct";
    recordOutcome(
      currentQ,
      isCorrect,
      result.given,
      isCorrect
        ? `Spot on! (${result.given})`
        : `You typed 「${result.given}」 — expected 「${currentQ.correct_answer}」.`
    );
  }

  function handleCheckSentenceOrder() {
    if (!currentQ || feedback) return;
    const built = pickedTiles.map((i) => currentQ.tiles[i]).join(" / ");
    const isCorrect = built === currentQ.correct_answer;
    recordOutcome(
      currentQ,
      isCorrect,
      built,
      isCorrect
        ? "Great sentence structure!"
        : `Correct order: ${currentQ.correct_answer}`
    );
  }

  function handleAdvance() {
    setTypedValue("");
    setPickedOption(null);
    setPickedTiles([]);
    setFeedback(null);
    if (qIndex + 1 >= queue.length) {
      void finishSession(answers, score, bestStreak);
    } else {
      setQIndex((i) => i + 1);
    }
  }

  async function handleSaveCurrentToSrs() {
    if (!currentQ || !/^\d+$/.test(currentQ.item_id)) return;
    if (currentQ.item_type !== "vocab" && currentQ.item_type !== "kanji" && currentQ.item_type !== "kana") {
      return;
    }
    try {
      const res = await saveItemToSrs(currentQ.item_type, Number(currentQ.item_id));
      setSavedNotice(res.message);
    } catch {
      setSavedNotice("Could not save to review deck right now.");
    }
  }

  const isArcadeMc =
    Boolean(session && !submitResult && currentQ) &&
    (currentQ?.format === "multiple_choice" || currentQ?.format === "listen_choice");

  useLearningShortcuts({
    enabled: Boolean(session && !submitResult && currentQ),
    isModalOpen: shortcutsOpen,
    optionCount: isArcadeMc && currentQ ? currentQ.options.length : 0,
    feedbackVisible: Boolean(feedback && feedback.status !== "incomplete"),
    isBusy: submitting,
    onSelectOption: (idx) => {
      if (isArcadeMc && currentQ && (!feedback || feedback.status === "incomplete")) {
        const opt = currentQ.options[idx];
        if (opt !== undefined) handleSelectOption(opt);
      }
    },
    onContinue: () => {
      if (feedback && feedback.status !== "incomplete") handleAdvance();
    },
    onReplayAudio:
      currentQ?.audio_text
        ? () => speakJapaneseText(currentQ.audio_text, 0.9)
        : undefined,
    onEscape: () => {
      if (shortcutsOpen) {
        setShortcutsOpen(false);
      } else {
        setSession(null);
        setSubmitResult(null);
      }
    },
    onToggleHelp: () => setShortcutsOpen((v) => !v),
  });

  /* ==================== ACTIVE GAME VIEW ==================== */
  if (session) {
    return (
      <div className="min-h-screen bg-cream text-ink">
        <header className="sticky top-0 z-30 border-b border-warmgray bg-ivory/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setSubmitResult(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-bluejp-soft bg-cream px-3 py-1.5 text-xs font-bold text-ink-heading hover:bg-bluejp-pale"
            >
              <CloseIcon size={14} />
              <span>Exit</span>
            </button>

            <div className="flex flex-1 items-center gap-2.5">
              <div className="h-3 flex-1 overflow-hidden rounded-full border border-bluejp-soft bg-cream">
                <div
                  className="h-full rounded-full bg-greenjp-bright transition-all duration-300"
                  style={{
                    width: `${
                      submitResult
                        ? 100
                        : Math.round(((qIndex + (feedback?.status === "correct" || feedback?.status === "incorrect" ? 1 : 0)) / Math.max(1, queue.length)) * 100)
                    }%`,
                  }}
                />
              </div>
              <span className="text-xs font-extrabold text-ink-heading">
                {Math.min(qIndex + 1, queue.length)}/{queue.length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {streak >= 2 && !submitResult && (
                <Badge tone="sage">🔥 {streak} streak</Badge>
              )}
              {secondsLeft !== null && !submitResult && (
                <Badge tone={secondsLeft <= 15 ? "tulip" : "champagne"}>
                  {secondsLeft}s
                </Badge>
              )}
              <Badge tone="pale">{score} pts</Badge>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-3xl px-4 py-7 sm:px-6 sm:py-10">
          {submitResult ? (
            <Card tone="ivory" className="animate-soft-pop space-y-6 p-7 text-center sm:p-9">
              <div className="flex justify-center">
                <TulumiMascot
                  mood={submitResult.accuracy_pct >= 75 ? "celebrating" : "encouraging"}
                  stage={submitResult.accuracy_pct >= 75 ? "blooming" : "growing"}
                  size={92}
                />
              </div>

              <div>
                <div className="flex flex-wrap justify-center gap-2">
                  <Badge tone="sage">{session.title} Complete</Badge>
                  <Badge tone="pale">{submitResult.difficulty.toUpperCase()}</Badge>
                  {submitResult.new_personal_best && (
                    <Badge tone="champagne">New Personal Best!</Badge>
                  )}
                </div>
                <h1 className="mt-3 text-3xl font-extrabold text-ink-heading">
                  {submitResult.accuracy_pct}% Accuracy
                </h1>
                <p className="mt-1 text-sm font-semibold text-ink-secondary">
                  {submitResult.correct_count} of {submitResult.total_questions} answered accurately · Best streak {submitResult.best_streak}
                  {submitResult.avg_response_ms ? ` · Avg ${(submitResult.avg_response_ms / 1000).toFixed(1)}s` : ""}
                </p>
              </div>

              {submitResult.unlocked_new_difficulty && (
                <div className="rounded-2xl border border-champagne-border bg-champagne-soft p-4 text-sm font-extrabold text-ink-heading">
                  <TrophyIcon size={16} className="mr-1.5 inline" />
                  Unlocked <span className="uppercase">{submitResult.unlocked_new_difficulty}</span> difficulty for {session.title}!
                </div>
              )}

              <div className="grid gap-3 rounded-2xl border border-warmgray bg-cream p-4 sm:grid-cols-3">
                <div>
                  <div className="text-[11px] font-bold uppercase text-ink-label">Score</div>
                  <div className="text-xl font-extrabold text-ink-heading">{submitResult.score}</div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-ink-label">XP Earned</div>
                  <div className="text-xl font-extrabold text-ink-heading">+{submitResult.xp_awarded} XP</div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-ink-label">Review Sync</div>
                  <div className="text-sm font-extrabold text-ink-heading">
                    {submitResult.srs_due_updated} due SRS updated
                  </div>
                </div>
              </div>

              <p className="text-xs font-semibold text-ink-secondary">{submitResult.xp_note}</p>

              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setSession(null);
                    setSubmitResult(null);
                  }}
                >
                  ← Back to Arcade
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    const g = overview?.games.find((x) => x.game_id === session.game_id);
                    setSession(null);
                    setSubmitResult(null);
                    if (g) openSetup(g);
                  }}
                >
                  Play Again →
                </Button>
              </div>
            </Card>
          ) : currentQ ? (
            <Card tone="ivory" className="animate-soft-pop space-y-6 p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="dusty">{session.title}</Badge>
                  <Badge tone="neutral">{session.difficulty.toUpperCase()}</Badge>
                  {requeuedIds.has(currentQ.id.replace(/-retry$/, "")) && currentQ.id.endsWith("-retry") && (
                    <Badge tone="champagne">Review Retry</Badge>
                  )}
                </div>
                {currentQ.audio_text && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="subtle"
                      onClick={() => speakJapaneseText(currentQ.audio_text, 0.9)}
                    >
                      <VolumeIcon size={14} />
                      <span>Listen</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => speakJapaneseText(currentQ.audio_text, 0.65)}
                    >
                      Slow
                    </Button>
                  </div>
                )}
              </div>

              {audioWarning && (
                <div className="rounded-xl border border-champagne-border bg-champagne-soft p-3 text-xs font-bold text-ink-heading">
                  {audioWarning}
                </div>
              )}

              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
                  {currentQ.prompt}
                </p>
                {currentQ.prompt_jp && currentQ.format !== "listen_choice" && currentQ.format !== "listen_type" && (
                  <div className="mt-4 rounded-2xl border border-bluejp-soft bg-cream py-6 text-center">
                    <div className="font-jp text-4xl font-extrabold text-ink-heading sm:text-5xl">
                      {currentQ.prompt_jp}
                    </div>
                    {currentQ.reading_hint && (
                      <div className="mt-2 text-xs font-bold text-ink-label">
                        {currentQ.reading_hint}
                      </div>
                    )}
                  </div>
                )}
                {(currentQ.format === "listen_choice" || currentQ.format === "listen_type") && (
                  <div className="mt-4 flex flex-col items-center justify-center gap-3 rounded-2xl border border-bluejp-soft bg-bluejp-pale/60 py-7">
                    <Button
                      size="lg"
                      variant="primary"
                      onClick={() => speakJapaneseText(currentQ.audio_text, 0.9)}
                    >
                      <VolumeIcon size={18} />
                      <span>Play Japanese Audio</span>
                    </Button>
                    <button
                      type="button"
                      onClick={() => speakJapaneseText(currentQ.audio_text, 0.65)}
                      className="text-xs font-bold text-slatejp underline hover:text-ink-heading"
                    >
                      Play slowly (0.65×)
                    </button>
                  </div>
                )}
              </div>

              {/* FORMAT 1: MULTIPLE CHOICE & LISTEN CHOICE */}
              {(currentQ.format === "multiple_choice" || currentQ.format === "listen_choice") && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {currentQ.options.map((opt, optIdx) => {
                    const isPicked = pickedOption === opt;
                    const isRight = opt === currentQ.correct_answer;
                    let cls =
                      "border-bluejp-soft bg-cream text-ink-heading hover:border-dusty hover:bg-bluejp-pale";
                    if (feedback && feedback.status !== "incomplete") {
                      if (isRight) cls = "border-sage-border bg-sage font-extrabold text-ink-heading animate-correct-pulse";
                      else if (isPicked) cls = "border-tulip-border bg-tulip font-bold text-tulip-deep animate-incorrect-nudge";
                      else cls = "border-warmgray bg-linen/70 text-ink-muted";
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={Boolean(feedback && feedback.status !== "incomplete")}
                        onClick={() => handleSelectOption(opt)}
                        className={`relative flex items-center justify-center rounded-2xl border px-4 py-4 text-center font-jp text-lg font-bold transition ${cls}`}
                      >
                        {(!feedback || feedback.status === "incomplete") && optIdx < 4 && (
                          <KeyBadge k={String(optIdx + 1)} className="absolute left-3" />
                        )}
                        <span>{opt}</span>
                        {feedback && feedback.status !== "incomplete" && isRight && (
                          <span aria-label="Correct answer" className="absolute right-3 text-base font-extrabold text-sage-deep">
                            ✓
                          </span>
                        )}
                        {feedback && feedback.status !== "incomplete" && isPicked && !isRight && (
                          <span aria-label="Incorrect selection" className="absolute right-3 text-base font-extrabold text-tulip-deep">
                            ✗
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* FORMAT 2: ROMAJI-TO-KANA TYPING & LISTEN TYPE */}
              {(currentQ.format === "type_kana" || currentQ.format === "listen_type") && (
                <div className="space-y-4">
                  <JapaneseInput
                    value={typedValue}
                    onChange={(v) => {
                      setTypedValue(v);
                      if (feedback?.status === "incomplete") setFeedback(null);
                    }}
                    onSubmit={(finalVal) => handleCheckTyped(finalVal)}
                    mode={currentQ.input_mode}
                    allowModeSwitch={!currentQ.script_strict}
                    allowedModes={["hiragana", "katakana", "direct"]}
                    disabled={Boolean(feedback && feedback.status !== "incomplete")}
                    autoFocus
                    status={feedback ? feedback.status : "idle"}
                    helperText={
                      currentQ.script_strict
                        ? `Script check: type in ${currentQ.input_mode}`
                        : "Press Enter to check your answer"
                    }
                  />
                  {(!feedback || feedback.status === "incomplete") && (
                    <div className="flex justify-end">
                      <Button
                        size="lg"
                        variant="primary"
                        disabled={!typedValue.trim()}
                        onClick={() => handleCheckTyped()}
                      >
                        Check Answer
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* FORMAT 3: SENTENCE ORDER */}
              {currentQ.format === "sentence_order" && (
                <div className="space-y-4">
                  <div className="min-h-[58px] rounded-2xl border-2 border-dashed border-bluejp-muted bg-cream p-3.5">
                    {pickedTiles.length === 0 ? (
                      <span className="text-xs font-semibold text-ink-muted">
                        Tap the Japanese blocks below in natural word order...
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {pickedTiles.map((tIdx, pos) => (
                          <button
                            key={`${tIdx}-${pos}`}
                            type="button"
                            disabled={Boolean(feedback)}
                            onClick={() =>
                              setPickedTiles((prev) => prev.filter((_, i) => i !== pos))
                            }
                            className="rounded-xl border border-slatejp bg-bluejp-pale px-3 py-1.5 font-jp text-sm font-extrabold text-ink-heading"
                          >
                            {currentQ.tiles[tIdx]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {currentQ.tiles.map((tile, idx) => {
                      const used = pickedTiles.includes(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={used || Boolean(feedback)}
                          onClick={() => setPickedTiles((prev) => [...prev, idx])}
                          className={`rounded-xl border px-3.5 py-2 font-jp text-sm font-bold transition ${
                            used
                              ? "border-warmgray bg-linen text-ink-muted line-through opacity-50"
                              : "border-bluejp-muted bg-ivory text-ink-heading hover:bg-bluejp-pale"
                          }`}
                        >
                          {tile}
                        </button>
                      );
                    })}
                  </div>
                  {!feedback && (
                    <div className="flex items-center justify-between">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pickedTiles.length === 0}
                        onClick={() => setPickedTiles([])}
                      >
                        Clear
                      </Button>
                      <Button
                        variant="primary"
                        size="lg"
                        disabled={pickedTiles.length !== currentQ.tiles.length}
                        onClick={handleCheckSentenceOrder}
                      >
                        Check Sentence
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* FORMAT 4: MATCH PAIRS */}
              {currentQ.format === "match_pairs" && (
                <MatchPairsActivity
                  key={currentQ.id}
                  question={currentQ}
                  onComplete={(records) => {
                    const nextAnswers = [...answers, ...records];
                    const correctAdded = records.filter((r) => r.is_correct).length;
                    const nextScore = score + correctAdded * 100;
                    const nextStreak = bestStreak + correctAdded;
                    setAnswers(nextAnswers);
                    setScore(nextScore);
                    setBestStreak(nextStreak);
                    if (qIndex + 1 >= queue.length) {
                      void finishSession(nextAnswers, nextScore, nextStreak);
                    } else {
                      setQIndex((i) => i + 1);
                    }
                  }}
                />
              )}

              {/* FORMAT 5: MEMORY BOARD */}
              {currentQ.format === "memory_board" && (
                <MemoryBoardActivity
                  key={currentQ.id}
                  question={currentQ}
                  onComplete={(records, boardScore, boardStreak) => {
                    void finishSession(records, boardScore, boardStreak);
                  }}
                />
              )}

              {/* FEEDBACK PANEL */}
              {feedback && (
                <div
                  className={`rounded-2xl border-2 p-4 ${
                    feedback.status === "correct"
                      ? "border-sage-border bg-sage"
                      : feedback.status === "incomplete"
                      ? "border-champagne-border bg-champagne-soft"
                      : "border-tulip-border bg-tulip"
                  }`}
                >
                  <div className="text-sm font-extrabold text-ink-heading">
                    {feedback.message}
                  </div>
                  {feedback.explanation && (
                    <p className="mt-1 text-xs font-medium leading-relaxed text-ink">
                      {feedback.explanation}
                    </p>
                  )}
                  {currentQ.context_sentence && feedback.status !== "incomplete" && (
                    <div className="mt-2 rounded-xl border border-bluejp-soft bg-ivory/90 px-3 py-2 text-xs">
                      <div className="font-jp font-bold text-ink-heading">
                        {currentQ.context_sentence}
                      </div>
                      {currentQ.context_translation && (
                        <div className="mt-0.5 text-ink-secondary">
                          {currentQ.context_translation}
                        </div>
                      )}
                    </div>
                  )}

                  {feedback.status !== "incomplete" && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        {!currentQ.in_srs &&
                          /^\d+$/.test(currentQ.item_id) &&
                          (currentQ.item_type === "vocab" ||
                            currentQ.item_type === "kanji" ||
                            currentQ.item_type === "kana") && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={handleSaveCurrentToSrs}
                            >
                              {savedNotice ? "Saved to Review" : "+ Save to Review Deck"}
                            </Button>
                          )}
                        {savedNotice && (
                          <span className="ml-2 text-xs font-bold text-ink-heading">
                            {savedNotice}
                          </span>
                        )}
                      </div>
                      <Button variant="primary" size="lg" onClick={handleAdvance}>
                        {qIndex + 1 >= queue.length ? "Finish Session →" : "Continue →"}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          ) : null}

          {!submitResult && currentQ && (
            <ShortcutsHintBar
              items={[
                { key: "1–4", label: "Choose" },
                { key: "Space", label: "Continue" },
                { key: "R", label: "Audio" },
                { key: "Esc", label: "Exit" },
              ]}
              onOpenHelp={() => setShortcutsOpen(true)}
            />
          )}
        </main>

        <ShortcutsHelpModal
          open={shortcutsOpen}
          onClose={() => setShortcutsOpen(false)}
        />
      </div>
    );
  }

  /* ==================== PRACTICE ARCADE HUB VIEW ==================== */
  return (
    <AppShell>
      <PageHeader
        tone="slate"
        eyebrow="Active Recall & Fluency Games · 練習アーケード"
        title="Practice Arcade"
        subtitle="Turn passive study into real fluency through short typing, matching, listening, kanji-building, and sentence-ordering games powered by your own curriculum."
        actions={
          overview && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="champagne">
                <StarIcon size={12} />
                <span>
                  Arcade XP Today: {overview.arcade_xp_today}/{overview.arcade_xp_daily_cap}
                </span>
              </Badge>
              <Badge tone="sage">
                <TrophyIcon size={12} />
                <span>{overview.total_mastered_items} Mastered</span>
              </Badge>
            </div>
          )
        }
      />

      {loading ? (
        <LoadingState message="Loading Practice Arcade..." />
      ) : error ? (
        <Card tone="tulip" className="p-5 text-sm font-bold text-tulip-deep">
          {error}
        </Card>
      ) : overview ? (
        <div className="space-y-9">
          {/* Daily Featured Arcade Challenge */}
          {overview.games.length > 0 && (() => {
            const featuredIdx = Math.floor(Date.now() / 86_400_000) % overview.games.length;
            const featured = overview.games[featuredIdx];
            return (
              <section className="rounded-3xl border border-champagne-border bg-champagne-soft/65 p-5 shadow-layered">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="champagne">Today&apos;s Featured Challenge</Badge>
                      <Badge tone="pale">{featured.category}</Badge>
                    </div>
                    <h2 className="text-lg font-extrabold text-ink-heading sm:text-xl">
                      {featured.title}
                    </h2>
                    <p className="max-w-xl text-xs text-ink-secondary sm:text-sm">
                      {featured.learning_goal} Personal best: {featured.best_score} pts ({featured.best_accuracy}% accuracy).
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => openSetup(featured)}
                    className="shrink-0"
                  >
                    <PlayIcon size={14} />
                    <span>Play Daily Challenge</span>
                  </Button>
                </div>
              </section>
            );
          })()}

          {/* Skill Mastery Strip */}
          <section>
            <SectionHeader
              title="Mastery by Skill"
              subtitle="True mastery tracks independent recall across multiple days — separate from simply finishing a lesson"
            />
            <div className="grid grid-cols-2 divide-x divide-y divide-warmgray/80 overflow-hidden rounded-2xl border border-warmgray bg-ivory shadow-subtle sm:grid-cols-3 lg:grid-cols-5 lg:divide-y-0">
              {overview.skill_mastery.map((sk) => (
                <div key={sk.skill} className="p-3 sm:p-4">
                  <div className="truncate text-[10px] font-extrabold uppercase tracking-wider text-ink-label sm:text-[11px]">
                    {sk.label}
                  </div>
                  <div className="mt-0.5 text-lg font-extrabold text-ink-heading sm:mt-1 sm:text-xl">
                    {sk.avg_mastery_pct}%
                  </div>
                  <div className="mt-1 sm:mt-1.5">
                    <ProgressBar value={sk.avg_mastery_pct} max={100} tone="sage" height="h-1.5" />
                  </div>
                  <div className="mt-1 text-[10px] font-semibold text-ink-secondary sm:mt-1.5 sm:text-[11px]">
                    {sk.mastered_items} mastered
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 9 Interactive Games Grid */}
          <section>
            <SectionHeader
              title="9 Practice Games"
              subtitle="Score 80%+ on 8+ questions to unlock the next difficulty tier — relaxed untimed mode is always available"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {overview.games.map((game, idx) => {
                const palettes = [
                  { stripe: "bg-pinkjp", badge: "pink" as const, iconBg: "bg-pinkjp-soft border-pinkjp-border text-pinkjp-text", glyph: "あ" },
                  { stripe: "bg-bluejp", badge: "blue" as const, iconBg: "bg-bluejp-pale border-bluejp-border text-bluejp-deep", glyph: "語" },
                  { stripe: "bg-yellowjp", badge: "yellow" as const, iconBg: "bg-yellowjp-soft border-yellowjp-border text-yellowjp-text", glyph: "⚡" },
                  { stripe: "bg-tealjp", badge: "teal" as const, iconBg: "bg-tealjp-soft border-tealjp-border text-tealjp-text", glyph: "聴" },
                  { stripe: "bg-purplejp", badge: "purple" as const, iconBg: "bg-purplejp-soft border-purplejp-border text-purplejp-text", glyph: "文" },
                  { stripe: "bg-deepblue", badge: "slate" as const, iconBg: "bg-deepblue-soft border-deepblue-border text-deepblue-text", glyph: "漢" },
                  { stripe: "bg-coraljp", badge: "coral" as const, iconBg: "bg-coraljp-soft border-coraljp-border text-coraljp-text", glyph: "打" },
                  { stripe: "bg-greenjp-bright", badge: "green" as const, iconBg: "bg-greenjp-soft border-greenjp-border text-greenjp-deep", glyph: "記" },
                  { stripe: "bg-yellowjp", badge: "yellow" as const, iconBg: "bg-yellowjp-soft border-yellowjp-border text-yellowjp-text", glyph: "★" },
                ];
                const style = palettes[idx % palettes.length];
                return (
                <Card
                  key={game.game_id}
                  tone="ivory"
                  interactive
                  className="flex flex-col justify-between overflow-hidden"
                >
                  <div className={`h-1.5 w-full ${style.stripe}`} aria-hidden="true" />
                  <div className="flex flex-1 flex-col justify-between p-3.5 sm:p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border font-jp text-base font-extrabold sm:h-10 sm:w-10 sm:text-lg ${style.iconBg}`}>
                        {style.glyph}
                      </span>
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        <Badge tone={style.badge}>{game.category}</Badge>
                        <Badge tone="neutral">{game.unlocked_difficulty}</Badge>
                      </div>
                    </div>
                    <h3 className="mt-2.5 text-sm font-extrabold text-ink-heading sm:mt-3 sm:text-base">
                      {game.title}
                    </h3>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary sm:mt-1 sm:line-clamp-none">
                      {game.subtitle}
                    </p>
                    <p className="mt-2 hidden rounded-xl border border-warmgray bg-cream px-3 py-2 text-[11px] font-semibold text-ink-label sm:block">
                      Goal: {game.learning_goal}
                    </p>
                  </div>

                  <div className="mt-3 space-y-2 border-t border-warmgray pt-2.5 sm:mt-4 sm:space-y-3 sm:pt-3">
                    <div className="flex items-center justify-between text-[11px] font-bold text-ink-secondary">
                      <span>Best: {game.best_score} pts ({game.best_accuracy}%)</span>
                      <span>Played: {game.games_played}×</span>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      className="w-full"
                      onClick={() => openSetup(game)}
                    >
                      <PlayIcon size={13} />
                      <span>Play {game.title}</span>
                    </Button>
                  </div>
                  </div>
                </Card>
                );
              })}
            </div>
          </section>

          {/* Weekly Quests */}
          <section>
            <SectionHeader
              title="Weekly Quests"
              subtitle="Consistent practice across the week earns bonus XP — no rewards for blind guessing"
              action={
                <Link to="/achievements">
                  <Button variant="outline" size="sm">
                    View All Stats →
                  </Button>
                </Link>
              }
            />
            <div className="grid gap-3.5 sm:grid-cols-2">
              {overview.weekly_challenges.map((wc) => (
                <Card key={wc.code} tone="ivory" className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-ink-heading">
                      {wc.title}
                    </span>
                    <Badge tone={wc.completed ? "sage" : "champagne"}>
                      {wc.completed ? "Completed" : `+${wc.xp_reward} XP`}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-secondary">{wc.description}</p>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="flex-1">
                      <ProgressBar
                        value={wc.progress}
                        max={wc.target}
                        tone={wc.completed ? "sage" : "dusty"}
                        height="h-2"
                      />
                    </div>
                    <span className="text-xs font-extrabold text-ink-label">
                      {wc.progress}/{wc.target}
                    </span>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* Pre-Game Setup Modal */}
      {selectedGame && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slatejp/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <Card tone="ivory" className="animate-soft-pop w-full max-w-lg space-y-5 p-6">
            <div className="flex items-start justify-between gap-3 border-b border-warmgray pb-3">
              <div>
                <Badge tone="pale">{selectedGame.category}</Badge>
                <h2 className="mt-1.5 text-xl font-extrabold text-ink-heading">
                  {selectedGame.title}
                </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {selectedGame.learning_goal}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close setup"
                onClick={() => setSelectedGame(null)}
                className="rounded-xl border border-bluejp-soft bg-cream p-2 text-ink-heading hover:bg-bluejp-pale"
              >
                <CloseIcon size={15} />
              </button>
            </div>

            {/* Difficulty Selection */}
            <div>
              <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-label">
                Difficulty Tier
              </div>
              <div className="flex flex-wrap gap-2">
                {DIFFICULTIES.map((d) => {
                  const unlocked = d.tier <= selectedGame.unlocked_tier;
                  const active = difficulty === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => setDifficulty(d.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        !unlocked
                          ? "cursor-not-allowed border-warmgray bg-linen/70 text-ink-muted opacity-65"
                          : active
                          ? "border-slatejp bg-dusty text-ink-heading shadow-sm"
                          : "border-bluejp-soft bg-cream text-ink-secondary hover:bg-bluejp-pale"
                      }`}
                    >
                      {!unlocked && <LockIcon size={12} />}
                      <span>{d.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11px] font-medium text-ink-secondary">
                Score 80%+ on 8+ questions at your highest tier to unlock the next level.
              </p>
            </div>

            {/* Script selector for Kana games */}
            {(selectedGame.game_id === "kana_rush" ||
              selectedGame.game_id === "kana_typing" ||
              selectedGame.game_id === "memory_match") && (
              <div>
                <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-label">
                  Script
                </div>
                <div className="inline-flex gap-1 rounded-xl border border-warmgray bg-linen p-1">
                  {(["hiragana", "katakana", "both"] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setScript(sc)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize ${
                        script === sc
                          ? "bg-dusty text-ink-heading shadow-xs"
                          : "text-ink-secondary hover:bg-ivory"
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Relaxed vs Timed Mode */}
            {selectedGame.supports_timed && (
              <div>
                <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-label">
                  Pace
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTimed(false)}
                    className={`rounded-xl border p-3 text-left text-xs font-bold ${
                      !timed
                        ? "border-slatejp bg-bluejp-pale text-ink-heading"
                        : "border-bluejp-soft bg-cream text-ink-secondary"
                    }`}
                  >
                    <div>Relaxed (Untimed)</div>
                    <div className="mt-0.5 text-[11px] font-medium">Focus on accuracy &amp; recall</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimed(true)}
                    className={`rounded-xl border p-3 text-left text-xs font-bold ${
                      timed
                        ? "border-champagne-border bg-champagne-soft text-ink-heading"
                        : "border-bluejp-soft bg-cream text-ink-secondary"
                    }`}
                  >
                    <div>Timed Challenge</div>
                    <div className="mt-0.5 text-[11px] font-medium">Test recall speed with a clock</div>
                  </button>
                </div>
              </div>
            )}

            {/* Optional JLPT filter for non-kana games */}
            {selectedGame.game_id !== "kana_rush" && selectedGame.game_id !== "kana_typing" && (
              <div>
                <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-label">
                  JLPT Focus (Optional)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setJlptFilter(null)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold ${
                      jlptFilter === null
                        ? "border-slatejp bg-dusty text-ink-heading"
                        : "border-bluejp-soft bg-cream text-ink-secondary"
                    }`}
                  >
                    Auto
                  </button>
                  {[5, 4, 3, 2, 1].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setJlptFilter(lvl)}
                      className={`rounded-full border px-3 py-1 text-xs font-bold ${
                        jlptFilter === lvl
                          ? "border-slatejp bg-bluejp-pale text-ink-heading"
                          : "border-bluejp-soft bg-cream text-ink-secondary"
                      }`}
                    >
                      N{lvl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setSelectedGame(null)}>
                Cancel
              </Button>
              <Button variant="primary" disabled={starting} onClick={launchGame}>
                <ArcadeIcon size={15} />
                <span>{starting ? "Preparing..." : "Start Game →"}</span>
              </Button>
            </div>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
