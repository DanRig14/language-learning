import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchAssessmentsHistory,
  type AssessmentHistoryResponse,
  type CurriculumStage,
} from "../../api/engagement";
import { CheckIcon } from "../ui/TulumiIcons";
import { ProgressBar } from "../ui/Primitives";
import { StageAssessmentModal } from "./StageAssessmentModal";

const STAGE_ACCENTS: Record<
  string,
  { pill: string; badge: string; bar: "green" | "blue" | "pink" | "yellow" | "coral" | "purple" | "teal" }
> = {
  green: { pill: "border-greenjp-border bg-greenjp-soft text-greenjp-deep", badge: "bg-greenjp-soft text-greenjp-deep", bar: "green" },
  blue: { pill: "border-bluejp-border bg-bluejp-pale text-bluejp-deep", badge: "bg-bluejp-pale text-bluejp-deep", bar: "blue" },
  pink: { pill: "border-pinkjp-border bg-pinkjp-soft text-pinkjp-text", badge: "bg-pinkjp-soft text-pinkjp-text", bar: "pink" },
  yellow: { pill: "border-yellowjp-border bg-yellowjp-soft text-yellowjp-text", badge: "bg-yellowjp-soft text-yellowjp-text", bar: "yellow" },
  coral: { pill: "border-coraljp-border bg-coraljp-soft text-coraljp-text", badge: "bg-coraljp-soft text-coraljp-text", bar: "coral" },
  purple: { pill: "border-purplejp-border bg-purplejp-soft text-purplejp-text", badge: "bg-purplejp-soft text-purplejp-text", bar: "purple" },
  teal: { pill: "border-tealjp-border bg-tealjp-soft text-tealjp-text", badge: "bg-tealjp-soft text-tealjp-text", bar: "teal" },
};

export function CurriculumStagesBanner({
  stages,
  onJumpToChapter,
}: {
  stages: CurriculumStage[];
  onJumpToChapter: (chapterNumber: number) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<AssessmentHistoryResponse | null>(null);
  const [assessmentStage, setAssessmentStage] = useState<number | null>(null);

  function loadHistory() {
    fetchAssessmentsHistory().then(setHistory).catch(() => {});
  }

  useEffect(() => {
    loadHistory();
  }, []);

  if (!stages || stages.length === 0) return null;

  const currentStage =
    stages.find((s) => s.status === "current") ?? stages[stages.length - 1];
  const accent = STAGE_ACCENTS[currentStage.accent] ?? STAGE_ACCENTS.blue;
  const completedStages = stages.filter((s) => s.status === "completed").length;

  return (
    <section
      aria-label="10-Stage Curriculum Blueprint"
      className="rounded-3xl border border-warmgray bg-ivory p-5 shadow-subtle sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${accent.pill}`}>
              Stage {currentStage.stage_number} of {stages.length} · {currentStage.progression_phase}
            </span>
            <span className="text-xs font-bold text-ink-secondary">
              {completedStages} / {stages.length} stages completed
            </span>
          </div>
          <h2 className="text-lg font-extrabold tracking-tight text-ink-heading">
            {currentStage.title}{" "}
            <span className="font-jp text-sm font-semibold text-ink-muted">
              {currentStage.jp_subtitle}
            </span>
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-ink-secondary sm:text-sm">
            {currentStage.goal}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl border border-bluejp-border bg-bluejp-pale px-3.5 text-xs font-extrabold text-bluejp-deep transition hover:border-bluejp"
        >
          {expanded ? "Hide 10-Stage Roadmap ▲" : "View All 10 Stages ▼"}
        </button>
      </div>

      {/* Current stage progress + companion links */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full max-w-sm space-y-1">
          <div className="flex justify-between text-[11px] font-bold text-ink-secondary">
            <span>
              {currentStage.completed_lessons} / {currentStage.total_lessons} lessons
            </span>
            <span>{currentStage.progress_pct}%</span>
          </div>
          <ProgressBar
            value={currentStage.completed_lessons}
            max={Math.max(1, currentStage.total_lessons)}
            tone={accent.bar}
            height="h-2"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentStage.practice_routes.map((pr) => (
            <Link
              key={pr.route}
              to={pr.route}
              className="rounded-xl border border-warmgray bg-cream px-3 py-1.5 text-xs font-bold text-ink-heading transition hover:border-bluejp-border hover:bg-bluejp-mist"
            >
              {pr.label} →
            </Link>
          ))}
          {currentStage.linked_missions.length > 0 && (
            <Link
              to="/immersion"
              className="rounded-xl border border-tealjp-border bg-tealjp-soft px-3 py-1.5 text-xs font-bold text-tealjp-text transition hover:border-tealjp"
            >
              {currentStage.linked_missions.length} Mission
              {currentStage.linked_missions.length === 1 ? "" : "s"} →
            </Link>
          )}
          <button
            type="button"
            onClick={() => setAssessmentStage(currentStage.stage_number)}
            className="rounded-xl border border-greenjp-border bg-greenjp-soft px-3 py-1.5 text-xs font-extrabold text-greenjp-deep transition hover:bg-botanical hover:text-botanical-fg"
          >
            Stage {currentStage.stage_number} Check →
          </button>
          {history && history.total_attempts > 0 && (
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              className="rounded-xl border border-yellowjp-border bg-yellowjp-soft px-3 py-1.5 text-xs font-extrabold text-yellowjp-text transition hover:border-yellowjp"
            >
              History ({history.unique_passed} passed)
            </button>
          )}
        </div>
      </div>

      {/* Expandable 10-Stage Progression Map */}
      {expanded && (
        <div className="mt-5 grid gap-3 border-t border-warmgray pt-5 sm:grid-cols-2 lg:grid-cols-5">
          {stages.map((st) => {
            const stAccent = STAGE_ACCENTS[st.accent] ?? STAGE_ACCENTS.blue;
            const isDone = st.status === "completed";
            const isCurrent = st.status === "current";
            return (
              <button
                key={st.stage_number}
                type="button"
                onClick={() => onJumpToChapter(st.chapter_numbers[0] ?? 1)}
                className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5 ${
                  isCurrent
                    ? "border-greenjp-border bg-greenjp-soft/65 shadow-subtle"
                    : isDone
                    ? "border-greenjp-border/70 bg-ivory"
                    : "border-warmgray bg-cream/70 hover:border-bluejp-border"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${stAccent.badge}`}>
                      Stage {st.stage_number}
                    </span>
                    {isDone ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-greenjp-bright text-botanical-fg">
                        <CheckIcon size={11} />
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-ink-muted">
                        {st.progress_pct}%
                      </span>
                    )}
                  </div>
                  <div className="mt-2 text-xs font-extrabold text-ink-heading">
                    {st.title}
                  </div>
                  <div className="mt-0.5 text-[10px] font-semibold text-ink-secondary">
                    {st.progression_phase} · Ch {st.chapter_numbers.join(", ")}
                  </div>
                </div>
                {st.milestone_unlocked && (
                  <p className="mt-2 rounded-lg border border-greenjp-border bg-ivory px-2 py-1 text-[10px] font-bold text-greenjp-deep">
                    ✓ {st.milestone_statement}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      )}

      {historyOpen && history && history.attempts.length > 0 && (
        <div className="mt-4 space-y-2 border-t border-warmgray pt-4">
          <div className="flex items-center justify-between text-xs font-extrabold text-ink-heading">
            <span>Recent Assessment History</span>
            <span className="text-ink-secondary">
              {history.total_attempts} attempt{history.total_attempts === 1 ? "" : "s"} · {history.unique_passed} passed
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {history.attempts.slice(0, 6).map((a) => (
              <div
                key={a.id}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                  a.passed
                    ? "border-greenjp-border bg-greenjp-soft/45"
                    : "border-yellowjp-border bg-yellowjp-soft/45"
                }`}
              >
                <span className="truncate font-bold text-ink-heading">{a.title}</span>
                <span className="shrink-0 font-extrabold text-ink-heading">
                  {a.score}% {a.passed ? "✓" : ""}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {assessmentStage !== null && (
        <StageAssessmentModal
          stageNumber={assessmentStage}
          onClose={() => setAssessmentStage(null)}
          onCompleted={loadHistory}
        />
      )}
    </section>
  );
}
