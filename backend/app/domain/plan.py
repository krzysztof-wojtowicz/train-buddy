"""Planning: ORM models and pure plan rules (no I/O)."""

import datetime as dt
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any, Literal

from pydantic import TypeAdapter
from sqlalchemy import Dialect, ForeignKey, Text, text
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import TypeDecorator

from app.domain.sports import Base, Sport
from app.domain.training import UTCDateTime
from app.domain.workout_steps import NO_THRESHOLDS, Steps, Thresholds, workout_text

MARGIN = 0.2
Status = Literal["planned", "done", "modified", "skipped"]


_STEPS = TypeAdapter(Steps)


class StepsJSON(TypeDecorator[list[Any]]):
    """Steps as JSON text (design D1): validated on the way in and out."""

    impl = Text
    cache_ok = True

    def process_bind_param(self, value: list[Any] | None, dialect: Dialect) -> str | None:
        return None if value is None else _STEPS.dump_json(value).decode()

    def process_result_value(self, value: str | None, dialect: Dialect) -> list[Any] | None:
        return None if value is None else _STEPS.validate_json(value)


class PlannedWorkout(Base):
    """User data (design D1): never touched by sync or rebuild."""

    __tablename__ = "planned_workout"
    id: Mapped[int] = mapped_column(primary_key=True)
    date: Mapped[dt.date] = mapped_column(index=True)
    position: Mapped[int] = mapped_column(server_default="0")
    sport_key: Mapped[str] = mapped_column(ForeignKey("sport.key"))
    name: Mapped[str]
    note: Mapped[str] = mapped_column(server_default="")
    steps: Mapped[list[Any]] = mapped_column(StepsJSON, server_default="[]")
    revision: Mapped[int] = mapped_column(server_default="1")
    event_id: Mapped[str | None]
    pushed_revision: Mapped[int | None]
    pushed_date: Mapped[dt.date | None]
    deleted: Mapped[bool] = mapped_column(server_default=text("0"))
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime)
    updated_at: Mapped[dt.datetime] = mapped_column(UTCDateTime)


class WorkoutTemplate(Base):
    __tablename__ = "workout_template"
    id: Mapped[int] = mapped_column(primary_key=True)
    sport_key: Mapped[str] = mapped_column(ForeignKey("sport.key"))
    name: Mapped[str]
    note: Mapped[str] = mapped_column(server_default="")
    steps: Mapped[list[Any]] = mapped_column(StepsJSON, server_default="[]")
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime)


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
    duration_s: int | None  # estimated


@dataclass(frozen=True)
class PlanActivity:
    id: str
    sport_key: str
    family: str
    start: dt.datetime
    moving_s: int
    link: int | None = None  # the workout chosen by the user; 0 none, None automatic


SCRAP_S = 300  # shorter recordings fulfil a workout only when nothing else fits


def match_day(workouts: list[PlanWorkout], activities: list[PlanActivity]) -> dict[int, str]:
    """One day: workout id -> activity id. The user's choice first; then same family: no scrap
    before a longer recording, same sport first, closest duration or the longest activity."""
    ids = {w.id for w in workouts}
    matched = {a.link: a.id for a in activities if a.link in ids and a.link is not None}
    used = set(matched.values()) | {a.id for a in activities if a.link == 0}
    pairs = sorted(
        (
            (
                a.moving_s < SCRAP_S,
                w.sport_key != a.sport_key,
                # workouts with a duration choose first
                (0, abs(w.duration_s - a.moving_s)) if w.duration_s else (1, -a.moving_s),
                w.id,
                a.start,
                a.id,
            )
            for w in workouts
            for a in activities
            if w.family == a.family
        ),
    )
    for _, _, _, wid, _, aid in pairs:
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
    "ice_skating": "IceSkate",
    "nordic_ski": "NordicSki",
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


def push_ops(rows: Iterable[PlannedWorkout], week_start: dt.date, today: dt.date) -> list[Op]:
    """What a push sends. Past workouts never sent stay unsent (training-diary-import D7)."""
    ops: list[Op] = []
    for w in rows:
        if w.deleted:
            if _in_week(w.pushed_date, week_start):
                ops.append(Op("delete", w.id))
        elif _in_week(w.date, week_start) and _changed(w):
            if w.event_id is not None:
                ops.append(Op("update", w.id))
            elif w.date >= today:
                ops.append(Op("create", w.id))
    return ops


def week_push_state(
    rows: Iterable[PlannedWorkout], week_start: dt.date, today: dt.date
) -> Literal["empty", "pushed", "not_pushed"]:
    rows = list(rows)
    if push_ops(rows, week_start, today):
        return "not_pushed"
    sent = any(w.event_id and not w.deleted and _in_week(w.date, week_start) for w in rows)
    return "pushed" if sent else "empty"


def event_body(
    w: PlannedWorkout, sport: Sport, th: Thresholds = NO_THRESHOLDS
) -> dict[str, object]:
    """No moving time or load: intervals.icu computes them from the text."""
    return {
        "category": "WORKOUT",
        "start_date_local": f"{w.date}T00:00:00",
        "type": INTERVALS_TYPE.get(w.sport_key, "Other"),
        "name": w.name,
        "description": workout_text(w.note, w.steps, sport.family, th),
        "indoor": sport.indoor,
        "external_id": f"train-buddy-{w.id}",
    }
