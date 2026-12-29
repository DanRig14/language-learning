import assert from "node:assert/strict";
import test from "node:test";
import {
  detectInstallPlatform,
  isDismissedRecently,
  isSafeStaticCacheCandidate,
  isStandaloneDisplayMode,
} from "./pwa.ts";

test("detectInstallPlatform distinguishes iOS Safari, iOS Chrome, iPadOS desktop UA, Android, and desktop Chromium", () => {
  assert.equal(
    detectInstallPlatform(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      5
    ),
    "ios-safari"
  );
  assert.equal(
    detectInstallPlatform(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1",
      5
    ),
    "ios-other"
  );
  assert.equal(
    detectInstallPlatform(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
      5
    ),
    "ios-safari"
  );
  assert.equal(
    detectInstallPlatform(
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
      5
    ),
    "android-chromium"
  );
  assert.equal(
    detectInstallPlatform(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
      0
    ),
    "desktop-chromium"
  );
  assert.equal(
    detectInstallPlatform(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:131.0) Gecko/20100101 Firefox/131.0",
      0
    ),
    "other"
  );
});

test("isStandaloneDisplayMode checks both media query and iOS navigator.standalone", () => {
  assert.equal(isStandaloneDisplayMode(false, false), false);
  assert.equal(isStandaloneDisplayMode(true, false), true);
  assert.equal(isStandaloneDisplayMode(false, true), true);
  assert.equal(isStandaloneDisplayMode(false, undefined), false);
});

test("isDismissedRecently honors cooldown window and handles missing/invalid timestamps", () => {
  const now = Date.parse("2026-12-29T12:00:00Z");
  assert.equal(isDismissedRecently(null, now, 14), false);
  assert.equal(isDismissedRecently("not-a-date", now, 14), false);
  assert.equal(isDismissedRecently("2026-12-25T12:00:00Z", now, 14), true);
  assert.equal(isDismissedRecently("2026-12-10T12:00:00Z", now, 14), false);
});

test("isSafeStaticCacheCandidate rejects API, cross-origin, auth-bearing, sw.js, and mutating requests", () => {
  const origin = "https://tulumi-learning.vercel.app";

  // Safe static shell assets
  assert.equal(
    isSafeStaticCacheCandidate({
      url: `${origin}/assets/index-abc123.js`,
      origin,
      method: "GET",
    }),
    true
  );
  assert.equal(
    isSafeStaticCacheCandidate({
      url: `${origin}/icons/apple-touch-icon.png`,
      origin,
      method: "GET",
    }),
    true
  );
  assert.equal(
    isSafeStaticCacheCandidate({
      url: `${origin}/offline.html`,
      origin,
      method: "GET",
    }),
    true
  );

  // Blocked requests
  assert.equal(
    isSafeStaticCacheCandidate({
      url: `${origin}/api/v1/auth/me`,
      origin,
      method: "GET",
    }),
    false
  );
  assert.equal(
    isSafeStaticCacheCandidate({
      url: "https://tulumi-api.onrender.com/api/v1/vocab",
      origin,
      method: "GET",
    }),
    false
  );
  assert.equal(
    isSafeStaticCacheCandidate({
      url: `${origin}/assets/index-abc123.js`,
      origin,
      method: "GET",
      hasAuthHeader: true,
    }),
    false
  );
  assert.equal(
    isSafeStaticCacheCandidate({
      url: `${origin}/assets/index-abc123.js`,
      origin,
      method: "POST",
    }),
    false
  );
  assert.equal(
    isSafeStaticCacheCandidate({
      url: `${origin}/sw.js`,
      origin,
      method: "GET",
    }),
    false
  );
});
