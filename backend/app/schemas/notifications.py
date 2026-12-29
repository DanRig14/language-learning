"""Pydantic schemas for Web Push notifications, smart daily companionship, phrases, and previews."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class PushConfigResponse(BaseModel):
    configured: bool
    public_key: str | None = None
    scheduler_enabled: bool = True


class PushSubscriptionKeys(BaseModel):
    p256dh: str = Field(min_length=16, max_length=256)
    auth: str = Field(min_length=8, max_length=128)


class PushSubscriptionCreateRequest(BaseModel):
    endpoint: str = Field(min_length=16, max_length=2048)
    keys: PushSubscriptionKeys
    device_label: str = Field(default="", max_length=120)
    user_agent: str = Field(default="", max_length=256)


class PushUnsubscribeRequest(BaseModel):
    endpoint: str = Field(min_length=16, max_length=2048)


class PushSubscriptionOut(BaseModel):
    id: UUID
    endpoint_preview: str
    device_label: str
    is_active: bool
    failure_count: int
    last_success_at: datetime | None = None
    last_failure_at: datetime | None = None
    created_at: datetime


class NotificationPreferencesOut(BaseModel):
    push_enabled: bool
    daily_reminder_enabled: bool
    daily_reminder_time: str
    streak_reminder_enabled: bool
    review_reminder_enabled: bool
    goal_reminder_enabled: bool
    weekly_summary_enabled: bool
    weekly_summary_day: int
    new_lesson_reminder_enabled: bool
    quiet_hours_enabled: bool
    quiet_hours_start: str
    quiet_hours_end: str
    timezone: str
    max_notifications_per_day: int
    japanese_surprises_enabled: bool = True
    japanese_only_enabled: bool = True
    mixed_enabled: bool = True
    language_mode: Literal["auto", "english", "japanese_only", "mixed"] = "auto"
    english_weight: int = 40
    mixed_weight: int = 35
    japanese_only_weight: int = 25
    enabled_categories: list[str] = Field(default_factory=list)
    hemisphere: Literal["north", "south"] = "north"
    active_subscription_count: int = 0


class NotificationPreferencesUpdate(BaseModel):
    push_enabled: bool | None = None
    daily_reminder_enabled: bool | None = None
    daily_reminder_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    streak_reminder_enabled: bool | None = None
    review_reminder_enabled: bool | None = None
    goal_reminder_enabled: bool | None = None
    weekly_summary_enabled: bool | None = None
    weekly_summary_day: int | None = Field(default=None, ge=0, le=6)
    new_lesson_reminder_enabled: bool | None = None
    quiet_hours_enabled: bool | None = None
    quiet_hours_start: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    quiet_hours_end: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    timezone: str | None = Field(default=None, min_length=1, max_length=64)
    max_notifications_per_day: int | None = Field(default=None, ge=1, le=5)
    japanese_surprises_enabled: bool | None = None
    japanese_only_enabled: bool | None = None
    mixed_enabled: bool | None = None
    language_mode: Literal["auto", "english", "japanese_only", "mixed"] | None = None
    english_weight: int | None = Field(default=None, ge=0, le=100)
    mixed_weight: int | None = Field(default=None, ge=0, le=100)
    japanese_only_weight: int | None = Field(default=None, ge=0, le=100)
    enabled_categories: list[str] | None = None
    hemisphere: Literal["north", "south"] | None = None


class TestNotificationResponse(BaseModel):
    status: Literal["sent", "partial", "no_subscriptions", "not_configured", "failed"]
    sent_count: int
    failed_count: int
    removed_count: int
    message: str


class DispatchCycleResponse(BaseModel):
    users_evaluated: int
    notifications_sent: int
    notifications_skipped: int
    subscriptions_removed: int
    vapid_configured: bool


class NotificationCategoryMeta(BaseModel):
    key: str
    label: str


class NotificationLibraryMetaResponse(BaseModel):
    total_messages: int
    kana_only_verified: bool
    categories: list[NotificationCategoryMeta]


class NotificationPreviewOut(BaseModel):
    kind: Literal["english", "japanese_only", "mixed", "vocabulary", "learning_reminder"]
    id: str
    category: str
    title: str
    body: str
    language_mode: str
    deep_link: str


class NotificationPhraseDetailOut(BaseModel):
    id: str
    category: str
    title: str
    body: str
    language_mode: str
    japanese: str
    hiragana_reading: str
    romaji: str
    english: str
    explanation: str
    jlpt_level: str
    deep_link: str
    audio_text: str
    saved: bool = False


class LearningCompletionStatusOut(BaseModel):
    local_date: str
    timezone: str
    meaningful_learning_completed: bool
    study_reminders_stopped_today: bool
    japanese_surprises_enabled: bool
    notifications_sent_today: int
    max_notifications_per_day: int
