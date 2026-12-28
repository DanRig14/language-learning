import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  type CommunicationSkill,
  type CommunicationSkillsResponse,
} from "../../api/engagement";
import { startImmersionScenario } from "../../api/immersion";
import { Badge, Button, Card, ProgressBar, SectionHeader } from "../ui/Primitives";

const COMPETENCE_BADGE: Record<
  CommunicationSkill["competence_level"],
  { label: string; tone: "neutral" | "pale" | "champagne" | "sage" }
> = {
  not_started: { label: "Not Started", tone: "neutral" },
  practicing: { label: "Practicing", tone: "pale" },
  confident: { label: "Confident", tone: "champagne" },
  mastered: { label: "Mastered", tone: "sage" },
};

export function RealWorldSkillsPanel({
  data,
}: {
  data: CommunicationSkillsResponse;
}) {
  const navigate = useNavigate();
  const [launchingSlug, setLaunchingSlug] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);

  async function handlePractice(skill: CommunicationSkill) {
    if (!skill.scenario_slug) {
      navigate(skill.practice_route);
      return;
    }
    setLaunchingSlug(skill.code);
    setLaunchError(null);
    try {
      const attempt = await startImmersionScenario(skill.scenario_slug, "guided");
      navigate(`/immersion/attempt/${attempt.id}`);
    } catch (err) {
      setLaunchError(
        err instanceof Error ? err.message : "Could not launch conversation."
      );
    } finally {
      setLaunchingSlug(null);
    }
  }

  return (
    <Card tone="ivory" className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeader
          title="Real-World Communication Skills"
          subtitle="Practical speaking, travel, shopping, and conversation abilities — tracked separately from JLPT exams."
        />
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="sage">
            {data.completed_skills} / {data.total_skills} badges
          </Badge>
          <Badge tone="pale">{data.overall_pct}% ready</Badge>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-warmgray bg-cream p-3">
          <div className="text-[10px] font-extrabold uppercase text-ink-muted">
            Conversations
          </div>
          <div className="mt-0.5 text-lg font-extrabold text-ink-heading">
            {data.conversations_completed}
          </div>
        </div>
        <div className="rounded-2xl border border-warmgray bg-cream p-3">
          <div className="text-[10px] font-extrabold uppercase text-ink-muted">
            Speaking Drills
          </div>
          <div className="mt-0.5 text-lg font-extrabold text-ink-heading">
            {data.speaking_sessions_completed}
          </div>
        </div>
        <div className="rounded-2xl border border-warmgray bg-cream p-3">
          <div className="text-[10px] font-extrabold uppercase text-ink-muted">
            Listening Lessons
          </div>
          <div className="mt-0.5 text-lg font-extrabold text-ink-heading">
            {data.listening_lessons_completed}
          </div>
        </div>
        <div className="rounded-2xl border border-warmgray bg-cream p-3">
          <div className="text-[10px] font-extrabold uppercase text-ink-muted">
            Stories Read
          </div>
          <div className="mt-0.5 text-lg font-extrabold text-ink-heading">
            {data.stories_completed}
          </div>
        </div>
      </div>

      {launchError && (
        <p className="mb-3 rounded-xl border border-terracotta/50 bg-terracotta-soft px-3 py-2 text-xs font-semibold text-ink-heading">
          {launchError}
        </p>
      )}

      {/* 9 Practical Ability Cards */}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {data.skills.map((skill) => {
          const meta = COMPETENCE_BADGE[skill.competence_level];
          return (
            <div
              key={skill.code}
              className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                skill.badge_earned
                  ? "border-sage-border bg-sage/35"
                  : "border-warmgray bg-cream"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-ink-heading">
                      {skill.title}
                    </h3>
                    <p className="font-jp text-[11px] font-bold text-ink-muted">
                      {skill.jp_title}
                    </p>
                  </div>
                  <Badge tone={meta.tone}>{meta.label}</Badge>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                  {skill.description}
                </p>

                <div className="mt-3 space-y-1">
                  <div className="flex justify-between text-[11px] font-bold text-ink-label">
                    <span>
                      {skill.completed_activities} / {skill.total_activities} completed
                    </span>
                    <span>{skill.progress_pct}%</span>
                  </div>
                  <ProgressBar
                    value={skill.progress_pct}
                    max={100}
                    tone={skill.badge_earned ? "sage" : "slate"}
                    height="h-2"
                  />
                </div>
              </div>

              <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-warmgray/70 pt-2.5">
                {skill.badge_earned ? (
                  <span className="text-[11px] font-extrabold text-sage-deep">
                    ✓ Competence badge earned
                  </span>
                ) : (
                  <span className="truncate text-[10px] font-semibold text-ink-muted">
                    {skill.evidence_items.length > 0
                      ? skill.evidence_items[0]
                      : "Complete activities to unlock"}
                  </span>
                )}
                {skill.scenario_slug ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={launchingSlug === skill.code}
                    onClick={() => void handlePractice(skill)}
                  >
                    {launchingSlug === skill.code ? "Opening…" : `${skill.practice_label} →`}
                  </Button>
                ) : (
                  <Link to={skill.practice_route}>
                    <Button size="sm" variant="outline">
                      {skill.practice_label} →
                    </Button>
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
