import test from "node:test";
import assert from "node:assert/strict";
import {
  isEditableTarget,
  resolveLearningShortcut,
} from "./learningShortcutCore.ts";

const base = {
  isEditable: false,
  isModalOpen: false,
  optionCount: 4,
  hasSelectedAnswer: false,
  feedbackVisible: false,
  canContinueWhenNoFeedback: false,
  isBusy: false,
  hasAudio: true,
  hasHint: true,
  hasPrevNext: false,
};

test("Space NEVER selects an answer or skips an unanswered question", () => {
  assert.deepEqual(
    resolveLearningShortcut({ ...base, key: " ", hasSelectedAnswer: false, feedbackVisible: false }),
    { type: "none" }
  );
  assert.deepEqual(
    resolveLearningShortcut({ ...base, key: " ", hasSelectedAnswer: true, feedbackVisible: false }),
    { type: "none" }
  );
});

test("Space advances ONLY after feedback is visible (or on non-question teach slides)", () => {
  assert.deepEqual(
    resolveLearningShortcut({ ...base, key: " ", feedbackVisible: true }),
    { type: "continue" }
  );
  assert.deepEqual(
    resolveLearningShortcut({ ...base, key: " ", canContinueWhenNoFeedback: true }),
    { type: "continue" }
  );
});

test("1-4 select multiple-choice options only before feedback and within bounds", () => {
  assert.deepEqual(resolveLearningShortcut({ ...base, key: "1" }), {
    type: "select_option",
    index: 0,
  });
  assert.deepEqual(resolveLearningShortcut({ ...base, key: "4" }), {
    type: "select_option",
    index: 3,
  });
  assert.deepEqual(resolveLearningShortcut({ ...base, key: "4", optionCount: 3 }), {
    type: "none",
  });
  assert.deepEqual(resolveLearningShortcut({ ...base, key: "2", feedbackVisible: true }), {
    type: "none",
  });
});

test("Enter submits draft once, continues after feedback, and respects busy state", () => {
  assert.deepEqual(
    resolveLearningShortcut({ ...base, key: "Enter", hasSelectedAnswer: true }),
    { type: "submit" }
  );
  assert.deepEqual(
    resolveLearningShortcut({ ...base, key: "Enter", feedbackVisible: true }),
    { type: "continue" }
  );
  assert.deepEqual(
    resolveLearningShortcut({ ...base, key: "Enter", hasSelectedAnswer: true, isBusy: true }),
    { type: "none" }
  );
  assert.deepEqual(
    resolveLearningShortcut({ ...base, key: "Enter", repeat: true, hasSelectedAnswer: true }),
    { type: "none" }
  );
});

test("Typing in editable inputs disables shortcuts except Escape", () => {
  assert.equal(isEditableTarget({ tagName: "INPUT" }), true);
  assert.equal(isEditableTarget({ tagName: "TEXTAREA" }), true);
  assert.equal(isEditableTarget({ tagName: "DIV", isContentEditable: true }), true);
  assert.equal(isEditableTarget({ tagName: "BUTTON" }), false);

  assert.deepEqual(resolveLearningShortcut({ ...base, key: "1", isEditable: true }), {
    type: "none",
  });
  assert.deepEqual(resolveLearningShortcut({ ...base, key: "r", isEditable: true }), {
    type: "none",
  });
  assert.deepEqual(resolveLearningShortcut({ ...base, key: "Escape", isEditable: true }), {
    type: "escape",
  });
});

test("Modifier chords never conflict with browser/OS shortcuts", () => {
  assert.deepEqual(resolveLearningShortcut({ ...base, key: "r", metaKey: true }), {
    type: "none",
  });
  assert.deepEqual(resolveLearningShortcut({ ...base, key: "1", ctrlKey: true }), {
    type: "none",
  });
  assert.deepEqual(resolveLearningShortcut({ ...base, key: "h", altKey: true }), {
    type: "none",
  });
});

test("R replays audio, H toggles hint, and Arrow keys navigate flashcards", () => {
  assert.deepEqual(resolveLearningShortcut({ ...base, key: "r" }), {
    type: "replay_audio",
  });
  assert.deepEqual(resolveLearningShortcut({ ...base, key: "H" }), {
    type: "toggle_hint",
  });
  assert.deepEqual(resolveLearningShortcut({ ...base, key: "ArrowLeft", hasPrevNext: true }), {
    type: "prev",
  });
  assert.deepEqual(resolveLearningShortcut({ ...base, key: "ArrowRight", hasPrevNext: true }), {
    type: "next",
  });
});
