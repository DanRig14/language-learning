"""Secure Web Push delivery, VAPID config checks, SSRF endpoint validation, and rate limiting."""

from __future__ import annotations

import ipaddress
import json
import logging
import time as monotonic_time
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timezone
from threading import Lock
from typing import Callable
from urllib.parse import urlparse

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.notifications import PushSubscription

logger = logging.getLogger(__name__)

# Strict allowlist of genuine Web Push service host suffixes (prevents SSRF).
TRUSTED_PUSH_HOST_SUFFIXES: tuple[str, ...] = (
    ".push.apple.com",
    "fcm.googleapis.com",
    ".push.services.mozilla.com",
    "push.services.mozilla.com",
    ".notify.windows.com",
    "android.googleapis.com",
)

MAX_CONSECUTIVE_FAILURES = 5
PERMANENT_FAILURE_STATUS_CODES = {404, 410}
TRANSIENT_FAILURE_STATUS_CODES = {408, 429, 500, 502, 503, 504}


@dataclass(frozen=True)
class PushSendResult:
    ok: bool
    status_code: int | None = None
    permanent: bool = False
    reason: str | None = None


PushSenderFn = Callable[[PushSubscription, dict], PushSendResult]


def is_vapid_configured() -> bool:
    """Return True only when both VAPID keys and contact email are non-empty."""
    return bool(
        settings.vapid_public_key.strip()
        and settings.vapid_private_key.strip()
        and settings.vapid_contact_email.strip()
    )


def get_public_vapid_key() -> str | None:
    """Return the public VAPID key ONLY (never exposes the private key)."""
    key = settings.vapid_public_key.strip()
    return key if key else None


def validate_push_endpoint(endpoint: str) -> tuple[bool, str]:
    """Validate that a Web Push endpoint belongs to a trusted HTTPS push provider."""
    raw = (endpoint or "").strip()
    if not raw or len(raw) > 2048:
        return False, "Invalid push endpoint length."

    try:
        parsed = urlparse(raw)
    except Exception:
        return False, "Malformed push endpoint URL."

    if parsed.scheme.lower() != "https":
        return False, "Push endpoint must use HTTPS."
    if parsed.username or parsed.password:
        return False, "Push endpoint must not include credentials."
    if parsed.port not in (None, 443):
        return False, "Push endpoint must use default HTTPS port."

    host = (parsed.hostname or "").lower().rstrip(".")
    if not host or host in ("localhost", "localhost.localdomain"):
        return False, "Push endpoint host is not allowed."

    # Block IP literals (IPv4/IPv6 private, loopback, link-local, public)
    try:
        ipaddress.ip_address(host)
        return False, "IP-address push endpoints are not allowed."
    except ValueError:
        pass

    trusted = any(
        host == suffix.lstrip(".") or host.endswith(suffix)
        for suffix in TRUSTED_PUSH_HOST_SUFFIXES
    )
    if not trusted:
        return False, "Unsupported or untrusted push notification service host."

    return True, ""


def mask_endpoint(endpoint: str) -> str:
    """Return a privacy-safe preview of a push endpoint without exposing its secret token."""
    try:
        parsed = urlparse(endpoint)
        host = parsed.hostname or "push-service"
        tail = parsed.path[-6:] if len(parsed.path) >= 6 else "…"
        return f"https://{host}/…{tail}"
    except Exception:
        return "https://push-service/…"


class SlidingWindowRateLimiter:
    """Thread-safe in-process sliding window rate limiter keyed by (action, user_id)."""

    def __init__(self) -> None:
        self._buckets: dict[tuple[str, str], deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def allow(self, action: str, user_id: str, limit: int, window_seconds: int) -> bool:
        now = monotonic_time.monotonic()
        key = (action, user_id)
        with self._lock:
            q = self._buckets[key]
            cutoff = now - window_seconds
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            return True

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


notification_rate_limiter = SlidingWindowRateLimiter()


def _send_via_pywebpush(sub: PushSubscription, payload: dict) -> PushSendResult:
    """Send an encrypted Web Push message using pywebpush and VAPID auth."""
    if not is_vapid_configured():
        return PushSendResult(ok=False, reason="VAPID keys not configured")

    try:
        from pywebpush import WebPushException, webpush  # type: ignore[import-not-found]
    except ImportError:
        return PushSendResult(
            ok=False,
            reason="pywebpush dependency is not installed in this environment",
        )

    subscription_info = {
        "endpoint": sub.endpoint,
        "keys": {
            "p256dh": sub.p256dh_key,
            "auth": sub.auth_secret,
        },
    }
    vapid_claims = {"sub": settings.vapid_contact_email.strip()}
    body = json.dumps(payload, ensure_ascii=False)

    last_result = PushSendResult(ok=False, reason="Unknown push error")
    for attempt in range(2):  # 1 retry for transient 429/5xx/timeout errors
        try:
            webpush(
                subscription_info=subscription_info,
                data=body,
                vapid_private_key=settings.vapid_private_key.strip(),
                vapid_claims=vapid_claims,
                ttl=3600,
                timeout=8,
            )
            return PushSendResult(ok=True, status_code=201)
        except WebPushException as exc:
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if status_code in PERMANENT_FAILURE_STATUS_CODES:
                return PushSendResult(
                    ok=False,
                    status_code=status_code,
                    permanent=True,
                    reason=f"Subscription expired or revoked (HTTP {status_code})",
                )
            is_transient = status_code in TRANSIENT_FAILURE_STATUS_CODES or status_code is None
            last_result = PushSendResult(
                ok=False,
                status_code=status_code,
                permanent=False,
                reason=f"Push provider error (HTTP {status_code or 'network'})",
            )
            if not is_transient or attempt == 1:
                break
            monotonic_time.sleep(0.35)
        except Exception:
            last_result = PushSendResult(
                ok=False,
                permanent=False,
                reason="Unexpected network error during push delivery",
            )
            if attempt == 1:
                break
            monotonic_time.sleep(0.35)

    return last_result


def deliver_to_user_subscriptions(
    db: Session,
    subscriptions: list[PushSubscription],
    payload: dict,
    *,
    sender: PushSenderFn | None = None,
    now_utc: datetime | None = None,
) -> tuple[int, int, int]:
    """Deliver a push payload to a user's active subscriptions safely.

    Returns (sent_count, failed_count, removed_count).
    Never logs subscription secrets, encryption keys, or raw endpoints.
    """
    now = now_utc or datetime.now(timezone.utc)
    send_fn = sender or _send_via_pywebpush

    sent_count = 0
    failed_count = 0
    removed_count = 0

    for sub in list(subscriptions):
        if not sub.is_active:
            continue
        result = send_fn(sub, payload)
        if result.ok:
            sent_count += 1
            sub.failure_count = 0
            sub.last_success_at = now
            sub.last_failure_reason = None
        elif result.permanent:
            failed_count += 1
            removed_count += 1
            logger.info(
                "Removing permanently invalid push subscription id=%s host=%s status=%s",
                sub.id,
                urlparse(sub.endpoint).hostname,
                result.status_code,
            )
            db.delete(sub)
        else:
            failed_count += 1
            sub.failure_count = int(sub.failure_count or 0) + 1
            sub.last_failure_at = now
            sub.last_failure_reason = (result.reason or "Delivery failed")[:250]
            if sub.failure_count >= MAX_CONSECUTIVE_FAILURES:
                sub.is_active = False
            logger.warning(
                "Push delivery failed id=%s host=%s status=%s failures=%s",
                sub.id,
                urlparse(sub.endpoint).hostname,
                result.status_code,
                sub.failure_count,
            )

    db.flush()
    return sent_count, failed_count, removed_count
