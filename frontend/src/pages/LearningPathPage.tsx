import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  completePathLesson,
  fetchGuidedPath,
  type GuidedPathResponse,
  type PathChapter,
  type PathChapterChallenge,
  type PathQuizQuestion,
} from "../api/engagement";
import { TulumiMascot } from "../components/brand/TulumiBrand";
import { AdventureWorldMap } from "../components/path/AdventureWorldMap";
import { ChapterGuidePanel } from "../components/path/ChapterGuidePanel";
import { CurriculumStagesBanner } from "../components/path/CurriculumStagesBanner";
import { getWorldDestination } from "../components/path/adventureWorldData";
import { IslandWindingPath } from "../components/path/IslandWindingPath";
import { IslandArtwork, getIslandTheme } from "../components/path/islandThemes";
import { AppShell } from "../components/ui/AppShell";
import {
  Badge,
  Button,
  Card,
  LoadingState,
  ProgressBar,
  type SurfaceTone,
} from "../components/ui/Primitives";
import {
  CheckIcon,
  CloseIcon,
  LockIcon,
  PlayIcon,
  StarIcon,
  TrophyIcon,
} from "../components/ui/TulumiIcons";

const ISLAND_SURFACES: Record<
  number,
  { surface: SurfaceTone; emblemBg: string; barTone: "slate" | "dusty" | "muted"; subtitle: string }
> = {
  1: { surface: "ivory", emblemBg: "border border-pinkjp-border bg-pinkjp-soft text-pinkjp-text", barTone: "slate", subtitle: "Chapter 1 · Complete Kana" },
  2: { surface: "pale", emblemBg: "border border-yellowjp-border bg-yellowjp-soft text-yellowjp-text", barTone: "dusty", subtitle: "Chapter 2 · Core Vocab" },
  3: { surface: "ivory", emblemBg: "border border-deepblue-border bg-deepblue-soft text-deepblue-text", barTone: "slate", subtitle: "Chapter 3 · Kanji Foundations" },
  4: { surface: "grayblue", emblemBg: "border border-bluejp-border bg-bluejp-pale text-bluejp-deep", barTone: "dusty", subtitle: "Chapter 4 · N5 Particles" },
  5: { surface: "pale", emblemBg: "border border-coraljp-border bg-coraljp-soft text-coraljp-text", barTone: "slate", subtitle: "Chapter 5 · Verbs & Adjectives" },
  6: { surface: "ivory", emblemBg: "border border-purplejp-border bg-purplejp-soft text-purplejp-text", barTone: "dusty", subtitle: "Chapter 6 · Te-Form & N5 Core" },
  7: { surface: "soft", emblemBg: "border border-greenjp-border bg-greenjp-soft text-greenjp-deep", barTone: "slate", subtitle: "Chapter 7 · Everyday N5" },
  8: { surface: "pale", emblemBg: "border border-tealjp-border bg-tealjp-soft text-tealjp-text", barTone: "dusty", subtitle: "Chapter 8 · N5 Reading Mastery" },
  9: { surface: "ivory", emblemBg: "border border-pinkjp-border bg-pinkjp-soft text-pinkjp-text", barTone: "slate", subtitle: "Chapter 9 · Intro N4 Clauses" },
  10: { surface: "grayblue", emblemBg: "border border-purplejp-border bg-purplejp-soft text-purplejp-text", barTone: "dusty", subtitle: "Chapter 10 · N4 Extensions" },
  11: { surface: "soft", emblemBg: "border border-yellowjp-border bg-yellowjp-soft text-yellowjp-text", barTone: "slate", subtitle: "Chapter 11 · N4 Conditionals & Favors" },
  12: { surface: "pale", emblemBg: "border border-greenjp-border bg-greenjp-soft text-greenjp-deep", barTone: "dusty", subtitle: "Chapter 12 · N4 Reading Capstone" },
};

const QUESTION_TYPE_LABELS: Record<string, string> = {
  multiple_choice: "Multiple Choice",
  character_recognition: "Character Recognition",
  kana_recognition: "Kana Recognition",
  kanji_recognition: "Kanji Recognition",
  jp_to_en: "Japanese → English",
  en_to_jp: "English → Japanese",
  fill_blank: "Fill in the Blank",
  particle_selection: "Particle Selection",
  sentence_order: "Sentence Ordering",
  reading_comprehension: "Reading Comprehension",
  matching: "Matching Pairs",
  grammar_identification: "Grammar Identification",
  correct_sentence: "Error Spotting / Correct Sentence",
};

function SentenceOrderWidget({
  q,
  chosen,
  onChange,
}: {
  q: PathQuizQuestion;
  chosen?: string;
  onChange: (value: string) => void;
}) {
  const tiles = q.tiles ?? [];
  const [pickedIndices, setPickedIndices] = useState<number[]>([]);

  function togglePick(tileIdx: number) {
    if (pickedIndices.includes(tileIdx)) return;
    const next = [...pickedIndices, tileIdx];
    setPickedIndices(next);
    if (next.length === tiles.length) {
      onChange(next.map((i) => tiles[i]).join(" / "));
    } else {
      onChange("");
    }
  }

  function removeAt(pos: number) {
    const next = pickedIndices.filter((_, idx) => idx !== pos);
    setPickedIndices(next);
    onChange("");
  }

  function reset() {
    setPickedIndices([]);
    onChange("");
  }

  const isEvaluated = Boolean(chosen);
  const isCorrect = chosen === q.correct_answer;

  return (
    <div className="mt-3 space-y-3">
      <div
        className={`min-h-[52px] rounded-xl border p-3 ${
          isEvaluated
            ? isCorrect
              ? "border-slatejp bg-bluejp-pale"
              : "border-umber bg-umber-soft"
            : "border-dashed border-bluejp-muted bg-ivory"
        }`}
      >
        {pickedIndices.length === 0 ? (
          <span className="text-xs text-ink-muted">
            Tap the tiles below in natural Japanese word order...
          </span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {pickedIndices.map((tileIdx, pos) => (
              <button
                key={`${tileIdx}-${pos}`}
                type="button"
                onClick={() => removeAt(pos)}
                className="rounded-lg border border-dusty bg-cream px-2.5 py-1 font-jp text-sm font-semibold text-slatejp hover:bg-umber-soft"
                title="Tap to remove"
              >
                {tiles[tileIdx]}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tiles.map((tile, idx) => {
          const used = pickedIndices.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              disabled={used}
              onClick={() => togglePick(idx)}
              className={`rounded-xl border px-3 py-1.5 font-jp text-sm transition ${
                used
                  ? "cursor-default border-warmgray bg-grayblue/50 text-ink-muted line-through opacity-50"
                  : "border-bluejp-soft bg-ivory font-medium text-ink hover:border-dusty hover:bg-bluejp-pale"
              }`}
            >
              {tile}
            </button>
          );
        })}
        {pickedIndices.length > 0 && (
          <button
            type="button"
            onClick={reset}
            className="ml-auto text-xs font-semibold text-ink-secondary hover:text-slatejp hover:underline"
          >
            Reset
          </button>
        )}
      </div>

      {isEvaluated && !isCorrect && (
        <div className="font-jp text-xs font-semibold text-umber">
          Correct order: {q.correct_answer}
        </div>
      )}
    </div>
  );
}

function MatchingWidget({
  q,
  chosen,
  onChange,
}: {
  q: PathQuizQuestion;
  chosen?: string;
  onChange: (value: string) => void;
}) {
  const pairs = q.pairs ?? [];
  const shuffledRight = useMemo(() => {
    const items = pairs.map((p) => p.right);
    if (items.length <= 1) return items;
    // Deterministic cyclic shift + alternating order so pairs don't line up trivially
    const rotated = [...items.slice(1), items[0]];
    if (rotated.length >= 4) {
      return [rotated[1], rotated[0], ...rotated.slice(2).reverse()];
    }
    return rotated;
  }, [pairs]);

  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matched, setMatched] = useState<Record<string, string>>({});

  function handleRightClick(rightVal: string) {
    if (!selectedLeft) return;
    const next: Record<string, string> = {};
    // Ensure 1-to-1 mapping cleanly
    for (const [l, r] of Object.entries(matched)) {
      if (r !== rightVal) next[l] = r;
    }
    next[selectedLeft] = rightVal;
    setMatched(next);
    setSelectedLeft(null);

    if (Object.keys(next).length === pairs.length) {
      const canonical = pairs.map((p) => `${p.left}=${next[p.left] ?? ""}`).join(" | ");
      onChange(canonical);
    } else {
      onChange("");
    }
  }

  function reset() {
    setSelectedLeft(null);
    setMatched({});
    onChange("");
  }

  const isEvaluated = Boolean(chosen);
  const isCorrect = chosen === q.correct_answer;

  return (
    <div className="mt-3 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
            1. Select Japanese Item
          </div>
          {pairs.map((p) => {
            const isSel = selectedLeft === p.left;
            const pairedRight = matched[p.left];
            return (
              <button
                key={p.left}
                type="button"
                onClick={() => setSelectedLeft(p.left)}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left font-jp text-sm transition ${
                  isSel
                    ? "border-slatejp bg-dusty text-ink-heading font-semibold"
                    : pairedRight
                    ? "border-dusty bg-bluejp-pale text-slatejp"
                    : "border-bluejp-soft bg-ivory text-ink hover:border-dusty"
                }`}
              >
                <span>{p.left}</span>
                {pairedRight && (
                  <span className="ml-2 truncate text-[11px] font-medium opacity-85">
                    → {pairedRight}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
            2. Match Meaning / Form
          </div>
          {shuffledRight.map((rightVal) => {
            const usedBy = Object.entries(matched).find(([, r]) => r === rightVal)?.[0];
            return (
              <button
                key={rightVal}
                type="button"
                onClick={() => handleRightClick(rightVal)}
                className={`w-full rounded-xl border px-3 py-2 text-left font-jp text-sm transition ${
                  selectedLeft
                    ? "border-dusty bg-cream hover:bg-bluejp-pale"
                    : usedBy
                    ? "border-bluejp-soft bg-bluejp-mist text-ink-secondary"
                    : "border-bluejp-soft bg-ivory text-ink"
                }`}
              >
                {rightVal}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs">
        <span className="text-ink-secondary">
          {Object.keys(matched).length} / {pairs.length} paired
        </span>
        {Object.keys(matched).length > 0 && (
          <button
            type="button"
            onClick={reset}
            className="font-semibold text-ink-secondary hover:text-slatejp hover:underline"
          >
            Reset matches
          </button>
        )}
      </div>

      {isEvaluated && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
            isCorrect
              ? "border-slatejp/40 bg-bluejp-pale text-slatejp"
              : "border-umber/40 bg-umber-soft text-umber"
          }`}
        >
          {isCorrect ? "All pairs matched accurately!" : `Answer key: ${q.correct_answer}`}
        </div>
      )}
    </div>
  );
}

function QuizBlock({
  questions,
  answers,
  onSelect,
  revealFeedback = true,
}: {
  questions: PathQuizQuestion[];
  answers: Record<number, string>;
  onSelect: (idx: number, opt: string) => void;
  revealFeedback?: boolean;
}) {
  return (
    <div className="space-y-4">
      {questions.map((q, qIdx) => {
        const chosen = answers[qIdx];
        const showEval = Boolean(chosen && revealFeedback);
        const isOrder = q.question_type === "sentence_order" && (q.tiles?.length ?? 0) > 0;
        const isMatch = q.question_type === "matching" && (q.pairs?.length ?? 0) > 0;

        return (
          <div
            key={qIdx}
            className="rounded-2xl border border-bluejp-soft bg-cream/65 p-4"
          >
            <span className="inline-block rounded-md border border-bluejp-soft bg-ivory px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-dusty-deep">
              {QUESTION_TYPE_LABELS[q.question_type] ?? q.question_type}
            </span>

            {q.passage && (
              <div className="mt-2.5 whitespace-pre-line rounded-xl border border-bluejp-soft bg-ivory/90 p-3.5 font-jp text-sm leading-relaxed text-slatejp">
                {q.passage}
              </div>
            )}

            <p className="mt-2 whitespace-pre-line font-jp text-sm font-semibold text-ink">
              {qIdx + 1}. {q.question}
            </p>
            {q.reading_hint && (
              <p className="mt-0.5 font-jp text-xs font-medium text-dusty-deep">
                Reading: {q.reading_hint}
              </p>
            )}

            {isOrder ? (
              <SentenceOrderWidget
                q={q}
                chosen={showEval ? chosen : undefined}
                onChange={(val) => onSelect(qIdx, val)}
              />
            ) : isMatch ? (
              <MatchingWidget
                q={q}
                chosen={showEval ? chosen : undefined}
                onChange={(val) => onSelect(qIdx, val)}
              />
            ) : (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {q.options.map((opt) => {
                  const selected = chosen === opt;
                  const isRight = opt === q.correct_answer;
                  let cls =
                    "border-bluejp-soft bg-ivory text-ink hover:border-dusty hover:bg-bluejp-pale/55";
                  if (showEval) {
                    if (isRight) {
                      cls = "border-sage-border bg-sage text-ink-heading font-semibold";
                    } else if (selected) {
                      cls = "border-umber bg-umber-soft text-umber";
                    }
                  } else if (selected) {
                    cls = "border-slatejp bg-dusty font-bold text-ink-heading";
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => onSelect(qIdx, opt)}
                      className={`rounded-xl border px-3.5 py-2.5 text-left font-jp text-sm transition duration-150 ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}

            {showEval && (
              <p className="mt-2.5 text-xs leading-relaxed text-ink-secondary">
                {q.explanation}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ChallengeModal({
  challenge,
  chapter,
  onClose,
  onCompleted,
  onPassed,
}: {
  challenge: PathChapterChallenge;
  chapter: PathChapter;
  onClose: () => void;
  onCompleted: () => Promise<void>;
  onPassed: (info: { chapter: PathChapter; score: number; xpGained: number }) => void;
}) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ passed: boolean; text: string } | null>(
    null
  );

  const allAnswered = challenge.questions.every((_, idx) => Boolean(answers[idx]));

  async function handleSubmit() {
    setSubmitting(true);
    try {
      let correct = 0;
      challenge.questions.forEach((q, idx) => {
        if (answers[idx] === q.correct_answer) correct += 1;
      });
      const score = Math.round((correct / challenge.questions.length) * 100);
      const res = await completePathLesson(challenge.slug, score);
      if (!res.passed) {
        setFeedback({
          passed: false,
          text: `Score: ${res.score}% — You need ${res.passing_score}%+ to pass the Island ${chapter.chapter_number} Boss Checkpoint and unlock the next island.`,
        });
      } else {
        setFeedback({
          passed: true,
          text: `Island ${chapter.chapter_number} Boss Checkpoint Passed (${res.score}%)! +${res.xp_gained} XP`,
        });
        await onCompleted();
        onPassed({ chapter, score: res.score, xpGained: res.xp_gained });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slatejp/55 p-3 backdrop-blur-xs sm:p-4">
      <div className="animate-soft-pop max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-champagne/70 bg-ivory p-5 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between gap-4 border-b border-warmgray pb-4">
          <div>
            <Badge tone="champagne">
              Island {chapter.chapter_number} Mastery Assessment · Pass ≥{" "}
              {challenge.passing_score}%
            </Badge>
            <h2 className="mt-2 text-xl font-bold text-slatejp">
              {challenge.title}
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">{challenge.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl border border-bluejp-soft bg-cream p-2 text-ink-heading hover:bg-bluejp-pale"
          >
            <CloseIcon size={15} />
          </button>
        </div>

        <div className="mt-5">
          <QuizBlock
            questions={challenge.questions}
            answers={answers}
            revealFeedback={Boolean(feedback)}
            onSelect={(idx, opt) =>
              setAnswers((prev) => ({ ...prev, [idx]: opt }))
            }
          />
        </div>

        {feedback && (
          <div
            className={`mt-4 flex items-center gap-3 rounded-2xl border p-3.5 text-sm font-semibold ${
              feedback.passed
                ? "border-sage-border bg-sage text-ink-heading"
                : "border-umber/40 bg-umber-soft text-umber"
            }`}
          >
            <TulumiMascot
              mood={feedback.passed ? "celebrating" : "encouraging"}
              stage={feedback.passed ? "blooming" : "growing"}
              size={52}
            />
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="mt-6 flex items-center justify-between gap-3">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="champagne"
            disabled={!allAnswered || submitting}
            onClick={handleSubmit}
          >
            {submitting
              ? "Checking..."
              : challenge.completed
              ? "Replay Assessment (+10 XP)"
              : `Complete Assessment (+${challenge.xp_reward} XP)`}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function LearningPathPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<GuidedPathResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [selectedChapterNum, setSelectedChapterNum] = useState<number>(1);
  const [expandedChapters, setExpandedChapters] = useState<Record<number, boolean>>({});
  const [activeChallenge, setActiveChallenge] = useState<{
    chapter: PathChapter;
    challenge: PathChapterChallenge;
  } | null>(null);
  const [celebration, setCelebration] = useState<{
    chapter: PathChapter;
    score: number;
    xpGained: number;
  } | null>(null);

  async function loadPath() {
    const res = await fetchGuidedPath();
    setData(res);
  }

  useEffect(() => {
    let active = true;
    fetchGuidedPath()
      .then((res) => {
        if (active) {
          setData(res);
          setSelectedChapterNum(res.current_chapter_number);
          setExpandedChapters({ [res.current_chapter_number]: true });
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load path.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  function toggleChapter(chNum: number) {
    setExpandedChapters((prev) => ({ ...prev, [chNum]: !prev[chNum] }));
  }

  function handleSelectIsland(chNum: number) {
    setSelectedChapterNum(chNum);
  }

  const totalLessonsCount =
    data?.chapters.reduce((acc, ch) => acc + ch.total_lessons, 0) ?? 0;
  const completedLessonsCount =
    data?.chapters.reduce((acc, ch) => acc + ch.completed_lessons, 0) ?? 0;
  const masteredChaptersCount =
    data?.chapters.filter((ch) => ch.status === "completed").length ?? 0;
  const overallPct =
    totalLessonsCount > 0 ? Math.round((completedLessonsCount / totalLessonsCount) * 100) : 0;

  const currentChapter =
    data?.chapters.find((c) => c.chapter_number === data.current_chapter_number) ??
    data?.chapters[0] ??
    null;
  const currentDest = getWorldDestination(data?.current_chapter_number ?? 1);
  const nextActiveLesson =
    currentChapter?.lessons.find((l) => l.status === "current") ?? null;
  const selectedChapter =
    data?.chapters.find((c) => c.chapter_number === selectedChapterNum) ??
    currentChapter;

  return (
    <AppShell>
      {/* Compact World-Integrated Learning Path Header */}
      <header className="mb-3.5 rounded-2xl border border-bluejp-soft bg-ivory px-4 py-3 shadow-layered sm:mb-5 sm:rounded-3xl sm:px-5 sm:py-4">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-dusty-border bg-bluejp-pale px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-ink-heading">
                Ch {data?.current_chapter_number ?? 1} · {currentDest.name}
              </span>
              {data && (
                <span className="text-[11px] font-bold text-ink-secondary">
                  {overallPct}% · {completedLessonsCount}/{totalLessonsCount} lessons · {masteredChaptersCount}/12 islands
                </span>
              )}
            </div>
            <h1 className="text-fluid-title font-extrabold tracking-tight text-ink-heading">
              Japanese Learning Path
            </h1>
            <p className="hidden text-xs text-ink-secondary sm:block">
              Travel across 12 illustrated destinations from Kana Gardens to Mastery Summit.
            </p>
          </div>

          {data && (
            <div className="flex flex-wrap items-center gap-2">
              {nextActiveLesson && (
                <Button
                  variant="primary"
                  size="sm"
                  className="flex-1 sm:flex-none"
                  onClick={() =>
                    navigate(
                      `/path/lesson/${encodeURIComponent(nextActiveLesson.slug)}`
                    )
                  }
                >
                  <PlayIcon size={13} />
                  <span>Continue</span>
                </Button>
              )}

              <div className="inline-flex gap-1 rounded-xl border border-warmgray bg-linen p-1">
                <button
                  type="button"
                  onClick={() => setViewMode("map")}
                  className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                    viewMode === "map"
                      ? "bg-botanical text-botanical-fg shadow-xs"
                      : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
                  }`}
                >
                  Path
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                    viewMode === "list"
                      ? "bg-botanical text-botanical-fg shadow-xs"
                      : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
                  }`}
                >
                  Chapters
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Mobile-first Horizontal Island Selector Strip (zero pinch-to-zoom) */}
        {data && (
          <div
            aria-label="Select learning island"
            className="no-scrollbar -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-0.5"
          >
            {data.chapters.map((ch) => {
              const dest = getWorldDestination(ch.chapter_number);
              const isSelected = ch.chapter_number === selectedChapterNum;
              const isDone = ch.status === "completed";
              const isCurrent = ch.status === "current";
              return (
                <button
                  key={ch.chapter_number}
                  type="button"
                  onClick={() => {
                    handleSelectIsland(ch.chapter_number);
                    setExpandedChapters((prev) => ({ ...prev, [ch.chapter_number]: true }));
                  }}
                  className={`flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold transition ${
                    isSelected
                      ? "border-greenjp-border bg-botanical text-botanical-fg shadow-xs"
                      : isDone
                      ? "border-greenjp-border bg-greenjp-soft text-greenjp-deep"
                      : isCurrent
                      ? "border-bluejp-border bg-bluejp-pale text-bluejp-deep"
                      : "border-warmgray bg-cream text-ink-secondary"
                  }`}
                >
                  <span>{isDone ? "✓" : ch.chapter_number}</span>
                  <span className="whitespace-nowrap">{dest.name.split(" ")[0]}</span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {loading && <LoadingState message="Charting your 12-destination Japanese adventure world..." />}

      {error && (
        <Card tone="tulip" className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-bold text-tulip-deep">{error}</span>
            <Button size="sm" variant="outline" onClick={() => window.location.reload()}>
              Retry
            </Button>
          </div>
        </Card>
      )}

      {data && (
        <div className="space-y-6">
          {data.stages && data.stages.length > 0 && (
            <CurriculumStagesBanner
              stages={data.stages}
              onJumpToChapter={(chNum) => {
                setSelectedChapterNum(chNum);
                setExpandedChapters((prev) => ({ ...prev, [chNum]: true }));
                if (viewMode === "list") {
                  document
                    .getElementById(`chapter-island-${chNum}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                } else {
                  handleSelectIsland(chNum);
                }
              }}
            />
          )}
          {viewMode === "map" ? (
            <div className="flex flex-col gap-4 sm:gap-6">
              {/* Mobile-first: Selected Island lessons appear FIRST above the large world map SVG */}
              {selectedChapter && (
                <div id="selected-island-stage" className="order-1 scroll-mt-6 lg:order-2">
                  <IslandWindingPath
                    chapter={selectedChapter}
                    totalChapters={data.total_chapters}
                    onSelectChapter={handleSelectIsland}
                    onOpenBossChallenge={(ch) =>
                      navigate(`/path/island/${ch.chapter_number}/assessment`)
                    }
                  />
                </div>
              )}

              {/* Illustrated World Map + Travel Guide (first on desktop, scrollable below on mobile) */}
              <div className="order-2 grid gap-4 sm:gap-5 lg:order-1 xl:grid-cols-[1fr_370px] xl:items-start">
                <AdventureWorldMap
                  chapters={data.chapters}
                  selectedChapterNumber={selectedChapterNum}
                  currentChapterNumber={data.current_chapter_number}
                  onSelectChapter={handleSelectIsland}
                />

                {selectedChapter && (
                  <ChapterGuidePanel
                    chapter={selectedChapter}
                    onOpenLesson={(lesson) =>
                      navigate(`/path/lesson/${encodeURIComponent(lesson.slug)}`)
                    }
                    onStartChallenge={(ch) =>
                      navigate(`/path/island/${ch.chapter_number}/assessment`)
                    }
                  />
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
          {/* Quick Chapter Jumper Bar + Beginner JLPT Key */}
          <Card tone="ivory" className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
                  Your Step-by-Step Roadmap
                </div>
                <div className="mt-0.5 text-sm font-bold text-ink-heading">
                  Ch. 1 Alphabets (Kana) → Ch. 2–3 First Words &amp; Kanji → Ch. 4–8 Beginner (N5) → Ch. 9–12 Elementary (N4)
                </div>
                <p className="mt-1 text-xs text-ink-secondary">
                  New to JLPT levels? <strong className="text-ink-heading">N5</strong> is beginner Japanese and <strong className="text-ink-heading">N1</strong> is fluent — start with Chapter 1 and unlock each island in order.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {data.chapters.map((ch) => (
                  <button
                    key={ch.chapter_number}
                    type="button"
                    onClick={() => {
                      setExpandedChapters((prev) => ({
                        ...prev,
                        [ch.chapter_number]: true,
                      }));
                      document
                        .getElementById(`chapter-island-${ch.chapter_number}`)
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    className={`rounded-xl border px-2.5 py-1 text-xs font-bold transition ${
                      ch.status === "completed"
                        ? "border-sage-border bg-sage text-sage-deep"
                        : ch.status === "current"
                        ? "border-dusty-border bg-dusty text-ink-heading"
                        : "border-warmgray bg-cream text-ink-secondary hover:border-dusty"
                    }`}
                  >
                    Ch.{ch.chapter_number}
                  </button>
                ))}
              </div>
            </div>
          </Card>

          {data.chapters.map((chapter, idx) => {
            const style = ISLAND_SURFACES[chapter.chapter_number] ?? ISLAND_SURFACES[1];
            const isLocked = chapter.status === "locked";
            const isExpanded = Boolean(expandedChapters[chapter.chapter_number]);
            const offsetCls = idx % 2 === 0 ? "lg:mr-8" : "lg:ml-8";

            return (
              <div
                key={chapter.slug}
                id={`chapter-island-${chapter.chapter_number}`}
                className={`relative scroll-mt-6 ${offsetCls}`}
              >
                {idx > 0 && (
                  <div className="mx-auto mb-3 flex flex-col items-center">
                    <div className="h-5 w-0.5 bg-bluejp-muted" />
                    <span className="h-2 w-2 rounded-full bg-dusty" />
                  </div>
                )}

                <Card
                  tone={style.surface}
                  className={`p-5 sm:p-6 ${
                    chapter.status === "current"
                      ? "border-dusty ring-2 ring-dusty/25"
                      : isLocked
                      ? "opacity-80"
                      : ""
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <div
                        className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl font-jp text-2xl font-bold shadow-sm ${
                          isLocked ? "bg-grayblue text-ink-muted" : style.emblemBg
                        }`}
                      >
                        {chapter.island_badge}
                      </div>
                      <div className="max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-dusty-deep">
                            {style.subtitle}
                          </span>
                          {chapter.jlpt_band && (
                            <Badge tone="neutral">{chapter.jlpt_band}</Badge>
                          )}
                          {chapter.estimated_time && (
                            <span className="text-[11px] font-medium text-ink-secondary">
                              · {chapter.estimated_time}
                            </span>
                          )}
                          <Badge
                            tone={
                              chapter.status === "completed"
                                ? "slate"
                                : chapter.status === "current"
                                ? "dusty"
                                : "neutral"
                            }
                          >
                            {chapter.status === "completed"
                              ? "Island Complete"
                              : chapter.status === "current"
                              ? "Current Island"
                              : "Locked"}
                          </Badge>
                        </div>
                        <h2 className="mt-1 text-xl font-extrabold text-slatejp">
                          {chapter.title}{" "}
                          <span className="font-jp text-sm font-normal text-ink-secondary">
                            · {chapter.jp_subtitle}
                          </span>
                        </h2>
                        <p className="mt-1 text-sm text-ink-secondary">
                          {chapter.description}
                        </p>
                        {chapter.cumulative_review_note && (
                          <p className="mt-1.5 text-xs font-medium text-dusty-deep">
                            {chapter.cumulative_review_note}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="min-w-[165px] text-right">
                      <div className="text-xs font-bold text-slatejp">
                        {chapter.completed_lessons} / {chapter.total_lessons} lessons
                      </div>
                      <div className="mt-1.5">
                        <ProgressBar
                          value={chapter.completed_lessons}
                          max={chapter.total_lessons}
                          tone={style.barTone}
                          height="h-2"
                        />
                      </div>
                      <div className="mt-1 text-[11px] text-ink-secondary">
                        {chapter.mastery_hint}
                      </div>
                      <div className="mt-2.5 flex flex-wrap justify-end gap-2">
                        {chapter.status === "current" &&
                          (() => {
                            const nextNode = chapter.lessons.find(
                              (l) => l.status === "current"
                            );
                            return nextNode ? (
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() =>
                                  navigate(
                                    `/path/lesson/${encodeURIComponent(nextNode.slug)}`
                                  )
                                }
                              >
                                Continue Next Lesson →
                              </Button>
                            ) : null;
                          })()}
                        <button
                          type="button"
                          onClick={() => toggleChapter(chapter.chapter_number)}
                          className="inline-flex items-center gap-1 rounded-xl border border-bluejp-soft bg-ivory px-3 py-1.5 text-xs font-bold text-slatejp hover:bg-bluejp-pale"
                        >
                          {isExpanded
                            ? "Hide Lessons ▲"
                            : `View ${chapter.total_lessons} Lessons ▼`}
                        </button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-5 space-y-4 border-t border-warmgray/70 pt-5">
                      {chapter.objectives && chapter.objectives.length > 0 && (
                        <div className="rounded-2xl border border-bluejp-soft/80 bg-ivory/75 p-3.5">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-dusty-deep">
                            Chapter Outcomes
                          </div>
                          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-ink-secondary">
                            {chapter.objectives.map((obj, oIdx) => (
                              <li key={oIdx}>{obj}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Connected Lesson Nodes */}
                      <div className="space-y-2">
                        {chapter.lessons.map((les, lIdx) => {
                          const nodeLocked = les.status === "locked";
                          return (
                            <div key={les.slug}>
                              {lIdx > 0 && (
                                <div className="ml-6 h-3 w-0.5 bg-bluejp-soft" />
                              )}
                              <button
                                type="button"
                                disabled={nodeLocked}
                                onClick={() =>
                                  navigate(`/path/lesson/${encodeURIComponent(les.slug)}`)
                                }
                                className={`flex w-full items-center justify-between rounded-2xl border p-3.5 text-left transition duration-150 sm:p-4 ${
                                  les.completed
                                    ? "border-dusty/50 bg-bluejp-pale/75 hover:bg-bluejp-pale"
                                    : nodeLocked
                                    ? "cursor-not-allowed border-warmgray bg-grayblue/65 text-ink-muted"
                                    : "border-dusty bg-ivory hover:bg-bluejp-mist"
                                }`}
                              >
                                <div className="flex items-center gap-3.5">
                                  <span
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                                      les.completed
                                        ? "border-sage-border bg-sage text-sage-deep"
                                        : nodeLocked
                                        ? "border-warmgray bg-linen text-ink-muted"
                                        : "border-dusty-border bg-dusty text-ink-heading"
                                    }`}
                                  >
                                    {les.completed ? (
                                      <CheckIcon size={16} />
                                    ) : nodeLocked ? (
                                      <LockIcon size={15} />
                                    ) : (
                                      <PlayIcon size={15} />
                                    )}
                                  </span>
                                  <div>
                                    <div className="text-sm font-bold text-slatejp">
                                      {les.title}
                                    </div>
                                    <div className="mt-0.5 text-xs text-ink-secondary">
                                      ~{les.estimated_minutes ?? 12} min ·{" "}
                                      {les.examples?.length ?? 10} examples ·{" "}
                                      {les.practice?.length ?? 15} practice ·{" "}
                                      {les.quiz?.length ?? 10}Q assessment · +
                                      {les.xp_reward} XP
                                      {les.score !== null && ` · Best: ${les.score}%`}
                                    </div>
                                  </div>
                                </div>
                                <span className="shrink-0 pl-2 text-xs font-bold text-dusty-deep">
                                  {les.completed
                                    ? "Replay"
                                    : nodeLocked
                                    ? "Locked"
                                    : "Start"}
                                </span>
                              </button>
                            </div>
                          );
                        })}

                        {chapter.challenge && (
                          <div>
                            <div className="ml-6 h-3.5 w-0.5 bg-champagne" />
                            <button
                              type="button"
                              disabled={chapter.challenge.status === "locked"}
                              onClick={() =>
                                navigate(
                                  `/path/island/${chapter.chapter_number}/assessment`
                                )
                              }
                              className={`flex w-full items-center justify-between rounded-2xl border-2 p-4 text-left transition duration-150 ${
                                chapter.challenge.completed
                                  ? "border-slatejp/45 bg-bluejp-pale hover:bg-bluejp-soft/50"
                                  : chapter.challenge.status === "locked"
                                  ? "cursor-not-allowed border-dashed border-warmgray bg-grayblue/55 text-ink-muted"
                                  : "border-champagne bg-champagne-soft hover:bg-champagne/25"
                              }`}
                            >
                              <div className="flex items-center gap-3.5">
                                <span
                                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                                    chapter.challenge.completed
                                      ? "border-champagne-border bg-champagne text-ink-heading"
                                      : chapter.challenge.status === "locked"
                                      ? "border-warmgray bg-linen text-ink-muted"
                                      : "border-champagne-border bg-champagne-soft text-champagne-deep"
                                  }`}
                                >
                                  {chapter.challenge.completed ? (
                                    <StarIcon size={16} />
                                  ) : chapter.challenge.status === "locked" ? (
                                    <LockIcon size={15} />
                                  ) : (
                                    <TrophyIcon size={16} />
                                  )}
                                </span>
                                <div>
                                  <div className="text-sm font-bold text-slatejp">
                                    {chapter.challenge.title}
                                  </div>
                                  <div className="text-xs text-ink-secondary">
                                    Mastery Assessment · Pass ≥{" "}
                                    {chapter.challenge.passing_score}% · +
                                    {chapter.challenge.xp_reward} XP
                                    {chapter.challenge.score !== null &&
                                      ` · Best: ${chapter.challenge.score}%`}
                                  </div>
                                </div>
                              </div>
                              <span className="shrink-0 pl-2 text-xs font-bold text-champagne-deep">
                                {chapter.challenge.completed
                                  ? "Replay"
                                  : chapter.challenge.status === "locked"
                                  ? "Finish Lessons"
                                  : "Assessment"}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>

                      {!isLocked && (
                        <div className="flex justify-end pt-1">
                          <Link to={chapter.recommended_route}>
                            <Button variant="outline" size="sm">
                              {chapter.recommended_label} →
                            </Button>
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              </div>
            );
          })}

            </div>
          )}

          {/* Chapter 12 Milestone Banner */}
          <Card tone="champagne" className="border-dashed p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <Badge tone="champagne">
                  Islands 1–12 Active · Future Archipelago Chapters Planned
                </Badge>
                <h2 className="mt-2 text-lg font-bold text-slatejp">
                  Adventure Scope: Complete Kana, N5 Mastery &amp; Introductory N4
                </h2>
                <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
                  {data.phase_3_stop_note}
                </p>
              </div>
              <div className="rounded-2xl border border-champagne/60 bg-ivory px-5 py-3 text-right">
                <div className="text-xs font-medium text-ink-secondary">
                  Islands Finished
                </div>
                <div className="text-2xl font-extrabold text-slatejp">
                  {data.completed_chapters} / {data.total_chapters}
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {activeChallenge && (
        <ChallengeModal
          key={activeChallenge.challenge.slug}
          chapter={activeChallenge.chapter}
          challenge={activeChallenge.challenge}
          onClose={() => setActiveChallenge(null)}
          onCompleted={loadPath}
          onPassed={(info) => {
            setActiveChallenge(null);
            setCelebration(info);
          }}
        />
      )}

      {/* Island Completion Celebration & Reward Modal */}
      {celebration && (() => {
        const theme = getIslandTheme(celebration.chapter.chapter_number);
        const nextNum = celebration.chapter.chapter_number + 1;
        const hasNext = Boolean(data && nextNum <= data.total_chapters);
        const nextTheme = hasNext ? getIslandTheme(nextNum) : null;
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slatejp/55 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
          >
            <Card tone="ivory" className="animate-soft-pop w-full max-w-lg space-y-5 p-7 text-center">
              <div className="flex items-center justify-center gap-3">
                <TulumiMascot mood="celebrating" stage="blooming" size={82} />
                <IslandArtwork
                  chapterNumber={celebration.chapter.chapter_number}
                  status="completed"
                  size={112}
                />
              </div>

              <div>
                <Badge tone="champagne">Island {celebration.chapter.chapter_number} Complete!</Badge>
                <h2 className="mt-2 text-2xl font-extrabold text-ink-heading">
                  {theme.islandName} Cleared
                </h2>
                <p className="mt-1 text-sm font-semibold text-ink-secondary">
                  You earned the <strong className="text-ink-heading">{theme.rewardBadge}</strong>!
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-warmgray bg-cream p-3.5 text-xs">
                <div>
                  <div className="font-bold text-ink-label">Lessons</div>
                  <div className="mt-0.5 text-lg font-extrabold text-ink-heading">
                    {celebration.chapter.total_lessons}/{celebration.chapter.total_lessons}
                  </div>
                </div>
                <div>
                  <div className="font-bold text-ink-label">Checkpoint</div>
                  <div className="mt-0.5 text-lg font-extrabold text-ink-heading">
                    {celebration.score}%
                  </div>
                </div>
                <div>
                  <div className="font-bold text-ink-label">Reward</div>
                  <div className="mt-0.5 text-lg font-extrabold text-ink-heading">
                    +{celebration.xpGained} XP
                  </div>
                </div>
              </div>

              {nextTheme && (
                <div className="rounded-2xl border border-sage-border bg-sage p-3.5 text-xs font-bold text-ink-heading">
                  Next destination unlocked: Island {nextNum} — {nextTheme.islandName} ({nextTheme.jpRegion})
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-3 pt-1">
                <Button variant="outline" onClick={() => setCelebration(null)}>
                  Stay on Map
                </Button>
                {hasNext && (
                  <Button
                    variant="primary"
                    onClick={() => {
                      setCelebration(null);
                      setViewMode("map");
                      handleSelectIsland(nextNum);
                    }}
                  >
                    Sail to Island {nextNum} →
                  </Button>
                )}
              </div>
            </Card>
          </div>
        );
      })()}
    </AppShell>
  );
}
