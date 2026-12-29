import { API_BASE } from "./base";

export interface PushConfigResponse {
  configured: boolean;
  public_key: string | null;
  scheduler_enabled: boolean;
}

export interface PushSubscriptionOut {
  id: string;
  endpoint_preview: string;
  device_label: string;
  is_active: boolean;
  failure_count: number;
  last_success_at: string | null;
  last_failure_at: string | null;
  created_at: string;
}

export type NotificationLanguageMode =
  | "auto"
  | "english"
  | "japanese_only"
  | "mixed";

export interface NotificationPreferences {
  push_enabled: boolean;
  daily_reminder_enabled: boolean;
  daily_reminder_time: string;
  streak_reminder_enabled: boolean;
  review_reminder_enabled: boolean;
  goal_reminder_enabled: boolean;
  weekly_summary_enabled: boolean;
  weekly_summary_day: number;
  new_lesson_reminder_enabled: boolean;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  timezone: string;
  max_notifications_per_day: number;
  japanese_surprises_enabled: boolean;
  japanese_only_enabled: boolean;
  mixed_enabled: boolean;
  language_mode: NotificationLanguageMode;
  english_weight: number;
  mixed_weight: number;
  japanese_only_weight: number;
  enabled_categories: string[];
  hemisphere: "north" | "south";
  active_subscription_count: number;
}

export type NotificationPreferencesUpdate = Partial<
  Omit<NotificationPreferences, "active_subscription_count">
>;

export interface TestNotificationResponse {
  status: "sent" | "partial" | "no_subscriptions" | "not_configured" | "failed";
  sent_count: number;
  failed_count: number;
  removed_count: number;
  message: string;
}

export interface NotificationCategoryMeta {
  key: string;
  label: string;
}

export interface NotificationLibraryMetaResponse {
  total_messages: number;
  kana_only_verified: boolean;
  categories: NotificationCategoryMeta[];
}

export interface NotificationPreviewOut {
  kind: "english" | "japanese_only" | "mixed" | "vocabulary" | "learning_reminder";
  id: string;
  category: string;
  title: string;
  body: string;
  language_mode: string;
  deep_link: string;
}

export interface NotificationPhraseDetailOut {
  id: string;
  category: string;
  title: string;
  body: string;
  language_mode: string;
  japanese: string;
  hiragana_reading: string;
  romaji: string;
  english: string;
  explanation: string;
  jlpt_level: string;
  deep_link: string;
  audio_text: string;
  saved: boolean;
}

export interface LearningCompletionStatusOut {
  local_date: string;
  timezone: string;
  meaningful_learning_completed: boolean;
  study_reminders_stopped_today: boolean;
  japanese_surprises_enabled: boolean;
  notifications_sent_today: number;
  max_notifications_per_day: number;
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("learning_app_token");
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("tulumi:unauthorized"));
    }
    let message = `Request failed (HTTP ${response.status})`;
    try {
      const data = (await response.json()) as { detail?: string };
      if (data.detail) message = data.detail;
    } catch {
      // Keep status fallback
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export function fetchPushConfig(): Promise<PushConfigResponse> {
  return apiRequest<PushConfigResponse>("/notifications/config");
}

export function fetchNotificationLibraryMeta(): Promise<NotificationLibraryMetaResponse> {
  return apiRequest<NotificationLibraryMetaResponse>("/notifications/library/meta");
}

export function fetchNotificationPreviews(): Promise<NotificationPreviewOut[]> {
  return apiRequest<NotificationPreviewOut[]>("/notifications/previews");
}

export function fetchNotificationPhraseDetail(
  phraseId: string
): Promise<NotificationPhraseDetailOut> {
  return apiRequest<NotificationPhraseDetailOut>(
    `/notifications/phrases/${encodeURIComponent(phraseId)}`
  );
}

export function saveNotificationPhrase(phraseId: string): Promise<{ saved: boolean }> {
  return apiRequest<{ saved: boolean }>(
    `/notifications/phrases/${encodeURIComponent(phraseId)}/save`,
    { method: "POST" }
  );
}

export function unsaveNotificationPhrase(phraseId: string): Promise<{ saved: boolean }> {
  return apiRequest<{ saved: boolean }>(
    `/notifications/phrases/${encodeURIComponent(phraseId)}/save`,
    { method: "DELETE" }
  );
}

export function fetchLearningCompletionStatus(): Promise<LearningCompletionStatusOut> {
  return apiRequest<LearningCompletionStatusOut>("/notifications/completion-status");
}

export function fetchNotificationPreferences(): Promise<NotificationPreferences> {
  return apiRequest<NotificationPreferences>("/notifications/preferences");
}

export function updateNotificationPreferences(
  payload: NotificationPreferencesUpdate
): Promise<NotificationPreferences> {
  return apiRequest<NotificationPreferences>("/notifications/preferences", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function fetchPushSubscriptions(): Promise<PushSubscriptionOut[]> {
  return apiRequest<PushSubscriptionOut[]>("/notifications/subscriptions");
}

export function registerPushSubscription(payload: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  device_label: string;
  user_agent: string;
}): Promise<PushSubscriptionOut> {
  return apiRequest<PushSubscriptionOut>("/notifications/subscriptions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function unsubscribeDeviceEndpoint(
  endpoint: string
): Promise<{ removed: boolean }> {
  return apiRequest<{ removed: boolean }>("/notifications/subscriptions/unsubscribe", {
    method: "POST",
    body: JSON.stringify({ endpoint }),
  });
}

export function deletePushSubscription(
  subscriptionId: string
): Promise<{ deleted: boolean }> {
  return apiRequest<{ deleted: boolean }>(
    `/notifications/subscriptions/${encodeURIComponent(subscriptionId)}`,
    { method: "DELETE" }
  );
}

export function sendTestNotification(): Promise<TestNotificationResponse> {
  return apiRequest<TestNotificationResponse>("/notifications/test", {
    method: "POST",
  });
}
