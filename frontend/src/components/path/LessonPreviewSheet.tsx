import { useNavigate } from "react-router-dom";
import type {
  PathChapter,
  PathChapterChallenge,
  PathLesson,
  WorldSummary,
} from "../../api/engagement";
import { MobileSheet } from "../ui/MobileSheet";
import { Badge, Button } from "../ui/Primitives";
import {
  CheckIcon,
  LockIcon,
  PlayIcon,
  StarIcon,
  TrophyIcon,
} from "../ui/TulumiIcons";
import { getIslandTheme } from "./islandThemes";

export type SelectedTrailItem =
  | {
      kind: "lesson";
      chapter: PathChapter;
      lesson: PathLesson;
      prevLesson: PathLesson | null;
      lessonIndex: number;
    }
  | {
      kind: "checkpoint";
      chapter: PathChapter;
      challenge: PathChapterChallenge;
    };

export function LessonPreviewSheet({
  item,
  world,
  onClose,
  onOpenWorldPlacement,
  onJumpToLesson,
}: {
  item: SelectedTrailItem | null;
  world: WorldSummary | null;
  onClose: () => void;
  onOpenWorldPlacement: (world: WorldSummary) => void;
  onJumpToLesson: (lessonSlug: string) => void;
}) {
  const navigate = useNavigate();

  if (!item) return null;

  const theme = getIslandTheme(item.chapter.chapter_number);

  if (item.kind === "checkpoint") {
    const { chapter, challenge } = item;
    const isLocked = challenge.status === "locked";
    const isDone = challenge.completed;

    return (
      <MobileSheet
        open
        title={challenge.title}
        subtitle={`Island ${chapter.chapter_number} · ${theme.islandName} Checkpoint`}
        onClose={onClose}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={isDone ? "sage" : isLocked ? "neutral" : "champagne"}>
              {isDone ? "Passed" : isLocked ? "Locked" : "Ready to Challenge"}
            </Badge>
            <span className="rounded-full border border-warmgray bg-cream px-2.5 py-0.5 text-[11px] font-bold text-ink-heading">
              Pass ≥ {challenge.passing_score}%
            </span>
            <span className="rounded-full border border-warmgray bg-cream px-2.5 py-0.5 text-[11px] font-bold text-ink-heading">
              +{challenge.xp_reward} XP
            </span>
            {challenge.estimated_minutes && (
              <span className="rounded-full border border-warmgray bg-cream px-2.5 py-0.5 text-[11px] font-bold text-ink-secondary">
                ~{challenge.estimated_minutes} min
              </span>
            )}
          </div>

          <p className="text-sm leading-relaxed text-ink-secondary">
            {challenge.description}
          </p>

          <div className="rounded-2xl border border-champagne-border bg-champagne-soft/65 p-3.5 text-xs">
            <div className="flex items-center gap-2 font-extrabold text-ink-heading">
              <TrophyIcon size={16} />
              <span>Island Mastery Check</span>
            </div>
            <p className="mt-1 text-ink-secondary">
              {isDone
                ? `Best score: ${challenge.score ?? challenge.passing_score}%. Replay anytime to sharpen recall (+10 XP).`
                : `Tests ${chapter.total_lessons} lessons from ${theme.islandName}. Passing unlocks the next island!`}
            </p>
          </div>

          {isLocked ? (
            <div className="rounded-2xl border border-warmgray bg-linen p-3.5 text-xs text-ink-secondary">
              <div className="flex items-center gap-1.5 font-extrabold text-ink-heading">
                <LockIcon size={14} />
                <span>How to unlock</span>
              </div>
              <p className="mt-1">
                Complete all {chapter.total_lessons} lessons in{" "}
                <strong>{theme.islandName}</strong> ({chapter.completed_lessons}/
                {chapter.total_lessons} done) to open this checkpoint.
              </p>
            </div>
          ) : (
            <Button
              variant="champagne"
              size="lg"
              className="w-full"
              onClick={() => {
                onClose();
                navigate(`/path/island/${chapter.chapter_number}/assessment`);
              }}
            >
              <TrophyIcon size={16} />
              <span>
                {isDone ? "Replay Checkpoint" : "Start Checkpoint Test"}
              </span>
            </Button>
          )}
        </div>
      </MobileSheet>
    );
  }

  const { chapter, lesson, prevLesson, lessonIndex } = item;
  const isLocked = lesson.status === "locked";
  const isCurrent = lesson.status === "current";
  const isMastered = lesson.mastery
    ? lesson.mastery.state === "mastered"
    : lesson.completed && (lesson.score ?? 0) >= 95;
  const isNeedsReview = lesson.mastery?.state === "needs_reinforcement";
  const isProvisional = lesson.mastery?.state === "provisional_mastery";
  const isCompleted = lesson.completed && !isMastered && !isNeedsReview;
  const canOfferWorldPlacement =
    isLocked &&
    world &&
    world.world_number > 1 &&
    world.status === "locked" &&
    chapter.chapter_number === world.entry_chapter_number;

  return (
    <MobileSheet
      open
      title={`${chapter.chapter_number}.${lessonIndex} ${lesson.title}`}
      subtitle={`Island ${chapter.chapter_number} · ${theme.islandName}`}
      onClose={onClose}
    >
      <div className="space-y-4">
        {/* Status & Meta Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {isNeedsReview ? (
            <Badge tone="coral">Needs Reinforcement</Badge>
          ) : isMastered ? (
            <Badge tone="champagne">
              <span className="inline-flex items-center gap-1">
                <StarIcon size={11} /> Mastered · {lesson.score ?? 100}%
              </span>
            </Badge>
          ) : isProvisional ? (
            <Badge tone="dusty">
              <span className="inline-flex items-center gap-1">
                <CheckIcon size={11} /> Provisional Mastery
              </span>
            </Badge>
          ) : isCompleted ? (
            <Badge tone="sage">
              <span className="inline-flex items-center gap-1">
                <CheckIcon size={11} /> Practiced · {lesson.score ?? 100}%
              </span>
            </Badge>
          ) : isCurrent ? (
            <Badge tone="dusty">Up Next</Badge>
          ) : (
            <Badge tone="neutral">
              <span className="inline-flex items-center gap-1">
                <LockIcon size={11} /> Locked
              </span>
            </Badge>
          )}

          <span className="rounded-full border border-warmgray bg-cream px-2.5 py-0.5 text-[11px] font-bold text-ink-heading">
            +{lesson.xp_reward} XP
          </span>
          {lesson.estimated_minutes && (
            <span className="rounded-full border border-warmgray bg-cream px-2.5 py-0.5 text-[11px] font-bold text-ink-secondary">
              ~{lesson.estimated_minutes} min
            </span>
          )}
        </div>

        {/* Real Mastery Requirements Checklist (separates Completion from Mastery) */}
        {lesson.mastery && (lesson.completed || lesson.mastery.attempts > 0) && (
          <div className="rounded-2xl border border-warmgray bg-cream/80 p-3 text-xs">
            <div className="flex items-center justify-between font-extrabold text-ink-heading">
              <span>Mastery: {lesson.mastery.label}</span>
              <span>{lesson.mastery.accuracy_pct}% accuracy</span>
            </div>
            <p className="mt-0.5 text-[11px] text-ink-secondary">
              {lesson.mastery.next_review_hint}
            </p>
            {lesson.mastery.requirements_remaining.length > 0 && (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-ink-label">
                {lesson.mastery.requirements_remaining.slice(0, 3).map((req, i) => (
                  <li key={i}>{req}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <p className="text-sm leading-relaxed text-ink-secondary">
          {lesson.summary}
        </p>

        {/* Objectives */}
        {lesson.objectives && lesson.objectives.length > 0 && (
          <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist/70 p-3.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
              What you&apos;ll learn
            </div>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-ink-heading">
              {lesson.objectives.slice(0, 4).map((obj, idx) => (
                <li key={idx}>{obj}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Japanese Content Preview */}
        {lesson.examples && lesson.examples.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
              Japanese Preview
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {lesson.examples.slice(0, 4).map((ex, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-warmgray bg-cream px-3 py-2"
                >
                  <div className="font-jp text-sm font-extrabold text-ink-heading">
                    {ex.japanese}
                  </div>
                  <div className="text-[11px] text-ink-secondary">
                    {ex.english}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Lock Explanation or Primary Action CTA */}
        {isLocked ? (
          <div className="space-y-2.5 rounded-2xl border border-warmgray bg-linen p-3.5 text-xs">
            <div className="flex items-center gap-1.5 font-extrabold text-ink-heading">
              <LockIcon size={14} />
              <span>Unlock Requirement</span>
            </div>
            <p className="leading-relaxed text-ink-secondary">
              {prevLesson
                ? `Complete "${prevLesson.title}" first to unlock this lesson.`
                : chapter.chapter_number > 1
                ? `Finish Island ${chapter.chapter_number - 1} and its checkpoint test (75%+) to unlock ${theme.islandName}.`
                : "Complete the previous lesson to unlock this step."}
            </p>

            <div className="flex flex-wrap gap-2 pt-1">
              {prevLesson && prevLesson.status !== "locked" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onClose();
                    onJumpToLesson(prevLesson.slug);
                  }}
                >
                  Go to prerequisite
                </Button>
              )}
              {canOfferWorldPlacement && world && (
                <Button
                  size="sm"
                  variant="champagne"
                  onClick={() => {
                    onClose();
                    onOpenWorldPlacement(world);
                  }}
                >
                  <TrophyIcon size={14} />
                  <span>Test to unlock World {world.world_number}</span>
                </Button>
              )}
            </div>
          </div>
        ) : (
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => {
              onClose();
              navigate(`/path/lesson/${encodeURIComponent(lesson.slug)}`);
            }}
          >
            <PlayIcon size={15} />
            <span>
              {isCompleted || isMastered
                ? "Review / Replay Lesson"
                : isCurrent
                ? "Start Lesson"
                : "Open Lesson"}
            </span>
          </Button>
        )}
      </div>
    </MobileSheet>
  );
}
