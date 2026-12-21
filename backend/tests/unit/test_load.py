from datetime import UTC, date, datetime, timedelta

import pytest

from app.domain.load import activity_load, daily_series, local_day, step, weekly_totals

D = date(2026, 1, 5)


@pytest.mark.parametrize(
    ("scenario", "args", "expected"),
    [
        ("Load from power", (22, "power", None, 3600, 3600), (22, "power")),
        ("Load from heart rate", (42, "hr", None, 3600, 3600), (42, "hr")),
        ("Source load wins over RPE", (42, "hr", 9, 3600, 3600), (42, "hr")),
        ("Strength session with RPE", (None, None, 7, 3600, 3700), (70, "rpe")),
        ("Source RPE used", (None, None, 6, 2700, 2700), (45, "rpe")),
        ("Zero source load treated as missing", (0, "source", 4, 1800, 1800), (20, "rpe")),
        ("No load data", (None, None, None, 3600, 3600), (0, "none")),
        ("elapsed time used when moving time is missing", (None, None, 6, None, 1800), (30, "rpe")),
        ("RPE without any duration", (None, None, 6, None, None), (0, "none")),
    ],
)
def test_activity_load(scenario: str, args: tuple, expected: tuple) -> None:  # type: ignore[type-arg]
    """One row per scenario (first column).
    spec: training-load / Activity load from the source / Load from power
    spec: training-load / Activity load from the source / Load from heart rate
    spec: training-load / Activity load from the source / Source load wins over RPE
    spec: training-load / Session-RPE load / Strength session with RPE
    spec: training-load / Session-RPE load / Source RPE used
    spec: training-load / Session-RPE load / Zero source load treated as missing
    spec: training-load / Activity without load / No load data
    """
    assert activity_load(*args) == expected


def test_local_day_decides() -> None:
    """spec: training-load / Daily load / Local day decides"""
    start = datetime(2026, 12, 10, 22, 30, tzinfo=UTC)
    assert local_day(start, 3600) == date(2026, 12, 10)
    assert local_day(start, 7200) == date(2026, 12, 11)


def test_first_training_day() -> None:
    """spec: training-load / Fitness, fatigue and form / First training day"""
    d = daily_series({D: 70.0}, D, D)[0]
    assert (round(d.ctl, 2), round(d.atl, 2), round(d.tsb, 2)) == (1.67, 10.0, -8.33)


def test_rest_day_decays() -> None:
    """spec: training-load / Fitness, fatigue and form / Rest day decays"""
    ctl, atl = step(50.0, 70.0, 0.0)
    assert (round(ctl, 2), round(atl, 2), round(ctl - atl, 2)) == (48.81, 60.0, -11.19)


def test_range_starts_after_history() -> None:
    """spec: training-load / Fitness, fatigue and form / Range starts after history"""
    late = D + timedelta(days=400)
    full = daily_series({D: 70.0}, D, late)
    window = daily_series({D: 70.0}, late, late)
    assert window == [full[-1]] and window[0].ctl > 0


def test_week_split_by_sport() -> None:
    """spec: training-load / Weekly totals API / Week split by sport"""
    rows = [
        (D, "run", 3600, 50.0, None),
        (D + timedelta(days=1), "run", 3600, 50.0, None),
        (D + timedelta(days=2), "ride", 7200, 100.0, None),
    ]
    (w,) = weekly_totals(rows, D, 1)
    assert (w.moving_time_s, w.load) == (14400, 200)
    assert {(s.sport_key, s.moving_time_s, s.load) for s in w.sports} == {
        ("ride", 7200, 100),
        ("run", 7200, 100),
    }


def test_empty_week_and_monday_start() -> None:
    """spec: training-load / Weekly totals API / Empty week"""
    sunday = date(2026, 1, 11)
    weeks = weekly_totals([(D, "run", 60, 5.0, None)], sunday, 2)
    assert [w.week_start for w in weeks] == [date(2026, 1, 5), date(2025, 12, 29)]
    assert weeks[1].sports == [] and weeks[1].load == 0 and weeks[1].moving_time_s == 0


def test_sports_sorted_by_load() -> None:
    rows = [(D, "a", 1, 5.0, None), (D, "b", 1, 9.0, None)]
    assert [s.sport_key for s in weekly_totals(rows, D, 1)[0].sports] == ["b", "a"]


def test_distance_by_sport() -> None:
    """spec: training-load / Weekly totals API / Distance by sport"""
    rows = [
        (D, "run", 1, 1.0, 10000.0),
        (D, "run", 1, 1.0, 12000.0),
        (D, "ride", 1, 1.0, 45000.0),
    ]
    (w,) = weekly_totals(rows, D, 1)
    assert w.distance_m == 67000
    assert {s.sport_key: s.distance_m for s in w.sports} == {"run": 22000, "ride": 45000}


def test_sport_without_distance() -> None:
    """spec: training-load / Weekly totals API / Sport without distance"""
    (w,) = weekly_totals([(D, "gym", 1, 1.0, None), (D, "run", 1, 1.0, 8000.0)], D, 1)
    assert {s.sport_key: s.distance_m for s in w.sports} == {"gym": None, "run": 8000}
    assert w.distance_m == 8000


def test_week_distance_null_when_no_activity_has_one() -> None:
    """spec: training-load / Weekly totals API / Sport without distance"""
    (w,) = weekly_totals([(D, "gym", 1, 1.0, None)], D, 1)
    assert w.distance_m is None
