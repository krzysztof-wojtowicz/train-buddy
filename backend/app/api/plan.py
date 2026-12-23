import json
from collections import defaultdict
from collections.abc import Iterator
from dataclasses import replace
from datetime import UTC, date, datetime, time, timedelta
from typing import Annotated, Any, Literal

import httpx
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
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
    WorkoutTemplate,
    check_forward,
    event_body,
    match_day,
    projected_day_loads,
    push_ops,
    status,
    totals,
    week_push_state,
)
from app.domain.season import WeekPlan
from app.domain.sports import Sport, SportMapping
from app.domain.training import SOURCE, Activity, ActivityAnnotation, AthleteSettings
from app.domain.workout_steps import (
    Estimate,
    Steps,
    Thresholds,
    Zone,
    average_speed,
    estimate,
    pick_thresholds,
    zones,
)
from app.integrations.intervals import EventNotFound, IntervalsAuthError, IntervalsError

router = APIRouter()

AVERAGE_DAYS = 56


class WorkoutIn(BaseModel):
    date: date
    sport_key: str
    name: str = Field(min_length=1, max_length=200)
    note: str = Field(default="", max_length=4000)
    steps: Steps = []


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


class Done(BaseModel):
    moving_time_s: int
    load: float
    distance_m: float | None


class WeekPlanIn(BaseModel):
    focus: str = Field(default="", max_length=60)
    target_time_s: int | None = Field(default=None, gt=0)


class SportTotals(BaseModel):
    family: str
    done_s: int
    distance_m: float | None
    load: float
    planned_s: int


class WeekOut(BaseModel):
    week_start: date
    number: int
    plan: WeekPlanIn | None
    push_state: Literal["empty", "pushed", "not_pushed"]
    pushed_at: datetime | None
    planned: Totals
    done: Done
    sports: list[SportTotals]
    days: list[PlanDay]


_SETTING_KEYS = ("ftp", "lthr", "threshold_pace", "hr_zones", "power_zones", "pace_zones")


def _settings(session: Session, family: str) -> dict[str, Any]:
    """The stored sport settings entry of the family, or empty (design D3)."""
    row = session.get(AthleteSettings, 1)
    if row is None:
        return {}
    families = {
        r[0]: r[1]
        for r in session.execute(
            select(SportMapping.external_type, Sport.family)
            .join(Sport, Sport.key == SportMapping.sport_key)
            .where(SportMapping.source == SOURCE)
        )
    }
    entries = json.loads(row.raw_json)
    for entry in entries if isinstance(entries, list) else []:
        if not isinstance(entry, dict) or not isinstance(entry.get("types"), list):
            continue
        # the family of an entry is that of the first of its types we map
        if next((families[t] for t in entry["types"] if t in families), None) == family:
            return {k: v for k in _SETTING_KEYS if _numeric(v := entry.get(k))}
    return {}


def _numeric(v: Any) -> bool:
    """A non-zero number, or a list of numbers; anything else counts as unknown."""
    if isinstance(v, list):
        return bool(v) and all(_numeric(x) for x in v)
    return isinstance(v, int | float) and not isinstance(v, bool) and v != 0


def thresholds(session: Session, family: str, today: date) -> Thresholds:
    """Stored settings of the family, then the newest visible activity reporting each value."""
    sport = func.coalesce(ActivityAnnotation.sport_key, SportMapping.sport_key)
    q = (
        select(Activity.raw_json, Activity.start_time, Activity.distance_m, Activity.moving_time_s)
        .join(Activity.mapping)
        .outerjoin(Activity.annotation)
        .join(Sport, Sport.key == sport)
        .where(ActivityAnnotation.hidden.is_not(True), Sport.family == family)
        .order_by(Activity.start_time.desc())
    )
    since = datetime.combine(today - timedelta(days=AVERAGE_DAYS), time.min, UTC)
    rows = iter(session.execute(q))  # streamed, newest first
    speeds: list[tuple[float | None, float | None]] = []

    def payloads() -> Iterator[dict[str, Any]]:
        for r in rows:
            if r.start_time >= since:
                speeds.append((r[2], r[3]))
            yield json.loads(r.raw_json)

    th = pick_thresholds(payloads())  # stops once every value is found
    for r in rows:  # the rest of the 8-week window
        if r.start_time < since:
            break
        speeds.append((r[2], r[3]))
    given: dict[str, Any] = {
        k: tuple(v) if isinstance(v, list) else v for k, v in _settings(session, family).items()
    }
    return replace(th, average_speed=average_speed(speeds), **given)


def _workout_out(w: PlannedWorkout, th: Thresholds) -> WorkoutOut:
    est = estimate(w.steps, th)
    return WorkoutOut(
        id=w.id,
        date=w.date,
        sport_key=w.sport_key,
        name=w.name,
        note=w.note,
        steps=w.steps,
        revision=w.revision,
        estimate=est,
        duration_s=est.duration_s if est else None,
        load=est.load if est else None,
        pushed=w.event_id is not None and w.revision == w.pushed_revision,
    )


def _out(session: Session, w: PlannedWorkout, today: date) -> WorkoutOut:
    return _workout_out(w, thresholds(session, session.get_one(Sport, w.sport_key).family, today))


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


def _place(session: Session, w: PlannedWorkout, position: int | None) -> None:
    """Renumber w's day 0..n-1 with w at `position` (last when None), design D10."""
    others = list(
        session.scalars(
            select(PlannedWorkout)
            .where(
                PlannedWorkout.date == w.date,
                PlannedWorkout.deleted.is_(False),
                PlannedWorkout.id != w.id,
            )
            .order_by(PlannedWorkout.position, PlannedWorkout.id)
        )
    )
    others.insert(len(others) if position is None else position, w)
    for i, x in enumerate(others):
        x.position = i


@router.post("/plan/workouts", response_model=WorkoutOut, status_code=201)
def create_workout(body: WorkoutIn, today: date, session: SessionDep) -> WorkoutOut:
    _check_forward(None, body.date, today)
    _check_sport(session, body.sport_key)
    now = datetime.now(UTC)
    w = PlannedWorkout(**dict(body), revision=1, created_at=now, updated_at=now)
    session.add(w)
    session.flush()
    _place(session, w, None)
    return _out(session, w, today)


@router.put("/plan/workouts/{workout_id}", response_model=WorkoutOut)
def update_workout(
    workout_id: int,
    body: WorkoutIn,
    today: date,
    session: SessionDep,
    position: Annotated[int | None, Query(ge=0)] = None,
) -> WorkoutOut:
    w = _live(session, workout_id)
    _check_forward(w.date, body.date, today)
    _check_sport(session, body.sport_key)
    moved = body.date != w.date
    changed = any(getattr(w, k) != v for k, v in dict(body).items())
    for k, v in dict(body).items():
        setattr(w, k, v)
    session.flush()
    if moved or position is not None:
        _place(session, w, position)
    if changed:  # a pure reorder is not pushed content (design D10)
        w.revision += 1
        w.updated_at = datetime.now(UTC)
    return _out(session, w, today)


@router.delete("/plan/workouts/{workout_id}", status_code=204)
def delete_workout(workout_id: int, session: SessionDep) -> None:
    w = _live(session, workout_id)
    if w.event_id is None:
        session.delete(w)
    else:  # tombstone until the push removes the intervals.icu event (design D1)
        w.deleted = True


class EstimateIn(BaseModel):
    sport_key: str
    steps: Steps


def _family_thresholds(session: SessionDep, sport_key: str, today: date | None) -> Thresholds:
    _check_sport(session, sport_key)
    family = session.get_one(Sport, sport_key).family
    return thresholds(session, family, today or datetime.now(UTC).date())


@router.post("/plan/estimate", response_model=Estimate | None)
def preview_estimate(
    body: EstimateIn, session: SessionDep, today: date | None = None
) -> Estimate | None:
    return estimate(body.steps, _family_thresholds(session, body.sport_key, today))


class ZonesOut(BaseModel):
    hr: list[Zone]
    power: list[Zone]
    pace: list[Zone]
    lthr: float | None
    ftp: float | None
    threshold_pace: float | None


@router.get("/plan/zones", response_model=ZonesOut)
def get_zones(sport_key: str, session: SessionDep, today: date | None = None) -> ZonesOut:
    th = _family_thresholds(session, sport_key, today)
    return ZonesOut(**zones(th), lthr=th.lthr, ftp=th.ftp, threshold_pace=th.threshold_pace)


FAMILIES = ["run", "ride", "swim", "gym", "racket", "target", "other"]


class TemplateIn(BaseModel):
    sport_key: str
    name: str = Field(min_length=1, max_length=200)
    note: str = Field(default="", max_length=4000)
    steps: Steps = []


class TemplateOut(TemplateIn):
    id: int


@router.get("/plan/templates", response_model=list[TemplateOut])
def list_templates(session: SessionDep) -> list[WorkoutTemplate]:
    family = {s.key: s.family for s in session.scalars(select(Sport))}
    rows = session.scalars(select(WorkoutTemplate)).all()
    return sorted(
        rows,
        key=lambda t: (
            FAMILIES.index(f) if (f := family[t.sport_key]) in FAMILIES else len(FAMILIES),
            t.name.lower(),
        ),
    )


@router.post("/plan/templates", response_model=TemplateOut, status_code=201)
def create_template(body: TemplateIn, session: SessionDep) -> WorkoutTemplate:
    _check_sport(session, body.sport_key)
    t = WorkoutTemplate(**dict(body), created_at=datetime.now(UTC))
    session.add(t)
    session.flush()
    return t


@router.delete("/plan/templates/{template_id}", status_code=204)
def delete_template(template_id: int, session: SessionDep) -> None:
    t = session.get(WorkoutTemplate, template_id)
    if t is None:
        raise HTTPException(status_code=404, detail="Template not found")
    session.delete(t)


def weeks(session: Session, first: date, count: int, today: date) -> list[WeekOut]:
    """`count` consecutive weeks from the Monday `first`, with one activity scan (design D1)."""
    last = first + timedelta(days=7 * count - 1)
    sports = {s.key: s for s in session.scalars(select(Sport))}
    rows = session.scalars(
        select(PlannedWorkout)
        .where(
            PlannedWorkout.deleted.is_(False),
            PlannedWorkout.date >= min(first, today),
            PlannedWorkout.date <= last,
        )
        .order_by(PlannedWorkout.position, PlannedWorkout.id)
    ).all()
    th = {f: thresholds(session, f, today) for f in {sports[w.sport_key].family for w in rows}}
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
        base = {w.id: _workout_out(w, th[sports[w.sport_key].family]) for w in ws}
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
            outs[day].append(
                WeekWorkout(**o.model_dump(), status=st, activity=_ref(act) if act else None)
            )

    series = daily_series(projected_day_loads(done_loads, open_loads, today), first, last)
    plans = {
        p.week_start: p
        for p in session.scalars(select(WeekPlan).where(WeekPlan.week_start.between(first, last)))
    }
    result = []
    for i in range(count):
        monday = first + timedelta(days=7 * i)
        days = series[7 * i : 7 * i + 7]
        week_acts = [a for d in days for a in acts_by_day[d.date]]
        week_ws = [w for d in days for w in outs[d.date]]
        plan_s, plan_load = totals((w.duration_s, w.load) for w in week_ws)
        done_s, done_load = totals((a.moving_s, a.load) for a in week_acts)
        pushed = session.get(PlanWeekPush, monday)
        p = plans.get(monday)
        result.append(
            WeekOut(
                week_start=monday,
                number=monday.isocalendar().week,
                plan=WeekPlanIn(focus=p.focus, target_time_s=p.target_time_s) if p else None,
                push_state=week_push_state(_week_rows(session, monday), monday),
                pushed_at=pushed.pushed_at if pushed else None,
                planned=Totals(moving_time_s=plan_s, load=plan_load),
                done=Done(moving_time_s=done_s, load=done_load, distance_m=_distance(week_acts)),
                sports=_sports(week_acts, week_ws, {k: s.family for k, s in sports.items()}),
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
                    for d in days
                ],
            )
        )
    return result


def _distance(acts: list[ActivityRow]) -> float | None:
    known = [a.distance_m for a in acts if a.distance_m is not None]
    return sum(known) if known else None


def _sports(
    acts: list[ActivityRow], workouts: list[WeekWorkout], family: dict[str, str]
) -> list[SportTotals]:
    out = []
    for f in {family[x.sport_key] for x in acts} | {family[w.sport_key] for w in workouts}:
        done = [a for a in acts if family[a.sport_key] == f]
        planned_s = sum(w.duration_s or 0 for w in workouts if family[w.sport_key] == f)
        done_s = sum(a.moving_s for a in done)
        if done_s + planned_s:
            load = round(sum(a.load for a in done), 2)
            out.append(
                SportTotals(
                    family=f,
                    done_s=done_s,
                    distance_m=_distance(done),
                    load=load,
                    planned_s=planned_s,
                )
            )
    return sorted(out, key=lambda t: (-(t.done_s + t.planned_s), t.family))


@router.get("/plan/weeks", response_model=list[WeekOut])
def get_weeks(
    from_: Annotated[date, Query(alias="from")],
    today: date,
    session: SessionDep,
    count: Annotated[int, Query(ge=1, le=12)] = 1,
) -> list[WeekOut]:
    if from_.weekday() != 0:
        raise HTTPException(status_code=422, detail="Week must start on a Monday")
    return weeks(session, from_, count, today)


@router.get("/plan/weeks/{monday}", response_model=WeekOut)
def get_week(monday: date, today: date, session: SessionDep) -> WeekOut:
    if monday.weekday() != 0:
        raise HTTPException(status_code=422, detail="Week must start on a Monday")
    return weeks(session, monday, 1, today)[0]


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
    cache: dict[str, Thresholds] = {}  # once per family (design D3)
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
                sport = s.get_one(Sport, w.sport_key)
                if sport.family not in cache:
                    cache[sport.family] = thresholds(s, sport.family, datetime.now(UTC).date())
                body = event_body(w, sport, cache[sport.family])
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
