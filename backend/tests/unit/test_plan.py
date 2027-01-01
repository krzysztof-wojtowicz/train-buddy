from datetime import UTC, date, datetime, timedelta

import pytest

from app.domain.load import daily_series
from app.domain.plan import (
    INTERVALS_TYPE,
    Op,
    PlanActivity,
    PlannedWorkout,
    PlanWorkout,
    check_forward,
    event_body,
    match_day,
    projected_day_loads,
    push_ops,
    status,
    totals,
    week_push_state,
)
from app.domain.sports import Sport
from app.domain.workout_steps import Step, Target, TimedLength

T0 = datetime(2026, 12, 22, 8, tzinfo=UTC)


def w(id: int, sport: str = "run", family: str = "run", dur: int | None = 3600) -> PlanWorkout:
    return PlanWorkout(id, sport, family, dur)


def a(id: int, sport: str = "run", family: str = "run", moving: int = 3600, hour: int = 0):
    return PlanActivity(id, sport, family, T0 + timedelta(hours=hour), moving)


def test_same_day_same_family():
    """spec: training-plan / Matching activities to planned workouts / Same day, same family"""
    assert match_day([w(1, "indoor_ride", "ride")], [a(7, "ride", "ride")]) == {1: 7}


def test_different_family_does_not_match():
    """spec: training-plan / Matching activities to planned workouts /
    Different family does not match
    """
    assert match_day([w(1)], [a(7, "ride", "ride")]) == {}


def test_two_workouts_two_activities():
    """spec: training-plan / Matching activities to planned workouts /
    Two workouts, two activities
    """
    got = match_day([w(1, dur=1800), w(2, dur=5400)], [a(7, moving=5100), a(8, moving=2100)])
    assert got == {1: 8, 2: 7}


def test_same_sport_preferred_over_closer_duration():
    """spec: training-plan / Matching activities to planned workouts / Same day, same family"""
    ws = [w(1, "run", dur=3600)]
    acts = [a(7, "trail_run", moving=3600), a(8, "run", moving=1000)]
    assert match_day(ws, acts) == {1: 8}


def test_one_activity_never_fulfils_two_workouts():
    """spec: training-plan / Matching activities to planned workouts /
    Two workouts, two activities
    """
    assert match_day([w(1), w(2)], [a(7)]) == {1: 7}


def test_workout_without_duration_still_matches():
    """spec: training-plan / Matching activities to planned workouts / Same day, same family"""
    assert match_day([w(1, dur=None)], [a(7)]) == {1: 7}


def test_workout_without_a_duration_takes_the_longest():
    """spec: training-plan / Matching activities to planned workouts / Workout without a duration"""
    acts = [a(7, moving=900), a(8, moving=3000, hour=1), a(9, moving=420, hour=2)]
    assert match_day([w(1, dur=None)], acts) == {1: 8}


def test_scrap_of_a_recording():
    """spec: training-plan / Matching activities to planned workouts / Scrap of a recording"""
    scrap = a(7, moving=60)
    assert match_day([w(1, dur=3000)], [scrap, a(8, "trail_run", moving=3000)]) == {1: 8}
    assert match_day([w(1, dur=3000)], [scrap]) == {1: 7}  # nothing better


def test_user_choice_wins():
    """spec: training-plan / Workout chosen for an activity / Another sport"""
    other = PlanActivity("x", "other", "other", T0, 1800, link=1)
    assert match_day([w(1), w(2)], [a(7), other]) == {1: "x", 2: 7}


def test_activity_set_to_none():
    """spec: training-plan / Workout chosen for an activity / No workout"""
    none = PlanActivity("x", "run", "run", T0, 3600, link=0)
    assert match_day([w(1)], [none, a(7, "trail_run")]) == {1: 7}
    gone = PlanActivity("x", "run", "run", T0, 3600, link=99)  # not on this day
    assert match_day([w(1)], [gone]) == {1: "x"}


D = date(2026, 12, 22)


@pytest.mark.parametrize(
    ("moving", "planned", "expected"),
    [
        (3300, 3600, "done"),  # Done within margin
        (2400, 3600, "modified"),  # Modified outside margin
        (2880, 3600, "done"),  # exactly 20% off
        (3000, None, "done"),  # no effective duration
    ],
)
def test_status_fulfilled(moving, planned, expected):
    """spec: training-plan / Planned workout status / Done within margin
    spec: training-plan / Planned workout status / Modified outside margin"""
    assert status(D, D, moving, planned) == expected


def test_skipped_in_the_past():
    """spec: training-plan / Planned workout status / Skipped in the past"""
    assert status(date(2026, 12, 21), D, None, 3600) == "skipped"


def test_still_planned_today():
    """spec: training-plan / Planned workout status / Still planned today"""
    assert status(D, D, None, 3600) == "planned"


def test_totals_of_a_week():
    """spec: training-plan / Planned vs done totals / Totals of a week"""
    assert totals([(3600, 50), (5400, 70)]) == (9000, 120)
    assert totals([(3300, 45), (1800, 20)]) == (5100, 65)


def test_rest_of_week_projected():
    """spec: training-plan / Projected form / Rest of week projected"""
    wed = date(2026, 12, 23)
    got = projected_day_loads({}, [(date(2026, 12, 24), 80)], wed)
    assert got == {date(2026, 12, 24): 80}


def test_done_workout_is_not_counted_twice():
    """spec: training-plan / Projected form / Done workout is not counted twice"""
    # the caller passes only workouts with status planned; a done one adds nothing
    assert projected_day_loads({D: 55.0}, [], D) == {D: 55.0}


def test_planned_load_adds_to_done_load():
    """spec: training-plan / Projected form / Rest of week projected"""
    assert projected_day_loads({D: 20.0}, [(D, 80)], D) == {D: 100.0}


def test_future_week_builds_on_plans_before_it():
    """spec: training-plan / Projected form / Future week builds on plans before it"""
    today, nxt = date(2026, 12, 23), date(2026, 12, 28)
    with_plan = daily_series(projected_day_loads({}, [(date(2026, 12, 24), 80)], today), nxt, nxt)
    without = daily_series({}, nxt, nxt)
    assert with_plan[0].ctl > without[0].ctl


def test_past_week_equals_daily_series():
    """spec: training-plan / Projected form / Past week"""
    loads = {date(2026, 12, 14): 50.0, date(2026, 12, 16): 30.0}
    start, end = date(2026, 12, 14), date(2026, 12, 20)
    got = projected_day_loads(loads, [(date(2026, 12, 21), 80)], date(2026, 12, 21))
    assert daily_series(got, start, end) == daily_series(loads, start, end)


# --- weekly-planner 4.2: push rules ------------------------------------------------------


MON = date(2026, 12, 21)
NEXT = date(2026, 12, 28)


def pw(id=1, d=date(2026, 12, 22), sport="run", pushed=True, **kw) -> PlannedWorkout:
    base = dict(
        id=id, date=d, sport_key=sport, name="n", note="", steps=[], revision=1,
        event_id="e1" if pushed else None,
        pushed_revision=1 if pushed else None, pushed_date=d if pushed else None, deleted=False,
    )  # fmt: skip
    return PlannedWorkout(**{**base, **kw})


def sp(key: str, indoor: bool = False) -> Sport:
    return Sport(key=key, name=key, family="x", has_gps=False, indoor=indoor)


def test_indoor_ride_event():
    """spec: plan-push / Event content from steps / Indoor ride"""
    w = pw(7, sport="indoor_ride", name="Sweet spot",
        note="Keep cadence high",
        steps=[Step(type="interval", length=TimedLength(unit="s", value=600),
                    target=Target(kind="power", mode="zone", low=2))],
    )  # fmt: skip
    assert event_body(w, sp("indoor_ride", True)) == {
        "category": "WORKOUT",
        "start_date_local": "2026-12-22T00:00:00",
        "type": "VirtualRide",
        "name": "Sweet spot",
        "description": "Keep cadence high\n\n- Interval 10m Z2 intensity=interval",
        "indoor": True,
        "external_id": "train-buddy-7",
    }


def test_workout_without_steps_event():
    """spec: plan-push / Event content from steps / Workout without steps"""
    body = event_body(pw(sport="padel", note="Club night"), sp("padel"))
    assert body["type"] == "Padel" and body["description"] == "Club night"
    assert "moving_time" not in body and "icu_training_load" not in body


def test_second_push_without_changes():
    """spec: plan-push / Only changes are sent / Second push without changes"""
    assert push_ops([pw()], MON, MON) == []


def test_moved_workout_updates():
    """spec: plan-push / Only changes are sent / Moved workout"""
    w = pw(d=date(2026, 12, 24), pushed_date=date(2026, 12, 22), revision=2)
    assert push_ops([w], MON, MON) == [Op("update", 1)]


def test_deleted_workout_deletes():
    """spec: plan-push / Only changes are sent / Deleted workout"""
    assert push_ops([pw(deleted=True)], MON, MON) == [Op("delete", 1)]


def test_moved_to_another_week():
    """spec: plan-push / Only changes are sent / Moved to another week"""
    w = pw(d=date(2026, 12, 29), pushed_date=date(2026, 12, 22), revision=2)
    assert push_ops([w], MON, MON) == []
    assert push_ops([w], NEXT, MON) == [Op("update", 1)]


def test_never_pushed_creates():
    """Task 4.2 check."""
    assert push_ops([pw(pushed=False)], MON, MON) == [Op("create", 1)]


def test_past_workouts_are_not_sent():
    """spec: plan-push / Past workouts are not sent (unit)
    spec: plan-push / Push state of a week / Past week never sent"""
    never = pw(pushed=False)  # Tuesday 22
    assert push_ops([never], MON, date(2026, 12, 23)) == []
    assert week_push_state([never], MON, date(2026, 12, 23)) == "empty"
    assert push_ops([never], MON, date(2026, 12, 22)) == [Op("create", 1)]
    assert push_ops([pw(revision=2)], MON, date(2026, 12, 23)) == [Op("update", 1)]
    assert push_ops([pw(deleted=True)], MON, date(2026, 12, 23)) == [Op("delete", 1)]


def test_edit_after_push():
    """spec: plan-push / Push state of a week / Edit after push"""
    assert week_push_state([pw()], MON, MON) == "pushed"
    assert week_push_state([pw(revision=2)], MON, MON) == "not_pushed"


def test_deletion_pending():
    """spec: plan-push / Push state of a week / Deletion pending"""
    assert week_push_state([pw(deleted=True)], MON, MON) == "not_pushed"
    assert week_push_state([], MON, MON) == "empty"


def test_every_catalog_sport_has_an_intervals_type(client):
    """Task 4.2 check."""
    from sqlalchemy import select
    from sqlalchemy.orm import Session

    with Session(client.app.state.engine) as s:
        assert set(s.scalars(select(Sport.key))) <= set(INTERVALS_TYPE)


D = date(2026, 12, 23)


def test_check_forward() -> None:
    """spec: training-plan / Planning only forward"""
    assert check_forward(None, D, D) is None  # create today
    assert check_forward(D, D, D) is None
    assert check_forward(None, D - timedelta(1), D) == "Date is in the past"
    assert check_forward(D + timedelta(1), D - timedelta(1), D) == "Date is in the past"
    assert check_forward(D - timedelta(1), D + timedelta(1), D) == "Past workouts cannot be edited"
