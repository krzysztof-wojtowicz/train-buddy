"""Weekly statistics and threshold history over stored activities (design D1-D3). Pure."""

from collections import defaultdict
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any

Series = list[tuple[date, float]]


def group_of(sport_key: str, family: str) -> str:
    """Week group of a sport; mirrors `weekGroup` in frontend/src/lib/form.ts, keep both in step."""
    if sport_key in ("run", "trail_run"):
        return "all_run"
    if sport_key in ("orienteering", "padel", "disc_golf"):
        return sport_key
    return "all_ride" if family == "ride" else "other"


@dataclass(frozen=True)
class StatsActivity:
    day: date
    group: str
    moving_s: int
    distance_m: float | None
    ascent_m: float | None
    load: float
    rpe: float | None
    feel: float | None
    hr_zones: list[int] = field(default_factory=list)


@dataclass
class GroupStats:
    group: str
    moving_time_s: int = 0
    sessions: int = 0
    distance_m: float | None = None
    ascent_m: float | None = None
    load: float = 0.0
    hr_zones_s: list[int] = field(default_factory=list)


@dataclass
class WeekStats:
    week_start: date
    moving_time_s: int
    sessions: int
    distance_m: float | None
    ascent_m: float | None
    load: float
    feel: float | None
    rpe: float | None
    groups: list[GroupStats]


def _sum(values: Iterable[float | None]) -> float | None:
    known = [v for v in values if v is not None]
    return sum(known) if known else None


def _mean(values: Iterable[float | None]) -> float | None:
    known = [v for v in values if v is not None]
    return sum(known) / len(known) if known else None


def _group(group: str, acts: list[StatsActivity]) -> GroupStats:
    zones = [0] * max((len(a.hr_zones) for a in acts), default=0)
    for a in acts:
        for i, s in enumerate(a.hr_zones):
            zones[i] += s
    return GroupStats(
        group,
        sum(a.moving_s for a in acts),
        len(acts),
        _sum(a.distance_m for a in acts),
        _sum(a.ascent_m for a in acts),
        sum(a.load for a in acts),
        zones,
    )


def weekly_stats(rows: Iterable[StatsActivity], first: date, last: date) -> list[WeekStats]:
    """Every Monday week overlapping first..last, newest first; empty weeks have no groups."""
    monday = first - timedelta(days=first.weekday())
    per_week: defaultdict[date, list[StatsActivity]] = defaultdict(list)
    for a in rows:
        per_week[a.day - timedelta(days=a.day.weekday())].append(a)
    out = []
    while monday <= last:
        acts = per_week.get(monday, [])
        by_group: defaultdict[str, list[StatsActivity]] = defaultdict(list)
        for a in acts:
            by_group[a.group].append(a)
        out.append(
            WeekStats(
                monday,
                sum(a.moving_s for a in acts),
                len(acts),
                _sum(a.distance_m for a in acts),
                _sum(a.ascent_m for a in acts),
                sum(a.load for a in acts),
                _mean(a.feel for a in acts),
                _mean(a.rpe for a in acts),
                [_group(g, v) for g, v in by_group.items()],
            )
        )
        monday += timedelta(days=7)
    return out[::-1]


def threshold_series(
    activities: Iterable[tuple[date, datetime, str, Mapping[str, Any]]],
    wellness: Iterable[tuple[date, Mapping[str, Any]]],
    first: date,
    last: date,
) -> dict[str, Series]:
    """Dated thresholds from (day, start, sport family, raw payload); the last of a day wins."""
    wanted = {
        "ftp": ("ride", "icu_ftp"),
        "lthr": ("run", "lthr"),
        "threshold_pace": ("run", "threshold_pace"),
    }
    out: dict[str, Series] = {}
    for name, (family, key) in wanted.items():
        by_day: dict[date, tuple[datetime, float]] = {}
        for day, start, fam, raw in activities:
            v = raw.get(key)
            if (
                fam == family
                and v
                and first <= day <= last
                and (day not in by_day or start > by_day[day][0])
            ):
                by_day[day] = (start, v)
        out[name] = sorted((d, v) for d, (_, v) in by_day.items())
    out["eftp"] = sorted(
        (day, e["eftp"])
        for day, raw in wellness
        if first <= day <= last
        for e in raw.get("sportInfo") or []
        if e.get("type") == "Ride" and e.get("eftp")
    )
    return out
