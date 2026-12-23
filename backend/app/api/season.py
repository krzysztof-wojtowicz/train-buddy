from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from typing import Annotated, Literal, Self

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import SessionDep
from app.api.load import activity_rows
from app.api.plan import _workout_out, thresholds
from app.domain.load import daily_series, weekly_totals
from app.domain.plan import PlannedWorkout
from app.domain.season import (
    SeasonEvent,
    WeekPlan,
    completion,
    iso_weeks,
    next_a_race,
    next_race,
    upcoming,
)
from app.domain.sports import Sport

router = APIRouter()


class EventIn(BaseModel):
    type: Literal["race", "trip", "camp", "illness", "other"]
    name: str = Field(min_length=1, max_length=120)
    start_date: date
    end_date: date
    priority: Literal["A", "B", "C"] | None = None
    note: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def _rules(self) -> Self:
        if (self.priority is not None) != (self.type == "race"):
            raise ValueError("Priority is required for races and only for races")
        if not 0 <= (self.end_date - self.start_date).days <= 365:
            raise ValueError("Range must be 1 to 366 days")
        return self


class EventOut(EventIn):
    id: int


def _event_out(e: SeasonEvent) -> EventOut:
    return EventOut(
        id=e.id,
        type=e.type,  # type: ignore[arg-type]
        name=e.name,
        start_date=e.start_date,
        end_date=e.end_date,
        priority=e.priority,  # type: ignore[arg-type]
        note=e.note,
    )


def _overlapping(session: Session, start: date, end: date) -> list[SeasonEvent]:
    return list(
        session.scalars(
            select(SeasonEvent)
            .where(SeasonEvent.start_date <= end, SeasonEvent.end_date >= start)
            .order_by(SeasonEvent.start_date, SeasonEvent.id)
        )
    )


def _event(session: Session, event_id: int) -> SeasonEvent:
    e = session.get(SeasonEvent, event_id)
    if e is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return e


@router.get("/season/events", response_model=list[EventOut])
def list_events(
    session: SessionDep,
    from_: Annotated[date | None, Query(alias="from")] = None,
    to: date | None = None,
) -> list[EventOut]:
    return [_event_out(e) for e in _overlapping(session, from_ or date.min, to or date.max)]


@router.post("/season/events", response_model=EventOut, status_code=201)
def create_event(body: EventIn, session: SessionDep) -> EventOut:
    now = datetime.now(UTC)
    e = SeasonEvent(**body.model_dump(), created_at=now, updated_at=now)
    session.add(e)
    session.flush()
    return _event_out(e)


@router.put("/season/events/{event_id}", response_model=EventOut)
def update_event(event_id: int, body: EventIn, session: SessionDep) -> EventOut:
    e = _event(session, event_id)
    for k, v in body.model_dump().items():
        setattr(e, k, v)
    e.updated_at = datetime.now(UTC)
    return _event_out(e)


@router.delete("/season/events/{event_id}", status_code=204)
def delete_event(event_id: int, session: SessionDep) -> None:
    session.delete(_event(session, event_id))


class WeekPlanIn(BaseModel):
    focus: str = Field(default="", max_length=60)
    target_time_s: int | None = Field(default=None, gt=0)
    note: str = Field(default="", max_length=500)


class WeekPlanOut(WeekPlanIn):
    week_start: date


@router.put("/season/weeks/{monday}", response_model=WeekPlanOut, responses={204: {}})
def save_week_plan(monday: date, body: WeekPlanIn, session: SessionDep) -> WeekPlanOut | Response:
    if monday.weekday() != 0:
        raise HTTPException(status_code=422, detail="Week must start on a Monday")
    row = session.get(WeekPlan, monday)
    if not (body.focus or body.target_time_s or body.note):
        if row:
            session.delete(row)
        return Response(status_code=204)
    if row is None:
        row = WeekPlan(week_start=monday)
        session.add(row)
    row.focus, row.target_time_s, row.note = body.focus, body.target_time_s, body.note
    row.updated_at = datetime.now(UTC)
    return WeekPlanOut(week_start=monday, **body.model_dump())


class Done(BaseModel):
    moving_time_s: int
    distance_m: float | None
    load: float


class SeasonWeek(BaseModel):
    week_start: date
    number: int
    plan: WeekPlanIn | None
    planned_load: float
    done: Done | None
    ctl: float | None


class SeasonOut(BaseModel):
    year: int
    weeks: list[SeasonWeek]
    events: list[EventOut]


def _planned_by_week(session: Session, start: date, end: date, today: date) -> dict[date, float]:
    """Summed effective load of the live workouts of each Monday-Sunday week."""
    rows = session.scalars(
        select(PlannedWorkout).where(
            PlannedWorkout.deleted.is_(False),
            PlannedWorkout.date >= start,
            PlannedWorkout.date <= end,
        )
    ).all()
    family = {s.key: s.family for s in session.scalars(select(Sport))}
    th = {f: thresholds(session, f, today) for f in {family[w.sport_key] for w in rows}}
    out: defaultdict[date, float] = defaultdict(float)
    for w in rows:
        out[w.date - timedelta(days=w.date.weekday())] += (
            _workout_out(w, th[family[w.sport_key]]).load or 0
        )
    return out


def _loads(
    session: Session,
) -> tuple[list[tuple[date, str, int, float, float | None]], dict[date, float]]:
    """Activity rows for weekly totals and the per-day loads, from one query."""
    rows = activity_rows(session)
    per_day: defaultdict[date, float] = defaultdict(float)
    for a in rows:
        per_day[a.day] += a.load
    return [(a.day, a.sport_key, a.moving_s, a.load, a.distance_m) for a in rows], per_day


class Fitness(BaseModel):
    ctl: float
    tsb: float
    ctl_change: float
    tsb_change: float


class WeekLoad(BaseModel):
    planned_load: float
    done_load: float


class SummaryOut(BaseModel):
    next_race: EventOut | None
    next_a_race: EventOut | None
    fitness: Fitness
    week: WeekLoad
    completion_pct: int | None
    upcoming: list[EventOut]


@router.get("/season/summary", response_model=SummaryOut)
def season_summary(today: date, session: SessionDep) -> SummaryOut:
    monday = today - timedelta(days=today.weekday())
    first = monday - timedelta(weeks=4)
    planned = _planned_by_week(session, first, monday + timedelta(days=6), today)
    loads, day_loads = _loads(session)
    done = {w.week_start: w.load for w in weekly_totals(loads, today, 5)}
    series = {d.date: d for d in daily_series(day_loads, today - timedelta(days=28), today)}
    now, before = series[today], series[today - timedelta(days=28)]
    events = list(session.scalars(select(SeasonEvent)))
    race, a_race = next_race(events, today), next_a_race(events, today)
    return SummaryOut(
        next_race=_event_out(race) if race else None,
        next_a_race=_event_out(a_race) if a_race else None,
        fitness=Fitness(
            ctl=round(now.ctl, 2),
            tsb=round(now.tsb, 2),
            ctl_change=round(now.ctl - before.ctl, 2),
            tsb_change=round(now.tsb - before.tsb, 2),
        ),
        week=WeekLoad(planned_load=round(planned[monday], 2), done_load=round(done[monday], 2)),
        completion_pct=completion(
            [(planned[m], done[m]) for m in (monday - timedelta(weeks=i) for i in range(1, 5))]
        ),
        upcoming=[_event_out(e) for e in upcoming(events, today)],
    )


@router.get("/season/{year}", response_model=SeasonOut)
def get_season(year: int, today: date, session: SessionDep) -> SeasonOut:
    try:
        mondays = iso_weeks(year)
    except ValueError:
        raise HTTPException(status_code=422, detail="Year out of range") from None
    last = mondays[-1] + timedelta(days=6)
    plans = {p.week_start: p for p in session.scalars(select(WeekPlan))}
    planned = _planned_by_week(session, mondays[0], last, today)
    shown = [m for m in mondays if m <= today]
    until = min(today, last)
    done = {}
    ctl = {}
    if shown:
        loads, day_loads = _loads(session)
        done = {w.week_start: w for w in weekly_totals(loads, until, len(shown))}
        ctl = {d.date: d.ctl for d in daily_series(day_loads, mondays[0], until)}
    weeks = []
    for i, m in enumerate(mondays, 1):
        p, d = plans.get(m), done.get(m)
        weeks.append(
            SeasonWeek(
                week_start=m,
                number=i,
                plan=WeekPlanIn(focus=p.focus, target_time_s=p.target_time_s, note=p.note)
                if p
                else None,
                planned_load=round(planned[m], 2),
                done=Done(
                    moving_time_s=d.moving_time_s, distance_m=d.distance_m, load=round(d.load, 2)
                )
                if d
                else None,
                ctl=round(ctl[min(m + timedelta(days=6), until)], 2) if d else None,
            )
        )
    return SeasonOut(
        year=year,
        weeks=weeks,
        events=[_event_out(e) for e in _overlapping(session, mondays[0], last)],
    )
