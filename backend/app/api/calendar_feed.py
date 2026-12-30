import secrets
from datetime import timedelta

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import SessionDep
from app.api.plan import known_duration, weeks
from app.db.engine import read_session
from app.domain.calendar_feed import CalendarAddress, FeedWorkout, calendar
from app.domain.plan import PlannedWorkout
from app.domain.sports import Sport

router = APIRouter()
PAST_DAYS = 28


class AddressOut(BaseModel):
    path: str


def _out(row: CalendarAddress) -> AddressOut:
    return AddressOut(path=f"/api/calendar/{row.secret}.ics")


# Not under /api/calendar/, which needs no login (remote-access design D5).
@router.get("/calendar-address", response_model=AddressOut)
def get_address(request: Request) -> AddressOut:
    engine = request.app.state.engine
    with read_session(engine) as s:
        if row := s.get(CalendarAddress, 1):
            return _out(row)
    with Session(engine) as s, s.begin():  # the first use makes it
        row = s.get(CalendarAddress, 1) or CalendarAddress(id=1, secret=secrets.token_urlsafe(32))
        s.add(row)
        return _out(row)


@router.post("/calendar-address", response_model=AddressOut)
def replace_address(session: SessionDep) -> AddressOut:
    return _out(session.merge(CalendarAddress(id=1, secret=secrets.token_urlsafe(32))))


@router.get("/calendar/{secret}.ics")
def get_calendar(secret: str, request: Request, session: SessionDep) -> Response:
    """No parameters: calendar apps send none, so today is the server's local date."""
    address = session.get(CalendarAddress, 1)
    if address is None or not secrets.compare_digest(secret.encode(), address.secret.encode()):
        raise HTTPException(status_code=404, detail="Not found")
    today = request.app.state.clock().date()
    since = today - timedelta(days=PAST_DAYS)
    rows = session.scalars(
        select(PlannedWorkout).where(
            PlannedWorkout.date >= since, PlannedWorkout.deleted.is_(False)
        )
    ).all()
    updated = {w.id: w.updated_at for w in rows}
    sports = {s.key: s for s in session.scalars(select(Sport))}
    first = since - timedelta(days=since.weekday())
    # shortcut: builds every week up to the latest workout (date 9999-12-31 is a 500); cap the
    # horizon if a workout is ever planned that far ahead.
    count = (max((w.date for w in rows), default=first) - first).days // 7 + 1
    feed = [
        FeedWorkout(
            id=w.id,
            date=w.date,
            sport=sports[w.sport_key].name,
            family=sports[w.sport_key].family,
            name=w.name,
            note=w.note,
            steps=w.steps,
            duration_s=known_duration(w),
            load=w.load,
            updated_at=updated[w.id],
        )
        for week in weeks(session, first, count, today)  # the planner's own "skipped"
        for day in week.days
        for w in day.workouts
        if w.id in updated and w.status != "skipped"
    ]
    # no-store: a replaced address must not live on in a cache
    return Response(
        calendar(feed), media_type="text/calendar", headers={"Cache-Control": "no-store"}
    )
