import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  completeDailyRoutineActivity,
  updateDailyRoutineGoal,
  type DailyGoalMinutes,
  type DailyRoutineActivity,
  type DailyRoutineResponse,
} from "../../api/engagement";
import { startImmersionScenario } from "../../api/immersion";
import {
  ArcadeIcon,
  BookOpenIcon,
  CheckIcon,
  MicIcon,
  PathIcon,
  ReviewIcon,
  StarIcon,
  VolumeIcon,
} from "../ui/TulumiIcons";
import { ProgressBar } from "../ui/Primitives";
import { playFeedbackChime } from "../../utils/tulumiSfx";

const ACCENT_MAP: Record<
  string,
  {
    iconBox: string;
    rowHover: string;
    actionText: string;
    doneCheck: string;
    pill: string;
  }
> = {
  green: {
    iconBox: "border-greenjp-border bg-greenjp-soft text-greenjp-deep",
    rowHover: "hover:bg-greenjp-soft/45",
    actionText: "text-greenjp-deep",
    doneCheck: "border-greenjp-border bg-greenjp-bright text-botanical-fg",
    pill: "bg-greenjp-soft text-greenjp-deep border-greenjp-border",
  },
  blue: {
    iconBox: "border-bluejp-border bg-bluejp-pale text-bluejp-deep",
    rowHover: "hover:bg-bluejp-pale/55",
    actionText: "text-bluejp-deep",
    doneCheck: "border-bluejp-border bg-bluejp text-ivory",
    pill: "bg-bluejp-pale text-bluejp-deep border-bluejp-border",
  },
  pink: {
    iconBox: "border-pinkjp-border bg-pinkjp-soft text-pinkjp-text",
    rowHover: "hover:bg-pinkjp-soft/50",
    actionText: "text-pinkjp-text",
    doneCheck: "border-pinkjp-border bg-pinkjp text-ink-heading",
    pill: "bg-pinkjp-soft text-pinkjp-text border-pinkjp-border",
  },
  yellow: {
    iconBox: "border-yellowjp-border bg-yellowjp-soft text-yellowjp-text",
    rowHover: "hover:bg-yellowjp-soft/55",
    actionText: "text-yellowjp-text",
    doneCheck: "border-yellowjp-border bg-yellowjp text-ink-heading",
    pill: "bg-yellowjp-soft text-yellowjp-text border-yellowjp-border",
  },
  coral: {
    iconBox: "border-coraljp-border bg-coraljp-soft text-coraljp-text",
    rowHover: "hover:bg-coraljp-soft/50",
    actionText: "text-coraljp-text",
    doneCheck: "border-coraljp-border bg-coraljp text-ink-heading",
    pill: "bg-coraljp-soft text-coraljp-text border-coraljp-border",
  },
  purple: {
    iconBox: "border-purplejp-border bg-purplejp-soft text-purplejp-text",
    rowHover: "hover:bg-purplejp-soft/50",
    actionText: "text-purplejp-text",
    doneCheck: "border-purplejp-border bg-purplejp text-ivory",
    pill: "bg-purplejp-soft text-purplejp-text border-purplejp-border",
  },
  teal: {
    iconBox: "border-tealjp-border bg-tealjp-soft text-tealjp-text",
    rowHover: "hover:bg-tealjp-soft/50",
    actionText: "text-tealjp-text",
    doneCheck: "border-tealjp-border bg-tealjp text-ivory",
    pill: "bg-tealjp-soft text-tealjp-text border-tealjp-border",
  },
};

function CategoryIcon({ category }: { category: string }) {
  switch (category) {
    case "learn":
      return <PathIcon size={16} />;
    case "review":
      return <ReviewIcon size={16} />;
    case "practice":
      return <ArcadeIcon size={16} />;
    case "listen":
      return <VolumeIcon size={16} />;
    case "speak":
      return <MicIcon size={16} />;
    case "reading":
      return <BookOpenIcon size={16} />;
    default:
      return <StarIcon size={16} />;
  }
}

export function DailyRoutineCard({
  routine,
  loading,
  onRoutineChange,
  onActivityCompleted,
}: {
  routine: DailyRoutineResponse | null;
  loading: boolean;
  onRoutineChange: (next: DailyRoutineResponse) => void;
  onActivityCompleted: () => void;
}) {
  const navigate = useNavigate();
  const [goalPickerOpen, setGoalPickerOpen] = useState(false);
  const [savingGoal, setSavingGoal] = useState<number | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [launchingSlug, setLaunchingSlug] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSelectGoal(minutes: DailyGoalMinutes) {
    if (!routine || routine.goal_minutes === minutes) {
      setGoalPickerOpen(false);
      return;
    }
    setSavingGoal(minutes);
    setError(null);
    try {
      const updated = await updateDailyRoutineGoal(minutes);
      onRoutineChange(updated);
      setGoalPickerOpen(false);
      setFeedback(`Daily goal set to ${minutes} min — progress preserved!`);
      onActivityCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update daily goal.");
    } finally {
      setSavingGoal(null);
    }
  }

  async function handleComplete(activity: DailyRoutineActivity) {
    if (activity.completed || busyKey) return;
    setBusyKey(activity.key);
    setError(null);
    setFeedback(null);
    try {
      const res = await completeDailyRoutineActivity(activity.key);
      onRoutineChange(res.routine);
      if (res.xp_awarded > 0 || res.bonus_xp_awarded > 0) {
        playFeedbackChime("correct");
        const parts: string[] = [];
        if (res.xp_awarded > 0) parts.push(`+${res.xp_awarded} XP`);
        if (res.bonus_xp_awarded > 0) {
          parts.push(`+${res.bonus_xp_awarded} XP daily bonus!`);
        }
        setFeedback(`Nice work! ${parts.join(" · ")}`);
        onActivityCompleted();
      } else if (res.already_completed) {
        setFeedback("Already counted for today.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update checklist.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleLaunchScenario(slug: string) {
    setLaunchingSlug(slug);
    setError(null);
    try {
      const attempt = await startImmersionScenario(slug, "guided");
      navigate(`/immersion/attempt/${attempt.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open conversation.");
    } finally {
      setLaunchingSlug(null);
    }
  }

  if (loading && !routine) {
    return (
      <section className="space-y-3">
        <div className="h-5 w-44 animate-pulse rounded bg-grayblue" />
        <div className="space-y-2.5 rounded-2xl border border-warmgray bg-ivory p-5">
          <div className="h-3 w-full animate-pulse rounded-full bg-grayblue" />
          <div className="h-12 w-full animate-pulse rounded-xl bg-grayblue" />
          <div className="h-12 w-full animate-pulse rounded-xl bg-grayblue" />
          <div className="h-12 w-full animate-pulse rounded-xl bg-grayblue" />
        </div>
      </section>
    );
  }

  if (!routine) return null;

  return (
    <section className="space-y-3" aria-label="Daily Japanese Routine">
      {/* Header row with flexible goal toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-ink-heading">
            Today&apos;s Routine
          </h2>
          <p className="text-xs text-ink-secondary">
            {routine.encouragement_subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setGoalPickerOpen((v) => !v)}
          aria-expanded={goalPickerOpen}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-bluejp-border bg-bluejp-pale px-3 py-1 text-xs font-extrabold text-bluejp-deep transition hover:border-bluejp"
        >
          <span>{routine.goal_minutes} min/day</span>
          <span className="text-[10px] opacity-80">{goalPickerOpen ? "▲" : "Change"}</span>
        </button>
      </div>

      {/* Collapsible Flexible Daily Goal Picker (5 / 10 / 15 / 20 / 30 min) */}
      {goalPickerOpen && (
        <div className="rounded-2xl border border-bluejp-border bg-bluejp-mist p-3.5">
          <div className="mb-2 text-xs font-extrabold text-ink-heading">
            Choose a pace that fits your day — shorter sessions are always welcome
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {routine.goal_options.map((opt) => {
              const active = opt.minutes === routine.goal_minutes;
              const isSaving = savingGoal === opt.minutes;
              return (
                <button
                  key={opt.minutes}
                  type="button"
                  disabled={savingGoal !== null}
                  onClick={() => void handleSelectGoal(opt.minutes)}
                  className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition ${
                    active
                      ? "border-greenjp-border bg-botanical text-botanical-fg shadow-subtle"
                      : "border-warmgray bg-ivory text-ink-heading hover:border-bluejp-border hover:bg-bluejp-pale"
                  }`}
                >
                  <span className="text-xs font-extrabold">
                    {isSaving ? "Saving…" : `${opt.minutes} min`}
                  </span>
                  <span
                    className={`mt-0.5 text-[10px] font-semibold leading-tight ${
                      active ? "text-botanical-fg/90" : "text-ink-secondary"
                    }`}
                  >
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main checklist card */}
      <div className="overflow-hidden rounded-2xl border border-warmgray bg-ivory shadow-subtle">
        {/* Progress summary strip (single clean bar) */}
        <div
          className={`space-y-2.5 border-b border-warmgray px-4 py-3.5 sm:px-5 ${
            routine.all_completed
              ? "bg-greenjp-soft/65"
              : routine.is_returning_after_miss
              ? "bg-yellowjp-soft/65"
              : "bg-cream/55"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-ink-heading">
              {routine.encouragement_title}
            </span>
            <div className="flex flex-wrap items-center gap-2 font-bold text-ink-secondary">
              <span>
                {routine.completed_count}/{routine.total_count} done
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {routine.minutes_studied}/{routine.goal_minutes} min
              </span>
              {routine.weekly_consistency_earned && (
                <span className="rounded-full border border-yellowjp-border bg-yellowjp-soft px-2 py-0.5 text-[10px] font-extrabold text-yellowjp-text">
                  {routine.weekly_active_days}d this week ★
                </span>
              )}
            </div>
          </div>
          <ProgressBar
            value={routine.completed_count}
            max={Math.max(1, routine.total_count)}
            tone={routine.all_completed ? "green" : "blue"}
            height="h-2"
          />
          {!routine.all_completed && routine.remaining_count > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-ink-secondary">
              <span>
                {routine.remaining_count} activit
                {routine.remaining_count === 1 ? "y" : "ies"} left today
              </span>
              {!routine.daily_bonus_claimed && (
                <span className="font-bold text-yellowjp-text">
                  +{routine.daily_bonus_xp} XP completion bonus
                </span>
              )}
            </div>
          )}
        </div>

        {/* Checklist items */}
        <ul className="divide-y divide-warmgray">
          {routine.activities.map((activity) => {
            const accent = ACCENT_MAP[activity.accent] ?? ACCENT_MAP.blue;
            const isBusy = busyKey === activity.key;
            const isLaunching =
              Boolean(activity.scenario_slug) &&
              launchingSlug === activity.scenario_slug;

            return (
              <li
                key={activity.key}
                className={`flex items-center gap-3 px-4 py-3.5 transition sm:px-5 ${
                  activity.completed ? "bg-greenjp-soft/20" : accent.rowHover
                }`}
              >
                {/* Touch-friendly check button (idempotent XP) */}
                <button
                  type="button"
                  disabled={activity.completed || isBusy}
                  onClick={() => void handleComplete(activity)}
                  aria-label={
                    activity.completed
                      ? `${activity.title} completed`
                      : `Mark ${activity.title} complete (+${activity.xp_reward} XP)`
                  }
                  title={
                    activity.completed
                      ? "Completed for today"
                      : `Check off (+${activity.xp_reward} XP)`
                  }
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
                    activity.completed
                      ? accent.doneCheck
                      : `${accent.iconBox} hover:scale-[1.03]`
                  } ${isBusy ? "opacity-60" : ""}`}
                >
                  {activity.completed ? (
                    <CheckIcon size={17} />
                  ) : (
                    <CategoryIcon category={activity.category} />
                  )}
                </button>

                {/* Activity details */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`truncate text-sm font-extrabold ${
                        activity.completed
                          ? "text-ink-secondary line-through decoration-greenjp/60"
                          : "text-ink-heading"
                      }`}
                    >
                      {activity.title}
                    </span>
                    <span className="shrink-0 rounded-full bg-grayblue px-2 py-0.5 text-[10px] font-bold text-ink-label">
                      ~{activity.estimated_minutes}m
                    </span>
                    <span className="shrink-0 rounded-full border border-yellowjp-border bg-yellowjp-soft px-2 py-0.5 text-[10px] font-bold text-yellowjp-text">
                      +{activity.xp_reward} XP
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-xs text-ink-secondary">
                    {activity.description}
                  </p>
                </div>

                {/* Action button */}
                {activity.completed ? (
                  <span className="shrink-0 rounded-full border border-greenjp-border bg-greenjp-soft px-2.5 py-1 text-[11px] font-extrabold text-greenjp-deep">
                    Done
                  </span>
                ) : activity.scenario_slug ? (
                  <button
                    type="button"
                    disabled={isLaunching}
                    onClick={() => void handleLaunchScenario(activity.scenario_slug!)}
                    className={`inline-flex min-h-[38px] shrink-0 items-center rounded-xl px-3 text-xs font-extrabold transition hover:underline ${accent.actionText}`}
                  >
                    {isLaunching ? "Opening…" : `${activity.action_label} →`}
                  </button>
                ) : (
                  <Link
                    to={activity.route}
                    className={`inline-flex min-h-[38px] shrink-0 items-center rounded-xl px-3 text-xs font-extrabold transition hover:underline ${accent.actionText}`}
                  >
                    {activity.action_label} →
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Inline feedback / error messages */}
      {feedback && (
        <p className="text-xs font-bold text-greenjp-deep" role="status">
          {feedback}
        </p>
      )}
      {error && (
        <p className="text-xs font-bold text-coraljp-text" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
