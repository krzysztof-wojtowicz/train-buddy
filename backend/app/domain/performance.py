"""VO2 max choice and race time estimates (design D7). Pure."""

from collections.abc import Iterable
from datetime import date, timedelta

VO2MAX_DAYS = 90
RACES_M = (5000.0, 10000.0, 21097.5, 42195.0)


def race_times(threshold_mps: float | None) -> list[tuple[float, int]]:
    """(metres, seconds) by Riegel, the threshold pace taken as the pace of a 60-minute race."""
    if not threshold_mps or threshold_mps <= 0:
        return []
    hour = threshold_mps * 3600
    return [(d, round(3600 * (d / hour) ** 1.06)) for d in RACES_M]


def newest(values: Iterable[tuple[date, float | None]], today: date) -> tuple[date, float] | None:
    """The newest value of the last 90 days, today included."""
    since = today - timedelta(days=VO2MAX_DAYS - 1)
    known = [(d, v) for d, v in values if v is not None and v > 0 and since <= d <= today]
    return max(known) if known else None
