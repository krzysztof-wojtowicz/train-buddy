"""Planned workouts as an iCalendar document, RFC 5545 (design D10). Pure."""

import re
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta

from sqlalchemy.orm import Mapped, mapped_column

from app.domain.sports import Base
from app.domain.workout_steps import (
    CUE,
    LapLength,
    Repeat,
    Step,
    TimedLength,
    target_text,
)

_CONTROLS = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")


class CalendarAddress(Base):
    """The secret part of the feed's address (single row), made on first use."""

    __tablename__ = "calendar_address"
    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    secret: Mapped[str]


@dataclass(frozen=True)
class FeedWorkout:
    id: int
    date: date
    sport: str
    family: str
    name: str
    note: str
    steps: list[Step | Repeat]
    duration_s: int | None
    load: int | None
    updated_at: datetime


def _time(seconds: int) -> str:
    h, m, s = seconds // 3600, seconds % 3600 // 60, seconds % 60
    return " ".join(f"{v} {unit}" for v, unit in ((h, "h"), (m, "min"), (s, "s")) if v)


def _length(length: TimedLength | LapLength) -> str:
    v = length.value
    if length.unit == "m":
        return f"{v // 1000} km" if v % 1000 == 0 else f"{v} m"
    return f"{_time(v)}, press lap" if length.unit == "lap" else _time(v)


def _step(s: Step, swim: bool) -> str:
    target = f" {target_text(s.target, swim)}" if s.target else ""
    return f"{CUE[s.type]} {_length(s.length)}{target}"


def _duration(seconds: int) -> str:
    return f"{seconds} s" if seconds < 60 else f"{round(seconds / 60)} min"


def _description(w: FeedWorkout) -> str:
    lines = []
    planned = [_duration(w.duration_s)] if w.duration_s else []
    if w.load is not None and (w.duration_s or w.load):
        planned.append(f"load {w.load}")
    if planned:
        lines.append(", ".join(planned))
    if w.note:
        lines.append(w.note)
    swim = w.family == "swim"
    for e in w.steps:
        if isinstance(e, Repeat):
            lines += [f"{e.count}x", *(_step(s, swim) for s in e.steps)]
        else:
            lines.append(_step(e, swim))
    return "\n".join(lines)


def _text(value: str) -> str:
    value = value.replace("\r\n", "\n").replace("\r", "\n")
    value = _CONTROLS.sub("", value)  # RFC 5545 allows only TAB (and our escaped line breaks)
    for char, escaped in (("\\", "\\\\"), (";", "\\;"), (",", "\\,"), ("\n", "\\n")):
        value = value.replace(char, escaped)
    return value


def _fold(line: str) -> str:
    """At most 75 octets a line, continued after a space, never inside a UTF-8 character."""
    out, size = "", 0
    for char in line:
        octets = len(char.encode())
        if size + octets > 75:
            out, size = out + "\r\n ", 1
        out, size = out + char, size + octets
    return out


def _event(w: FeedWorkout) -> list[str]:
    stamp = f"{w.updated_at.astimezone(UTC):%Y%m%dT%H%M%SZ}"
    length = f" ({_duration(w.duration_s)})" if w.duration_s else ""
    description = _description(w)
    return [
        "BEGIN:VEVENT",
        f"UID:workout-{w.id}@train-buddy",
        f"DTSTAMP:{stamp}",
        f"LAST-MODIFIED:{stamp}",
        f"DTSTART;VALUE=DATE:{w.date:%Y%m%d}",
        f"DTEND;VALUE=DATE:{w.date + timedelta(days=1):%Y%m%d}",
        f"SUMMARY:{_text(f'{w.sport}: {w.name}{length}')}",
        *([f"DESCRIPTION:{_text(description)}"] if description else []),
        "END:VEVENT",
    ]


def calendar(workouts: Iterable[FeedWorkout]) -> str:
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//runtime//Planned workouts//EN",
        "X-WR-CALNAME:runtime",
        "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
        *(line for w in workouts for line in _event(w)),
        "END:VCALENDAR",
    ]
    return "".join(f"{_fold(line)}\r\n" for line in lines)
