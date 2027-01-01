import json
import math
from collections import defaultdict
from datetime import UTC, date, datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, contains_eager

from app.api.deps import SessionDep
from app.api.load import activity_rows
from app.api.plan import clear_links
from app.api.segments import (
    PlanCompareOut,
    PlanMatchOut,
    ProfileSegment,
    SegmentOut,
    Stored,
    match_out,
)
from app.db.thresholds import thresholds
from app.domain.feedback import (
    annotation_for,
    effective_feedback,
    livelox_url,
    save_feedback,
    set_name,
    set_sport_override,
)
from app.domain.load import Method, activity_load, local_day
from app.domain.plan import PlanActivity, PlannedWorkout, PlanWorkout, match_day
from app.domain.sports import Sport, SportMapping
from app.domain.training import (
    CHANNELS,
    Activity,
    ActivityAnnotation,
    ActivitySegment,
    ActivityStream,
    ActivityTrackThumb,
    SegmentCorrection,
    decode_channel,
    zones_from_payload,
)
from app.domain.workout_steps import Estimate, StepType, estimate
from app.sync.store import save_segments

router = APIRouter()

Origin = Literal["user", "source"] | None


class ActivitySummary(BaseModel):
    id: str
    name: str
    start_time: datetime
    utc_offset_s: int
    sport_key: str
    distance_m: float | None
    moving_time_s: int | None
    elevation_gain_m: float | None
    avg_hr: float | None
    track: list[tuple[float, float]] | None
    profile: list[ProfileSegment]
    load: int
    load_method: Method
    rpe: int | None
    feel: int | None


class ActivityPage(BaseModel):
    items: list[ActivitySummary]
    has_more: bool


class FeedbackOut(BaseModel):
    rpe: int | None
    rpe_origin: Origin
    feel: int | None
    feel_origin: Origin
    comment: str | None


class DeviceOut(BaseModel):
    name: str | None
    kind: str


class ZoneOut(BaseModel):
    zone: int
    low: float
    high: float | None
    secs: int


class SegmentsOut(BaseModel):
    device: list[SegmentOut] | None
    detected: list[SegmentOut]


class DayWorkout(BaseModel):
    id: int
    name: str


class ActivityDetail(BaseModel):
    id: str
    name: str
    start_time: datetime
    utc_offset_s: int
    external_type: str
    sport_key: str
    mapped_sport_key: str
    sport_overridden: bool
    distance_m: float | None
    moving_time_s: int | None
    elapsed_time_s: int | None
    elevation_gain_m: float | None
    avg_hr: float | None
    max_hr: float | None
    avg_power_w: float | None
    avg_gap_speed: float | None  # m/s, the source's grade-adjusted average (design D4)
    detail_status: str
    has_streams: bool
    device: DeviceOut
    zones: dict[str, list[ZoneOut]]
    segments: SegmentsOut
    workout_name: str | None  # of the planned workout it fulfils
    plan_match: PlanMatchOut | None
    plan: PlanCompareOut | None
    day_workouts: list[DayWorkout]  # what the user can choose from
    livelox_url: str | None
    workout_link: int | None  # the user's choice: a workout, 0 for none, null for automatic
    feedback: FeedbackOut
    load: int
    load_method: Method


class Streams(BaseModel):
    sample_count: int
    channels: dict[str, list[float | None]]


class FeedbackIn(BaseModel):
    rpe: int | None = Field(None, ge=1, le=10)
    feel: int | None = Field(None, ge=1, le=5)
    comment: str | None = Field(None, max_length=2000)


class SportIn(BaseModel):
    sport_key: str | None


class WorkoutLinkIn(BaseModel):
    workout_id: int | None = Field(ge=0, description="0: fulfils none, null: automatic")


class LiveloxIn(BaseModel):
    url: str | None = Field(None, max_length=500)


class NameIn(BaseModel):
    name: str | None = Field(None, max_length=200)


class HiddenBody(BaseModel):
    hidden: bool


def _is_hidden(a: Activity) -> bool:
    return a.annotation is not None and a.annotation.hidden


def _name(a: Activity) -> str:
    return (a.annotation.name if a.annotation else None) or a.name


def _load(a: Activity, rpe: int | None) -> dict[str, Any]:
    load, method = activity_load(
        a.source_load, a.source_load_method, rpe, a.moving_time_s, a.elapsed_time_s
    )
    return {"load": load, "load_method": method}


@router.get("/activities", response_model=ActivityPage)
def list_activities(
    session: SessionDep,
    sport: str | None = None,
    family: str | None = None,
    q: str | None = None,
    from_: Annotated[date | None, Query(alias="from")] = None,
    to: date | None = None,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> ActivityPage:
    effective = func.coalesce(ActivityAnnotation.sport_key, SportMapping.sport_key)
    stmt = (
        select(Activity, ActivityTrackThumb.points)
        .join(Activity.mapping)
        .outerjoin(Activity.annotation)
        .outerjoin(ActivityTrackThumb)
        .options(contains_eager(Activity.mapping), contains_eager(Activity.annotation))
        .where(ActivityAnnotation.hidden.is_not(True))
        .order_by(Activity.start_time.desc(), Activity.id.desc())
        .offset(offset)
        .limit(limit + 1)
    )
    if sport is not None and family is not None:
        raise HTTPException(status_code=422, detail="Give a sport or a family, not both")
    if sport is not None:
        if session.get(Sport, sport) is None:
            raise HTTPException(status_code=422, detail=f"Unknown sport: {sport}")
        stmt = stmt.where(effective == sport)
    if family is not None:
        if session.scalar(select(Sport.key).where(Sport.family == family).limit(1)) is None:
            raise HTTPException(status_code=422, detail=f"Unknown family: {family}")
        stmt = stmt.where(effective.in_(select(Sport.key).where(Sport.family == family)))
    if from_ is not None and to is not None and from_ > to:
        raise HTTPException(status_code=422, detail="from is after to")
    local_day = func.date(
        func.datetime(Activity.start_time, func.printf("%+d seconds", Activity.utc_offset_s))
    )
    if from_ is not None:
        stmt = stmt.where(local_day >= from_.isoformat())
    if to is not None:
        stmt = stmt.where(local_day <= to.isoformat())
    if q:
        text = q.casefold().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        stmt = stmt.where(
            func.casefold(func.coalesce(ActivityAnnotation.name, Activity.name)).like(
                f"%{text}%", escape="\\"
            )
        )
    rows = list(session.execute(stmt))
    page = [a for a, _ in rows[:limit]]
    stored = Stored(session, [a.id for a in page])
    fulfilled = _fulfilled(session, page)
    feedback = {a.id: effective_feedback(a.annotation, a.source_rpe, a.source_feel) for a in page}
    items = [
        ActivitySummary(
            **_load(a, feedback[a.id].rpe),
            rpe=feedback[a.id].rpe,
            feel=feedback[a.id].feel,
            id=a.id,
            name=_name(a),
            start_time=a.start_time,
            utc_offset_s=a.utc_offset_s,
            sport_key=a.sport_key,
            distance_m=a.distance_m,
            moving_time_s=a.moving_time_s,
            elevation_gain_m=a.elevation_gain_m,
            avg_hr=a.avg_hr,
            track=json.loads(points) if points else None,
            profile=stored.profile(
                a.id, e.segments if (e := fulfilled[a.id][1] if a.id in fulfilled else None) else ()
            ),
        )
        for a, points in rows[:limit]
    ]
    return ActivityPage(items=items, has_more=len(rows) > limit)


def _get(session: Session, activity_id: str) -> Activity:
    a = session.get(Activity, activity_id)
    if a is None or _is_hidden(a):
        raise HTTPException(status_code=404, detail="Activity not found")
    return a


def _fulfilled(
    session: Session, acts: list[Activity]
) -> dict[str, tuple[PlannedWorkout, Estimate | None]]:
    """Activity id -> the workout of its day it fulfils, as the week view matches them."""
    days = {local_day(a.start_time, a.utc_offset_s) for a in acts}
    ws_by_day: defaultdict[date, list[PlannedWorkout]] = defaultdict(list)
    for w in session.scalars(
        select(PlannedWorkout)
        .where(PlannedWorkout.date.in_(days), PlannedWorkout.deleted.is_(False))
        .order_by(PlannedWorkout.position, PlannedWorkout.id)
    ):
        ws_by_day[w.date].append(w)
    if not ws_by_day:
        return {}
    family = {s.key: s.family for s in session.scalars(select(Sport))}
    today = datetime.now(UTC).date()
    th = {
        f: thresholds(session, f, today)
        for f in {family[w.sport_key] for ws in ws_by_day.values() for w in ws}
    }
    ests = {
        w.id: estimate(w.steps, th[family[w.sport_key]]) for ws in ws_by_day.values() for w in ws
    }
    rows_by_day: defaultdict[date, list[PlanActivity]] = defaultdict(list)
    for r in activity_rows(session):
        if r.day in ws_by_day:
            rows_by_day[r.day].append(
                PlanActivity(
                    r.id, r.sport_key, family[r.sport_key], r.start, r.moving_s, r.workout_link
                )
            )
    wanted = {a.id for a in acts}
    out: dict[str, tuple[PlannedWorkout, Estimate | None]] = {}
    for day, ws in ws_by_day.items():
        matched = match_day(
            [
                PlanWorkout(
                    w.id,
                    w.sport_key,
                    family[w.sport_key],
                    e.duration_s if (e := ests[w.id]) else None,
                )
                for w in ws
            ],
            rows_by_day[day],
        )
        for w in ws:
            if matched.get(w.id) in wanted:
                out[matched[w.id]] = (w, ests[w.id])
    return out


def _day_workouts(session: Session, a: Activity) -> list[DayWorkout]:
    return [
        DayWorkout(id=w.id, name=w.name)
        for w in session.scalars(
            select(PlannedWorkout)
            .where(
                PlannedWorkout.date == local_day(a.start_time, a.utc_offset_s),
                PlannedWorkout.deleted.is_(False),
            )
            .order_by(PlannedWorkout.position, PlannedWorkout.id)
        )
    ]


def _detail(session: Session, a: Activity) -> ActivityDetail:
    f = effective_feedback(a.annotation, a.source_rpe, a.source_feel)
    stored = Stored(session, [a.id])
    choices = _day_workouts(session, a)
    link = a.annotation.workout_link if a.annotation else None
    fulfilled = _fulfilled(session, [a]).get(a.id)
    est = fulfilled[1] if fulfilled else None
    planned = est.segments if est else ()
    has_laps = bool(stored.rows[a.id, "device"])
    segments = SegmentsOut(
        device=stored.segments(a.id, "device", planned) if has_laps else None,
        detected=stored.segments(a.id, "detected"),
    )
    m = stored.scored(a.id, planned) if fulfilled and est else None
    plan_match = match_out(m, fulfilled[0].name) if fulfilled else None
    plan = (
        stored.compare(
            m,
            est,
            fulfilled[0].steps,
            session.get_one(Sport, fulfilled[0].sport_key).family == "swim",  # cached by _fulfilled
            fulfilled[0].name,
            (segments.device if m.source == "device" else segments.detected) or (),
        )
        if fulfilled and est and m
        else None
    )
    return ActivityDetail(
        id=a.id,
        name=_name(a),
        start_time=a.start_time,
        utc_offset_s=a.utc_offset_s,
        external_type=a.external_type,
        sport_key=a.sport_key,
        mapped_sport_key=a.mapped_sport_key,
        sport_overridden=a.annotation is not None and a.annotation.sport_key is not None,
        distance_m=a.distance_m,
        moving_time_s=a.moving_time_s,
        elapsed_time_s=a.elapsed_time_s,
        elevation_gain_m=a.elevation_gain_m,
        avg_hr=a.avg_hr,
        max_hr=a.max_hr,
        avg_power_w=a.avg_power_w,
        avg_gap_speed=json.loads(a.raw_json).get("gap"),
        detail_status=a.detail_status,
        has_streams=session.get(ActivityStream, a.id) is not None,
        device=DeviceOut(name=a.device_name, kind=a.device_kind),
        zones={
            k: [ZoneOut(**z) for z in v]
            for k, v in zones_from_payload(json.loads(a.raw_json)).items()
        },
        segments=segments,
        workout_name=fulfilled[0].name if fulfilled else None,
        plan_match=plan_match,
        plan=plan,
        day_workouts=choices,
        livelox_url=a.annotation.livelox_url if a.annotation else None,
        workout_link=link if link == 0 or link in {w.id for w in choices} else None,
        feedback=FeedbackOut(**f.__dict__),
        **_load(a, f.rpe),
    )


@router.get("/activities/{activity_id}", response_model=ActivityDetail)
def get_activity(activity_id: str, session: SessionDep) -> ActivityDetail:
    return _detail(session, _get(session, activity_id))


@router.get("/activities/{activity_id}/streams", response_model=Streams)
def get_streams(activity_id: str, session: SessionDep) -> Streams:
    row = session.get(ActivityStream, _get(session, activity_id).id)
    if row is None:
        raise HTTPException(status_code=404, detail="No streams for this activity")
    channels: dict[str, list[float | None]] = {}
    for c in CHANNELS:
        blob = getattr(row, c)
        if blob is not None:
            channels[c] = [None if math.isnan(v) else v for v in decode_channel(c, blob)]
    return Streams(sample_count=row.sample_count, channels=channels)


@router.put("/activities/{activity_id}/feedback", response_model=ActivityDetail)
def put_feedback(activity_id: str, body: FeedbackIn, session: SessionDep) -> ActivityDetail:
    a = _get(session, activity_id)
    save_feedback(session, a, body.rpe, body.feel, body.comment, datetime.now(UTC))
    return _detail(session, a)


@router.put("/activities/{activity_id}/sport", response_model=ActivityDetail)
def put_sport(activity_id: str, body: SportIn, session: SessionDep) -> ActivityDetail:
    a = _get(session, activity_id)
    try:
        set_sport_override(session, a, body.sport_key)
    except KeyError:
        raise HTTPException(status_code=422, detail=f"Unknown sport: {body.sport_key}") from None
    if a.detail_status != "pending":
        save_segments(session, a)  # the family, so the thresholds, may have changed
    return _detail(session, a)


@router.put("/activities/{activity_id}/workout", response_model=ActivityDetail)
def put_workout(activity_id: str, body: WorkoutLinkIn, session: SessionDep) -> ActivityDetail:
    """Choose the planned workout the activity fulfils (better-segments-and-matching D8)."""
    a = _get(session, activity_id)
    if body.workout_id:
        if body.workout_id not in {w.id for w in _day_workouts(session, a)}:
            raise HTTPException(status_code=422, detail="No such workout on the activity's day")
        clear_links(session, body.workout_id)  # one activity per workout
    annotation_for(session, a).workout_link = body.workout_id
    session.flush()
    return _detail(session, a)


class SegmentTypeIn(BaseModel):
    type: StepType | None


@router.put("/activities/{activity_id}/segments/{source}/{idx}", response_model=ActivityDetail)
def put_segment_type(
    activity_id: str,
    source: Literal["device", "detected"],
    idx: int,
    body: SegmentTypeIn,
    session: SessionDep,
) -> ActivityDetail:
    a = _get(session, activity_id)
    if session.get(ActivitySegment, (a.id, source, idx)) is None:
        raise HTTPException(status_code=404, detail="Segment not found")
    session.execute(
        delete(SegmentCorrection).where(
            SegmentCorrection.activity_id == a.id,
            SegmentCorrection.source == source,
            SegmentCorrection.idx == idx,
        )
    )
    if body.type is not None:
        session.add(SegmentCorrection(activity_id=a.id, source=source, idx=idx, type=body.type))
    session.flush()
    return _detail(session, a)


@router.put("/activities/{activity_id}/name", response_model=ActivityDetail)
def put_name(activity_id: str, body: NameIn, session: SessionDep) -> ActivityDetail:
    a = _get(session, activity_id)
    set_name(session, a, body.name)
    return _detail(session, a)


@router.put("/activities/{activity_id}/livelox", response_model=ActivityDetail)
def put_livelox(activity_id: str, body: LiveloxIn, session: SessionDep) -> ActivityDetail:
    a = _get(session, activity_id)
    try:
        url = livelox_url(body.url) if body.url else None
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from None
    annotation_for(session, a).livelox_url = url
    session.flush()
    return _detail(session, a)


@router.put("/activities/{activity_id}/hidden", response_model=HiddenBody)
def put_hidden(activity_id: str, body: HiddenBody, session: SessionDep) -> HiddenBody:
    a = session.get(Activity, activity_id)  # not _get: unhiding must find hidden ones
    if a is None:
        raise HTTPException(status_code=404, detail="Activity not found")
    annotation_for(session, a).hidden = body.hidden
    session.flush()
    return body
