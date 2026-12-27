from datetime import timedelta

from fastapi import APIRouter, Request, Response
from sqlalchemy import select

from app.api.deps import SessionDep
from app.api.plan import weeks
from app.domain.calendar_feed import FeedWorkout, calendar
from app.domain.plan import PlannedWorkout
from app.domain.sports import Sport

router = APIRouter()
PAST_DAYS = 28


@router.get("/calendar.ics")
def get_calendar(request: Request, session: SessionDep) -> Response:
    """No parameters: calendar apps send none, so today is the server's local date."""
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
            # A distance step without a known speed leaves the total unknown.
            duration_s=None
            if w.estimate and any(s.duration_s is None for s in w.estimate.segments)
            else w.duration_s,
            load=w.load,
            updated_at=updated[w.id],
        )
        for week in weeks(session, first, count, today)  # the planner's own "skipped"
        for day in week.days
        for w in day.workouts
        if w.id in updated and w.status != "skipped"
    ]
    return Response(calendar(feed), media_type="text/calendar")
