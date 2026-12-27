"""The athlete's daily self-report (design D8). User data, never touched by sync."""

from datetime import date, datetime

from sqlalchemy import Date
from sqlalchemy.orm import Mapped, mapped_column

from app.domain.sports import Base
from app.domain.training import UTCDateTime


class CheckIn(Base):
    __tablename__ = "check_in"
    date: Mapped[date] = mapped_column(Date, primary_key=True)
    energy: Mapped[int | None]
    soreness: Mapped[int | None]
    stress: Mapped[int | None]
    mood: Mapped[int | None]
    # Unused: the default fills the NOT NULL column until migration 0023 drops it.
    unwell: Mapped[bool] = mapped_column(default=False)
    note: Mapped[str]
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime)
