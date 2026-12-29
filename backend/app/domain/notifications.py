"""The morning notification (check-in-history-and-morning-push design D7, D8, D9)."""

from collections.abc import Sequence
from datetime import date, datetime, time, timedelta
from typing import NamedTuple

from sqlalchemy import Date
from sqlalchemy.orm import Mapped, mapped_column

from app.domain.sports import Base

WINDOW = timedelta(hours=1)
MAX_BODY = 600  # characters: a push holds 4 kB, and JSON takes up to 6 bytes for one


class PushSettings(Base):
    """Shared by all devices (single row), made on first use."""

    __tablename__ = "push_settings"
    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    time: Mapped[str] = mapped_column(default="07:00")  # local, HH:MM
    vapid_key: Mapped[str]  # private, PEM
    last_sent: Mapped[date | None] = mapped_column(Date)  # the last day any device got one


class PushDevice(Base):
    __tablename__ = "push_device"
    endpoint: Mapped[str] = mapped_column(primary_key=True)
    p256dh: Mapped[str]
    auth: Mapped[str]
    last_sent: Mapped[date | None] = mapped_column(Date)  # the last day that needs no more


class Message(NamedTuple):
    title: str
    body: str


def due(now: datetime, at: time, last_sent: date | None) -> bool:
    """`now` is local. The window ends at midnight, when "today" becomes another day."""
    wall = now.replace(tzinfo=None)
    start = datetime.combine(wall, at)
    return (last_sent is None or last_sent < wall.date()) and start <= wall < start + WINDOW


def message(
    score: int | None, level: str | None, workouts: Sequence[tuple[str, int | None]]
) -> Message | None:
    """`workouts` are names with seconds; None when there is nothing to say."""
    if score is None and not workouts:
        return None
    title = "Today's training" if score is None else f"Readiness {score}, {level}"
    lines = [name if s is None else f"{name}, {round(s / 60)} min" for name, s in workouts]
    return Message(title, "\n".join(lines)[:MAX_BODY])
