/**
 * Pure, framework-free mobile layout helpers for Tulumi.
 */

export interface AnswerOptionLike {
  label: string;
  value?: string;
}

/**
 * Determine whether multiple-choice answer options fit comfortably in a 2-column
 * grid on an iPhone screen (375–402px) without shrinking Japanese text or wrapping awkwardly.
 *
 * Returns `true` only when every option is short enough for >= 52px crisp 2-col tiles.
 */
export function shouldUseTwoColumnChoices(options: ReadonlyArray<string | AnswerOptionLike>): boolean {
  if (options.length < 2 || options.length > 6) return false;
  return options.every((opt) => {
    const text = (typeof opt === "string" ? opt : opt.label).trim();
    if (!text) return false;
    const hasSpaces = /\s/.test(text);
    // Single short Japanese word/kana or short English gloss (<= 10 chars or <= 2 short words)
    if (!hasSpaces) {
      return text.length <= 10;
    }
    const words = text.split(/\s+/);
    return text.length <= 14 && words.length <= 2;
  });
}

export type SettingsTabId = "progress" | "learning" | "notifications" | "app";

export const SETTINGS_TABS: ReadonlyArray<{ id: SettingsTabId; label: string }> = [
  { id: "progress", label: "Progress" },
  { id: "learning", label: "Preferences" },
  { id: "notifications", label: "Alerts" },
  { id: "app", label: "App" },
];

export function resolveSettingsTab(raw: string | null | undefined): SettingsTabId {
  if (raw === "progress" || raw === "learning" || raw === "notifications" || raw === "app") {
    return raw;
  }
  return "progress";
}
