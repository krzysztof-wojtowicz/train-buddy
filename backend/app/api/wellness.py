import json
from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import SessionDep
from app.domain.recovery import hrv_range, latest_sleep, newest, window_stats
from app.domain.training import GarminDay, WellnessDay

router = APIRouter()

WINDOW_DAYS = 60
MAX_DAYS = 366


class SleepOut(BaseModel):
    date: date
    seconds: int
    score: float | None


class HrvRangeOut(BaseModel):
    low: float
    high: float
    source: Literal["Garmin", "baseline"]


class RecoveryOut(BaseModel):
    hrv: float | None
    resting_hr: float | None
    sleep_7d_s: float | None
    hrv_range: HrvRangeOut | None
    hrv_7d: float | None
    hrv_mean_60d: float | None
    hrv_sd_60d: float | None
    rhr_7d: float | None
    rhr_mean_60d: float | None
    rhr_sd_60d: float | None
    sleep: SleepOut | None


@router.get("/wellness/recovery", response_model=RecoveryOut)
def recovery(session: SessionDep, today: date) -> RecoveryOut:
    rows = {
        w.date: w
        for w in session.scalars(
            select(WellnessDay).where(
                WellnessDay.date.between(today - timedelta(days=WINDOW_DAYS - 1), today)
            )
        )
    }
    days = [today - timedelta(days=i) for i in range(WINDOW_DAYS - 1, -1, -1)]
    hrvs = [rows[d].hrv if d in rows else None for d in days]
    rhrs = [rows[d].resting_hr if d in rows else None for d in days]
    hrv, hrv_mean, hrv_sd = window_stats(hrvs)
    rhr, rhr_mean, rhr_sd = window_stats(rhrs)
    nights = [rows[d].sleep_s if d in rows else None for d in days]
    garmin = session.execute(select(GarminDay.date, GarminDay.hrv_low, GarminDay.hrv_high))
    normal = hrv_range([(d, low, high) for d, low, high in garmin], hrv_mean, hrv_sd, today)
    s = latest_sleep({d: (w.sleep_s, w.sleep_score) for d, w in rows.items()}, today)
    return RecoveryOut(
        hrv=newest(hrvs),
        resting_hr=newest(rhrs),
        sleep_7d_s=window_stats([None if n is None else float(n) for n in nights])[0],
        hrv_range=HrvRangeOut(**normal._asdict()) if normal else None,
        hrv_7d=hrv,
        hrv_mean_60d=hrv_mean,
        hrv_sd_60d=hrv_sd,
        rhr_7d=rhr,
        rhr_mean_60d=rhr_mean,
        rhr_sd_60d=rhr_sd,
        sleep=SleepOut(date=s[0], seconds=s[1], score=s[2]) if s else None,
    )


class WellnessPoint(BaseModel):
    date: date
    hrv: float | None
    resting_hr: float | None
    sleep_s: int | None
    sleep_score: float | None
    sleep_quality: int | None
    steps: int | None
    floors: int | None


@router.get("/wellness/series", response_model=list[WellnessPoint])
def series(
    session: SessionDep,
    start: Annotated[date, Query(alias="from")],
    end: Annotated[date, Query(alias="to")],
) -> list[WellnessPoint]:
    if end < start or (end - start).days >= MAX_DAYS:
        raise HTTPException(status_code=422, detail=f"Range must be 1 to {MAX_DAYS} days")
    out = []
    for w in session.scalars(
        select(WellnessDay).where(WellnessDay.date.between(start, end)).order_by(WellnessDay.date)
    ):
        raw = json.loads(w.raw_json)
        out.append(
            WellnessPoint(
                date=w.date,
                hrv=w.hrv,
                resting_hr=w.resting_hr,
                sleep_s=w.sleep_s,
                sleep_score=w.sleep_score,
                sleep_quality=raw.get("sleepQuality"),
                steps=raw.get("steps"),
                floors=raw.get("floorsClimbed"),
            )
        )
    return out
