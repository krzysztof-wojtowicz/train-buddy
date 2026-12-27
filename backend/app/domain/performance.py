"""VO2 max choice and rating, race time estimates. Pure."""

from collections.abc import Iterable
from datetime import date, timedelta
from typing import Literal

VO2MAX_DAYS = 90
TREND_DAYS = 14
RACES_M = (5000.0, 10000.0, 21097.5, 42195.0)

Sex = Literal["male", "female"]
Rating = Literal["Poor", "Fair", "Good", "Excellent", "Superior"]
Limits = tuple[float, float, float, float]  # where Fair, Good, Excellent and Superior start
NAMES: tuple[Rating, ...] = ("Poor", "Fair", "Good", "Excellent", "Superior")

# Garmin, "VO2 Max. Standard Ratings" (Forerunner 965 owner's manual, data of The Cooper
# Institute), by sex and decade from 20-29 to 70-79
RATINGS: dict[Sex, tuple[Limits, ...]] = {
    "male": (
        (41.7, 45.4, 51.1, 55.4),
        (40.5, 44, 48.3, 54),
        (38.5, 42.4, 46.4, 52.5),
        (35.6, 39.2, 43.4, 48.9),
        (32.3, 35.5, 39.5, 45.7),
        (29.4, 32.3, 36.7, 42.1),
    ),
    "female": (
        (36.1, 39.5, 43.9, 49.6),
        (34.4, 37.8, 42.4, 47.4),
        (33, 36.3, 39.7, 45.3),
        (30.1, 33, 36.7, 41.1),
        (27.5, 30, 33, 37.8),
        (25.9, 28.1, 30.9, 36.7),
    ),
}


def rate(value: float, sex: Sex, birth_date: date, day: date) -> tuple[Rating, Limits]:
    """The rating of a VO2 max at the age on `day`, with the limits used."""
    before_birthday = (day.month, day.day) < (birth_date.month, birth_date.day)
    age = day.year - birth_date.year - before_birthday
    limits = RATINGS[sex][min(max(age // 10 - 2, 0), 5)]
    return NAMES[sum(value >= limit for limit in limits)], limits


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
