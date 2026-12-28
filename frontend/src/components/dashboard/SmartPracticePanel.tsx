import { useState } from "react";
import {
  createSmartPracticeSession,
  submitSmartPracticeAnswer,
  type SmartPracticeAnswerResponse,
  type SmartPracticePreset,
  type SmartPracticeQuestion,
  type SmartPracticeResponse,
} from "../../api/phases";
import { useLearningShortcuts } from "../../hooks/useLearningShortcuts";
import { playTulumiJapanese } from "../../utils/tulumiAudio";
import { playFeedbackChime } from "../../utils/tulumiSfx";
import {
  KeyBadge,
  ShortcutsHelpModal,
  ShortcutsHintBar,
} from "../ui/KeyboardShortcutsUI";
import { Badge, Button, Card, ProgressBar } from "../ui/Primitives";
import { VolumeIcon } from "../ui/TulumiIcons";

const SMART_PRESETS: Array<{
  id: SmartPracticePreset;
  title: string;
  minutes: string;
  desc: string;
  tone: "pale" | "sage" | "champagne" | "tulip" | "ivory";
}> = [
  {
    id: "quick_5",
    title: "5-Minute Quick Practice",
    minutes: "~5 min",
    desc: "Overdue cards and recent mistakes for fast momentum.",
    tone: "pale",
  },
  {
    id: "balanced_10",
    title: "10-Minute Balanced",
    minutes: "~10 min",
    desc: "Blends overdue reviews, mistakes, new items, and near-mastery.",
    tone: "ivory",
  },
  {
    id: "focused_15",
    title: "15-Minute Focused",
    minutes: "~15 min",
    desc: "Deep reinforcement weighted toward your weakest items.",
    tone: "champagne",
  },
  {
    id: "weakest_skills",
    title: "Weakest Skills Focus",
    minutes: "~8 min",
    desc: "Targets recurring confusions and frequently missed items.",
    tone: "tulip",
  },
  {
    id: "mixed_review",
    title: "Mixed Format Review",
    minutes: "~9 min",
    desc: "Rotates recognition, listening cues, vocab recall, and grammar.",
    tone: "ivory",
  },
  {
    id: "listening",
    title: "Listening Challenge",
    minutes: "~6 min",
    desc: "Hear Japanese first on material you have already learned.",
    tone: "sage",
  },
];

const STATUS_BADGE_MAP: Record<
  SmartPracticeQuestion["mastery_status"],
  { label: string; tone: "neutral" | "tulip" | "champagne" | "pale" | "sage" }
> = {
  new: { label: "New", tone: "neutral" },
  learning: { label: "Learning", tone: "tulip" },
  developing: { label: "Developing", tone: "champagne" },
  familiar: { label: "Familiar", tone: "pale" },
  mastered: { label: "Mastered", tone: "sage" },
};

export function SmartPracticePanel({
  recommendedReason,
  onSessionComplete,
}: {
  recommendedReason?: string;
  onSessionComplete?: () => void;
}) {
  const [session, setSession] = useState<SmartPracticeResponse | null>(null);
  const [queue, setQueue] = useState<SmartPracticeQuestion[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<SmartPracticeAnswerResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState<SmartPracticePreset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState({ correct: 0, total: 0, xp: 0 });
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const isFinished = session !== null && idx >= queue.length;
  const currentQ = session && !isFinished ? queue[idx] : null;

  async function launchPreset(preset: SmartPracticePreset) {
    setStarting(preset);
    setError(null);
    try {
      const res = await createSmartPracticeSession(preset);
      setSession(res);
      setQueue(res.questions);
      setIdx(0);
      setPicked(null);
      setFeedback(null);
      setStats({ correct: 0, total: 0, xp: 0 });
      const first = res.questions[0];
      if (first?.question_format === "listening" && first.audio_text) {
        void playTulumiJapanese({ text: first.audio_text, reading: first.reading || first.audio_text });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not build Smart Practice session.");
    } finally {
      setStarting(null);
    }
  }

  async function handleSelect(opt: string) {
    if (!currentQ || feedback || busy) return;
    setBusy(true);
    setPicked(opt);
    setError(null);
    try {
      const res = await submitSmartPracticeAnswer({
        domain: currentQ.domain,
        item_id: currentQ.item_id,
        question_format: currentQ.question_format,
        prompt: currentQ.prompt,
        japanese: currentQ.japanese,
        reading: currentQ.reading,
        expected_answer: currentQ.correct_answer,
        user_answer: opt,
        explanation: currentQ.explanation,
      });
      playFeedbackChime(res.is_correct ? "correct" : "incorrect");
      setFeedback(res);
      setStats((prev) => ({
        correct: prev.correct + (res.is_correct ? 1 : 0),
        total: prev.total + 1,
        xp: prev.xp + res.xp_gained,
      }));
      if (res.should_retry && !currentQ.id.endsWith("-retry")) {
        setQueue((prev) => [
          ...prev,
          {
            ...currentQ,
            id: `${currentQ.id}-retry`,
            priority_reason: "Retry from earlier mistake",
          },
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record answer.");
    } finally {
      setBusy(false);
    }
  }

  function handleNext() {
    const nextIdx = idx + 1;
    setPicked(null);
    setFeedback(null);
    setIdx(nextIdx);
    if (nextIdx >= queue.length) {
      playFeedbackChime("complete");
      onSessionComplete?.();
    } else {
      const nq = queue[nextIdx];
      if (nq?.question_format === "listening" && nq.audio_text) {
        void playTulumiJapanese({ text: nq.audio_text, reading: nq.reading || nq.audio_text });
      }
    }
  }

  useLearningShortcuts({
    enabled: Boolean(currentQ),
    isModalOpen: shortcutsOpen,
    optionCount: currentQ ? currentQ.options.length : 0,
    feedbackVisible: Boolean(feedback),
    isBusy: busy,
    onSelectOption: (optIdx) => {
      if (currentQ && !feedback && !busy) {
        const opt = currentQ.options[optIdx];
        if (opt !== undefined) void handleSelect(opt);
      }
    },
    onContinue: () => {
      if (feedback) handleNext();
    },
    onReplayAudio:
      currentQ?.audio_text
        ? () =>
            void playTulumiJapanese({
              text: currentQ.audio_text,
              reading: currentQ.reading || currentQ.audio_text,
            })
        : undefined,
    onEscape: () => {
      if (shortcutsOpen) setShortcutsOpen(false);
      else setSession(null);
    },
    onToggleHelp: () => setShortcutsOpen((v) => !v),
  });

  if (session && isFinished) {
    const acc = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 100;
    return (
      <Card tone="ivory" className="animate-soft-pop space-y-5 p-6 text-center sm:p-8">
        <Badge tone="sage">Smart Practice Complete</Badge>
        <h2 className="text-2xl font-extrabold text-ink-heading">{session.title}</h2>
        <p className="text-sm text-ink-secondary">
          {stats.correct} / {stats.total} accurate ({acc}%) · +{stats.xp} XP earned · SRS &amp; Mistake Notebook updated
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button variant="outline" onClick={() => setSession(null)}>
            Choose Another Session
          </Button>
          <Button onClick={() => void launchPreset(session.preset as SmartPracticePreset)}>
            Practice Again →
          </Button>
        </div>
      </Card>
    );
  }

  if (currentQ && session) {
    const statusMeta = STATUS_BADGE_MAP[currentQ.mastery_status];
    return (
      <div className="space-y-4">
        <Card tone="ivory" className="animate-soft-pop space-y-5 p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="dusty">{session.title}</Badge>
              <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
              <span className="rounded-full border border-champagne-border bg-champagne-soft px-2.5 py-0.5 text-[10px] font-extrabold text-ink-heading">
                {currentQ.priority_reason}
              </span>
            </div>
            <Button size="sm" variant="outline" onClick={() => setSession(null)}>
              Exit
            </Button>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] font-bold text-ink-secondary">
              <span>
                Question {idx + 1} of {queue.length}
              </span>
              <span>+{stats.xp} XP this session</span>
            </div>
            <ProgressBar value={idx + (feedback ? 1 : 0)} max={Math.max(1, queue.length)} tone="slate" height="h-2" />
          </div>

          <p className="text-center text-sm font-extrabold text-ink-heading sm:text-base">
            {currentQ.prompt}
          </p>

          <div className="flex flex-col items-center gap-3 rounded-2xl border border-bluejp-soft bg-cream py-6">
            {currentQ.question_format !== "listening" && (
              <div className="font-jp text-4xl font-extrabold text-ink-heading sm:text-5xl">
                {currentQ.japanese}
              </div>
            )}
            {currentQ.audio_text && (
              <Button
                size="sm"
                variant="subtle"
                onClick={() =>
                  void playTulumiJapanese({
                    text: currentQ.audio_text,
                    reading: currentQ.reading || currentQ.audio_text,
                  })
                }
              >
                <VolumeIcon size={14} />
                <span>{currentQ.question_format === "listening" ? "Play Japanese Audio" : "Listen"}</span>
              </Button>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {currentQ.options.map((opt, optIdx) => {
              const isExpected = opt === currentQ.correct_answer;
              const isPicked = picked === opt;
              let cls =
                "border-bluejp-soft bg-cream text-ink-heading hover:border-slatejp hover:bg-bluejp-pale";
              if (feedback) {
                if (isExpected) cls = "border-sage-border bg-sage text-ink-heading animate-correct-pulse";
                else if (isPicked) cls = "border-tulip-border bg-tulip text-tulip-deep animate-incorrect-nudge";
                else cls = "border-warmgray bg-linen/60 text-ink-muted";
              }
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={Boolean(feedback) || busy}
                  onClick={() => void handleSelect(opt)}
                  className={`flex min-h-[52px] items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left font-jp text-sm font-bold transition ${cls}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {!feedback && optIdx < 4 && <KeyBadge k={String(optIdx + 1)} />}
                    <span className="truncate">{opt}</span>
                  </span>
                  {feedback && isExpected && (
                    <span aria-label="Correct answer" className="shrink-0 font-extrabold text-sage-deep">
                      ✓
                    </span>
                  )}
                  {feedback && isPicked && !isExpected && (
                    <span aria-label="Incorrect selection" className="shrink-0 font-extrabold text-tulip-deep">
                      ✗
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {error && (
            <p className="rounded-xl border border-terracotta/50 bg-terracotta-soft px-3 py-2 text-xs font-semibold text-ink-heading">
              {error}
            </p>
          )}

          {feedback && (
            <div
              className={`rounded-2xl border-2 p-4 ${
                feedback.is_correct
                  ? "border-sage-border bg-sage"
                  : "border-tulip-border bg-tulip"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-ink-heading">
                  {feedback.is_correct
                    ? `Nice work! Status: ${feedback.updated_mastery_status} (+${feedback.xp_gained} XP)`
                    : "Let's learn from that — queued again for later in this session"}
                </span>
                <Button size="sm" variant="primary" onClick={handleNext}>
                  {idx + 1 >= queue.length ? "Finish Session →" : "Continue →"}
                </Button>
              </div>
              {!feedback.is_correct && feedback.comparison_tip && (
                <p className="mt-1.5 rounded-xl bg-ivory/85 px-3 py-2 text-xs font-bold text-ink-heading">
                  {feedback.comparison_tip}
                </p>
              )}
              <p className="mt-1.5 text-xs text-ink-secondary">{feedback.explanation}</p>
            </div>
          )}
        </Card>

        <ShortcutsHintBar
          items={[
            { key: "1–4", label: "Choose" },
            { key: "Space", label: "Continue" },
            { key: "R", label: "Audio" },
            { key: "Esc", label: "Exit" },
          ]}
          onOpenHelp={() => setShortcutsOpen(true)}
        />

        <ShortcutsHelpModal
          open={shortcutsOpen}
          onClose={() => setShortcutsOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {recommendedReason && (
        <div className="rounded-2xl border border-bluejp-soft bg-bluejp-pale/60 px-4 py-3 text-xs font-bold text-ink-heading sm:text-sm">
          <span className="mr-1.5 uppercase tracking-wider text-ink-label">Why Today:</span>
          {recommendedReason}
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-terracotta/50 bg-terracotta-soft px-3 py-2 text-xs font-semibold text-ink-heading">
          {error}
        </p>
      )}

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {SMART_PRESETS.map((p) => (
          <Card
            key={p.id}
            tone={p.tone}
            interactive
            className="flex flex-col justify-between p-5"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <Badge tone="neutral">{p.minutes}</Badge>
              </div>
              <h3 className="mt-2.5 text-base font-extrabold text-ink-heading">
                {p.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                {p.desc}
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              className="mt-4 w-full"
              disabled={starting !== null}
              onClick={() => void launchPreset(p.id)}
            >
              {starting === p.id ? "Building Session…" : "Start Session →"}
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}
