import json
import math
from datetime import UTC, date, datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session, contains_eager

from app.api.deps import SessionDep
from app.domain.feedback import (
    annotation_for,
    effective_feedback,
    save_feedback,
    set_name,
    set_sport_override,
)
from app.domain.load import Method, activity_load
from app.domain.sports import Sport, SportMapping
from app.domain.training import (
    CHANNELS,
    Activity,
    ActivityAnnotation,
    ActivityLap,
    ActivityStream,
    ActivityTrackThumb,
    decode_channel,
    zones_from_payload,
)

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
    load: int
    load_method: Method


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


class LapOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    idx: int
    start_offset_s: float
    elapsed_s: float
    moving_s: float | None
    distance_m: float | None
    avg_speed: float | None
    avg_hr: float | None
    max_hr: float | None
    avg_power: float | None
    avg_cadence: float | None
    ascent_m: float | None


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
    laps: list[LapOut]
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
    items = [
        ActivitySummary(
            **_load(a, effective_feedback(a.annotation, a.source_rpe, a.source_feel).rpe),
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
        )
        for a, points in rows[:limit]
    ]
    return ActivityPage(items=items, has_more=len(rows) > limit)


def _get(session: Session, activity_id: str) -> Activity:
    a = session.get(Activity, activity_id)
    if a is None or _is_hidden(a):
        raise HTTPException(status_code=404, detail="Activity not found")
    return a


def _detail(session: Session, a: Activity) -> ActivityDetail:
    f = effective_feedback(a.annotation, a.source_rpe, a.source_feel)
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
        laps=[
            LapOut.model_validate(lap)
            for lap in session.scalars(
                select(ActivityLap).where(ActivityLap.activity_id == a.id).order_by(ActivityLap.idx)
            )
        ],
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
    return _detail(session, a)


@router.put("/activities/{activity_id}/name", response_model=ActivityDetail)
def put_name(activity_id: str, body: NameIn, session: SessionDep) -> ActivityDetail:
    a = _get(session, activity_id)
    set_name(session, a, body.name)
    return _detail(session, a)


@router.put("/activities/{activity_id}/hidden", response_model=HiddenBody)
def put_hidden(activity_id: str, body: HiddenBody, session: SessionDep) -> HiddenBody:
    a = session.get(Activity, activity_id)  # not _get: unhiding must find hidden ones
    if a is None:
        raise HTTPException(status_code=404, detail="Activity not found")
    annotation_for(session, a).hidden = body.hidden
    session.flush()
    return body
