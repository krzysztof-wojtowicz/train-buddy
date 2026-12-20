"""Planning: ORM models and pure plan rules (no I/O)."""

import datetime as dt

from sqlalchemy import ForeignKey, text
from sqlalchemy.orm import Mapped, mapped_column

from app.domain.sports import Base
from app.domain.training import UTCDateTime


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
