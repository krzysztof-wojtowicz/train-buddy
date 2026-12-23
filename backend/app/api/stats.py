import json
from dataclasses import asdict
from datetime import date, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import SessionDep
from app.api.load import activity_rows
from app.api.plan import weeks as plan_weeks
from app.domain.sports import Sport
from app.domain.stats import StatsActivity, group_of, threshold_series, weekly_stats
from app.domain.training import Activity, WellnessDay, zones_from_payload

router = APIRouter()

MAX_WEEKS = 104


class GroupOut(BaseModel):
    group: str
    moving_time_s: int
    sessions: int
    distance_m: float | None
    ascent_m: float | None
    load: float
    hr_zones_s: list[int]


class PlanOut(BaseModel):
    planned: int
    done: int
    planned_s: int
    done_s: int


class StatsWeekOut(BaseModel):
    week_start: date
    moving_time_s: int
    sessions: int
    distance_m: float | None
    ascent_m: float | None
    load: float
    feel: float | None
    rpe: float | None
    groups: list[GroupOut]
    plan: PlanOut | None


class PointOut(BaseModel):
    date: date
    value: float


class ThresholdsOut(BaseModel):
    ftp: list[PointOut]
    eftp: list[PointOut]
    lthr: list[PointOut]
    threshold_pace: list[PointOut]


def _check(from_: date, to: date) -> None:
    monday = from_ - timedelta(days=from_.weekday())  # the weeks returned start there
    if to < from_ or (to - monday).days >= 7 * MAX_WEEKS:
        raise HTTPException(status_code=422, detail=f"Range must be 1 to {MAX_WEEKS} weeks")


def _plan(session: SessionDep, monday: date, count: int, today: date) -> dict[date, PlanOut]:
    out = {}
    for w in plan_weeks(session, monday, count, today):
        ws = [x for d in w.days if d.date <= today for x in d.workouts]
        if ws:
            kept = [x for x in ws if x.status in ("done", "modified")]
            out[w.week_start] = PlanOut(
                planned=len(ws),
                done=len(kept),
                planned_s=sum(x.duration_s or 0 for x in ws),
                done_s=sum(x.activity.moving_time_s for x in kept if x.activity),
            )
    return out


@router.get("/stats/weeks", response_model=list[StatsWeekOut])
def stats_weeks(
    session: SessionDep, from_: Annotated[date, Query(alias="from")], to: date, today: date
) -> list[StatsWeekOut]:
    _check(from_, to)
    families = {s.key: s.family for s in session.scalars(select(Sport))}
    rows = [a for a in activity_rows(session) if from_ <= a.day <= to]
    extra = {
        i: (e, zones_from_payload(json.loads(raw)).get("hr", []))
        for i, e, raw in session.execute(
            select(Activity.id, Activity.elevation_gain_m, Activity.raw_json).where(
                Activity.id.in_([a.id for a in rows])
            )
        )
    }
    stats = weekly_stats(
        (
            StatsActivity(
                a.day,
                group_of(a.sport_key, families.get(a.sport_key, "other")),
                a.moving_s,
                a.distance_m,
                extra[a.id][0],
                a.load,
                a.rpe,
                a.feel,
                [z["secs"] for z in extra[a.id][1]],
            )
            for a in rows
        ),
        from_,
        to,
    )
    monday = stats[-1].week_start
    plans = _plan(session, monday, len(stats), today)
    return [
        StatsWeekOut.model_validate(asdict(w) | {"plan": plans.get(w.week_start)}) for w in stats
    ]


@router.get("/stats/thresholds", response_model=ThresholdsOut)
def stats_thresholds(
    session: SessionDep, from_: Annotated[date, Query(alias="from")], to: date
) -> ThresholdsOut:
    _check(from_, to)
    families = {s.key: s.family for s in session.scalars(select(Sport))}
    rows = {a.id: a for a in activity_rows(session) if from_ <= a.day <= to}
    raws: list[tuple[Any, ...]] = [
        (rows[i].day, rows[i].start, families.get(rows[i].sport_key, "other"), json.loads(raw))
        for i, raw in session.execute(
            select(Activity.id, Activity.raw_json).where(Activity.id.in_(list(rows)))
        )
    ]
    wellness = [
        (w.date, json.loads(w.raw_json))
        for w in session.scalars(select(WellnessDay).where(WellnessDay.date.between(from_, to)))
    ]
    series = threshold_series(raws, wellness, from_, to)
    return ThresholdsOut(
        **{k: [PointOut(date=d, value=v) for d, v in s] for k, s in series.items()}
    )
