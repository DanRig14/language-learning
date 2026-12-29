import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDeviceLabel,
  getNotificationSupportState,
  isValidTimeString,
  normalizePushTargetUrl,
  urlBase64ToUint8Array,
} from "./push.ts";

test("getNotificationSupportState requires Home Screen install on iOS", () => {
  const iosSafariUA =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

  assert.equal(
    getNotificationSupportState({
      userAgent: iosSafariUA,
      maxTouchPoints: 5,
      isStandalone: false,
      hasServiceWorker: true,
      hasPushManager: false,
      hasNotificationApi: false,
    }),
    "ios-needs-install"
  );

  assert.equal(
    getNotificationSupportState({
      userAgent: iosSafariUA,
      maxTouchPoints: 5,
      isStandalone: true,
      hasServiceWorker: true,
      hasPushManager: true,
      hasNotificationApi: true,
    }),
    "supported"
  );

  assert.equal(
    getNotificationSupportState({
      userAgent: "Mozilla/5.0 Chrome/130.0.0.0",
      isStandalone: false,
      hasServiceWorker: false,
      hasPushManager: false,
      hasNotificationApi: false,
    }),
    "unsupported"
  );
});

test("urlBase64ToUint8Array converts VAPID base64url strings cleanly", () => {
  const arr = urlBase64ToUint8Array("AQIDBA");
  assert.deepEqual(Array.from(arr), [1, 2, 3, 4]);
});

test("buildDeviceLabel produces friendly coarse device names", () => {
  assert.equal(
    buildDeviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1", true, 5),
    "iPhone/iPad Safari (Home Screen App)"
  );
  assert.equal(
    buildDeviceLabel("Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/130.0.0.0 Safari/537.36", false, 0),
    "Desktop Browser"
  );
});

test("normalizePushTargetUrl blocks external open-redirects and keeps same-origin routes", () => {
  const origin = "https://tulumi-learning.vercel.app";
  assert.equal(normalizePushTargetUrl("/review", origin), "/review");
  assert.equal(
    normalizePushTargetUrl("https://tulumi-learning.vercel.app/path/lesson/1-1", origin),
    "/path/lesson/1-1"
  );
  assert.equal(normalizePushTargetUrl("https://evil.example.com/phish", origin), "/");
  assert.equal(normalizePushTargetUrl("//evil.example.com/phish", origin), "/");
  assert.equal(normalizePushTargetUrl("", origin), "/");
});

test("isValidTimeString accepts 24-hour HH:MM and rejects invalid inputs", () => {
  assert.equal(isValidTimeString("08:30"), true);
  assert.equal(isValidTimeString("23:59"), true);
  assert.equal(isValidTimeString("24:00"), false);
  assert.equal(isValidTimeString("9:00"), false);
});
