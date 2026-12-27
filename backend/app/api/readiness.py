from datetime import date, timedelta

from fastapi import APIRouter
from pydantic import BaseModel

from app.api import season, wellness
from app.api.deps import SessionDep
from app.domain import readiness
from app.domain.check_in import CheckIn
from app.domain.load import daily_series

router = APIRouter()


class PartsOut(BaseModel):
    hrv: int | None
    sleep: int | None
    load: int | None
    rhr: int | None
    check_in: int | None


class ReadinessOut(BaseModel):
    date: date
    score: int | None
    level: readiness.Level | None
    provisional: bool
    parts: PartsOut


@router.get("/readiness", response_model=ReadinessOut)
def get_readiness(session: SessionDep, today: date) -> ReadinessOut:
    r = wellness.recovery(session, today)
    normal = r.hrv_range
    # Yesterday's form, so that training recorded today leaves the score alone.
    yesterday = today - timedelta(days=1)
    loads = season._loads(session)[1]
    form = (
        daily_series(loads, yesterday, yesterday)[0].tsb
        if any(d <= yesterday for d in loads)
        else None
    )
    c = session.get(CheckIn, today)
    parts = readiness.Parts(
        hrv=readiness.hrv_part(r.hrv_7d, normal.low, normal.high)
        if r.hrv_7d is not None and normal
        else None,
        sleep=readiness.sleep_part(r.sleep.score, r.sleep.seconds) if r.sleep else None,
        load=None if form is None else readiness.load_part(form),
        rhr=None
        if r.rhr_7d is None or r.rhr_mean_60d is None
        else readiness.rhr_part(r.rhr_7d - r.rhr_mean_60d),
        check_in=readiness.check_in_part(c.energy, c.soreness, c.stress, c.mood) if c else None,
    )
    ill = any(e.type == "illness" for e in season.list_events(session, today, today))
    score = readiness.total(parts, ill=ill)
    return ReadinessOut(
        date=today,
        score=score,
        level=readiness.level(score),
        provisional=readiness.provisional(parts),
        parts=PartsOut(**{k: None if v is None else round(v) for k, v in vars(parts).items()}),
    )
