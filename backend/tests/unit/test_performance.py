from datetime import date

from app.domain.performance import newest, race_times

TODAY = date(2026, 12, 27)


def test_estimates() -> None:
    """spec: health / Performance API / Estimates"""
    times = dict(race_times(1000 / 240))
    assert 38 * 60 <= times[10000] <= 40 * 60
    assert times[42195] / 42195 > times[21097.5] / 21097.5
    assert list(times) == [5000, 10000, 21097.5, 42195]


def test_no_threshold() -> None:
    """spec: health / Performance API / No threshold"""
    assert race_times(None) == [] and race_times(0) == []


def test_newest_of_the_last_90_days() -> None:
    """spec: health / Performance API (newest VO2 max of the last 90 days)"""
    values = [(date(2026, 9, 29), 50.0), (date(2026, 12, 1), None), (date(2026, 12, 28), 60.0)]
    assert newest(values, TODAY) == (date(2026, 9, 29), 50.0)  # day 90
    assert newest([(date(2026, 9, 28), 50.0)], TODAY) is None
