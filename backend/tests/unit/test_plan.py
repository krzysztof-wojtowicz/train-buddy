from datetime import UTC, date, datetime, timedelta

import pytest

from app.domain.load import daily_series
from app.domain.plan import (
    PlanActivity,
    PlanWorkout,
    effective,
    match_day,
    projected_day_loads,
    status,
    totals,
)
from app.domain.workout_text import Estimate

T0 = datetime(2026, 12, 22, 8, tzinfo=UTC)


def w(id: int, sport: str = "run", family: str = "run", dur: int | None = 3600) -> PlanWorkout:
    return PlanWorkout(id, sport, family, dur)


def a(id: int, sport: str = "run", family: str = "run", moving: int = 3600, hour: int = 0):
    return PlanActivity(id, sport, family, T0 + timedelta(hours=hour), moving)


def test_manual_load_overrides_estimate():
    """spec: training-plan / Effective planned values / Manual load overrides estimate"""
    assert effective(None, 45, Estimate(1800, 32, True)) == (1800, 45)


def test_manual_duration_for_free_text():
    """spec: training-plan / Effective planned values / Manual duration for free text"""
    assert effective(5400, None, None) == (5400, None)


def test_same_day_same_family():
    """spec: training-plan / Matching activities / Same day, same family"""
    assert match_day([w(1, "indoor_ride", "ride")], [a(7, "ride", "ride")]) == {1: 7}


def test_different_family_does_not_match():
    """spec: training-plan / Matching activities / Different family does not match"""
    assert match_day([w(1)], [a(7, "ride", "ride")]) == {}


def test_two_workouts_two_activities():
    """spec: training-plan / Matching activities / Two workouts, two activities"""
    got = match_day([w(1, dur=1800), w(2, dur=5400)], [a(7, moving=5100), a(8, moving=2100)])
    assert got == {1: 8, 2: 7}


def test_same_sport_preferred_over_closer_duration():
    """spec: training-plan / Matching activities / Same day, same family"""
    ws = [w(1, "run", dur=3600)]
    acts = [a(7, "trail_run", moving=3600), a(8, "run", moving=1000)]
    assert match_day(ws, acts) == {1: 8}


def test_one_activity_never_fulfils_two_workouts():
    """spec: training-plan / Matching activities / Two workouts, two activities"""
    assert match_day([w(1), w(2)], [a(7)]) == {1: 7}


def test_workout_without_duration_still_matches():
    """spec: training-plan / Matching activities / Same day, same family"""
    assert match_day([w(1, dur=None)], [a(7)]) == {1: 7}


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
