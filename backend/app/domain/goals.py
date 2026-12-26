"""Goals and athlete notes: ORM models and pure goal rules (mcp-server design D8). Both are user
data."""

import datetime as dt
from collections.abc import Iterable

from sqlalchemy import ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from app.domain.season import SeasonEvent
from app.domain.sports import Base
from app.domain.training import UTCDateTime


class AthleteNotes(Base):
    __tablename__ = "athlete_notes"
    id: Mapped[int] = mapped_column(primary_key=True, default=1)  # single row
    text: Mapped[str] = mapped_column(server_default="")
    updated_at: Mapped[dt.datetime] = mapped_column(UTCDateTime)


class Goal(Base):
    """Values are SI: W, m/s, CTL points, seconds."""

    __tablename__ = "goal"
    id: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[str]
    name: Mapped[str]
    family: Mapped[str | None]
    start_value: Mapped[float | None]
    target_value: Mapped[float | None]
    deadline: Mapped[dt.date | None]
    event_id: Mapped[int | None] = mapped_column(ForeignKey(SeasonEvent.id, ondelete="SET NULL"))
    status: Mapped[str] = mapped_column(server_default="active")
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime)
    updated_at: Mapped[dt.datetime] = mapped_column(UTCDateTime)


def progress(start: float | None, target: float | None, current: float | None) -> int | None:
    """Whole percent of the way from start to target; the target may lie below the start."""
    if start is None or target is None or current is None:
        return None
    if start == target:
        return 100 if current >= target else 0
    share = min(max((current - start) / (target - start), 0.0), 1.0)
    return int(share * 100 + 1e-9)  # rounds down: 100 only once the target is reached


def order(goals: Iterable[Goal]) -> list[Goal]:
    """Active by deadline with undated last, then finished, newest change first."""
    goals = list(goals)
    active = sorted(
        (g for g in goals if g.status == "active"),
        key=lambda g: (g.deadline is None, g.deadline or dt.date.max, g.id or 0),
    )
    finished = [g for g in goals if g.status != "active"]
    return active + sorted(finished, key=lambda g: g.updated_at, reverse=True)
