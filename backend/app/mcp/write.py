"""MCP write tools: batch workout changes, season weeks and partial updates (design D4, D5).

Every write goes through the API's own functions, so a tool can do nothing the API would refuse.
"""

import datetime as dt
from typing import Annotated, Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy.orm import Session

from app.api import activities, goals, plan, season
from app.domain.season import WeekPlan
from app.domain.workout_steps import Steps
from app.mcp import read

Focus = Literal["Base", "Build", "Peak", "Taper", "Race", "Recovery", "Transition", ""]

STEPS = "Each entry needs its kind: step, or repeat with a count and its own steps"

# A misspelled field is refused, not dropped with a report of success.
STRICT = ConfigDict(extra="forbid")


class AddWorkout(plan.WorkoutIn):
    model_config = STRICT
    action: Literal["add"]


class UpdateWorkout(BaseModel):
    """Only the fields given are changed."""

    model_config = STRICT
    action: Literal["update"]
    id: int
    date: dt.date | None = None
    sport_key: str | None = None
    name: str | None = None
    note: str | None = None
    steps: Steps | None = Field(default=None, description=f"Replaces all steps. {STEPS}")


class DeleteWorkout(BaseModel):
    model_config = STRICT
    action: Literal["delete"]
    id: int


Change = Annotated[AddWorkout | UpdateWorkout | DeleteWorkout, Field(discriminator="action")]


class Unloaded(BaseModel):
    id: int | None
    date: dt.date
    name: str


class ChangeResult(BaseModel):
    saved: bool
    without_load: list[Unloaded] = Field(
        description="Planned workouts with no estimated load: the projected form leaves them out"
    )
    weeks: list[read.Week] = Field(description="Every touched week as it is after the changes")


class SeasonWeekIn(BaseModel):
    model_config = STRICT
    week_start: dt.date = Field(description="Monday of the week")
    focus: Focus | None = Field(default=None, description="Not given: kept. Empty or null: cleared")
    target_time_s: int | None = Field(
        default=None, gt=0, description="Seconds. Not given: kept. Null: cleared"
    )


class EventFields(BaseModel):
    """A new event needs type, name, start_date and end_date; an update changes what is given."""

    model_config = STRICT
    type: Literal["race", "trip", "camp", "illness", "other"] | None = None
    name: str | None = None
    start_date: dt.date | None = None
    end_date: dt.date | None = Field(default=None, description="The same day for a one-day event")
    priority: Literal["A", "B", "C"] | None = Field(
        default=None, description="Required for a race, null for every other type"
    )
    note: str | None = None


class GoalFields(BaseModel):
    """A new goal needs type and name; an update changes what is given. Type and family are
    fixed once created."""

    model_config = STRICT
    type: goals.GoalType | None = None
    name: str | None = None
    family: goals.Family | None = Field(default=None, description="Only for threshold_pace")
    target_value: float | None = Field(
        default=None,
        description="ftp: watts. threshold_pace: speed in m/s (1000 / seconds per km, or 100 / "
        "seconds per 100 m). fitness: CTL points. weekly_time: seconds a week. race: finish time "
        "in seconds, optional. other: null",
    )
    deadline: dt.date | None = None
    event_id: int | None = Field(default=None, description="A season event the goal is for")
    status: goals.Status | None = None


class FeedbackEdit(activities.FeedbackIn):
    model_config = STRICT


def _reasons(e: ValidationError) -> str:
    return "; ".join(": ".join([*(str(p) for p in err["loc"]), err["msg"]]) for err in e.errors())


def _apply(session: Session, change: Change, today: dt.date) -> tuple[list[dt.date], int | None]:
    """Make one change; returns the dates it touched and the ID of an added workout."""
    if isinstance(change, AddWorkout):
        body = plan.WorkoutIn.model_validate(change.model_dump(exclude={"action"}))
        out = plan.create_workout(body, today, session)
        return [out.date], out.id
    w = plan._live(session, change.id)
    old = w.date
    if isinstance(change, DeleteWorkout):
        plan.delete_workout(change.id, session)
        return [old], None
    stored = {k: getattr(w, k) for k in plan.WorkoutIn.model_fields}
    given = {k: getattr(change, k) for k in change.model_fields_set - {"action", "id"}}
    body = plan.WorkoutIn.model_validate(stored | given)
    plan.update_workout(change.id, body, today, session)
    return [old, body.date], None


def change_workouts(
    session: Session, changes: list[Change], save: bool, today: dt.date
) -> ChangeResult:
    """Apply all changes or none. A preview is the same work, rolled back (design D4)."""
    touched: set[dt.date] = set()
    added: set[int] = set()
    for n, change in enumerate(changes, 1):
        which = "add" if isinstance(change, AddWorkout) else f"{change.action} {change.id}"
        label = f"Change {n} ({which})"
        try:
            dates, new_id = _apply(session, change, today)
            session.flush()
        except HTTPException as e:
            raise HTTPException(e.status_code, f"{label}: {e.detail}") from e
        except ValidationError as e:
            raise HTTPException(422, f"{label}: {_reasons(e)}") from e
        touched.update(d - dt.timedelta(days=d.weekday()) for d in dates)
        if new_id is not None:
            added.add(new_id)
    weeks = [w for monday in sorted(touched) for w in read.weeks(session, monday, 1, today)]
    if not save:
        session.rollback()
        for w in (w for week in weeks for day in week.days for w in day.workouts):
            if w.id in added:  # a rolled back ID means nothing
                w.id = None
    return ChangeResult(
        saved=save,
        without_load=[
            Unloaded(id=w.id, date=day.date, name=w.name)
            for week in weeks
            for day in week.days
            for w in day.workouts
            if w.status == "planned" and not w.load  # no target gives 0
        ],
        weeks=weeks,
    )


def set_season_weeks(session: Session, weeks: list[SeasonWeekIn]) -> list[season.WeekPlanOut]:
    out = []
    for week in weeks:
        row = session.get(WeekPlan, week.week_start)
        data = {
            "focus": row.focus if row else "",
            "target_time_s": row.target_time_s if row else None,
        } | week.model_dump(include=week.model_fields_set - {"week_start"})
        body = plan.WeekPlanIn.model_validate(data | {"focus": data["focus"] or ""})
        season.save_week_plan(week.week_start, body, session)  # refuses a day that is no Monday
        session.flush()
        out.append(season.WeekPlanOut(week_start=week.week_start, **body.model_dump()))
    return out


def save_event(session: Session, event_id: int | None, fields: EventFields) -> season.EventOut:
    given = fields.model_dump(include=fields.model_fields_set)
    if event_id is not None:
        stored = season._event_out(season._event(session, event_id))
        given = stored.model_dump(exclude={"id"}) | given
    try:
        body = season.EventIn.model_validate(given)
    except ValidationError as e:
        raise HTTPException(422, _reasons(e)) from e
    if event_id is None:
        return season.create_event(body, session)
    return season.update_event(event_id, body, session)


def save_goal(
    session: Session, goal_id: int | None, fields: GoalFields, today: dt.date
) -> read.ReadGoal:
    given = fields.model_dump(include=fields.model_fields_set)
    if goal_id is not None:
        g = goals._goal(session, goal_id)
        given = {k: getattr(g, k) for k in goals.GoalIn.model_fields} | given
    try:
        body = goals.GoalIn.model_validate(given)
    except ValidationError as e:
        raise HTTPException(422, _reasons(e)) from e
    if goal_id is None:
        return read.goal(goals.create_goal(body, today, session))
    return read.goal(goals.update_goal(goal_id, body, today, session))


def save_feedback(session: Session, activity_id: str, fields: FeedbackEdit) -> read.ReadFeedback:
    # The base is the user's own entry, not the effective value: an intervals.icu RPE stays its own.
    own = activities._get(session, activity_id).annotation
    stored = {k: getattr(own, k) if own else None for k in activities.FeedbackIn.model_fields}
    body = activities.FeedbackIn(**stored | fields.model_dump(include=fields.model_fields_set))
    detail = activities.put_feedback(activity_id, body, session)
    return read.ReadFeedback(**detail.feedback.model_dump())
