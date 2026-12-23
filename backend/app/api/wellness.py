import json
from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import SessionDep
from app.domain.recovery import latest_sleep, window_stats
from app.domain.training import WellnessDay

router = APIRouter()

WINDOW_DAYS = 60
MAX_DAYS = 366


class SleepOut(BaseModel):
    date: date
    seconds: int
    score: float | None


class RecoveryOut(BaseModel):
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
    hrv, hrv_mean, hrv_sd = window_stats([rows[d].hrv if d in rows else None for d in days])
    rhr, rhr_mean, rhr_sd = window_stats([rows[d].resting_hr if d in rows else None for d in days])
    s = latest_sleep({d: (w.sleep_s, w.sleep_score) for d, w in rows.items()}, today)
    return RecoveryOut(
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
