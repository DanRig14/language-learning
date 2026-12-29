/**
 * Pure, framework-free helpers for Web Push subscriptions and Notification Settings.
 */

import { detectInstallPlatform } from "./pwa.ts";

export type NotificationSupportState =
  | "supported"
  | "ios-needs-install"
  | "unsupported";

export const COMMON_TIMEZONES: string[] = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Vancouver",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Madrid",
  "Asia/Tokyo",
  "Asia/Seoul",
  "Asia/Singapore",
  "Asia/Hong_Kong",
  "Asia/Shanghai",
  "Australia/Sydney",
  "Pacific/Auckland",
];

/**
 * Convert a base64url VAPID public key into a Uint8Array for PushManager.subscribe().
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const cleaned = base64String.trim();
  const padding = "=".repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = (cleaned + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

/**
 * Determine whether Web Push is supported in the current browser context.
 * On iOS/iPadOS, Web Push requires launching Tulumi from the Home Screen (iOS 16.4+).
 */
export function getNotificationSupportState(params: {
  userAgent: string;
  maxTouchPoints?: number;
  isStandalone: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotificationApi: boolean;
}): NotificationSupportState {
  const platform = detectInstallPlatform(params.userAgent, params.maxTouchPoints ?? 0);
  const isIOS = platform === "ios-safari" || platform === "ios-other";

  if (isIOS && !params.isStandalone) {
    return "ios-needs-install";
  }
  if (params.hasServiceWorker && params.hasPushManager && params.hasNotificationApi) {
    return "supported";
  }
  return "unsupported";
}

/**
 * Build a privacy-safe coarse label for the subscriber's device list.
 */
export function buildDeviceLabel(
  userAgent: string,
  isStandalone: boolean,
  maxTouchPoints = 0
): string {
  const platform = detectInstallPlatform(userAgent, maxTouchPoints);
  const mode = isStandalone ? " (Home Screen App)" : "";
  if (platform === "ios-safari") return `iPhone/iPad Safari${mode}`;
  if (platform === "ios-other") return `iPhone/iPad Browser${mode}`;
  if (platform === "android-chromium") return `Android Chrome${mode}`;
  if (platform === "desktop-chromium") return `Desktop Browser${mode}`;
  if (/Firefox/i.test(userAgent)) return `Firefox${mode}`;
  if (/Safari/i.test(userAgent)) return `Safari${mode}`;
  return `Web Device${mode}`;
}

/**
 * Validate a notification click target URL as a safe same-origin relative path.
 */
export function normalizePushTargetUrl(
  rawUrl: string | null | undefined,
  origin: string
): string {
  if (!rawUrl || !rawUrl.trim()) return "/";
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, origin);
    if (parsed.origin === origin) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // Fallback
  }
  return "/";
}

export function isValidTimeString(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) return false;
  const [hh, mm] = value.split(":").map(Number);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}
