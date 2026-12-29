"""Pydantic schemas for Web Push notifications, subscriptions, preferences, and dispatch."""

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
