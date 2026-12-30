import { useEffect, useState } from "react";
import { fetchLessonWarmup, type LessonWarmupItem } from "../../api/engagement";
import { Badge } from "../ui/Primitives";
import { CheckIcon, CloseIcon } from "../ui/TulumiIcons";

/**
 * Compact, optional cumulative warm-up inside a lesson's overview screen.
 * Pulls up to 4 earlier-island and weak-area recall questions so old material
 * stays fresh throughout the entire curriculum.
 */
export function LessonWarmupCard({ lessonSlug }: { lessonSlug: string }) {
  const [items, setItems] = useState<LessonWarmupItem[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    fetchLessonWarmup(lessonSlug)
      .then((res) => {
        if (active) setItems(res.items ?? []);
      })
      .catch(() => {
        if (active) setItems([]);
      });
    return () => {
      active = false;
    };
  }, [lessonSlug]);

  if (items.length === 0) return null;

  const answered = Object.keys(answers).length;
  const correct = items.filter((it) => answers[it.id] === it.correct_answer).length;

  return (
    <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist/75 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="dusty">Cumulative Warm-Up</Badge>
            <span className="text-[11px] font-bold text-ink-secondary">
              {items.length} quick review{items.length === 1 ? "" : "s"} from earlier lessons
            </span>
          </div>
          {answered > 0 && (
            <div className="mt-1 text-[11px] font-extrabold text-ink-heading">
              Warm-up progress: {correct}/{answered} correct
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="min-h-[36px] rounded-xl border border-bluejp-border bg-ivory px-3 text-xs font-extrabold text-bluejp-deep hover:bg-bluejp-pale"
        >
          {expanded ? "Hide Warm-Up" : "Quick Warm-Up"}
        </button>
      </div>

      {expanded && (
        <div className="mt-3 space-y-2.5 border-t border-bluejp-soft pt-3">
          {items.map((it, idx) => {
            const chosen = answers[it.id];
            const isRight = chosen === it.correct_answer;
            return (
              <div
                key={it.id}
                className="rounded-xl border border-warmgray bg-ivory p-3 text-xs"
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold text-ink-muted">
                  <span>{it.reason}</span>
                  <span>Ch. {it.chapter_number}</span>
                </div>
                <div className="font-jp text-xs font-extrabold text-ink-heading">
                  {idx + 1}. {it.prompt}
                </div>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {it.options.map((opt) => {
                    const picked = chosen === opt;
                    const optRight = opt === it.correct_answer;
                    let cls = "border-warmgray bg-cream text-ink-heading hover:border-bluejp-border";
                    if (chosen) {
                      if (optRight) cls = "border-sage-border bg-sage text-sage-deep font-extrabold";
                      else if (picked) cls = "border-umber/40 bg-umber-soft text-umber";
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={Boolean(chosen)}
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [it.id]: opt }))
                        }
                        className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-left font-jp text-xs font-semibold transition ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {chosen && (
                  <div className="mt-2 flex items-start gap-1.5 text-[11px] text-ink-secondary">
                    {isRight ? (
                      <CheckIcon size={13} className="mt-0.5 shrink-0 text-sage-deep" />
                    ) : (
                      <CloseIcon size={13} className="mt-0.5 shrink-0 text-umber" />
                    )}
                    <span>{it.explanation || `Correct answer: ${it.correct_answer}`}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
