import json
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import SessionDep
from app.db.thresholds import thresholds
from app.domain.performance import VO2MAX_DAYS, newest, race_times
from app.domain.training import GarminDay, WellnessDay

router = APIRouter()


class Vo2maxOut(BaseModel):
    value: float
    date: date
    source: Literal["Garmin", "intervals.icu"]


class RaceOut(BaseModel):
    distance_m: float
    seconds: int


class PerformanceOut(BaseModel):
    vo2max_run: Vo2maxOut | None
    vo2max_ride: Vo2maxOut | None
    races: list[RaceOut]


def _number(v: object) -> float | None:
    return v if isinstance(v, int | float) else None


@router.get("/performance", response_model=PerformanceOut)
def performance(session: SessionDep, today: date) -> PerformanceOut:
    garmin = session.scalars(select(GarminDay)).all()
    run = newest(((g.date, g.vo2max_run) for g in garmin), today)
    ride = newest(((g.date, g.vo2max_ride) for g in garmin), today)
    other = None
    if run is None:
        since = today - timedelta(days=VO2MAX_DAYS - 1)
        rows = session.execute(
            select(WellnessDay.date, WellnessDay.raw_json).where(WellnessDay.date >= since)
        )
        other = newest(((d, _number(json.loads(raw).get("vo2max"))) for d, raw in rows), today)
    return PerformanceOut(
        vo2max_run=Vo2maxOut(date=run[0], value=run[1], source="Garmin")
        if run
        else Vo2maxOut(date=other[0], value=other[1], source="intervals.icu")
        if other
        else None,
        vo2max_ride=Vo2maxOut(date=ride[0], value=ride[1], source="Garmin") if ride else None,
        races=[
            RaceOut(distance_m=d, seconds=s)
            for d, s in race_times(thresholds(session, "run", today).threshold_pace)
        ],
    )
