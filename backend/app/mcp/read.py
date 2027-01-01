"""Compact read models for MCP tools: units in field names, no profiles, tracks or streams."""

from datetime import date, datetime, timedelta
from typing import Annotated, Literal

from fastapi import HTTPException
from pydantic import BaseModel, Field, WithJsonSchema
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api import (
    activities,
    athlete_notes,
    check_in,
    goals,
    performance,
    plan,
    season,
    sports,
    wellness,
)
from app.api.check_in import CheckInOut
from app.api.load import activity_rows
from app.api.readiness import ReadinessOut, get_readiness
from app.api.segments import PlanCompareOut, Stored
from app.domain.load import daily_series, weekly_totals
from app.domain.plan import Status
from app.domain.season import WeekPlan
from app.domain.sports import Sport
from app.domain.training import Activity as StoredActivity
from app.domain.training import ActivityAnnotation
from app.domain.workout_steps import Repeat, Step, StepType, Target, Zone, min_s
from app.sync.service import sync_status

# Naive local time. The schema must not claim date-time, which requires an offset: clients
# that check the output schema would reject the answer.
LocalTime = Annotated[
    datetime,
    WithJsonSchema({"type": "string", "description": "Local time without offset"}),
]


class ReadTarget(Target):
    pace: str | None = Field(
        default=None, description="An absolute pace target as min:s per km or per 100 m"
    )


class ReadStep(Step):
    target: ReadTarget | None = None


class ReadRepeat(BaseModel):
    kind: Literal["repeat"] = "repeat"
    count: int
    steps: list[ReadStep]


RPE = "Perceived exertion 1-10"
FEEL = "1 (very bad) to 5 (very good)"


class Activity(BaseModel):
    id: str
    name: str
    sport_key: str
    start_local: LocalTime
    time_s: int
    load: float
    distance_m: float | None
    rpe: int | None = Field(description=RPE)
    feel: int | None = Field(description=FEEL)


class Workout(BaseModel):
    id: int | None = Field(description="null: a workout that a preview would add")
    sport_key: str
    name: str
    note: str
    steps: list[ReadStep | ReadRepeat]
    time_s: int | None
    load: int | None
    status: Status
    activity: Activity | None


class Day(BaseModel):
    date: date
    load: float
    fitness: float
    fatigue: float
    form: float
    projected: bool
    check_in: CheckInOut | None
    workouts: list[Workout]
    unplanned: list[Activity]


class Planned(BaseModel):
    time_s: int
    load: float


class Done(Planned):
    distance_m: float | None


class Week(BaseModel):
    week_start: date
    number: int
    focus: str | None
    target_time_s: int | None
    push_state: Literal["empty", "pushed", "not_pushed"]
    planned: Planned
    done: Done
    days: list[Day]


def _pace(speed: float, family: str | None) -> str:
    swim = family == "swim"
    return f"{min_s(speed, swim)}/{'100m' if swim else 'km'}"


def _step(s: Step, family: str) -> ReadStep:
    data = s.model_dump()
    t = s.target
    if t and t.kind == "pace" and t.mode == "absolute":
        high = "" if t.high is None else f" to {_pace(t.high, family)}"
        data["target"]["pace"] = _pace(t.low, family) + high
    return ReadStep.model_validate(data)


def _entry(e: Step | Repeat, family: str) -> ReadStep | ReadRepeat:
    if isinstance(e, Repeat):
        return ReadRepeat(count=e.count, steps=[_step(s, family) for s in e.steps])
    return _step(e, family)


def _local(start: datetime, offset_s: int) -> datetime:
    return start.replace(tzinfo=None) + timedelta(seconds=offset_s)


def _activity(a: plan.ActivityRef) -> Activity:
    return Activity(
        id=a.id,
        name=a.name,
        sport_key=a.sport_key,
        start_local=_local(a.start_time, a.utc_offset_s),
        time_s=a.moving_time_s,
        load=a.load,
        distance_m=a.distance_m,
        rpe=a.rpe,
        feel=a.feel,
    )


def _workout(w: plan.WeekWorkout, family: str) -> Workout:
    return Workout(
        id=w.id,
        sport_key=w.sport_key,
        name=w.name,
        note=w.note,
        steps=[_entry(e, family) for e in w.steps],
        time_s=w.duration_s,
        load=w.load,
        status=w.status,
        activity=_activity(w.activity) if w.activity else None,
    )


def week(w: plan.WeekOut, families: dict[str, str]) -> Week:
    return Week(
        week_start=w.week_start,
        number=w.number,
        focus=w.plan.focus if w.plan else None,
        target_time_s=w.plan.target_time_s if w.plan else None,
        push_state=w.push_state,
        planned=Planned(time_s=w.planned.moving_time_s, load=w.planned.load),
        done=Done(time_s=w.done.moving_time_s, load=w.done.load, distance_m=w.done.distance_m),
        days=[
            Day(
                date=d.date,
                load=d.load,
                fitness=d.ctl,
                fatigue=d.atl,
                form=d.tsb,
                projected=d.projected,
                check_in=d.check_in,
                workouts=[_workout(x, families[x.sport_key]) for x in d.workouts],
                unplanned=[_activity(a) for a in d.unplanned],
            )
            for d in w.days
        ],
    )


def weeks(session: Session, start: date, count: int, today: date) -> list[Week]:
    out = plan.get_weeks(start, today, session, count)
    families = {s.key: s.family for s in session.scalars(select(Sport))}
    return [week(w, families) for w in out]


class HealthDay(BaseModel):
    date: date
    hrv: float | None
    resting_hr: float | None
    sleep_s: int | None
    sleep_score: float | None
    energy: int | None
    soreness: int | None
    stress: int | None
    mood: int | None
    alcohol: int | None = Field(description="Drunk the day before: 0 none, 1 some, 2 a lot")
    note: str | None


def health_history(session: Session, start: date, end: date) -> list[HealthDay]:
    fields = set(HealthDay.model_fields) - {"date"}
    days: dict[date, dict[str, object]] = {}
    for w in wellness.series(session, start, end):  # refuses a range over 366 days
        days[w.date] = w.model_dump(include=fields)
    for c in check_in.check_ins(session, start, end):
        days.setdefault(c.date, {}).update(c.model_dump(include=fields), note=c.note or None)
    # intervals.icu sends a wellness row for days without any of these values: skip those.
    return [
        HealthDay.model_validate(dict.fromkeys(fields) | values | {"date": day})
        for day, values in sorted(days.items())
        if any(v is not None for v in values.values())
    ]


class HrZone(BaseModel):
    zone: int
    low_bpm: float
    high_bpm: float | None


class PowerZone(BaseModel):
    zone: int
    low_w: float
    high_w: float | None


class PaceZone(BaseModel):
    zone: int
    low_mps: float
    high_mps: float | None
    slowest_pace: str | None
    fastest_pace: str | None


class Zones(BaseModel):
    sport_key: str
    ftp_w: float | None
    lthr_bpm: float | None
    threshold_pace_mps: float | None
    threshold_pace: str | None
    hr_zones: list[HrZone]
    power_zones: list[PowerZone]
    pace_zones: list[PaceZone]


def _pace_zone(z: Zone, family: str) -> PaceZone:
    return PaceZone(
        zone=z.zone,
        low_mps=z.low,
        high_mps=z.high,
        slowest_pace=_pace(z.low, family) if z.low else None,
        fastest_pace=None if z.high is None else _pace(z.high, family),
    )


def zones(session: Session, sport_key: str, today: date) -> Zones:
    z = plan.get_zones(sport_key, session, today)  # refuses an unknown sport
    family = session.get_one(Sport, sport_key).family
    speed = z.threshold_pace
    return Zones(
        sport_key=sport_key,
        ftp_w=z.ftp,
        lthr_bpm=z.lthr,
        threshold_pace_mps=speed,
        threshold_pace=_pace(speed, family) if speed else None,
        hr_zones=[HrZone(zone=x.zone, low_bpm=x.low, high_bpm=x.high) for x in z.hr],
        power_zones=[PowerZone(zone=x.zone, low_w=x.low, high_w=x.high) for x in z.power],
        pace_zones=[_pace_zone(x, family) for x in z.pace],
    )


class SeasonWeek(BaseModel):
    week_start: date
    number: int
    focus: str | None
    target_time_s: int | None
    planned: Planned
    done: Planned


class Season(BaseModel):
    weeks: list[SeasonWeek]
    events: list[season.EventOut]


def season_weeks(session: Session, start: date, count: int, today: date) -> list[SeasonWeek]:
    """Short weeks from the Monday `start`, without building the full week view (design D3)."""
    if start.weekday() != 0:
        raise HTTPException(status_code=422, detail="Week must start on a Monday")
    end = start + timedelta(days=7 * count - 1)
    planned = season._planned_by_week(session, start, end, today)
    done = {w.week_start: w for w in weekly_totals(season._loads(session)[0], end, count)}
    plans = {
        p.week_start: p
        for p in session.scalars(select(WeekPlan).where(WeekPlan.week_start.between(start, end)))
    }
    out = []
    for monday in (start + timedelta(weeks=i) for i in range(count)):
        p = plans.get(monday)
        time_s, load = planned[monday]
        out.append(
            SeasonWeek(
                week_start=monday,
                number=monday.isocalendar().week,
                focus=p.focus if p else None,
                target_time_s=p.target_time_s if p else None,
                planned=Planned(time_s=time_s, load=round(load, 2)),
                done=Planned(time_s=done[monday].moving_time_s, load=round(done[monday].load, 2)),
            )
        )
    return out


def season_view(session: Session, start: date, count: int, today: date) -> Season:
    out = season_weeks(session, start, count, today)
    end = start + timedelta(days=7 * count - 1)
    return Season(weeks=out, events=season.list_events(session, start, end))


class ListedActivity(Activity):
    avg_hr: float | None
    comment: str | None


def list_activities(
    session: Session, start: date, end: date, sport_key: str | None
) -> list[ListedActivity]:
    if not 0 <= (end - start).days < 366:
        raise HTTPException(status_code=422, detail="Range must be 1 to 366 days")
    if sport_key is not None and session.get(Sport, sport_key) is None:
        raise HTTPException(status_code=422, detail=f"Unknown sport: {sport_key}")
    rows = [
        a
        for a in activity_rows(session)
        if start <= a.day <= end and sport_key in (None, a.sport_key)
    ]
    extra = {
        id_: (avg_hr, comment)
        for id_, avg_hr, comment in session.execute(
            select(StoredActivity.id, StoredActivity.avg_hr, ActivityAnnotation.comment)
            .outerjoin(StoredActivity.annotation)
            .where(StoredActivity.id.in_([a.id for a in rows]))
        )
    }
    return [
        ListedActivity(
            id=a.id,
            name=a.name,
            sport_key=a.sport_key,
            start_local=_local(a.start, a.offset_s),
            time_s=a.moving_s,
            load=a.load,
            distance_m=a.distance_m,
            rpe=a.rpe,
            feel=a.feel,
            avg_hr=extra[a.id][0],
            comment=extra[a.id][1],
        )
        for a in sorted(rows, key=lambda a: a.start, reverse=True)
    ]


class HrZoneTime(HrZone):
    time_s: int


class PowerZoneTime(PowerZone):
    time_s: int


class PaceZoneTime(PaceZone):
    time_s: int


class ZoneTimes(BaseModel):
    hr: list[HrZoneTime]
    power: list[PowerZoneTime]
    pace: list[PaceZoneTime]


class Lap(BaseModel):
    type: StepType
    start_s: float
    time_s: float
    distance_m: float | None
    avg_speed_mps: float | None
    avg_pace: str | None = Field(description="min:s per km or 100 m, for running and swimming")
    avg_hr: float | None
    max_hr: float | None
    avg_power_w: float | None
    avg_cadence: float | None
    ascent_m: float | None
    zone: int | None


class PlanStep(BaseModel):
    type: StepType
    time_s: float
    distance_m: float | None = Field(description="Of a distance step; its time is then derived")
    target: str | None
    press_lap: bool
    score: int | None = Field(description="How well the step was done, 0-100")


class Comparison(BaseModel):
    workout_name: str
    planned_time_s: int
    planned_load: int
    score: int | None = Field(
        description="How well the whole workout was done, 0-100; "
        "null: nothing to compare (no recording, or no planned durations)"
    )
    approximate: bool = Field(description="The score compares the overall shape, not step by step")
    compared_with: Literal["device", "detected"] | None
    steps: list[PlanStep]


class ReadFeedback(activities.FeedbackOut):
    rpe: int | None = Field(description=RPE)
    feel: int | None = Field(description=FEEL)


class ActivityDetail(BaseModel):
    id: str
    name: str
    sport_key: str
    start_local: LocalTime
    time_s: int | None
    elapsed_time_s: int | None
    distance_m: float | None
    elevation_gain_m: float | None
    load: int
    avg_hr: float | None
    max_hr: float | None
    avg_power_w: float | None
    feedback: ReadFeedback
    zones: ZoneTimes
    laps_source: Literal["device", "detected"] = Field(
        description="device: laps as recorded; detected: parts found in the recording"
    )
    laps: list[Lap]
    plan: Comparison | None = Field(description="null: fulfils no workout with steps")


def _planned(session: Session, activity_id: str) -> PlanCompareOut | None:
    """The fulfilled workout's steps without scores: the API compares only recorded parts."""
    stored_activity = session.get_one(StoredActivity, activity_id)
    workout, est = activities._fulfilled(session, [stored_activity]).get(activity_id, (None, None))
    if workout is None or est is None:
        return None
    swim = session.get_one(Sport, workout.sport_key).family == "swim"
    return Stored(session, []).compare(None, est, workout.steps, swim, workout.name)


def _zone_times(zones_: dict[str, list[activities.ZoneOut]], family: str) -> ZoneTimes:
    return ZoneTimes(
        hr=[
            HrZoneTime(zone=z.zone, low_bpm=z.low, high_bpm=z.high, time_s=z.secs)
            for z in zones_.get("hr", [])
        ],
        power=[
            PowerZoneTime(zone=z.zone, low_w=z.low, high_w=z.high, time_s=z.secs)
            for z in zones_.get("power", [])
        ],
        pace=[
            PaceZoneTime(
                **_pace_zone(Zone(z.zone, z.low, z.high), family).model_dump(), time_s=z.secs
            )
            for z in zones_.get("pace", [])
        ],
    )


def activity(session: Session, activity_id: str) -> ActivityDetail:
    a = activities.get_activity(activity_id, session)  # refuses a hidden or unknown one
    family = session.get_one(Sport, a.sport_key).family
    paced = family in ("run", "swim")
    source: Literal["device", "detected"] = "device" if a.segments.device else "detected"
    comparison = None
    if plan_ := a.plan or _planned(session, activity_id):
        source = plan_.source or source  # show the laps the plan was compared with
        scores = plan_.step_scores or [None] * len(plan_.steps)
        comparison = Comparison(
            workout_name=plan_.workout_name,
            planned_time_s=plan_.planned_duration_s,
            planned_load=plan_.planned_load,
            score=a.plan_match.score if a.plan_match else None,
            approximate=a.plan_match.approximate if a.plan_match else False,
            compared_with=plan_.source,
            steps=[
                PlanStep(
                    type=s.type,
                    time_s=s.duration_s,
                    distance_m=s.distance_m,
                    target=s.target,
                    press_lap=s.lap,
                    score=score,
                )
                for s, score in zip(plan_.steps, scores, strict=True)
            ],
        )
    laps = (a.segments.device if source == "device" else a.segments.detected) or []
    return ActivityDetail(
        id=a.id,
        name=a.name,
        sport_key=a.sport_key,
        start_local=_local(a.start_time, a.utc_offset_s),
        time_s=a.moving_time_s,
        elapsed_time_s=a.elapsed_time_s,
        distance_m=a.distance_m,
        elevation_gain_m=a.elevation_gain_m,
        load=a.load,
        avg_hr=a.avg_hr,
        max_hr=a.max_hr,
        avg_power_w=a.avg_power_w,
        feedback=ReadFeedback(**a.feedback.model_dump()),
        zones=_zone_times(a.zones, family),
        laps_source=source,
        laps=[
            Lap(
                type=x.type,
                start_s=x.start_offset_s,
                time_s=x.duration_s,
                distance_m=x.distance_m,
                avg_speed_mps=x.avg_speed,
                avg_pace=_pace(x.avg_speed, family) if paced and x.avg_speed else None,
                avg_hr=x.avg_hr,
                max_hr=x.max_hr,
                avg_power_w=x.avg_power,
                avg_cadence=x.avg_cadence,
                ascent_m=x.ascent_m,
                zone=x.zone,
            )
            for x in laps
        ],
        plan=comparison,
    )


class Sync(BaseModel):
    configured: bool
    last_success_at: datetime | None


class Fitness(BaseModel):
    fitness: float
    fatigue: float
    form: float
    fitness_change_28d: float
    fatigue_change_28d: float
    form_change_28d: float


class ReadGoal(goals.GoalOut):
    """Values are W for ftp, m/s for threshold_pace, CTL points for fitness, seconds a week
    for weekly_time and the finish time in seconds for race."""

    target_pace: str | None = Field(description="A pace target as min:s per km or per 100 m")
    current_pace: str | None


def goal(g: goals.GoalOut) -> ReadGoal:
    paced = g.family is not None
    return ReadGoal(
        **g.model_dump(),
        target_pace=_pace(g.target_value, g.family) if paced and g.target_value else None,
        current_pace=_pace(g.current, g.family) if paced and g.current else None,
    )


class TrainingContext(BaseModel):
    today: date
    weekday: str
    sync: Sync
    fitness: Fitness
    recovery: wellness.RecoveryOut
    readiness: ReadinessOut = Field(description="Today's score 0-100 and its parts")
    check_ins: list[check_in.CheckInOut] = Field(
        description="The athlete's own reports of the last 7 days. Answers 1-5: energy and mood "
        "5 is best, soreness and stress 1 is best"
    )
    vo2max_run: performance.Vo2maxReading | None
    vo2max_ride: performance.Vo2maxReading | None
    athlete_notes: str = Field(description="The athlete's standing facts and preferences")
    goals: list[ReadGoal] = Field(description="Active goals with progress in percent")
    events: list[season.EventOut]
    sports: list[sports.SportOut]
    past_weeks: list[SeasonWeek]
    weeks: list[Week]


def _fitness(session: Session, today: date) -> Fitness:
    day_loads = season._loads(session)[1]
    series = daily_series(day_loads, today - timedelta(days=28), today)
    before, now = series[0], series[-1]
    return Fitness(
        fitness=round(now.ctl, 2),
        fatigue=round(now.atl, 2),
        form=round(now.tsb, 2),
        fitness_change_28d=round(now.ctl - before.ctl, 2),
        fatigue_change_28d=round(now.atl - before.atl, 2),
        form_change_28d=round(now.tsb - before.tsb, 2),
    )


def _reading(v: performance.Vo2maxOut | None) -> performance.Vo2maxReading | None:
    """Without the rating: its limits would tell Claude the athlete's sex and age decade."""
    return v and performance.Vo2maxReading(value=v.value, date=v.date, source=v.source)


def training_context(session: Session, today: date, configured: bool) -> TrainingContext:
    monday = today - timedelta(days=today.weekday())
    status = sync_status(session, configured=configured, running=False)
    best = performance.performance(session, today)
    return TrainingContext(
        today=today,
        weekday=today.strftime("%A"),
        sync=Sync(configured=configured, last_success_at=status.last_success_at),
        fitness=_fitness(session, today),
        recovery=wellness.recovery(session, today),
        readiness=get_readiness(session, today),
        check_ins=check_in.check_ins(session, today - timedelta(days=6), today),
        vo2max_run=_reading(best.vo2max_run),
        vo2max_ride=_reading(best.vo2max_ride),
        athlete_notes=athlete_notes.get_notes(session).text,
        goals=[goal(g) for g in goals.list_goals(today, session).goals if g.status == "active"],
        events=season.list_events(session, today, None),
        sports=[sports.SportOut.model_validate(s) for s in sports.list_sports(session)],
        past_weeks=season_weeks(session, monday - timedelta(weeks=6), 6, today),
        weeks=weeks(session, monday, 2, today),
    )
