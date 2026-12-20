"""Planning: ORM models and pure plan rules (no I/O)."""

import datetime as dt
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Literal

from sqlalchemy import ForeignKey, text
from sqlalchemy.orm import Mapped, mapped_column

from app.domain.sports import Base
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
