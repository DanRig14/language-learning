import assert from "node:assert/strict";
import test from "node:test";
import {
  TRAIL_VIEWBOX_WIDTH,
  buildDefaultWorldSummaries,
  buildSmoothTrailPathD,
  computeTrailCoordinates,
  getIslandGlyph,
} from "./pathLayoutHelpers.ts";

test("computeTrailCoordinates keeps every circular node safely inside 360px logical bounds", () => {
  const coords = computeTrailCoordinates(15, true);
  assert.equal(coords.length, 15);
  for (const pt of coords) {
    assert.ok(pt.x >= 90 && pt.x <= TRAIL_VIEWBOX_WIDTH - 90, `x=${pt.x} out of safe margin`);
    assert.ok(pt.xPct >= 25 && pt.xPct <= 75);
    assert.ok(["left", "right", "bottom"].includes(pt.labelSide));
  }
  // Last node (Boss Checkpoint) is always centered with bottom label
  assert.equal(coords[14].x, 180);
  assert.equal(coords[14].labelSide, "bottom");
  // Alternating sides exist along the winding path
  const sides = new Set(coords.map((c) => c.labelSide));
  assert.ok(sides.has("left") && sides.has("right") && sides.has("bottom"));
});

test("buildSmoothTrailPathD outputs valid continuous cubic Bezier SVG path", () => {
  const coords = computeTrailCoordinates(6, true);
  const d = buildSmoothTrailPathD(coords);
  assert.ok(d.startsWith(`M ${coords[0].x} ${coords[0].y}`));
  const curves = d.match(/ C /g) ?? [];
  assert.equal(curves.length, 5);
});

test("buildDefaultWorldSummaries partitions all 12 islands across 4 distinct worlds", () => {
  const mockChapters = Array.from({ length: 12 }, (_, idx) => ({
    chapter_number: idx + 1,
    completed_lessons: idx === 0 ? 5 : 0,
    total_lessons: 10,
    status: (idx === 0 ? "current" : "locked") as "locked" | "current" | "completed",
  }));
  const worlds = buildDefaultWorldSummaries(mockChapters);
  assert.equal(worlds.length, 4);
  const allChapters = worlds.flatMap((w) => w.chapter_numbers);
  assert.deepEqual(allChapters, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(worlds[0].completed_lessons, 5);
  assert.equal(worlds[0].progress_pct, 17);
  assert.equal(worlds[1].entry_chapter_number, 4);
  assert.equal(worlds[2].entry_chapter_number, 7);
  assert.equal(worlds[3].entry_chapter_number, 9);
});

test("getIslandGlyph returns distinct Japanese character emblems for all 12 islands", () => {
  const glyphs = Array.from({ length: 12 }, (_, i) => getIslandGlyph(i + 1));
  assert.equal(new Set(glyphs).size, 12);
});
