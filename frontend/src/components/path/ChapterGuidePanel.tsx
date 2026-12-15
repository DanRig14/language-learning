import { Link } from "react-router-dom";
import type { PathChapter, PathChapterChallenge, PathLesson } from "../../api/engagement";
import { CheckIcon, LockIcon, PlayIcon, StarIcon, TrophyIcon } from "../ui/TulumiIcons";
import { getWorldDestination } from "./adventureWorldData";
import { DestinationLandmark } from "./DestinationLandmarks";

interface ChapterGuidePanelProps {
  chapter: PathChapter;
  onOpenLesson: (lesson: PathLesson) => void;
  onStartChallenge: (chapter: PathChapter, challenge: PathChapterChallenge) => void;
}

export function ChapterGuidePanel({
  chapter,
  onOpenLesson,
  onStartChallenge,
}: ChapterGuidePanelProps) {
  const dest = getWorldDestination(chapter.chapter_number);
  const pct =
    chapter.total_lessons > 0
      ? Math.round((chapter.completed_lessons / chapter.total_lessons) * 100)
      : 0;

  const masteredLessonsCount = chapter.lessons.filter(
    (l) => l.completed && (l.score ?? 0) >= 90
  ).length;

  const primaryLesson =
    chapter.lessons.find((l) => l.status === "current") ??
    chapter.lessons.find((l) => l.completed) ??
    null;

  const challenge = chapter.challenge ?? null;

  return (
    <aside
      aria-label={`Chapter ${chapter.chapter_number}: ${dest.name} Travel Guide`}
      className="flex flex-col overflow-hidden rounded-3xl border border-bluejp-soft bg-ivory shadow-layered-lg lg:max-h-[754px]"
    >
      {/* Illustrated Destination Header */}
      <div className="border-b border-warmgray bg-bluejp-mist/75 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-lg border border-dusty-border bg-bluejp-pale px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-ink-heading">
                Chapter {chapter.chapter_number}
              </span>
              {chapter.jlpt_band && (
                <span className="rounded-lg border border-warmgray bg-ivory px-2 py-0.5 text-[10px] font-extrabold text-ink-secondary">
                  {chapter.jlpt_band}
                </span>
              )}
              <span
                className={`rounded-lg border px-2 py-0.5 text-[10px] font-extrabold capitalize ${
                  chapter.status === "completed"
                    ? "border-champagne-border bg-champagne-soft text-champagne-deep"
                    : chapter.status === "current"
                    ? "border-sage-border bg-sage text-sage-deep"
                    : "border-warmgray bg-linen text-ink-muted"
                }`}
              >
                {chapter.status === "current" ? "Active" : chapter.status}
              </span>
            </div>

            <h2 className="text-lg font-extrabold leading-snug text-ink-heading">
              {dest.name}
            </h2>
            <div className="font-jp text-xs font-bold text-ink-secondary">
              {dest.jpRegion} · {chapter.title}
            </div>
          </div>

          <div className="shrink-0">
            <DestinationLandmark biome={dest.biome} status={chapter.status} size={96} />
          </div>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{dest.atmosphere}</p>

        {/* Progress Bar & Stats */}
        <div className="mt-3.5 rounded-2xl border border-warmgray bg-ivory p-3">
          <div className="flex items-center justify-between text-xs font-extrabold text-ink-heading">
            <span>
              {chapter.completed_lessons} / {chapter.total_lessons} Lessons ({pct}%)
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-secondary">
              <StarIcon size={12} /> {masteredLessonsCount} mastered
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-warmgray/80">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                chapter.status === "completed" ? "bg-champagne-accent" : "bg-slatejp"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>

          {/* Primary CTA */}
          <div className="mt-3 flex flex-wrap gap-2">
            {primaryLesson ? (
              <button
                type="button"
                onClick={() => onOpenLesson(primaryLesson)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slatejp bg-bluejp-pale px-3.5 py-2 text-xs font-extrabold text-ink-heading transition hover:bg-dusty"
              >
                <PlayIcon size={12} />
                <span>
                  {primaryLesson.status === "current"
                    ? "Continue Learning"
                    : "Replay Chapter"}
                </span>
              </button>
            ) : (
              <div className="flex flex-1 items-center gap-1.5 rounded-xl border border-warmgray bg-linen px-3 py-2 text-[11px] font-bold text-ink-secondary">
                <LockIcon size={12} />
                <span>
                  Complete Chapter {Math.max(1, chapter.chapter_number - 1)} &amp; Checkpoint to unlock
                </span>
              </div>
            )}

            <Link
              to={dest.practiceRoute}
              className="rounded-xl border border-warmgray bg-cream px-3 py-2 text-xs font-extrabold text-ink-heading hover:border-dusty-border"
            >
              {dest.practiceLabel}
            </Link>
          </div>
        </div>
      </div>

      {/* Scrollable Body: Objectives, Boss Checkpoint, & All Lessons */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Chapter Objectives */}
        {chapter.objectives && chapter.objectives.length > 0 && (
          <div className="rounded-2xl border border-warmgray bg-cream p-3.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
              Destination Objectives
            </div>
            <ul className="mt-1.5 space-y-1 text-xs text-ink-secondary">
              {chapter.objectives.slice(0, 4).map((obj, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="mt-0.5 text-sage-deep">•</span>
                  <span>{obj}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Boss Checkpoint Landmark */}
        {challenge && (
          <div
            className={`rounded-2xl border p-3.5 ${
              challenge.completed
                ? "border-champagne-border bg-champagne-soft/80"
                : challenge.status === "current"
                ? "border-slatejp bg-bluejp-pale/70"
                : "border-warmgray bg-cream"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                  <TrophyIcon size={11} />
                  <span>Checkpoint · {dest.checkpointLandmark}</span>
                </div>
                <div className="mt-0.5 text-xs font-extrabold text-ink-heading">
                  {challenge.title}
                </div>
                <div className="mt-0.5 text-[11px] text-ink-secondary">
                  Pass ≥ {challenge.passing_score}% · +{challenge.xp_reward} XP
                  {challenge.score !== null ? ` · Best: ${challenge.score}%` : ""}
                </div>
              </div>
              <button
                type="button"
                disabled={challenge.status === "locked"}
                onClick={() => onStartChallenge(chapter, challenge)}
                className={`shrink-0 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition ${
                  challenge.status === "locked"
                    ? "cursor-not-allowed border-warmgray bg-linen text-ink-muted"
                    : challenge.completed
                    ? "border-champagne-border bg-ivory text-ink-heading hover:bg-champagne"
                    : "border-slatejp bg-ivory text-ink-heading hover:bg-dusty"
                }`}
              >
                {challenge.status === "locked"
                  ? "Locked"
                  : challenge.completed
                  ? "Replay"
                  : "Start Boss"}
              </button>
            </div>
          </div>
        )}

        {/* Lesson List */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Lessons in {dest.name} ({chapter.lessons.length})
            </h3>
            <span className="text-[10px] font-bold text-ink-muted">Pass ≥ 75%</span>
          </div>

          <div className="space-y-2">
            {chapter.lessons.map((lesson, idx) => {
              const isLocked = lesson.status === "locked";
              const isCurrent = lesson.status === "current";
              const isMastered = lesson.completed && (lesson.score ?? 0) >= 90;
              return (
                <button
                  key={lesson.slug}
                  type="button"
                  disabled={isLocked}
                  onClick={() => onOpenLesson(lesson)}
                  className={`flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition ${
                    isCurrent
                      ? "border-slatejp bg-bluejp-pale/75 shadow-subtle"
                      : lesson.completed
                      ? "border-sage-border/70 bg-sage/35 hover:border-sage-border"
                      : "cursor-not-allowed border-warmgray bg-cream/70 opacity-75"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border text-[11px] font-extrabold ${
                      lesson.completed
                        ? "border-sage-border bg-sage text-sage-deep"
                        : isCurrent
                        ? "border-slatejp bg-ivory text-ink-heading"
                        : "border-warmgray bg-linen text-ink-muted"
                    }`}
                  >
                    {lesson.completed ? (
                      <CheckIcon size={12} />
                    ) : isLocked ? (
                      <LockIcon size={11} />
                    ) : (
                      idx + 1
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-extrabold text-ink-heading">
                        {chapter.chapter_number}.{idx + 1} {lesson.title}
                      </span>
                      <span className="shrink-0 text-[10px] font-extrabold text-ink-muted">
                        +{lesson.xp_reward} XP
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-secondary">
                      {lesson.summary}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-bold text-ink-muted">
                      {lesson.estimated_minutes && <span>~{lesson.estimated_minutes}m</span>}
                      {lesson.score !== null && (
                        <span className="text-sage-deep">
                          Best: {lesson.score}%{isMastered ? " ★ Mastered" : ""}
                        </span>
                      )}
                      {isCurrent && (
                        <span className="rounded-md border border-slatejp bg-ivory px-1.5 py-0.5 text-ink-heading">
                          Up Next →
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}
