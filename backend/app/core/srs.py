"""Pure Python SM-2 spaced repetition scheduler."""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Literal

SrsRating = Literal["again", "hard", "good", "easy"]

RATING_QUALITY: dict[SrsRating, int] = {
    "again": 1,
    "hard": 3,
    "good": 4,
    "easy": 5,
}


@dataclass(frozen=True)
class Sm2State:
    """Current SM-2 scheduling state for a card."""

    state: str
    ease_factor: float
    interval_days: int
    repetitions: int
    lapses: int
    due_at: datetime


def apply_sm2(
    current: Sm2State,
    rating: SrsRating,
    now: datetime | None = None,
) -> Sm2State:
    """Compute the next SM-2 state after a review."""
    reviewed_at = now or datetime.now(timezone.utc)
    quality = RATING_QUALITY[rating]

    if quality < 3:
        repetitions = 0
        interval_days = 1
        lapses = current.lapses + 1
        state = "learning"
    else:
        if current.repetitions == 0:
            interval_days = 1
        elif current.repetitions == 1:
            interval_days = 6
        else:
            interval_days = max(1, round(current.interval_days * current.ease_factor))
        repetitions = current.repetitions + 1
        lapses = current.lapses
        state = "review"

    new_ef = current.ease_factor + (
        0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)
    )
    ease_factor = max(1.3, round(new_ef, 4))
    due_at = reviewed_at + timedelta(days=interval_days)

    return Sm2State(
        state=state,
        ease_factor=ease_factor,
        interval_days=interval_days,
        repetitions=repetitions,
        lapses=lapses,
        due_at=due_at,
    )
