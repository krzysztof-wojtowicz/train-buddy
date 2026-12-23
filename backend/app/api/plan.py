from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import SessionDep
from app.api.load import ActivityRow, activity_rows
from app.domain.load import daily_series
from app.domain.plan import (
    PlanActivity,
    PlannedWorkout,
    PlanWeekPush,
    PlanWorkout,
    Status,
    check_forward,
    effective,
    event_body,
    match_day,
    projected_day_loads,
    push_ops,
    status,
    totals,
    week_push_state,
)
from app.domain.sports import Sport
from app.domain.workout_text import Estimate, estimate
from app.integrations.intervals import EventNotFound, IntervalsAuthError, IntervalsError

router = APIRouter()


class WorkoutIn(BaseModel):
    date: date
    sport_key: str
    name: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=4000)
    manual_duration_s: int | None = Field(default=None, gt=0)
    manual_load: int | None = Field(default=None, ge=0)


class WorkoutOut(WorkoutIn):
    id: int
    revision: int
    estimate: Estimate | None
    duration_s: int | None
    load: int | None
    pushed: bool


class ActivityRef(BaseModel):
    id: str
    name: str
    sport_key: str
    start_time: datetime
    utc_offset_s: int
    moving_time_s: int
    load: float
    load_method: str
    distance_m: float | None
    rpe: int | None
    feel: int | None


class WeekWorkout(WorkoutOut):
    status: Status
    activity: ActivityRef | None


class PlanDay(BaseModel):
    date: date
    load: float
    ctl: float
    atl: float
    tsb: float
    projected: bool
    workouts: list[WeekWorkout]
    unplanned: list[ActivityRef]


class Totals(BaseModel):
    moving_time_s: int
    load: float


class WeekOut(BaseModel):
    week_start: date
    push_state: Literal["empty", "pushed", "not_pushed"]
    pushed_at: datetime | None
    planned: Totals
    done: Totals
    days: list[PlanDay]


def _workout_out(w: PlannedWorkout) -> WorkoutOut:
    est = estimate(w.description)
    duration, load = effective(w.manual_duration_s, w.manual_load, est)
    return WorkoutOut(
        id=w.id,
        date=w.date,
        sport_key=w.sport_key,
        name=w.name,
        description=w.description,
        manual_duration_s=w.manual_duration_s,
        manual_load=w.manual_load,
        revision=w.revision,
        estimate=est,
        duration_s=duration,
        load=load,
        pushed=w.event_id is not None and w.revision == w.pushed_revision,
    )


def _ref(a: ActivityRow) -> ActivityRef:
    return ActivityRef(
        id=a.id,
        name=a.name,
        sport_key=a.sport_key,
        start_time=a.start,
        utc_offset_s=a.offset_s,
        moving_time_s=a.moving_s,
        load=a.load,
        load_method=a.method,
        distance_m=a.distance_m,
        rpe=a.rpe,
        feel=a.feel,
    )


def _live(session: SessionDep, workout_id: int) -> PlannedWorkout:
    w = session.get(PlannedWorkout, workout_id)
    if w is None or w.deleted:
        raise HTTPException(status_code=404, detail="Workout not found")
    return w


def _check_forward(stored: date | None, new: date, today: date) -> None:
    if (err := check_forward(stored, new, today)) is not None:
        raise HTTPException(status_code=422, detail=err)


def _check_sport(session: SessionDep, key: str) -> None:
    if session.get(Sport, key) is None:
        raise HTTPException(status_code=422, detail=f"Unknown sport: {key}")


@router.post("/plan/workouts", response_model=WorkoutOut, status_code=201)
def create_workout(body: WorkoutIn, today: date, session: SessionDep) -> WorkoutOut:
    _check_forward(None, body.date, today)
    _check_sport(session, body.sport_key)
    now = datetime.now(UTC)
    w = PlannedWorkout(**body.model_dump(), revision=1, created_at=now, updated_at=now)
    session.add(w)
    session.flush()
    return _workout_out(w)


@router.put("/plan/workouts/{workout_id}", response_model=WorkoutOut)
def update_workout(
    workout_id: int, body: WorkoutIn, today: date, session: SessionDep
) -> WorkoutOut:
    w = _live(session, workout_id)
    _check_forward(w.date, body.date, today)
    _check_sport(session, body.sport_key)
    for k, v in body.model_dump().items():
        setattr(w, k, v)
    w.revision += 1
    w.updated_at = datetime.now(UTC)
    return _workout_out(w)


@router.delete("/plan/workouts/{workout_id}", status_code=204)
def delete_workout(workout_id: int, session: SessionDep) -> None:
    w = _live(session, workout_id)
    if w.event_id is None:
        session.delete(w)
    else:  # tombstone until the push removes the intervals.icu event (design D1)
        w.deleted = True


class EstimateIn(BaseModel):
    description: str = Field(max_length=4000)


@router.post("/plan/estimate", response_model=Estimate | None)
def preview_estimate(body: EstimateIn) -> Estimate | None:
    return estimate(body.description)


@router.get("/plan/weeks/{monday}", response_model=WeekOut)
def get_week(monday: date, today: date, session: SessionDep) -> WeekOut:
    if monday.weekday() != 0:
        raise HTTPException(status_code=422, detail="Week must start on a Monday")
    sunday = monday + timedelta(days=6)
    sports = {s.key: s for s in session.scalars(select(Sport))}
    rows = session.scalars(
        select(PlannedWorkout)
        .where(
            PlannedWorkout.deleted.is_(False),
            PlannedWorkout.date >= min(monday, today),
            PlannedWorkout.date <= sunday,
        )
        .order_by(PlannedWorkout.id)
    ).all()
    acts_by_day: defaultdict[date, list[ActivityRow]] = defaultdict(list)
    done_loads: defaultdict[date, float] = defaultdict(float)
    for a in activity_rows(session):
        acts_by_day[a.day].append(a)
        done_loads[a.day] += a.load
    by_id = {a.id: a for acts in acts_by_day.values() for a in acts}

    outs: defaultdict[date, list[WeekWorkout]] = defaultdict(list)
    matched_ids: set[str] = set()
    open_loads: list[tuple[date, float]] = []
    days_rows: defaultdict[date, list[PlannedWorkout]] = defaultdict(list)
    for w in rows:
        days_rows[w.date].append(w)
    for day, ws in days_rows.items():
        base = {w.id: _workout_out(w) for w in ws}
        match = match_day(
            [
                PlanWorkout(w.id, w.sport_key, sports[w.sport_key].family, base[w.id].duration_s)
                for w in ws
            ],
            [
                PlanActivity(a.id, a.sport_key, sports[a.sport_key].family, a.start, a.moving_s)
                for a in acts_by_day[day]
            ],
        )
        for w in ws:
            act = by_id[match[w.id]] if w.id in match else None
            o = base[w.id]
            st = status(day, today, act.moving_s if act else None, o.duration_s)
            if act:
                matched_ids.add(act.id)
            if st == "planned" and o.load is not None:
                open_loads.append((day, o.load))
            if monday <= day:
                outs[day].append(
                    WeekWorkout(**o.model_dump(), status=st, activity=_ref(act) if act else None)
                )

    series = daily_series(projected_day_loads(done_loads, open_loads, today), monday, sunday)
    week_acts = [a for d in series for a in acts_by_day[d.date]]
    plan_s, plan_load = totals((w.duration_s, w.load) for ws in outs.values() for w in ws)
    done_s, done_load = totals((a.moving_s, a.load) for a in week_acts)
    pushed = session.get(PlanWeekPush, monday)
    return WeekOut(
        week_start=monday,
        push_state=week_push_state(_week_rows(session, monday), monday),
        pushed_at=pushed.pushed_at if pushed else None,
        planned=Totals(moving_time_s=plan_s, load=plan_load),
        done=Totals(moving_time_s=done_s, load=done_load),
        days=[
            PlanDay(
                date=d.date,
                load=round(d.load, 2),
                ctl=round(d.ctl, 2),
                atl=round(d.atl, 2),
                tsb=round(d.tsb, 2),
                projected=d.date >= today,
                workouts=outs[d.date],
                unplanned=[_ref(a) for a in acts_by_day[d.date] if a.id not in matched_ids],
            )
            for d in series
        ],
    )


class FailedOp(BaseModel):
    workout_id: int
    name: str
    detail: str


class PushOut(BaseModel):
    push_state: Literal["empty", "pushed", "not_pushed"]
    pushed_at: datetime | None
    failed: list[FailedOp]


def _week_rows(s: Session, monday: date) -> list[PlannedWorkout]:
    sunday = monday + timedelta(days=6)
    return list(
        s.scalars(
            select(PlannedWorkout)
            .where(
                PlannedWorkout.date.between(monday, sunday)
                | PlannedWorkout.pushed_date.between(monday, sunday)
            )
            .order_by(PlannedWorkout.id)
        )
    )


@router.post("/plan/weeks/{monday}/push", response_model=PushOut)
def push_week(monday: date, request: Request) -> PushOut:
    if monday.weekday() != 0:
        raise HTTPException(status_code=422, detail="Week must start on a Monday")
    client = request.app.state.intervals
    if client is None:
        raise HTTPException(status_code=409, detail="Sync is not configured")
    engine = request.app.state.engine
    with Session(engine) as s:
        ops = push_ops(_week_rows(s, monday), monday)
    failed: list[FailedOp] = []
    for op in ops:  # one short transaction per op: a failure keeps what was already sent
        with Session(engine) as s, s.begin():
            w = s.get(PlannedWorkout, op.workout_id)
            if w is None:  # row vanished since push_ops
                continue
            try:
                if op.kind == "delete":
                    try:
                        client.delete_event(w.event_id)
                    except EventNotFound:
                        pass  # already gone: the deletion counts as done
                    s.delete(w)
                    continue
                body = event_body(w, s.get_one(Sport, w.sport_key))
                if op.kind == "update":
                    try:
                        client.update_event(w.event_id, body)
                    except EventNotFound:
                        w.event_id = client.create_event(body)
                else:
                    w.event_id = client.create_event(body)
                w.pushed_revision, w.pushed_date = w.revision, w.date
            except IntervalsAuthError as e:
                raise HTTPException(
                    status_code=502, detail="intervals.icu rejected the credentials"
                ) from e
            except IntervalsError as e:
                failed.append(FailedOp(workout_id=w.id, name=w.name, detail=str(e)))
            except httpx.TransportError:  # message could carry the URL, so keep it generic
                failed.append(
                    FailedOp(workout_id=w.id, name=w.name, detail=f"{op.kind} -> network error")
                )
    with Session(engine) as s, s.begin():
        if not failed:
            now = datetime.now(UTC)
            if (row := s.get(PlanWeekPush, monday)) is None:
                s.add(PlanWeekPush(week_start=monday, pushed_at=now))
            else:
                row.pushed_at = now
        pushed = s.get(PlanWeekPush, monday)
        return PushOut(
            push_state=week_push_state(_week_rows(s, monday), monday),
            pushed_at=pushed.pushed_at if pushed else None,
            failed=failed,
        )
