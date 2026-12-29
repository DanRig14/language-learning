"""Web Push notification subscriptions, user preferences, and delivery idempotency models."""

import uuid
from datetime import date, datetime, time

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Time,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class PushSubscription(Base):
    """Per-device Web Push subscription associated with an authenticated user."""

    __tablename__ = "push_subscriptions"
    __table_args__ = (
        UniqueConstraint("endpoint", name="uq_push_subscriptions_endpoint"),
        Index("ix_push_subscriptions_user_active", "user_id", "is_active"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    endpoint: Mapped[str] = mapped_column(Text, nullable=False)
    p256dh_key: Mapped[str] = mapped_column(String(256), nullable=False)
    auth_secret: Mapped[str] = mapped_column(String(128), nullable=False)
    device_label: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    user_agent: Mapped[str] = mapped_column(String(256), nullable=False, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    failure_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_success_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_failure_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_failure_reason: Mapped[str | None] = mapped_column(String(256), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class NotificationPreference(Base):
    """Per-user push notification preferences, quiet hours, timezone, and frequency cap."""

    __tablename__ = "notification_preferences"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    push_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    daily_reminder_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    daily_reminder_time: Mapped[time] = mapped_column(
        Time, nullable=False, default=time(19, 0)
    )
    streak_reminder_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    review_reminder_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    goal_reminder_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    weekly_summary_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    weekly_summary_day: Mapped[int] = mapped_column(
        Integer, nullable=False, default=6
    )  # 0=Monday .. 6=Sunday
    new_lesson_reminder_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False
    )
    quiet_hours_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    quiet_hours_start: Mapped[time] = mapped_column(
        Time, nullable=False, default=time(20, 0)
    )
    quiet_hours_end: Mapped[time] = mapped_column(
        Time, nullable=False, default=time(9, 0)
    )
    timezone: Mapped[str] = mapped_column(String(64), nullable=False, default="UTC")
    max_notifications_per_day: Mapped[int] = mapped_column(
        Integer, nullable=False, default=4
    )
    japanese_surprises_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    japanese_only_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    mixed_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    language_mode: Mapped[str] = mapped_column(
        String(24), nullable=False, default="auto"
    )  # auto | english | japanese_only | mixed
    english_weight: Mapped[int] = mapped_column(Integer, nullable=False, default=40)
    mixed_weight: Mapped[int] = mapped_column(Integer, nullable=False, default=35)
    japanese_only_weight: Mapped[int] = mapped_column(Integer, nullable=False, default=25)
    enabled_categories: Mapped[list[str] | None] = mapped_column(
        JSONB, nullable=True, default=None
    )
    hemisphere: Mapped[str] = mapped_column(
        String(16), nullable=False, default="north"
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class NotificationDeliveryLog(Base):
    """Persistent idempotency & daily frequency-limit log for sent notifications."""

    __tablename__ = "notification_delivery_logs"
    __table_args__ = (
        UniqueConstraint("dedupe_key", name="uq_notification_delivery_dedupe"),
        Index("ix_notification_delivery_user_date", "user_id", "local_date"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    notification_type: Mapped[str] = mapped_column(String(40), nullable=False)
    dedupe_key: Mapped[str] = mapped_column(String(128), nullable=False)
    local_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="sent")
    subscriptions_sent: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    subscriptions_failed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    message_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    category: Mapped[str | None] = mapped_column(String(40), nullable=True)
    language_mode: Mapped[str | None] = mapped_column(String(24), nullable=True)
    japanese_expression: Mapped[str | None] = mapped_column(String(160), nullable=True)
    title: Mapped[str | None] = mapped_column(String(160), nullable=True)
    body: Mapped[str | None] = mapped_column(String(320), nullable=True)
    slot_key: Mapped[str | None] = mapped_column(String(24), nullable=True)
    sent_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class SavedNotificationPhrase(Base):
    """Per-user saved kana-only Japanese phrases discovered via daily notifications."""

    __tablename__ = "saved_notification_phrases"
    __table_args__ = (
        UniqueConstraint("user_id", "phrase_id", name="uq_saved_notif_phrase_user_phrase"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    phrase_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
