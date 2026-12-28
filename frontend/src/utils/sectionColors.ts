/**
 * Shared Tulumi section accent color registry.
 * Keeps every learning section visually recognizable in both light and dark modes
 * without turning the whole interface into one monochromatic color.
 */
export type SectionAccentKey =
  | "green"
  | "blue"
  | "deepblue"
  | "pink"
  | "yellow"
  | "coral"
  | "purple"
  | "teal";

export interface SectionAccentClasses {
  key: SectionAccentKey;
  icon: string;
  softBg: string;
  border: string;
  text: string;
  bar: string;
  dot: string;
  activeNav: string;
  activeRail: string;
}

export const SECTION_ACCENTS: Record<SectionAccentKey, SectionAccentClasses> = {
  green: {
    key: "green",
    icon: "text-greenjp",
    softBg: "bg-greenjp-soft",
    border: "border-greenjp-border",
    text: "text-greenjp-deep",
    bar: "bg-greenjp-bright",
    dot: "bg-greenjp",
    activeNav: "border-greenjp-border bg-greenjp-soft text-ink-heading",
    activeRail: "bg-greenjp-bright",
  },
  blue: {
    key: "blue",
    icon: "text-bluejp",
    softBg: "bg-bluejp-pale",
    border: "border-bluejp-border",
    text: "text-bluejp-deep",
    bar: "bg-bluejp",
    dot: "bg-bluejp",
    activeNav: "border-bluejp-border bg-bluejp-pale text-ink-heading",
    activeRail: "bg-bluejp",
  },
  deepblue: {
    key: "deepblue",
    icon: "text-deepblue",
    softBg: "bg-deepblue-soft",
    border: "border-deepblue-border",
    text: "text-deepblue-text",
    bar: "bg-deepblue",
    dot: "bg-deepblue",
    activeNav: "border-deepblue-border bg-deepblue-soft text-ink-heading",
    activeRail: "bg-deepblue",
  },
  pink: {
    key: "pink",
    icon: "text-pinkjp-text",
    softBg: "bg-pinkjp-soft",
    border: "border-pinkjp-border",
    text: "text-pinkjp-text",
    bar: "bg-pinkjp",
    dot: "bg-pinkjp",
    activeNav: "border-pinkjp-border bg-pinkjp-soft text-ink-heading",
    activeRail: "bg-pinkjp",
  },
  yellow: {
    key: "yellow",
    icon: "text-yellowjp-text",
    softBg: "bg-yellowjp-soft",
    border: "border-yellowjp-border",
    text: "text-yellowjp-text",
    bar: "bg-yellowjp",
    dot: "bg-yellowjp",
    activeNav: "border-yellowjp-border bg-yellowjp-soft text-ink-heading",
    activeRail: "bg-yellowjp",
  },
  coral: {
    key: "coral",
    icon: "text-coraljp-text",
    softBg: "bg-coraljp-soft",
    border: "border-coraljp-border",
    text: "text-coraljp-text",
    bar: "bg-coraljp",
    dot: "bg-coraljp",
    activeNav: "border-coraljp-border bg-coraljp-soft text-ink-heading",
    activeRail: "bg-coraljp",
  },
  purple: {
    key: "purple",
    icon: "text-purplejp-text",
    softBg: "bg-purplejp-soft",
    border: "border-purplejp-border",
    text: "text-purplejp-text",
    bar: "bg-purplejp",
    dot: "bg-purplejp",
    activeNav: "border-purplejp-border bg-purplejp-soft text-ink-heading",
    activeRail: "bg-purplejp",
  },
  teal: {
    key: "teal",
    icon: "text-tealjp-text",
    softBg: "bg-tealjp-soft",
    border: "border-tealjp-border",
    text: "text-tealjp-text",
    bar: "bg-tealjp",
    dot: "bg-tealjp",
    activeNav: "border-tealjp-border bg-tealjp-soft text-ink-heading",
    activeRail: "bg-tealjp",
  },
};

export const ROUTE_ACCENTS: Record<string, SectionAccentKey> = {
  "/": "green",
  "/path": "green",
  "/kana/hiragana": "pink",
  "/kana/katakana": "coral",
  "/vocab": "blue",
  "/kanji": "deepblue",
  "/grammar": "purple",
  "/sentences": "blue",
  "/review": "blue",
  "/arcade": "yellow",
  "/listening": "teal",
  "/speaking": "coral",
  "/writing": "coral",
  "/immersion": "teal",
  "/reading": "pink",
  "/dictionary": "purple",
  "/jlpt": "green",
  "/resources": "blue",
  "/achievements": "blue",
};

export function getRouteAccent(path: string): SectionAccentClasses {
  const key = ROUTE_ACCENTS[path] ?? "green";
  return SECTION_ACCENTS[key];
}
