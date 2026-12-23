from datetime import date, datetime, time

import pytest

from app.domain.stats import StatsActivity, group_of, threshold_series, weekly_stats

MON = date(2026, 12, 14)


@pytest.mark.parametrize(
    ("key", "family", "group"),
    [
        ("run", "run", "all_run"),
        ("trail_run", "run", "all_run"),
        ("ride", "ride", "all_ride"),
        ("indoor_ride", "ride", "all_ride"),
        ("orienteering", "run", "orienteering"),
        ("padel", "racket", "padel"),
        ("disc_golf", "target", "disc_golf"),
        ("swim", "swim", "other"),
        ("strength", "gym", "other"),
        ("walk", "other", "other"),
    ],
)
def test_group_of_mirrors_week_group(key: str, family: str, group: str) -> None:
    """spec: stats / Weekly stats API (same groups as the Dashboard week card)"""
    assert group_of(key, family) == group


def act(
    day: date,
    group: str,
    moving: int = 3600,
    zones: list[int] | None = None,
    **kw: float | None,
) -> StatsActivity:
    d = {"distance_m": None, "ascent_m": None, "load": 50.0, "rpe": None, "feel": None, **kw}
    return StatsActivity(day, group, moving, hr_zones=zones or [], **d)  # type: ignore[arg-type]


def test_week_with_two_groups() -> None:
    """spec: stats / Weekly stats API / Week with two groups"""
    rows = [
        act(date(2026, 12, 15), "all_run", 3600, distance_m=10_000, ascent_m=120),
        act(date(2026, 12, 17), "all_ride", 5400, distance_m=40_000),
    ]
    (w,) = weekly_stats(rows, MON, date(2026, 12, 20))
    assert (w.moving_time_s, w.sessions, w.distance_m, w.ascent_m) == (9000, 2, 50_000, 120)
    assert {g.group: g.moving_time_s for g in w.groups} == {"all_run": 3600, "all_ride": 5400}


def test_empty_week_inside_the_range() -> None:
    """spec: stats / Weekly stats API / Empty week inside the range"""
    ws = weekly_stats([act(date(2026, 12, 15), "all_run")], date(2026, 12, 1), date(2026, 12, 20))
    assert [w.week_start for w in ws] == [MON, date(2026, 12, 7), date(2026, 11, 30)]
    assert (ws[1].moving_time_s, ws[1].sessions, ws[1].groups) == (0, 0, [])


def test_zones_summed_by_zone_number() -> None:
    """spec: stats / Zone times per week / Zones summed"""
    rows = [
        act(date(2026, 12, 14), "all_run", zones=[10, 1200, 0]),
        act(date(2026, 12, 15), "all_run", zones=[5, 900]),
    ]
    (w,) = weekly_stats(rows, MON, MON)
    assert w.groups[0].hr_zones_s == [15, 2100, 0]


def test_activity_without_zones_adds_nothing() -> None:
    """spec: stats / Zone times per week / Activity without zones"""
    (w,) = weekly_stats([act(MON, "other", 1800)], MON, MON)
    assert (w.groups[0].hr_zones_s, w.groups[0].moving_time_s) == ([], 1800)


def test_feel_and_rpe_means_ignore_missing() -> None:
    """spec: stats / Weekly stats API (average feel and RPE, none without feedback)"""
    rows = [act(MON, "all_run", feel=2, rpe=4), act(MON, "all_run", feel=4), act(MON, "all_run")]
    (w,) = weekly_stats(rows, MON, MON)
    assert (w.feel, w.rpe) == (3, 4)
    (empty,) = weekly_stats([act(MON, "all_run")], MON, MON)
    assert (empty.feel, empty.rpe) == (None, None)


def ride(day: date, hour: int, ftp: float | None, group: str = "ride") -> tuple:  # type: ignore[type-arg]
    return (day, datetime.combine(day, time(hour)), group, {"icu_ftp": ftp} if ftp else {})


def test_ftp_raised() -> None:
    """spec: stats / Threshold history API / FTP raised"""
    acts = [ride(date(2026, 11, 2), 8, 255), ride(date(2026, 12, 1), 8, 265)]
    s = threshold_series(acts, [], date(2026, 10, 1), date(2026, 12, 31))
    assert s["ftp"] == [(date(2026, 11, 2), 255), (date(2026, 12, 1), 265)]


def test_last_activity_of_the_day_wins() -> None:
    """spec: stats / Threshold history API (a day with several activities takes the last one)"""
    d = date(2026, 12, 1)
    s = threshold_series([ride(d, 18, 265), ride(d, 8, 255)], [], d, d)
    assert s["ftp"] == [(d, 265)]


def test_run_thresholds_and_missing_values() -> None:
    """spec: stats / Threshold history API / No values"""
    d = date(2026, 12, 1)
    run = (d, datetime.combine(d, time(8)), "run", {"threshold_pace": 4.0})
    s = threshold_series([run], [], d, d)
    assert s["threshold_pace"] == [(d, 4.0)] and s["lthr"] == [] and s["ftp"] == []


def test_eftp_from_wellness_ride_entry() -> None:
    """spec: stats / Threshold history API / eFTP from wellness"""
    d = date(2026, 12, 17)
    well = [(d, {"sportInfo": [{"type": "Run"}, {"type": "Ride", "eftp": 156.6}]}), (MON, {})]
    s = threshold_series([], well, MON, d)
    assert s["eftp"] == [(d, 156.6)]


def test_sunday_and_monday_fall_in_adjacent_weeks() -> None:
    """spec: stats / Weekly stats API / Week with two groups (Monday-based week boundary)"""
    rows = [act(date(2026, 12, 20), "all_run"), act(date(2026, 12, 21), "all_run")]
    nxt, cur = weekly_stats(rows, MON, date(2026, 12, 21))
    assert (cur.week_start, cur.sessions) == (MON, 1) and (nxt.week_start, nxt.sessions) == (
        date(2026, 12, 21),
        1,
    )


def test_range_starting_mid_week_returns_that_whole_week() -> None:
    """spec: stats / Weekly stats API / Empty week inside the range"""
    ws = weekly_stats([], date(2026, 12, 17), date(2026, 12, 17))
    assert [w.week_start for w in ws] == [MON]


def test_zone_lists_of_different_length_pad_to_longest() -> None:
    """spec: stats / Zone times per week / Zones summed"""
    (w,) = weekly_stats(
        [act(MON, "other", zones=[1]), act(MON, "other", zones=[1, 2, 3])], MON, MON
    )
    assert w.groups[0].hr_zones_s == [2, 2, 3]
