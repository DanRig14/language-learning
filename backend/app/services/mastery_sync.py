"""Shared ItemMastery synchronization helper across Kana, Vocab, and Kanji reviews.

Tracks independent skills (recognition, meaning, reading, listening, recall, application)
without creating a second mastery system.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.arcade import ItemMastery

ALLOWED_MASTERY_SKILLS = {
    "recognition",
    "meaning",
    "reading",
    "listening",
    "recall",
    "typing",
    "application",
    "sentence",
    "grammar",
}


def record_skill_mastery(
    db: Session,
    user_id: Any,
    *,
    item_type: str,
    item_id: str,
    skill: str,
    is_correct: bool,
    now_utc: datetime | None = None,
) -> ItemMastery:
    """Update per-user, per-item, per-skill ItemMastery accurately without false mastery."""
    now = now_utc or datetime.now(timezone.utc)
    today = now.date()
    safe_skill = skill if skill in ALLOWED_MASTERY_SKILLS else "recognition"
    row = db.scalar(
        select(ItemMastery).where(
            ItemMastery.user_id == user_id,
            ItemMastery.item_type == item_type,
            ItemMastery.item_id == str(item_id),
            ItemMastery.skill == safe_skill,
        )
    )
    if row is None:
        row = ItemMastery(
            user_id=user_id,
            item_type=item_type,
            item_id=str(item_id),
            skill=safe_skill,
            attempts=0,
            correct=0,
            mastery_score=0.0,
            streak=0,
            distinct_correct_days=0,
            last_correct_date=None,
            is_mastered=False,
            last_practiced_at=now,
        )
        db.add(row)
        db.flush()

    row.attempts += 1
    row.last_practiced_at = now
    if is_correct:
        row.correct += 1
        row.streak += 1
        if row.last_correct_date != today:
            row.distinct_correct_days += 1
            row.last_correct_date = today
    else:
        row.streak = 0

    acc = row.correct / row.attempts if row.attempts > 0 else 0.0
    # Score blends accuracy (70%) and cross-day consistency (30%) so 1 right answer != mastery
    day_factor = min(1.0, row.distinct_correct_days / 3.0)
    row.mastery_score = round((acc * 0.7 + day_factor * 0.3) * 100, 1)
    row.is_mastered = (
        row.attempts >= 4
        and acc >= 0.85
        and row.distinct_correct_days >= 2
        and row.streak >= 2
    )
    return row
