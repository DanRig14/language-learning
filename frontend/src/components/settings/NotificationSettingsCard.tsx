import { useEffect, useMemo, useState } from "react";
import {
  deletePushSubscription,
  fetchNotificationPreferences,
  fetchPushConfig,
  fetchPushSubscriptions,
  registerPushSubscription,
  sendTestNotification,
  unsubscribeDeviceEndpoint,
  updateNotificationPreferences,
  type NotificationPreferences,
  type PushConfigResponse,
  type PushSubscriptionOut,
} from "../../api/notifications";
import { usePwa } from "../../hooks/usePwa";
import {
  buildDeviceLabel,
  COMMON_TIMEZONES,
  getNotificationSupportState,
  urlBase64ToUint8Array,
} from "../../utils/push";
import { Badge, Button, Card, SectionHeader } from "../ui/Primitives";
import { CheckIcon } from "../ui/TulumiIcons";

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

function getPermissionStatus(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

export function NotificationSettingsCard() {
  const { isStandalone } = usePwa();
  const [config, setConfig] = useState<PushConfigResponse | null>(null);
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [subs, setSubs] = useState<PushSubscriptionOut[]>([]);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    () => getPermissionStatus()
  );
  const [thisDeviceSubscribed, setThisDeviceSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const supportState = useMemo(() => {
    if (typeof window === "undefined") return "unsupported";
    return getNotificationSupportState({
      userAgent: navigator.userAgent,
      maxTouchPoints: navigator.maxTouchPoints ?? 0,
      isStandalone,
      hasServiceWorker: "serviceWorker" in navigator,
      hasPushManager: "PushManager" in window,
      hasNotificationApi: "Notification" in window,
    });
  }, [isStandalone]);

  const timezoneOptions = useMemo(() => {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const set = new Set<string>([detected, ...COMMON_TIMEZONES]);
    if (prefs?.timezone) set.add(prefs.timezone);
    return Array.from(set);
  }, [prefs?.timezone]);

  async function refreshAll() {
    const [cfg, p, list] = await Promise.all([
      fetchPushConfig(),
      fetchNotificationPreferences(),
      fetchPushSubscriptions(),
    ]);
    setConfig(cfg);
    setPrefs(p);
    setSubs(list);
    setPermission(getPermissionStatus());

    if ("serviceWorker" in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const existingSub = await reg?.pushManager?.getSubscription();
        setThisDeviceSubscribed(Boolean(existingSub));
      } catch {
        setThisDeviceSubscribed(false);
      }
    }
  }

  useEffect(() => {
    refreshAll().catch((err: unknown) => {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not load notification settings."
      );
    });
  }, []);

  async function handleEnableNotifications() {
    setBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      if (supportState === "ios-needs-install") {
        setErrorMessage(
          "On iPhone, add Tulumi to your Home Screen in Safari first, then open it from the Home Screen to enable notifications."
        );
        return;
      }
      if (supportState !== "supported") {
        setErrorMessage("Web Push notifications are not supported in this browser.");
        return;
      }
      if (!config?.configured || !config.public_key) {
        setErrorMessage(
          "Push notifications are not configured on the server yet (missing VAPID keys)."
        );
        return;
      }

      // 1. Request permission ONLY after explicit user tap
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        setErrorMessage(
          result === "denied"
            ? "Notifications were blocked. You can allow them anytime in your browser or iPhone Settings."
            : "Notification permission was dismissed. No subscription was created."
        );
        return;
      }

      // 2. Subscribe via the existing PWA service worker PushManager
      const reg = await navigator.serviceWorker.ready;
      let subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(config.public_key),
        });
      }

      const jsonSub = subscription.toJSON();
      if (!jsonSub.endpoint || !jsonSub.keys?.p256dh || !jsonSub.keys?.auth) {
        throw new Error("The browser returned an incomplete push subscription.");
      }

      // 3. Persist subscription on FastAPI ONLY confirm success after backend accepts
      await registerPushSubscription({
        endpoint: jsonSub.endpoint,
        keys: {
          p256dh: jsonSub.keys.p256dh,
          auth: jsonSub.keys.auth,
        },
        device_label: buildDeviceLabel(
          navigator.userAgent,
          isStandalone,
          navigator.maxTouchPoints ?? 0
        ),
        user_agent: navigator.userAgent.slice(0, 250),
      });

      setThisDeviceSubscribed(true);
      await refreshAll();
      setStatusMessage("Notifications enabled on this device! Try Send Test Notification to confirm.");
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not enable notifications."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDisableThisDevice() {
    setBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const reg = "serviceWorker" in navigator
        ? await navigator.serviceWorker.getRegistration("/")
        : undefined;
      const existingSub = await reg?.pushManager?.getSubscription();
      if (existingSub) {
        await unsubscribeDeviceEndpoint(existingSub.endpoint);
        await existingSub.unsubscribe().catch(() => {});
      }
      setThisDeviceSubscribed(false);
      await refreshAll();
      setStatusMessage("Notifications removed for this device. Other devices and account preferences are unchanged.");
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not disable notifications on this device."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveSubscription(id: string) {
    setBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await deletePushSubscription(id);
      await refreshAll();
      setStatusMessage("Device removed from your account.");
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not remove device."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSendTest() {
    setTesting(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await sendTestNotification();
      if (res.status === "sent" || res.status === "partial") {
        setStatusMessage(res.message);
      } else {
        setErrorMessage(res.message);
      }
      await refreshAll();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not send test notification."
      );
    } finally {
      setTesting(false);
    }
  }

  async function handleSavePreferences() {
    if (!prefs) return;
    setSavingPrefs(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const updated = await updateNotificationPreferences({
        push_enabled: prefs.push_enabled,
        daily_reminder_enabled: prefs.daily_reminder_enabled,
        daily_reminder_time: prefs.daily_reminder_time,
        streak_reminder_enabled: prefs.streak_reminder_enabled,
        review_reminder_enabled: prefs.review_reminder_enabled,
        goal_reminder_enabled: prefs.goal_reminder_enabled,
        weekly_summary_enabled: prefs.weekly_summary_enabled,
        weekly_summary_day: prefs.weekly_summary_day,
        new_lesson_reminder_enabled: prefs.new_lesson_reminder_enabled,
        quiet_hours_enabled: prefs.quiet_hours_enabled,
        quiet_hours_start: prefs.quiet_hours_start,
        quiet_hours_end: prefs.quiet_hours_end,
        timezone: prefs.timezone,
        max_notifications_per_day: prefs.max_notifications_per_day,
      });
      setPrefs(updated);
      setStatusMessage("Notification preferences saved across all your devices.");
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not save notification preferences."
      );
    } finally {
      setSavingPrefs(false);
    }
  }

  const permissionBadge =
    supportState === "ios-needs-install"
      ? { tone: "tulip" as const, label: "Install Required on iOS" }
      : supportState === "unsupported"
      ? { tone: "pale" as const, label: "Unsupported Browser" }
      : permission === "granted" && thisDeviceSubscribed
      ? { tone: "sage" as const, label: "Active on This Device" }
      : permission === "granted"
      ? { tone: "champagne" as const, label: "Permission Granted" }
      : permission === "denied"
      ? { tone: "tulip" as const, label: "Blocked in Browser" }
      : { tone: "pale" as const, label: "Not Enabled" };

  return (
    <Card tone="ivory" className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeader
          title="Push Notifications"
          subtitle="Receive gentle Japanese study reminders on your iPhone and desktop — even when Tulumi is closed"
        />
        <Badge tone={permissionBadge.tone}>{permissionBadge.label}</Badge>
      </div>

      {/* Why enable + permission controls */}
      <div className="mt-2 rounded-2xl border border-bluejp-soft bg-bluejp-mist p-4">
        <p className="text-xs leading-relaxed text-ink-secondary">
          Turn on notifications for calm daily study nudges, streak protection reminders, due SRS review alerts, and weekly progress summaries. No spam, no guilt messages, and quiet hours are respected automatically.
        </p>

        {supportState === "ios-needs-install" && (
          <div className="mt-3 rounded-xl border border-pinkjp-border bg-pinkjp-soft/75 p-3 text-xs text-ink-heading">
            <strong className="block font-extrabold">iPhone Setup Required (iOS 16.4+)</strong>
            Apple requires Web Push apps to be installed on your Home Screen first:
            <ol className="mt-1.5 list-decimal space-y-1 pl-4">
              <li>Open Tulumi in <strong>Safari</strong>.</li>
              <li>Tap <strong>Share → Add to Home Screen</strong>.</li>
              <li>Launch Tulumi from its Home Screen icon, then return to <strong>Stats &amp; Settings → Push Notifications</strong>.</li>
            </ol>
          </div>
        )}

        {supportState === "unsupported" && (
          <p className="mt-3 rounded-xl border border-warmgray bg-cream p-3 text-xs text-ink-secondary">
            This browser does not support Web Push notifications. Try Chrome, Edge, Firefox on desktop, or Safari on iPhone (installed to your Home Screen).
          </p>
        )}

        {config && !config.configured && (
          <p className="mt-3 rounded-xl border border-yellowjp-border bg-yellowjp-soft p-3 text-xs font-medium text-ink-heading">
            Server push keys (VAPID) are not configured yet. Once configured on Render, you can subscribe this device and receive real push notifications.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {!thisDeviceSubscribed ? (
            <Button
              size="sm"
              variant="primary"
              disabled={busy || supportState !== "supported" || !config?.configured}
              onClick={() => void handleEnableNotifications()}
            >
              {busy ? "Enabling…" : "Enable Notifications"}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => void handleDisableThisDevice()}
            >
              {busy ? "Removing…" : "Disable on This Device"}
            </Button>
          )}

          <Button
            size="sm"
            variant="secondary"
            disabled={testing || subs.length === 0 || !config?.configured}
            onClick={() => void handleSendTest()}
          >
            {testing ? "Sending…" : "Send Test Notification"}
          </Button>
        </div>

        {statusMessage && (
          <p className="mt-3 flex items-center gap-1.5 text-xs font-bold text-greenjp-deep">
            <CheckIcon size={14} />
            {statusMessage}
          </p>
        )}
        {errorMessage && (
          <p className="mt-3 text-xs font-bold text-umber">{errorMessage}</p>
        )}
      </div>

      {/* Subscribed devices */}
      {subs.length > 0 && (
        <div className="mt-4 space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
            Subscribed Devices ({subs.filter((s) => s.is_active).length} active)
          </div>
          <div className="space-y-2">
            {subs.map((sub) => (
              <div
                key={sub.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warmgray bg-cream px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-bold text-ink-heading">{sub.device_label}</span>
                  <span className="ml-2 text-ink-muted">{sub.endpoint_preview}</span>
                  {!sub.is_active && (
                    <Badge tone="tulip" className="ml-2">Needs Re-enable</Badge>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRemoveSubscription(sub.id)}
                  className="rounded-lg border border-warmgray bg-ivory px-2.5 py-1 text-[11px] font-bold text-ink-heading hover:bg-pinkjp-soft"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Account-level Notification Preferences */}
      {prefs && (
        <div className="mt-5 space-y-4 border-t border-warmgray pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-ink-heading">
                Reminder Preferences
              </h3>
              <p className="text-xs text-ink-secondary">
                Saved to your account and synced across all devices. Logging out never erases these preferences.
              </p>
            </div>
            <label className="flex items-center gap-2 rounded-xl border border-greenjp-border bg-greenjp-soft px-3 py-1.5 text-xs font-bold text-ink-heading">
              <input
                type="checkbox"
                checked={prefs.push_enabled}
                onChange={(e) =>
                  setPrefs({ ...prefs, push_enabled: e.target.checked })
                }
                className="h-4 w-4 rounded border-greenjp-border text-botanical focus:ring-botanical"
              />
              Master Switch
            </label>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {[
              { key: "daily_reminder_enabled" as const, label: "Daily Japanese reminder" },
              { key: "streak_reminder_enabled" as const, label: "Streak protection reminder" },
              { key: "review_reminder_enabled" as const, label: "Vocabulary & kana review reminder" },
              { key: "goal_reminder_enabled" as const, label: "Daily learning goal reminder" },
              { key: "weekly_summary_enabled" as const, label: "Weekly progress summary" },
              { key: "new_lesson_reminder_enabled" as const, label: "Optional new lesson reminder" },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center gap-2.5 rounded-xl border border-warmgray bg-cream px-3.5 py-2.5 text-xs font-semibold text-ink-heading"
              >
                <input
                  type="checkbox"
                  checked={prefs[item.key]}
                  onChange={(e) =>
                    setPrefs({ ...prefs, [item.key]: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-bluejp-soft text-botanical focus:ring-botanical"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-ink-label">Reminder Time</span>
              <input
                type="time"
                value={prefs.daily_reminder_time}
                onChange={(e) =>
                  setPrefs({ ...prefs, daily_reminder_time: e.target.value })
                }
                className="w-full rounded-xl border border-bluejp-soft bg-cream px-3 py-2 text-xs font-semibold text-ink-heading"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-ink-label">Weekly Summary Day</span>
              <select
                value={prefs.weekly_summary_day}
                onChange={(e) =>
                  setPrefs({
                    ...prefs,
                    weekly_summary_day: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-bluejp-soft bg-cream px-3 py-2 text-xs font-semibold text-ink-heading"
              >
                {WEEKDAYS.map((day, idx) => (
                  <option key={day} value={idx}>
                    {day}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-ink-label">Timezone</span>
              <select
                value={prefs.timezone}
                onChange={(e) =>
                  setPrefs({ ...prefs, timezone: e.target.value })
                }
                className="w-full rounded-xl border border-bluejp-soft bg-cream px-3 py-2 text-xs font-semibold text-ink-heading"
              >
                {timezoneOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-ink-label">Max Reminders / Day</span>
              <select
                value={prefs.max_notifications_per_day}
                onChange={(e) =>
                  setPrefs({
                    ...prefs,
                    max_notifications_per_day: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-bluejp-soft bg-cream px-3 py-2 text-xs font-semibold text-ink-heading"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} per day
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-warmgray bg-cream p-3.5 text-xs">
            <label className="flex items-center gap-2 font-bold text-ink-heading">
              <input
                type="checkbox"
                checked={prefs.quiet_hours_enabled}
                onChange={(e) =>
                  setPrefs({ ...prefs, quiet_hours_enabled: e.target.checked })
                }
                className="h-4 w-4 rounded border-bluejp-soft text-botanical focus:ring-botanical"
              />
              Quiet Hours
            </label>
            <input
              type="time"
              aria-label="Quiet hours start"
              disabled={!prefs.quiet_hours_enabled}
              value={prefs.quiet_hours_start}
              onChange={(e) =>
                setPrefs({ ...prefs, quiet_hours_start: e.target.value })
              }
              className="rounded-xl border border-bluejp-soft bg-ivory px-2.5 py-1.5 text-xs font-semibold text-ink-heading disabled:opacity-50"
            />
            <span className="text-ink-muted">to</span>
            <input
              type="time"
              aria-label="Quiet hours end"
              disabled={!prefs.quiet_hours_enabled}
              value={prefs.quiet_hours_end}
              onChange={(e) =>
                setPrefs({ ...prefs, quiet_hours_end: e.target.value })
              }
              className="rounded-xl border border-bluejp-soft bg-ivory px-2.5 py-1.5 text-xs font-semibold text-ink-heading disabled:opacity-50"
            />
            <div className="ml-auto">
              <Button
                size="sm"
                variant="primary"
                disabled={savingPrefs}
                onClick={() => void handleSavePreferences()}
              >
                {savingPrefs ? "Saving…" : "Save Notification Preferences"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
