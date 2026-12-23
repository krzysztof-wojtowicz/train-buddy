"""Season planning: ORM models and pure rules (no I/O)."""

import datetime as dt
from collections.abc import Iterable, Sequence

from sqlalchemy.orm import Mapped, mapped_column

from app.domain.sports import Base
from app.domain.training import UTCDateTime


class SeasonEvent(Base):
    """User data: never touched by sync or rebuild."""

    __tablename__ = "season_event"
    id: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[str]
    name: Mapped[str]
    start_date: Mapped[dt.date] = mapped_column(index=True)
    end_date: Mapped[dt.date] = mapped_column(index=True)
    priority: Mapped[str | None]
    note: Mapped[str] = mapped_column(server_default="")
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime)
    updated_at: Mapped[dt.datetime] = mapped_column(UTCDateTime)


class WeekPlan(Base):
    """User data: focus, target and note of one Monday-Sunday week."""

    __tablename__ = "week_plan"
    week_start: Mapped[dt.date] = mapped_column(primary_key=True)
    focus: Mapped[str] = mapped_column(server_default="")
    target_time_s: Mapped[int | None]
    note: Mapped[str] = mapped_column(server_default="")
    updated_at: Mapped[dt.datetime] = mapped_column(UTCDateTime)


def iso_weeks(year: int) -> list[dt.date]:
    """Mondays of every ISO week of the ISO year (52 or 53)."""
    first = dt.date.fromisocalendar(year, 1, 1)
    count = dt.date(year, 12, 28).isocalendar().week
    return [first + dt.timedelta(weeks=i) for i in range(count)]


def next_race(events: Iterable[SeasonEvent], today: dt.date) -> SeasonEvent | None:
    """Earliest-starting race that has not ended yet; ties go to the lower id."""
    races = [e for e in events if e.type == "race" and e.end_date >= today]
    return min(races, key=lambda e: (e.start_date, e.id), default=None)


def next_a_race(events: Iterable[SeasonEvent], today: dt.date) -> SeasonEvent | None:
    """Next A race, or None when it is the next race anyway."""
    events = list(events)
    a = next_race((e for e in events if e.priority == "A"), today)
    return None if a is None or a is next_race(events, today) else a


def upcoming(events: Iterable[SeasonEvent], today: dt.date) -> list[SeasonEvent]:
    """Events starting or ongoing within the next 28 days, by start."""
    last = today + dt.timedelta(days=27)
    found = [e for e in events if e.start_date <= last and e.end_date >= today]
    return sorted(found, key=lambda e: (e.start_date, e.id))


def completion(weeks: Sequence[tuple[float, float]]) -> int | None:
    """Percent done of planned over (planned, done) weeks that planned load; None without any."""
    kept = [(p, d) for p, d in weeks if p > 0]
    planned = sum(p for p, _ in kept)
    return round(100 * sum(d for _, d in kept) / planned) if planned else None
