/**
 * Pure, framework-free PWA helpers (platform detection, standalone checks,
 * dismissal cooldown, and safe cache-policy validation).
 */

export type InstallPlatform =
  | "ios-safari"
  | "ios-other"
  | "android-chromium"
  | "desktop-chromium"
  | "other";

export const PWA_DISMISS_KEY = "tulumi_pwa_prompt_dismissed_at";
export const PWA_DISMISS_COOLDOWN_DAYS = 14;

/**
 * Identify the browser/device platform to show accurate install instructions.
 * Handles iPadOS 13+ reporting Macintosh with touch points.
 */
export function detectInstallPlatform(
  userAgent: string,
  maxTouchPoints = 0
): InstallPlatform {
  const ua = userAgent || "";
  const isIOSDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && maxTouchPoints > 1);

  if (isIOSDevice) {
    // CriOS = Chrome, FxiOS = Firefox, EdgiOS = Edge, OPiOS = Opera, GSA = Google app
    const isOtherIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !isOtherIosBrowser;
    return isSafari ? "ios-safari" : "ios-other";
  }

  const isAndroid = /Android/i.test(ua);
  const isChromium = /Chrome|Chromium|Edg\//i.test(ua) && !/OPR\//i.test(ua);

  if (isAndroid && isChromium) return "android-chromium";
  if (isChromium) return "desktop-chromium";
  return "other";
}

/**
 * True when running inside an installed standalone/minimal-ui PWA window.
 */
export function isStandaloneDisplayMode(
  matchesStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(matchesStandalone || navigatorStandalone);
}

/**
 * Respect dismissal cooldown so users are never nagged repeatedly.
 */
export function isDismissedRecently(
  dismissedAtIso: string | null | undefined,
  nowMs: number,
  cooldownDays: number = PWA_DISMISS_COOLDOWN_DAYS
): boolean {
  if (!dismissedAtIso) return false;
  const parsed = Date.parse(dismissedAtIso);
  if (!Number.isFinite(parsed)) return false;
  const cooldownMs = cooldownDays * 24 * 60 * 60 * 1000;
  return nowMs - parsed < cooldownMs;
}

/**
 * Pure mirror of the Service Worker's strict static-asset caching policy.
 * Never allows non-GET, Authorization-bearing, cross-origin, or /api/ URLs.
 */
export function isSafeStaticCacheCandidate(params: {
  url: string;
  origin: string;
  method: string;
  hasAuthHeader?: boolean;
}): boolean {
  if (params.method.toUpperCase() !== "GET") return false;
  if (params.hasAuthHeader) return false;

  let parsed: URL;
  try {
    parsed = new URL(params.url);
  } catch {
    return false;
  }

  if (parsed.origin !== params.origin) return false;
  if (parsed.pathname === "/api" || parsed.pathname.startsWith("/api/")) {
    return false;
  }
  if (parsed.pathname === "/sw.js") return false;

  return (
    parsed.pathname.startsWith("/assets/") ||
    parsed.pathname.startsWith("/icons/") ||
    parsed.pathname === "/favicon.svg" ||
    parsed.pathname === "/manifest.webmanifest" ||
    parsed.pathname === "/offline.html"
  );
}
