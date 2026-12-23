"""Planning: ORM models and pure plan rules (no I/O)."""

import datetime as dt
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Literal

from sqlalchemy import ForeignKey, text
from sqlalchemy.orm import Mapped, mapped_column

from app.domain.sports import Base, Sport
from app.domain.training import UTCDateTime
from app.domain.workout_text import Estimate

MARGIN = 0.2
Status = Literal["planned", "done", "modified", "skipped"]


class PlannedWorkout(Base):
    """User data (design D1): never touched by sync or rebuild."""

    __tablename__ = "planned_workout"
    id: Mapped[int] = mapped_column(primary_key=True)
    date: Mapped[dt.date] = mapped_column(index=True)
    sport_key: Mapped[str] = mapped_column(ForeignKey("sport.key"))
    name: Mapped[str]
    description: Mapped[str] = mapped_column(server_default="")
    manual_duration_s: Mapped[int | None]
    manual_load: Mapped[int | None]
    revision: Mapped[int] = mapped_column(server_default="1")
    event_id: Mapped[str | None]
    pushed_revision: Mapped[int | None]
    pushed_date: Mapped[dt.date | None]
    deleted: Mapped[bool] = mapped_column(server_default=text("0"))
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime)
    updated_at: Mapped[dt.datetime] = mapped_column(UTCDateTime)


class PlanWeekPush(Base):
    __tablename__ = "plan_week_push"
    week_start: Mapped[dt.date] = mapped_column(primary_key=True)
    pushed_at: Mapped[dt.datetime] = mapped_column(UTCDateTime)


def check_forward(stored: dt.date | None, new: dt.date, today: dt.date) -> str | None:
    """Error text when a create or update reaches into the past (design D1), else None."""
    if new < today:
        return "Date is in the past"
    if stored is not None and stored < today:
        return "Past workouts cannot be edited"
    return None


@dataclass(frozen=True)
class PlanWorkout:
    id: int
    sport_key: str
    family: str
    duration_s: int | None  # effective


@dataclass(frozen=True)
class PlanActivity:
    id: str
    sport_key: str
    family: str
    start: dt.datetime
    moving_s: int


def effective(
    manual_duration_s: int | None, manual_load: int | None, est: Estimate | None
) -> tuple[int | None, int | None]:
    """Manual wins per field."""
    duration = (
        manual_duration_s if manual_duration_s is not None else est.duration_s if est else None
    )
    load = manual_load if manual_load is not None else est.load if est else None
    return duration, load


def match_day(workouts: list[PlanWorkout], activities: list[PlanActivity]) -> dict[int, str]:
    """One day: workout id -> activity id. Same family; same sport first, then closest duration."""
    pairs = sorted(
        (
            (
                w.sport_key != a.sport_key,
                abs(w.duration_s - a.moving_s) if w.duration_s is not None else float("inf"),
                w.id,
                a.start,
                a.id,
            )
            for w in workouts
            for a in activities
            if w.family == a.family
        ),
    )
    matched: dict[int, str] = {}
    used: set[str] = set()
    for _, _, wid, _, aid in pairs:
        if wid not in matched and aid not in used:
            matched[wid] = aid
            used.add(aid)
    return matched


def status(
    day: dt.date, today: dt.date, matched_moving_s: int | None, duration_s: int | None
) -> Status:
    if matched_moving_s is None:
        return "skipped" if day < today else "planned"
    if duration_s is None or abs(matched_moving_s - duration_s) <= MARGIN * duration_s:
        return "done"
    return "modified"


def totals(items: Iterable[tuple[int | None, float | None]]) -> tuple[int, float]:
    """(moving or planned seconds, load) summed; missing values count as zero."""
    pairs = list(items)
    return sum(s or 0 for s, _ in pairs), sum(load or 0 for _, load in pairs)


def projected_day_loads(
    day_loads: Mapping[dt.date, float],
    planned_open: Iterable[tuple[dt.date, float]],
    today: dt.date,
) -> dict[dt.date, float]:
    """Adds the load of still-planned workouts from today on; earlier days stay as done."""
    out = dict(day_loads)
    for day, load in planned_open:
        if day >= today:
            out[day] = out.get(day, 0.0) + load
    return out


INTERVALS_TYPE = {
    "run": "Run",
    "trail_run": "TrailRun",
    "orienteering": "Run",  # so the watch gets a run workout
    "ride": "Ride",
    "mtb_ride": "MountainBikeRide",
    "gravel_ride": "GravelRide",
    "indoor_ride": "VirtualRide",
    "swim": "Swim",
    "padel": "Padel",
    "disc_golf": "Other",
    "strength": "WeightTraining",
    "mobility": "Yoga",
    "yoga": "Yoga",
    "other": "Other",
}


@dataclass(frozen=True)
class Op:
    kind: Literal["create", "update", "delete"]
    workout_id: int


def _changed(w: PlannedWorkout) -> bool:
    return w.event_id is None or w.revision != w.pushed_revision


def _in_week(d: dt.date | None, week_start: dt.date) -> bool:
    return d is not None and week_start <= d <= week_start + dt.timedelta(days=6)


def push_ops(rows: Iterable[PlannedWorkout], week_start: dt.date) -> list[Op]:
    ops: list[Op] = []
    for w in rows:
        if w.deleted:
            if _in_week(w.pushed_date, week_start):
                ops.append(Op("delete", w.id))
        elif _in_week(w.date, week_start) and _changed(w):
            ops.append(Op("create" if w.event_id is None else "update", w.id))
    return ops


def week_push_state(
    rows: Iterable[PlannedWorkout], week_start: dt.date
) -> Literal["empty", "pushed", "not_pushed"]:
    rows = list(rows)
    if push_ops(rows, week_start):
        return "not_pushed"
    return (
        "pushed" if any(not w.deleted and _in_week(w.date, week_start) for w in rows) else "empty"
    )


def event_body(w: PlannedWorkout, sport: Sport) -> dict[str, object]:
    body: dict[str, object] = {
        "category": "WORKOUT",
        "start_date_local": f"{w.date}T00:00:00",
        "type": INTERVALS_TYPE.get(w.sport_key, "Other"),
        "name": w.name,
        "description": w.description,
        "indoor": sport.indoor,
        "external_id": f"train-buddy-{w.id}",
    }
    if w.manual_duration_s is not None:
        body["moving_time"] = w.manual_duration_s
    if w.manual_load is not None:
        body["icu_training_load"] = w.manual_load
    return body
