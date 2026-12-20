from collections import defaultdict
from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, select

from app.api.deps import SessionDep
from app.domain.load import activity_load, daily_series, local_day, weekly_totals
from app.domain.sports import SportMapping
from app.domain.training import Activity, ActivityAnnotation, WellnessDay

router = APIRouter()

MAX_DAYS = 400


class DayOut(BaseModel):
    date: date
    load: float
    ctl: float
    atl: float
    tsb: float
    hrv: float | None
    resting_hr: float | None
    sleep_s: int | None


class SportOut(BaseModel):
    sport_key: str
    moving_time_s: int
    load: float


class WeekOut(BaseModel):
    week_start: date
    moving_time_s: int
    load: float
    sports: list[SportOut]


def _loads(session: SessionDep) -> list[tuple[date, str, int, float]]:
    """(local day, effective sport, moving seconds, load) for every activity (design D3)."""
    q = (
        select(
            Activity.start_time,
            Activity.utc_offset_s,
            Activity.source_load,
            Activity.source_load_method,
            Activity.moving_time_s,
            Activity.elapsed_time_s,
            Activity.source_rpe,
            ActivityAnnotation.rpe,
            func.coalesce(ActivityAnnotation.sport_key, SportMapping.sport_key),
        )
        .join(Activity.mapping)
        .outerjoin(Activity.annotation)
    )
    rows = []
    for start, offset, src, method, moving, elapsed, src_rpe, rpe, sport in session.execute(q):
        eff_rpe = rpe if rpe is not None else src_rpe
        load, _ = activity_load(src, method, eff_rpe, moving, elapsed)
        rows.append((local_day(start, offset), sport, moving or 0, float(load)))
    return rows


@router.get("/load/daily", response_model=list[DayOut])
def load_daily(session: SessionDep, start: date, end: date) -> list[DayOut]:
    if start > end or (end - start).days >= MAX_DAYS:
        raise HTTPException(status_code=422, detail=f"Range must be 1 to {MAX_DAYS} days")
    per_day: defaultdict[date, float] = defaultdict(float)
    for day, _, _, load in _loads(session):
        per_day[day] += load
    wellness = {
        w.date: w
        for w in session.scalars(select(WellnessDay).where(WellnessDay.date.between(start, end)))
    }
    out = []
    for d in daily_series(per_day, start, end):
        w = wellness.get(d.date)
        out.append(
            DayOut(
                date=d.date,
                load=round(d.load, 2),
                ctl=round(d.ctl, 2),
                atl=round(d.atl, 2),
                tsb=round(d.tsb, 2),
                hrv=w.hrv if w else None,
                resting_hr=w.resting_hr if w else None,
                sleep_s=w.sleep_s if w else None,
            )
        )
    return out


@router.get("/load/weeks", response_model=list[WeekOut])
def load_weeks(
    session: SessionDep, until: date, count: Annotated[int, Query(ge=1, le=52)] = 8
) -> list[WeekOut]:
    return [
        WeekOut(
            week_start=w.week_start,
            moving_time_s=w.moving_time_s,
            load=round(w.load, 2),
            sports=[
                SportOut(
                    sport_key=s.sport_key, moving_time_s=s.moving_time_s, load=round(s.load, 2)
                )
                for s in w.sports
            ],
        )
        for w in weekly_totals(_loads(session), until, count)
    ]
