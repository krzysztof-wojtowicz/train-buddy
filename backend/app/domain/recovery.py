from datetime import date, timedelta
from statistics import fmean, pstdev
from typing import Literal, NamedTuple

MIN_AVG_7D = 3
MIN_BASELINE_60D = 14
GARMIN_RANGE_DAYS = 7


class HrvRange(NamedTuple):
    low: float
    high: float
    source: Literal["Garmin", "baseline"]


def window_stats(series: list[float | None]) -> tuple[float | None, float | None, float | None]:
    """(7-day average, 60-day mean, 60-day population SD) of a series ending today, oldest first."""
    last7 = [v for v in series[-7:] if v is not None]
    all60 = [v for v in series if v is not None]
    avg = fmean(last7) if len(last7) >= MIN_AVG_7D else None
    if len(all60) < MIN_BASELINE_60D:
        return avg, None, None
    return avg, fmean(all60), pstdev(all60)


def latest_sleep(
    sleeps: dict[date, tuple[int | None, float | None]], today: date
) -> tuple[date, int, float | None] | None:
    """Sleep of today, else of the day before; None when neither has a value."""
    for d in (today, today - timedelta(days=1)):
        secs, score = sleeps.get(d, (None, None))
        if secs is not None:
            return d, secs, score
    return None


def newest(series: list[float | None]) -> float | None:
    """The value of today, else of the day before, of a series ending today."""
    return next((v for v in reversed(series[-2:]) if v is not None), None)


def hrv_range(
    garmin: list[tuple[date, float | None, float | None]],
    mean: float | None,
    sd: float | None,
    today: date,
) -> HrvRange | None:
    """Garmin's newest balanced range of the last 7 days, else the baseline (design D6)."""
    since = today - timedelta(days=GARMIN_RANGE_DAYS - 1)
    known = [
        (d, low, high)
        for d, low, high in garmin
        if since <= d <= today and low is not None and high is not None
    ]
    if known:
        _, low, high = max(known)
        return HrvRange(low, high, "Garmin")
    if mean is None or sd is None:
        return None
    return HrvRange(mean - sd, mean + sd, "baseline")
