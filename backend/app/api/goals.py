from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from typing import Literal, Self

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import SessionDep
from app.api.load import activity_rows
from app.db.thresholds import thresholds
from app.domain.goals import Goal, order, progress
from app.domain.load import daily_series, weekly_totals
from app.domain.season import SeasonEvent

router = APIRouter()

GoalType = Literal["ftp", "threshold_pace", "fitness", "weekly_time", "race", "other"]
Family = Literal["run", "swim"]
Status = Literal["active", "achieved", "dropped"]
WEEKS = 4


class GoalIn(BaseModel):
    type: GoalType
    name: str = Field(min_length=1, max_length=120)
    family: Family | None = None
    target_value: float | None = Field(default=None, gt=0, allow_inf_nan=False)
    deadline: date | None = None
    event_id: int | None = None
    status: Status = "active"

    @model_validator(mode="after")
    def _rules(self) -> Self:
        missing = self.target_value is None
        if self.type != "race" and missing != (self.type == "other"):
            raise ValueError("A target is required for every type but race and other (other: none)")
        if self.family is not None and self.type != "threshold_pace":
            raise ValueError("Only threshold_pace has a family")
        return self


class GoalOut(GoalIn):
    id: int
    start_value: float | None
    current: float | None
    progress: int | None


class CurrentOut(BaseModel):
    ftp: float | None
    run_pace: float | None
    swim_pace: float | None
    fitness: float | None
    weekly_time_s: int | None


class GoalsOut(BaseModel):
    current: CurrentOut
    goals: list[GoalOut]


def current_values(session: Session, today: date) -> CurrentOut:
    """Without any activity, fitness and weekly time are unknown rather than zero."""
    rows = activity_rows(session)
    day_loads: defaultdict[date, float] = defaultdict(float)
    for a in rows:
        day_loads[a.day] += a.load
    last_sunday = today - timedelta(days=today.weekday() + 1)
    weeks = weekly_totals(
        [(a.day, a.sport_key, a.moving_s, a.load, a.distance_m) for a in rows], last_sunday, WEEKS
    )
    return CurrentOut(
        ftp=thresholds(session, "ride", today).ftp,
        run_pace=thresholds(session, "run", today).threshold_pace,
        swim_pace=thresholds(session, "swim", today).threshold_pace,
        fitness=round(daily_series(day_loads, today, today)[0].ctl, 2) if rows else None,
        weekly_time_s=round(sum(w.moving_time_s for w in weeks) / WEEKS) if rows else None,
    )


def _current(values: CurrentOut, type_: str, family: str | None) -> float | None:
    by_type: dict[str, float | None] = {
        "ftp": values.ftp,
        "threshold_pace": values.run_pace if family == "run" else values.swim_pace,
        "fitness": values.fitness,
        "weekly_time": values.weekly_time_s,
    }
    return by_type.get(type_)


def _out(g: Goal, values: CurrentOut) -> GoalOut:
    current = _current(values, g.type, g.family)
    return GoalOut(
        id=g.id,
        type=g.type,  # type: ignore[arg-type]
        name=g.name,
        family=g.family,  # type: ignore[arg-type]
        target_value=g.target_value,
        deadline=g.deadline,
        event_id=g.event_id,
        status=g.status,  # type: ignore[arg-type]
        start_value=g.start_value,
        current=current,
        progress=progress(g.start_value, g.target_value, current),
    )


def _goal(session: Session, goal_id: int) -> Goal:
    g = session.get(Goal, goal_id)
    if g is None:
        raise HTTPException(status_code=404, detail="Goal not found")
    return g


def _check_event(session: Session, event_id: int | None) -> None:
    if event_id is not None and session.get(SeasonEvent, event_id) is None:
        raise HTTPException(status_code=422, detail="Event not found")


@router.get("/goals", response_model=GoalsOut)
def list_goals(today: date, session: SessionDep) -> GoalsOut:
    values = current_values(session, today)
    goals = order(session.scalars(select(Goal)))
    return GoalsOut(current=values, goals=[_out(g, values) for g in goals])


@router.post("/goals", response_model=GoalOut, status_code=201)
def create_goal(body: GoalIn, today: date, session: SessionDep) -> GoalOut:
    if body.type == "threshold_pace":
        if body.family == "swim":  # stored swim goals stay; new pace goals are for run
            raise HTTPException(status_code=422, detail="Pace goals are for run only")
        body = body.model_copy(update={"family": "run"})
    _check_event(session, body.event_id)
    values = current_values(session, today)
    now = datetime.now(UTC)
    g = Goal(
        **body.model_dump(),
        start_value=_current(values, body.type, body.family),
        created_at=now,
        updated_at=now,
    )
    session.add(g)
    session.flush()
    return _out(g, values)


@router.put("/goals/{goal_id}", response_model=GoalOut)
def update_goal(goal_id: int, body: GoalIn, today: date, session: SessionDep) -> GoalOut:
    g = _goal(session, goal_id)
    if body.type == g.type and body.family is None:
        body = body.model_copy(update={"family": g.family})
    if (body.type, body.family) != (g.type, g.family):
        raise HTTPException(status_code=422, detail="The type and family of a goal cannot change")
    _check_event(session, body.event_id)
    for k, v in body.model_dump().items():
        setattr(g, k, v)
    g.updated_at = datetime.now(UTC)
    return _out(g, current_values(session, today))


@router.delete("/goals/{goal_id}", status_code=204)
def delete_goal(goal_id: int, session: SessionDep) -> None:
    session.delete(_goal(session, goal_id))
