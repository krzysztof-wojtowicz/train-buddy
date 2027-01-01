import json
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import func, select

from app.api.athlete_profile import Profile, get_profile
from app.api.deps import SessionDep
from app.db.thresholds import run_pace_between, thresholds
from app.domain.performance import (
    TREND_DAYS,
    VO2MAX_DAYS,
    Rating,
    newest,
    race_times,
    rate,
)
from app.domain.training import GarminDay, WellnessDay

router = APIRouter()

Source = Literal["Garmin", "intervals.icu"]


class Vo2maxReading(BaseModel):
    value: float
    date: date
    source: Source


class Vo2maxEarlier(BaseModel):
    value: float
    date: date


class Vo2maxOut(Vo2maxReading):
    previous: Vo2maxEarlier | None
    rating: Rating | None
    limits: list[float] | None


class RaceOut(BaseModel):
    distance_m: float
    seconds: int
    previous_seconds: int | None


class PerformanceOut(BaseModel):
    vo2max_run: Vo2maxOut | None
    vo2max_ride: Vo2maxOut | None
    races: list[RaceOut]


def _number(v: object) -> float | None:
    return v if isinstance(v, int | float) else None


def _vo2max(
    values: list[tuple[date, float | None]], source: Source, today: date, profile: Profile
) -> Vo2maxOut | None:
    best = newest(values, today)
    if best is None:
        return None
    day, value = best
    earlier = newest(values, today - timedelta(days=TREND_DAYS))
    rating, limits = None, None
    if profile.birth_date and profile.sex:
        rating, found = rate(value, profile.sex, profile.birth_date, today)
        limits = list(found)
    return Vo2maxOut(
        value=value,
        date=day,
        source=source,
        previous=Vo2maxEarlier(date=earlier[0], value=earlier[1]) if earlier else None,
        rating=rating,
        limits=limits,
    )


@router.get("/performance", response_model=PerformanceOut)
def performance(session: SessionDep, today: date) -> PerformanceOut:
    profile = get_profile(session)
    garmin = session.scalars(select(GarminDay)).all()
    run = _vo2max([(g.date, g.vo2max_run) for g in garmin], "Garmin", today, profile)
    ride = _vo2max([(g.date, g.vo2max_ride) for g in garmin], "Garmin", today, profile)
    oldest = today - timedelta(days=TREND_DAYS + VO2MAX_DAYS - 1)  # of an earlier value
    if run is None:
        rows = session.execute(
            select(WellnessDay.date, WellnessDay.raw_json).where(WellnessDay.date >= oldest)
        )
        values = [(d, _number(json.loads(raw).get("vo2max"))) for d, raw in rows]
        run = _vo2max(values, "intervals.icu", today, profile)
    races = race_times(thresholds(session, "run", today).threshold_pace)
    pace = run_pace_between(session, oldest, today - timedelta(days=TREND_DAYS))
    earlier = dict(race_times(pace))
    return PerformanceOut(
        vo2max_run=run,
        vo2max_ride=ride,
        races=[RaceOut(distance_m=d, seconds=s, previous_seconds=earlier.get(d)) for d, s in races],
    )


class Vo2maxPoint(BaseModel):
    date: date
    value: float


class Vo2maxHistoryOut(BaseModel):
    run: list[Vo2maxPoint]
    ride: list[Vo2maxPoint]


@router.get("/performance/vo2max", response_model=Vo2maxHistoryOut)
def vo2max_history(session: SessionDep) -> Vo2maxHistoryOut:
    raw = func.json_extract(WellnessDay.raw_json, "$.vo2max")
    run = {d: v for d, v in session.execute(select(WellnessDay.date, raw).where(raw > 0))}
    ride = {}
    for g in session.execute(select(GarminDay.date, GarminDay.vo2max_run, GarminDay.vo2max_ride)):
        if g.vo2max_run:  # Garmin before intervals.icu
            run[g.date] = g.vo2max_run
        if g.vo2max_ride:
            ride[g.date] = g.vo2max_ride
    return Vo2maxHistoryOut(
        run=[Vo2maxPoint(date=d, value=v) for d, v in sorted(run.items())],
        ride=[Vo2maxPoint(date=d, value=v) for d, v in sorted(ride.items())],
    )
