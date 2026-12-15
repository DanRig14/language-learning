import assert from "node:assert/strict";
import test from "node:test";
import { KANJI_STROKES } from "../data/strokeOrderData.ts";
import { validateJapaneseStroke } from "./strokeValidator.ts";

const KANJI_TEN = KANJI_STROKES.find((k) => k.character === "十")!;

test("accepts accurate horizontal stroke #1 for 十 (left-to-right)", () => {
  const drawn = [
    { x: 18, y: 47 },
    { x: 50, y: 46 },
    { x: 82, y: 45 },
  ];
  const res = validateJapaneseStroke(drawn, KANJI_TEN.strokes, 0);
  assert.equal(res.status, "correct");
});

test("detects reversed direction on stroke #1 for 十 (right-to-left)", () => {
  const drawn = [
    { x: 82, y: 46 },
    { x: 50, y: 46 },
    { x: 18, y: 46 },
  ];
  const res = validateJapaneseStroke(drawn, KANJI_TEN.strokes, 0);
  assert.equal(res.status, "wrong_direction");
});

test("detects out-of-order stroke (drawing vertical stroke #2 before horizontal stroke #1)", () => {
  const drawnVerticalFirst = [
    { x: 50, y: 15 },
    { x: 50, y: 50 },
    { x: 50, y: 85 },
  ];
  const res = validateJapaneseStroke(drawnVerticalFirst, KANJI_TEN.strokes, 0);
  assert.equal(res.status, "wrong_order");
  assert.equal(res.matchedOtherIndex, 1);
});

test("rejects tiny tap strokes", () => {
  const tap = [
    { x: 50, y: 50 },
    { x: 51, y: 51 },
  ];
  const res = validateJapaneseStroke(tap, KANJI_TEN.strokes, 0);
  assert.equal(res.status, "mismatch");
});
