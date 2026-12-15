/**
 * Geometric Japanese stroke-order and stroke-direction validator.
 *
 * Operates in normalized 0..100 canvas coordinates. Validates:
 * 1. Start/end proximity to the expected stroke.
 * 2. Direction alignment (detects reversed strokes like right-to-left or bottom-to-top).
 * 3. Average resampled path distance.
 * 4. Out-of-order stroke detection (checks whether the user accidentally drew a later stroke).
 */

import type { Point2D } from "../data/strokeOrderData.ts";

export interface StrokeValidationResult {
  status: "correct" | "wrong_direction" | "wrong_order" | "mismatch";
  message: string;
  matchedOtherIndex?: number;
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pathLength(pts: Point2D[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += dist(pts[i - 1], pts[i]);
  }
  return len;
}

export function resamplePolyline(pts: Point2D[], count = 16): Point2D[] {
  if (pts.length === 0) return [];
  if (pts.length === 1) return Array.from({ length: count }, () => ({ ...pts[0] }));

  const total = pathLength(pts);
  if (total < 1e-3) return Array.from({ length: count }, () => ({ ...pts[0] }));

  const step = total / (count - 1);
  const out: Point2D[] = [{ ...pts[0] }];
  let accum = 0;
  let prev = pts[0];

  for (let i = 1; i < pts.length && out.length < count; i++) {
    let curr = pts[i];
    let seg = dist(prev, curr);
    while (accum + seg >= step && out.length < count) {
      const remain = step - accum;
      const t = seg > 0 ? remain / seg : 0;
      const nx = prev.x + t * (curr.x - prev.x);
      const ny = prev.y + t * (curr.y - prev.y);
      const inserted = { x: nx, y: ny };
      out.push(inserted);
      prev = inserted;
      seg = dist(prev, curr);
      accum = 0;
    }
    accum += seg;
    prev = curr;
  }

  while (out.length < count) {
    out.push({ ...pts[pts.length - 1] });
  }
  return out;
}

function averageDistance(a: Point2D[], b: Point2D[]): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return Infinity;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += dist(a[i], b[i]);
  return sum / n;
}

function directionCosine(a: Point2D[], b: Point2D[]): number {
  const ax = a[a.length - 1].x - a[0].x;
  const ay = a[a.length - 1].y - a[0].y;
  const bx = b[b.length - 1].x - b[0].x;
  const by = b[b.length - 1].y - b[0].y;
  const ma = Math.hypot(ax, ay);
  const mb = Math.hypot(bx, by);
  if (ma < 2 || mb < 2) return 1;
  return (ax * bx + ay * by) / (ma * mb);
}

/**
 * Validate a drawn stroke against the expected stroke at `expectedIndex` within `allStrokes`.
 */
export function validateJapaneseStroke(
  drawn: Point2D[],
  allStrokes: Point2D[][],
  expectedIndex: number
): StrokeValidationResult {
  if (drawn.length < 2 || pathLength(drawn) < 6) {
    return {
      status: "mismatch",
      message: "Stroke was too short—draw a clear, steady stroke.",
    };
  }

  const target = allStrokes[expectedIndex];
  if (!target) {
    return { status: "mismatch", message: "Character is already complete." };
  }

  const drawnR = resamplePolyline(drawn, 16);
  const targetR = resamplePolyline(target, 16);
  const targetRevR = [...targetR].reverse();

  const forwardDist = averageDistance(drawnR, targetR);
  const reverseDist = averageDistance(drawnR, targetRevR);
  const startDist = dist(drawnR[0], targetR[0]);
  const cos = directionCosine(drawnR, targetR);

  // Detect clearly reversed stroke direction (close to reversed path, opposite vector)
  if (reverseDist < 24 && reverseDist + 5 < forwardDist && cos < -0.25) {
    return {
      status: "wrong_direction",
      message: `Stroke #${expectedIndex + 1} was drawn in the wrong direction—start at the numbered dot and follow the arrow.`,
    };
  }

  // Acceptable match to expected stroke
  if (forwardDist <= 26 && startDist <= 34 && cos >= -0.15) {
    return {
      status: "correct",
      message: `Great! Stroke #${expectedIndex + 1} is accurate.`,
    };
  }

  // Check if the learner accidentally drew a later stroke out of order
  for (let j = expectedIndex + 1; j < allStrokes.length; j++) {
    const otherR = resamplePolyline(allStrokes[j], 16);
    const dOther = averageDistance(drawnR, otherR);
    if (dOther <= 22 && dOther + 4 < forwardDist) {
      return {
        status: "wrong_order",
        matchedOtherIndex: j,
        message: `Wrong stroke order! That looks like stroke #${j + 1}—draw stroke #${expectedIndex + 1} first.`,
      };
    }
  }

  return {
    status: "mismatch",
    message: `Not quite stroke #${expectedIndex + 1}—watch the animation or start near dot #${expectedIndex + 1}.`,
  };
}
