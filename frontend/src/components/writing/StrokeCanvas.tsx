import { useEffect, useRef, useState } from "react";
import type { CharacterStrokeSpec, Point2D } from "../../data/strokeOrderData";
import { validateJapaneseStroke } from "../../utils/strokeValidator";

export interface StrokeCanvasProps {
  spec: CharacterStrokeSpec;
  mode: "guided" | "independent";
  onComplete: (summary: {
    strokeCount: number;
    correctStrokes: number;
    wrongOrderCount: number;
  }) => void;
}

function pointsToSvgPath(pts: Point2D[]): string {
  if (pts.length === 0) return "";
  return pts
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
}

/**
 * Interactive Japanese handwriting canvas with animated stroke order,
 * numbered start indicators, guided tracing vs. independent test mode,
 * and real geometric stroke-direction & stroke-order validation.
 */
export function StrokeCanvas({ spec, mode, onComplete }: StrokeCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [completedStrokes, setCompletedStrokes] = useState<Point2D[][]>([]);
  const [activeStroke, setActiveStroke] = useState<Point2D[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [wrongOrderCount, setWrongOrderCount] = useState(0);
  const [feedback, setFeedback] = useState<{
    tone: "neutral" | "good" | "warn";
    text: string;
  }>({
    tone: "neutral",
    text:
      mode === "guided"
        ? "Trace stroke #1 starting from the numbered dot."
        : "Independent test: write the character in the right stroke order!",
  });
  const [animStep, setAnimStep] = useState<number | null>(null);

  const currentIdx = completedStrokes.length;
  const isFinished = currentIdx >= spec.strokes.length;

  useEffect(() => {
    setCompletedStrokes([]);
    setActiveStroke([]);
    setIsDrawing(false);
    setWrongOrderCount(0);
    setAnimStep(null);
    setFeedback({
      tone: "neutral",
      text:
        mode === "guided"
          ? `Trace stroke #1 of ${spec.strokes.length} starting from dot 1.`
          : `Independent test: draw all ${spec.strokes.length} stroke${spec.strokes.length > 1 ? "s" : ""} in order.`,
    });
  }, [spec.character, spec.strokes.length, mode]);

  useEffect(() => {
    if (animStep === null) return;
    if (animStep >= spec.strokes.length) {
      const t = window.setTimeout(() => setAnimStep(null), 900);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setAnimStep((s) => (s === null ? null : s + 1)), 650);
    return () => window.clearTimeout(t);
  }, [animStep, spec.strokes.length]);

  function toCanvasPoint(e: React.PointerEvent<SVGSVGElement>): Point2D {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    return {
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
    };
  }

  function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (isFinished) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDrawing(true);
    setActiveStroke([toCanvasPoint(e)]);
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!isDrawing) return;
    const pt = toCanvasPoint(e);
    setActiveStroke((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 1.2) return prev;
      return [...prev, pt];
    });
  }

  function handlePointerUp() {
    if (!isDrawing) return;
    setIsDrawing(false);
    const drawn = activeStroke;
    setActiveStroke([]);

    const verdict = validateJapaneseStroke(drawn, spec.strokes, currentIdx);
    if (verdict.status === "correct") {
      const nextCompleted = [...completedStrokes, drawn];
      setCompletedStrokes(nextCompleted);
      if (nextCompleted.length >= spec.strokes.length) {
        setFeedback({
          tone: "good",
          text: `Completed 「${spec.character}」 with accurate stroke order!`,
        });
        onComplete({
          strokeCount: spec.strokes.length,
          correctStrokes: spec.strokes.length,
          wrongOrderCount,
        });
      } else {
        setFeedback({
          tone: "good",
          text: `Stroke #${currentIdx + 1} ✓ — Now draw stroke #${currentIdx + 2}.`,
        });
      }
    } else {
      if (verdict.status === "wrong_order" || verdict.status === "wrong_direction") {
        setWrongOrderCount((c) => c + 1);
      }
      setFeedback({ tone: "warn", text: verdict.message });
    }
  }

  return (
    <div className="space-y-3">
      <div className="mx-auto w-full max-w-[280px]">
        <svg
          ref={svgRef}
          viewBox="0 0 100 100"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ touchAction: "none" }}
          role="application"
          aria-label={`Handwriting canvas for ${spec.character}`}
          className="aspect-square w-full cursor-crosshair select-none rounded-2xl border-2 border-bluejp-soft bg-ivory shadow-subtle"
        >
          {/* Genkouyoushi writing guide crosshair */}
          <line x1="50" y1="0" x2="50" y2="100" className="stroke-warmgray" strokeWidth="0.6" strokeDasharray="3 3" />
          <line x1="0" y1="50" x2="100" y2="50" className="stroke-warmgray" strokeWidth="0.6" strokeDasharray="3 3" />

          {/* Guided tracing ghost strokes (hidden in independent mode unless animating) */}
          {(mode === "guided" || animStep !== null) &&
            spec.strokes.map((st, idx) => {
              const isCurrent = idx === currentIdx && animStep === null;
              const isAnimated = animStep !== null && idx <= animStep;
              return (
                <g key={`guide-${idx}`}>
                  <path
                    d={pointsToSvgPath(st)}
                    fill="none"
                    className={
                      isAnimated
                        ? "stroke-dusty-strong"
                        : isCurrent
                        ? "stroke-bluejp-muted"
                        : "stroke-bluejp-soft"
                    }
                    strokeWidth={isCurrent || isAnimated ? 5.2 : 3.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeOpacity={isCurrent || isAnimated ? 0.55 : 0.35}
                  />
                  {/* Numbered start dot on current or animated stroke */}
                  {(isCurrent || isAnimated) && st[0] && (
                    <g>
                      <circle
                        cx={st[0].x}
                        cy={st[0].y}
                        r="4.2"
                        className="fill-dusty stroke-slatejp"
                        strokeWidth="0.7"
                      />
                      <text
                        x={st[0].x}
                        y={st[0].y + 1.5}
                        textAnchor="middle"
                        fontSize="4.6"
                        fontWeight="800"
                        className="fill-ink-heading"
                      >
                        {idx + 1}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

          {/* Locked-in valid strokes */}
          {completedStrokes.map((st, idx) => (
            <path
              key={`done-${idx}`}
              d={pointsToSvgPath(st)}
              fill="none"
              className="stroke-sage-deep"
              strokeWidth="4.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {/* Live stroke currently being drawn */}
          {activeStroke.length > 1 && (
            <path
              d={pointsToSvgPath(activeStroke)}
              fill="none"
              className="stroke-slatejp"
              strokeWidth="4.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>
      </div>

      {/* Feedback Banner */}
      <div
        className={`rounded-xl border px-3.5 py-2.5 text-center text-xs font-bold ${
          feedback.tone === "good"
            ? "border-sage-border bg-sage text-sage-deep"
            : feedback.tone === "warn"
            ? "border-tulip-border bg-tulip text-tulip-deep"
            : "border-bluejp-soft bg-cream text-ink-heading"
        }`}
      >
        {feedback.text}
      </div>

      {/* Canvas Controls */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setAnimStep(0)}
          className="rounded-xl border border-dusty-border bg-bluejp-pale px-3.5 py-1.5 text-xs font-bold text-ink-heading hover:bg-dusty"
        >
          ▶ Animate Stroke Order
        </button>
        <button
          type="button"
          onClick={() => {
            setCompletedStrokes([]);
            setActiveStroke([]);
            setWrongOrderCount(0);
            setFeedback({
              tone: "neutral",
              text: `Canvas cleared — draw stroke #1 of ${spec.strokes.length}.`,
            });
          }}
          className="rounded-xl border border-warmgray bg-cream px-3.5 py-1.5 text-xs font-bold text-ink-heading hover:bg-bluejp-pale"
        >
          ↺ Clear Canvas
        </button>
      </div>
    </div>
  );
}
