"""Pure-Python FSRS-4.5 spaced repetition scheduler (C-07).

Uses the published FSRS-4.5 default 17-parameter weight vector:
https://github.com/open-spaced-repetition/fsrs4anki/wiki/The-Algorithm
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

# FSRS-4.5 default parameters (w[0]..w[16])
DEFAULT_WEIGHTS: tuple[float, ...] = (
    0.4, 0.6, 2.4, 5.8,
    4.93, 0.94, 0.86, 0.01,
    1.49, 0.14, 0.94, 2.18,
    0.05, 0.34, 1.26, 0.29,
    2.61,
)

DESIRED_RETENTION = 0.9
DECAY = -0.5
FACTOR = 19.0 / 81.0


@dataclass(frozen=True)
class FSRSState:
    state: str  # 'new' | 'learning' | 'review' | 'relearning'
    stability: float
    difficulty: float
    elapsed_days: int
    scheduled_days: int
    reps: int
    lapses: int
    due_at: datetime


def _clamp_difficulty(d: float) -> float:
    return max(1.0, min(10.0, d))


def _initial_stability(rating: int, w: tuple[float, ...] = DEFAULT_WEIGHTS) -> float:
    return max(0.1, w[rating - 1])


def _initial_difficulty(rating: int, w: tuple[float, ...] = DEFAULT_WEIGHTS) -> float:
    return _clamp_difficulty(w[4] - w[5] * (rating - 3))


def _next_interval(stability: float, retention: float = DESIRED_RETENTION) -> int:
    raw = (stability / FACTOR) * (math.pow(retention, 1.0 / DECAY) - 1.0)
    return max(1, int(round(raw)))


def _forgetting_curve(elapsed_days: float, stability: float) -> float:
    if stability <= 0:
        return 0.0
    return math.pow(1.0 + FACTOR * (elapsed_days / stability), DECAY)


def schedule_review(
    current: FSRSState,
    rating: int,
    *,
    now: datetime | None = None,
    w: tuple[float, ...] = DEFAULT_WEIGHTS,
) -> FSRSState:
    """Compute the next durable FSRS-4.5 state for rating in {1:Again, 2:Hard, 3:Good, 4:Easy}."""
    if rating not in (1, 2, 3, 4):
        raise ValueError("Rating must be 1 (Again), 2 (Hard), 3 (Good), or 4 (Easy).")
    ts = now or datetime.now(timezone.utc)
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    cur_due = current.due_at if current.due_at.tzinfo else current.due_at.replace(tzinfo=timezone.utc)

    elapsed = 0 if current.state == "new" else max(0, (ts - cur_due).days + current.scheduled_days)
    reps = current.reps + 1
    lapses = current.lapses

    if current.state == "new":
        s = _initial_stability(rating, w)
        d = _initial_difficulty(rating, w)
        if rating == 1:
            return FSRSState("learning", round(s, 4), round(d, 4), 0, 0, reps, lapses, ts + timedelta(minutes=1))
        if rating == 2:
            return FSRSState("learning", round(s, 4), round(d, 4), 0, 0, reps, lapses, ts + timedelta(minutes=10))
        if rating == 3:
            days = _next_interval(s)
            return FSRSState("review", round(s, 4), round(d, 4), 0, days, reps, lapses, ts + timedelta(days=days))
        # Easy
        days = max(2, _next_interval(s))
        return FSRSState("review", round(s, 4), round(d, 4), 0, days, reps, lapses, ts + timedelta(days=days))

    if current.state in ("learning", "relearning"):
        s = max(0.1, current.stability if current.stability > 0 else _initial_stability(rating, w))
        d = _clamp_difficulty(current.difficulty - w[6] * (rating - 3))
        if rating == 1:
            return FSRSState(current.state, round(s, 4), round(d, 4), elapsed, 0, reps, lapses, ts + timedelta(minutes=5))
        if rating == 2:
            return FSRSState(current.state, round(s, 4), round(d, 4), elapsed, 0, reps, lapses, ts + timedelta(minutes=15))
        days = _next_interval(s)
        if rating == 4:
            days = max(days + 1, int(round(days * w[16] * 0.5)))
        return FSRSState("review", round(s, 4), round(d, 4), elapsed, days, reps, lapses, ts + timedelta(days=days))

    # state == 'review'
    r = _forgetting_curve(elapsed, max(0.1, current.stability))
    d_next = _clamp_difficulty(current.difficulty - w[6] * (rating - 3))
    d_next = _clamp_difficulty(w[7] * _initial_difficulty(3, w) + (1.0 - w[7]) * d_next)

    if rating == 1:
        lapses += 1
        s_next = max(
            0.1,
            w[11]
            * math.pow(d_next, -w[12])
            * (math.pow(current.stability + 1.0, w[13]) - 1.0)
            * math.exp(w[14] * (1.0 - r)),
        )
        return FSRSState("relearning", round(s_next, 4), round(d_next, 4), elapsed, 0, reps, lapses, ts + timedelta(minutes=10))

    hard_penalty = w[15] if rating == 2 else 1.0
    easy_bonus = w[16] if rating == 4 else 1.0
    s_next = current.stability * (
        1.0
        + math.exp(w[8])
        * (11.0 - d_next)
        * math.pow(max(0.1, current.stability), -w[9])
        * (math.exp(w[10] * (1.0 - r)) - 1.0)
        * hard_penalty
        * easy_bonus
    )
    days = _next_interval(s_next)
    if rating == 4:
        days = max(days, current.scheduled_days + 2)
    elif rating == 3:
        days = max(days, current.scheduled_days + 1)
    return FSRSState("review", round(s_next, 4), round(d_next, 4), elapsed, days, reps, lapses, ts + timedelta(days=days))


def mastery_bucket(state: str, stability: float, scheduled_days: int) -> str:
    """Map FSRS state to UI bucket: new | learning | almost | solid."""
    if state == "new":
        return "new"
    if state in ("learning", "relearning") or scheduled_days < 3:
        return "learning"
    if scheduled_days < 14 or stability < 10.0:
        return "almost"
    return "solid"
