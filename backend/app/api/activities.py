import math
from datetime import UTC, datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session, contains_eager

from app.api.deps import SessionDep
from app.domain.feedback import effective_feedback, save_feedback, set_sport_override
from app.domain.load import Method, activity_load
from app.domain.sports import Sport, SportMapping
from app.domain.training import (
    CHANNELS,
    Activity,
    ActivityAnnotation,
    ActivityStream,
    decode_channel,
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
    has_feedback: bool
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
    has_feedback: bool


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
    detail_status: str
    has_streams: bool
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


def _has_feedback(a: Activity) -> bool:
    return a.annotation is not None and a.annotation.feedback_saved_at is not None


def _load(a: Activity, rpe: int | None) -> dict[str, Any]:
    load, method = activity_load(
        a.source_load, a.source_load_method, rpe, a.moving_time_s, a.elapsed_time_s
    )
    return {"load": load, "load_method": method}


@router.get("/activities", response_model=ActivityPage)
def list_activities(
    session: SessionDep,
    sport: str | None = None,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> ActivityPage:
    q = (
        select(Activity)
        .join(Activity.mapping)
        .outerjoin(Activity.annotation)
        .options(contains_eager(Activity.mapping), contains_eager(Activity.annotation))
        .order_by(Activity.start_time.desc(), Activity.id.desc())
        .offset(offset)
        .limit(limit + 1)
    )
    if sport is not None:
        if session.get(Sport, sport) is None:
            raise HTTPException(status_code=422, detail=f"Unknown sport: {sport}")
        q = q.where(func.coalesce(ActivityAnnotation.sport_key, SportMapping.sport_key) == sport)
    rows = list(session.scalars(q))
    items = [
        ActivitySummary(
            **_load(a, effective_feedback(a.annotation, a.source_rpe, a.source_feel).rpe),
            id=a.id,
            name=a.name,
            start_time=a.start_time,
            utc_offset_s=a.utc_offset_s,
            sport_key=a.sport_key,
            distance_m=a.distance_m,
            moving_time_s=a.moving_time_s,
            elevation_gain_m=a.elevation_gain_m,
            avg_hr=a.avg_hr,
            has_feedback=_has_feedback(a),
        )
        for a in rows[:limit]
    ]
    return ActivityPage(items=items, has_more=len(rows) > limit)


def _get(session: Session, activity_id: str) -> Activity:
    a = session.get(Activity, activity_id)
    if a is None:
        raise HTTPException(status_code=404, detail="Activity not found")
    return a


def _detail(session: Session, a: Activity) -> ActivityDetail:
    f = effective_feedback(a.annotation, a.source_rpe, a.source_feel)
    return ActivityDetail(
        id=a.id,
        name=a.name,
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
        detail_status=a.detail_status,
        has_streams=session.get(ActivityStream, a.id) is not None,
        feedback=FeedbackOut(**f.__dict__),
        **_load(a, f.rpe),
    )


@router.get("/activities/{activity_id}", response_model=ActivityDetail)
def get_activity(activity_id: str, session: SessionDep) -> ActivityDetail:
    return _detail(session, _get(session, activity_id))


@router.get("/activities/{activity_id}/streams", response_model=Streams)
def get_streams(activity_id: str, session: SessionDep) -> Streams:
    row = session.get(ActivityStream, activity_id)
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
