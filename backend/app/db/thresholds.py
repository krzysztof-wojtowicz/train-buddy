"""Current thresholds of a sport family: stored athlete settings, then recent activities."""

import json
from collections.abc import Iterator
from dataclasses import replace
from datetime import UTC, date, datetime, time, timedelta
from typing import Any

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.domain.load import local_day
from app.domain.sports import Sport, SportMapping
from app.domain.training import SOURCE, Activity, ActivityAnnotation, AthleteSettings
from app.domain.workout_steps import Thresholds, average_speed, pick_thresholds

AVERAGE_DAYS = 56


_SETTING_KEYS = ("ftp", "lthr", "threshold_pace", "hr_zones", "power_zones", "pace_zones")


def _settings(session: Session, family: str) -> dict[str, Any]:
    """The stored sport settings entry of the family, or empty (design D3)."""
    row = session.get(AthleteSettings, 1)
    if row is None:
        return {}
    families = {
        r[0]: r[1]
        for r in session.execute(
            select(SportMapping.external_type, Sport.family)
            .join(Sport, Sport.key == SportMapping.sport_key)
            .where(SportMapping.source == SOURCE)
        )
    }
    entries = json.loads(row.raw_json)
    for entry in entries if isinstance(entries, list) else []:
        if not isinstance(entry, dict) or not isinstance(entry.get("types"), list):
            continue
        # the family of an entry is that of the first of its types we map
        if next((families[t] for t in entry["types"] if t in families), None) == family:
            return {k: v for k in _SETTING_KEYS if _numeric(v := entry.get(k))}
    return {}


def _numeric(v: Any) -> bool:
    """A non-zero number, or a list of numbers; anything else counts as unknown."""
    if isinstance(v, list):
        return bool(v) and all(_numeric(x) for x in v)
    return isinstance(v, int | float) and not isinstance(v, bool) and v != 0


def _newest_first[*Ts](q: Select[*Ts], family: str) -> Select[*Ts]:
    """The visible activities of the family, the newest first."""
    sport = func.coalesce(ActivityAnnotation.sport_key, SportMapping.sport_key)
    return (
        q.join(Activity.mapping)
        .outerjoin(Activity.annotation)
        .join(Sport, Sport.key == sport)
        .where(ActivityAnnotation.hidden.is_not(True), Sport.family == family)
        .order_by(Activity.start_time.desc())
    )


def run_pace_between(session: Session, first: date, last: date) -> float | None:
    """The threshold pace carried by the newest run of the local days `first` to `last`."""
    columns = select(Activity.raw_json, Activity.start_time, Activity.utc_offset_s)
    q = _newest_first(columns, "run").where(
        # a day of margin for the UTC offset
        Activity.start_time >= datetime.combine(first - timedelta(days=1), time.min, UTC),
        Activity.start_time < datetime.combine(last + timedelta(days=2), time.min, UTC),
    )
    for raw, start, offset in session.execute(q):
        pace = json.loads(raw).get("threshold_pace")
        if first <= local_day(start, offset) <= last and _numeric(pace) and pace > 0:
            return float(pace)
    return None


def thresholds(session: Session, family: str, today: date) -> Thresholds:
    """Stored settings of the family, then the newest visible activity reporting each value."""
    q = _newest_first(
        select(Activity.raw_json, Activity.start_time, Activity.distance_m, Activity.moving_time_s),
        family,
    )
    since = datetime.combine(today - timedelta(days=AVERAGE_DAYS), time.min, UTC)
    rows = iter(session.execute(q))  # streamed, newest first
    speeds: list[tuple[float | None, float | None]] = []

    def payloads() -> Iterator[dict[str, Any]]:
        for r in rows:
            if r.start_time >= since:
                speeds.append((r[2], r[3]))
            yield json.loads(r.raw_json)

    th = pick_thresholds(payloads())  # stops once every value is found
    for r in rows:  # the rest of the 8-week window
        if r.start_time < since:
            break
        speeds.append((r[2], r[3]))
    given: dict[str, Any] = {
        k: tuple(v) if isinstance(v, list) else v for k, v in _settings(session, family).items()
    }
    return replace(th, average_speed=average_speed(speeds), **given)
