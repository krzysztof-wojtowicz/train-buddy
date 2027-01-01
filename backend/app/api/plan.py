import threading
from collections import defaultdict
from collections.abc import Mapping
from datetime import UTC, date, datetime, timedelta
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import Engine, select, update
from sqlalchemy.orm import Session

from app.api.check_in import CheckInOut, check_ins
from app.api.deps import SessionDep
from app.api.load import ActivityRow, activity_rows
from app.api.segments import PlanMatchOut, ProfileSegment, Stored
from app.db.engine import read_session
from app.db.thresholds import thresholds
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
from app.domain.sports import Sport
from app.domain.training import ActivityAnnotation
from app.domain.workout_steps import (
    Estimate,
    Steps,
    Thresholds,
    Zone,
    estimate,
    zones,
)
from app.integrations.intervals import (
    EventNotFound,
    IntervalsAuthError,
    IntervalsClient,
    IntervalsError,
)

router = APIRouter()
# One push at a time: an overlapping one would send the same changes again.
_push_lock = threading.Lock()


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
    profile: list[ProfileSegment]
    plan_match: PlanMatchOut | None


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
    check_in: CheckInOut | None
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


def known_duration(w: WorkoutOut) -> int | None:
    """A distance step without a known speed leaves the total unknown."""
    if w.estimate and any(s.duration_s is None for s in w.estimate.segments):
        return None
    return w.duration_s


def _out(session: Session, w: PlannedWorkout, today: date) -> WorkoutOut:
    return _workout_out(w, thresholds(session, session.get_one(Sport, w.sport_key).family, today))


def _ref(
    a: ActivityRow, profile: list[ProfileSegment], plan_match: PlanMatchOut | None = None
) -> ActivityRef:
    return ActivityRef(
        profile=profile,
        plan_match=plan_match,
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


def clear_links(session: Session, workout_id: int) -> None:
    """Back to automatic matching; SQLite may give a deleted workout's ID to a new one."""
    session.execute(
        update(ActivityAnnotation)
        .where(ActivityAnnotation.workout_link == workout_id)
        .values(workout_link=None)
    )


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


def add_workout(session: Session, body: WorkoutIn, now: datetime) -> PlannedWorkout:
    """Store a checked workout at the end of its day."""
    w = PlannedWorkout(**dict(body), revision=1, created_at=now, updated_at=now)
    session.add(w)
    session.flush()
    _place(session, w, None)
    return w


@router.post("/plan/workouts", response_model=WorkoutOut, status_code=201)
def create_workout(body: WorkoutIn, today: date, session: SessionDep) -> WorkoutOut:
    _check_forward(None, body.date, today)
    _check_sport(session, body.sport_key)
    return _out(session, add_workout(session, body, datetime.now(UTC)), today)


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


class NoteIn(BaseModel):
    note: str = Field(max_length=4000)


@router.put("/plan/workouts/{workout_id}/note", response_model=WorkoutOut)
def update_note(workout_id: int, body: NoteIn, today: date, session: SessionDep) -> WorkoutOut:
    """Also of a past workout, which is otherwise read-only (first-days-fixes design D3)."""
    w = _live(session, workout_id)
    if body.note != w.note:
        w.note = body.note
        if w.date >= today:  # a past note stays in the app: nothing to push
            w.revision += 1
            w.updated_at = datetime.now(UTC)
    return _out(session, w, today)


@router.delete("/plan/workouts/{workout_id}", status_code=204)
def delete_workout(workout_id: int, session: SessionDep) -> None:
    w = _live(session, workout_id)
    clear_links(session, workout_id)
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


FAMILIES = ["run", "ride", "swim", "gym", "racket", "target", "winter", "other"]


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


def match_rows(
    ws: list[PlannedWorkout],
    acts: list[ActivityRow],
    sports: Mapping[str, Sport],
    durations: Mapping[int, int | None],
) -> dict[int, str]:
    """The workouts and activities of one day: workout id -> activity id."""
    return match_day(
        [PlanWorkout(w.id, w.sport_key, sports[w.sport_key].family, durations[w.id]) for w in ws],
        [
            PlanActivity(
                a.id, a.sport_key, sports[a.sport_key].family, a.start, a.moving_s, a.workout_link
            )
            for a in acts
        ],
    )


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
    stored = Stored(
        session, [a.id for d, acts in acts_by_day.items() if first <= d <= last for a in acts]
    )

    outs: defaultdict[date, list[WeekWorkout]] = defaultdict(list)
    matched_ids: set[str] = set()
    open_loads: list[tuple[date, float]] = []
    days_rows: defaultdict[date, list[PlannedWorkout]] = defaultdict(list)
    for w in rows:
        days_rows[w.date].append(w)
    for day, ws in days_rows.items():
        base = {w.id: _workout_out(w, th[sports[w.sport_key].family]) for w in ws}
        durations = {id_: o.duration_s for id_, o in base.items()}
        match = match_rows(ws, acts_by_day[day], sports, durations)
        for w in ws:
            act = by_id[match[w.id]] if w.id in match else None
            o = base[w.id]
            st = status(day, today, act.moving_s if act else None, o.duration_s)
            ref = None
            if act:
                matched_ids.add(act.id)
                planned = o.estimate.segments if o.estimate else ()
                ref = _ref(
                    act,
                    stored.profile(act.id, planned),
                    stored.match(act.id, planned, o.name),
                )
            if st == "planned" and o.load is not None:
                open_loads.append((day, o.load))
            outs[day].append(WeekWorkout(**o.model_dump(), status=st, activity=ref))

    series = daily_series(projected_day_loads(done_loads, open_loads, today), first, last)
    plans = {
        p.week_start: p
        for p in session.scalars(select(WeekPlan).where(WeekPlan.week_start.between(first, last)))
    }
    checks = {c.date: c for c in check_ins(session, first, last)}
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
                push_state=week_push_state(_week_rows(session, monday), monday, today),
                pushed_at=pushed.pushed_at if pushed else None,
                planned=Totals(moving_time_s=plan_s, load=plan_load),
                done=Done(moving_time_s=done_s, load=done_load, distance_m=_distance(week_acts)),
                sports=_sports(week_acts, week_ws, {k: s.family for k, s in sports.items()}),
                days=[
                    PlanDay(
                        date=d.date,
                        check_in=checks.get(d.date),
                        load=round(d.load, 2),
                        ctl=round(d.ctl, 2),
                        atl=round(d.atl, 2),
                        tsb=round(d.tsb, 2),
                        projected=d.date >= today,
                        workouts=outs[d.date],
                        unplanned=[
                            _ref(a, stored.profile(a.id))
                            for a in acts_by_day[d.date]
                            if a.id not in matched_ids
                        ],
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
def push_week(monday: date, today: date, request: Request) -> PushOut:
    state = request.app.state
    return push(state.engine, state.intervals, monday, today, state.settings.env)


def _delete_event(client: IntervalsClient, event_id: str) -> None:
    try:
        client.delete_event(event_id)
    except EventNotFound:
        pass  # already gone: the deletion counts as done


def _send_event(client: IntervalsClient, event_id: str | None, body: dict[str, object]) -> str:
    if event_id is not None:
        try:
            client.update_event(event_id, body)
            return event_id
        except EventNotFound:
            pass  # deleted by hand: create it again
    return client.create_event(body)


def push(
    engine: Engine,
    client: IntervalsClient | None,
    monday: date,
    today: date,
    env: Literal["dev", "prod"],
) -> PushOut:
    """Send a week to intervals.icu; shared by the route and the MCP tool."""
    if monday.weekday() != 0:
        raise HTTPException(status_code=422, detail="Week must start on a Monday")
    if client is None:
        raise HTTPException(status_code=409, detail="Sync is not configured")
    if env != "prod":  # dev shares the real intervals.icu calendar with production
        raise HTTPException(status_code=409, detail="Pushing works only in production")
    with _push_lock:  # callers hold no transaction here, so a waiting push blocks no save
        return _push(engine, client, monday, today)


def _push(engine: Engine, client: IntervalsClient, monday: date, today: date) -> PushOut:
    with read_session(engine) as s:
        ops = push_ops(_week_rows(s, monday), monday, today)
    failed: list[FailedOp] = []
    cache: dict[str, Thresholds] = {}  # once per family (design D3)
    for op in ops:  # each op is stored on its own: a failure keeps what was already sent
        with read_session(engine) as s:
            sent = s.get(PlannedWorkout, op.workout_id)
            if sent is None:  # row vanished since push_ops
                continue
            if op.kind != "delete":
                sport = s.get_one(Sport, sent.sport_key)
                if sport.family not in cache:
                    cache[sport.family] = thresholds(s, sport.family, datetime.now(UTC).date())
                body = event_body(sent, sport, cache[sport.family])
        try:  # no transaction is open while intervals.icu answers (design D2)
            if op.kind == "delete":
                assert sent.event_id  # push_ops: a delete has an event
                _delete_event(client, sent.event_id)
                with Session(engine) as s, s.begin():
                    if (w := s.get(PlannedWorkout, sent.id)) is not None:
                        s.delete(w)
                continue
            event_id = _send_event(client, sent.event_id, body)
            with Session(engine) as s, s.begin():
                w = s.get(PlannedWorkout, sent.id)
                # created_at too: SQLite gives a new row the ID of a deleted last one
                gone = w is None or w.created_at != sent.created_at
                if w is not None and not gone:
                    w.event_id = event_id
                    w.pushed_revision, w.pushed_date = sent.revision, sent.date
            if gone:
                # shortcut: if this fails it is reported under `failed` but never retried, store
                # orphaned event IDs if that ever happens
                _delete_event(client, event_id)
        except IntervalsAuthError as e:
            raise HTTPException(
                status_code=502, detail="intervals.icu rejected the credentials"
            ) from e
        except IntervalsError as e:
            failed.append(FailedOp(workout_id=sent.id, name=sent.name, detail=str(e)))
        except httpx.TransportError:  # message could carry the URL, so keep it generic
            failed.append(
                FailedOp(workout_id=sent.id, name=sent.name, detail=f"{op.kind} -> network error")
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
            push_state=week_push_state(_week_rows(s, monday), monday, today),
            pushed_at=pushed.pushed_at if pushed else None,
            failed=failed,
        )
