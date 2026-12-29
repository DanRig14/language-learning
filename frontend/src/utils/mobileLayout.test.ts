import assert from "node:assert/strict";
import test from "node:test";
import {
  resolveSettingsTab,
  SETTINGS_TABS,
  shouldUseTwoColumnChoices,
} from "./mobileLayout.ts";

test("shouldUseTwoColumnChoices selects 2 columns for short kana, words, and glosses", () => {
  assert.equal(shouldUseTwoColumnChoices(["あ", "い", "う", "え"]), true);
  assert.equal(shouldUseTwoColumnChoices(["ねこ", "いぬ", "とり", "さかな"]), true);
  assert.equal(shouldUseTwoColumnChoices(["cat", "dog", "water", "flower"]), true);
  assert.equal(shouldUseTwoColumnChoices(["to eat", "to drink", "to read", "to go"]), true);
});

test("shouldUseTwoColumnChoices falls back to 1 column for full sentences or long options", () => {
  assert.equal(
    shouldUseTwoColumnChoices([
      "I went to the station yesterday.",
      "I ate sushi at a restaurant.",
      "She reads a book at home.",
      "We are studying Japanese.",
    ]),
    false
  );
  assert.equal(shouldUseTwoColumnChoices(["きょうはいいひになりますように"]), false);
  assert.equal(shouldUseTwoColumnChoices(["only one"]), false);
});

test("resolveSettingsTab preserves valid tabs and safely defaults unknown values", () => {
  assert.equal(SETTINGS_TABS.length, 4);
  assert.equal(resolveSettingsTab("progress"), "progress");
  assert.equal(resolveSettingsTab("learning"), "learning");
  assert.equal(resolveSettingsTab("notifications"), "notifications");
  assert.equal(resolveSettingsTab("app"), "app");
  assert.equal(resolveSettingsTab("invalid"), "progress");
  assert.equal(resolveSettingsTab(null), "progress");
});
