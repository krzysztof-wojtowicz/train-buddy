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
    alcohol: Mapped[int | None]  # the day before: 0 none, 1 some, 2 a lot
    note: Mapped[str]
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime)
