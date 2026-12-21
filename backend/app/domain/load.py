"""Training load rules: activity load, daily fitness series, weekly totals (design D2). Pure."""

from collections import defaultdict
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any, Literal, cast

SRPE_DIVISOR = 6  # 60 min at RPE 6 = load 60
CTL_DAYS = 42
ATL_DAYS = 7

Method = Literal["power", "pace", "hr", "source", "rpe", "none"]


@dataclass(frozen=True)
class Day:
    date: date
    load: float
    ctl: float
    atl: float
    tsb: float


@dataclass(frozen=True)
class SportTotal:
    sport_key: str
    moving_time_s: int
    load: float
    distance_m: float | None


@dataclass(frozen=True)
class Week:
    week_start: date
    moving_time_s: int
    load: float
    distance_m: float | None
    sports: list[SportTotal]


def activity_load(
    source_load: float | None,
    source_method: str | None,
    rpe: int | None,
    moving_s: int | None,
    elapsed_s: int | None,
) -> tuple[int, Method]:
    if source_load is not None and source_load > 0:
        return round(source_load), cast(Method, source_method or "source")
    seconds = moving_s or elapsed_s
    if rpe is not None and seconds:
        return round(seconds / 60 * rpe / SRPE_DIVISOR), "rpe"
    return 0, "none"


def local_day(start_time: datetime, utc_offset_s: int) -> date:
    return (start_time.astimezone(UTC) + timedelta(seconds=utc_offset_s)).date()


def step(ctl: float, atl: float, load: float) -> tuple[float, float]:
    return ctl + (load - ctl) / CTL_DAYS, atl + (load - atl) / ATL_DAYS


def daily_series(day_loads: Mapping[date, float], start: date, end: date) -> list[Day]:
    """Runs from the first loaded day (or start, if earlier) so a late range keeps its history."""
    first = min([start, *day_loads])
    ctl = atl = 0.0
    out: list[Day] = []
    for i in range((end - first).days + 1):
        d = first + timedelta(days=i)
        load = day_loads.get(d, 0.0)
        ctl, atl = step(ctl, atl, load)
        if d >= start:
            out.append(Day(d, load, ctl, atl, ctl - atl))
    return out


def weekly_totals(
    rows: Iterable[tuple[date, str, int, float, float | None]], until: date, count: int
) -> list[Week]:
    """rows are (day, sport key, moving s, load, distance m); Monday weeks, newest first."""
    newest = until - timedelta(days=until.weekday())
    starts = [newest - timedelta(weeks=i) for i in range(count)]
    per_week: dict[date, dict[str, list[Any]]] = {
        s: defaultdict(lambda: [0, 0.0, None]) for s in starts
    }
    for day, sport, moving_s, load, distance in rows:
        totals = per_week.get(day - timedelta(days=day.weekday()))
        if totals is not None:
            totals[sport][0] += moving_s
            totals[sport][1] += load
            if distance is not None:
                totals[sport][2] = (totals[sport][2] or 0) + distance
    weeks = []
    for s in starts:
        sports = sorted(
            (SportTotal(k, int(v[0]), v[1], v[2]) for k, v in per_week[s].items()),
            key=lambda t: -t.load,
        )
        dists = [t.distance_m for t in sports if t.distance_m is not None]
        weeks.append(
            Week(
                s,
                sum(t.moving_time_s for t in sports),
                sum(t.load for t in sports),
                sum(dists) if dists else None,
                sports,
            )
        )
    return weeks
