from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime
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
    moving_time_s: int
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
    distance_m: float | None


class WeekOut(BaseModel):
    week_start: date
    moving_time_s: int
    load: float
    distance_m: float | None
    sports: list[SportOut]


@dataclass(frozen=True)
class ActivityRow:
    id: str
    name: str
    start: datetime
    offset_s: int
    day: date
    sport_key: str
    moving_s: int
    load: float
    method: str
    distance_m: float | None
    rpe: int | None
    feel: int | None
    workout_link: int | None


def activity_rows(session: SessionDep) -> list[ActivityRow]:
    """Every activity with its local day, effective sport and load (design D3, D5)."""
    q = (
        select(
            Activity.id,
            func.coalesce(ActivityAnnotation.name, Activity.name),
            Activity.start_time,
            Activity.utc_offset_s,
            Activity.source_load,
            Activity.source_load_method,
            Activity.moving_time_s,
            Activity.elapsed_time_s,
            Activity.source_rpe,
            Activity.distance_m,
            ActivityAnnotation.rpe,
            Activity.source_feel,
            ActivityAnnotation.feel,
            func.coalesce(ActivityAnnotation.sport_key, SportMapping.sport_key),
            ActivityAnnotation.workout_link,
        )
        .join(Activity.mapping)
        .outerjoin(Activity.annotation)
        .where(ActivityAnnotation.hidden.is_not(True))
    )
    rows = []
    for (
        id_,
        name,
        start,
        offset,
        src,
        method,
        moving,
        elapsed,
        src_rpe,
        distance,
        rpe,
        src_feel,
        feel,
        sport,
        link,
    ) in session.execute(q):
        eff_rpe = rpe if rpe is not None else src_rpe
        load, m = activity_load(src, method, eff_rpe, moving, elapsed)
        rows.append(
            ActivityRow(
                id_,
                name,
                start,
                offset,
                local_day(start, offset),
                sport,
                moving or 0,
                float(load),
                m,
                distance,
                eff_rpe,
                feel if feel is not None else src_feel,
                link,
            )
        )
    return rows


def _loads(session: SessionDep) -> list[tuple[date, str, int, float, float | None]]:
    return [(r.day, r.sport_key, r.moving_s, r.load, r.distance_m) for r in activity_rows(session)]


@router.get("/load/daily", response_model=list[DayOut])
def load_daily(session: SessionDep, start: date, end: date) -> list[DayOut]:
    if start > end or (end - start).days >= MAX_DAYS:
        raise HTTPException(status_code=422, detail=f"Range must be 1 to {MAX_DAYS} days")
    per_day: defaultdict[date, float] = defaultdict(float)
    moving: defaultdict[date, int] = defaultdict(int)
    for day, _, moving_s, load, _ in _loads(session):
        per_day[day] += load
        moving[day] += moving_s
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
                moving_time_s=moving[d.date],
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
            distance_m=w.distance_m,
            sports=[
                SportOut(
                    sport_key=s.sport_key,
                    moving_time_s=s.moving_time_s,
                    load=round(s.load, 2),
                    distance_m=s.distance_m,
                )
                for s in w.sports
            ],
        )
        for w in weekly_totals(_loads(session), until, count)
    ]
