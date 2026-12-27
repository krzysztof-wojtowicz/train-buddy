from datetime import date
from typing import Literal

import pytest

from app.domain.performance import newest, race_times, rate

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


# design D6: Fair, Good, Excellent, Superior from 20-29 to 70-79
LIMITS: dict[Literal["male", "female"], list[tuple[float, float, float, float]]] = {
    "male": [
        (41.7, 45.4, 51.1, 55.4),
        (40.5, 44, 48.3, 54),
        (38.5, 42.4, 46.4, 52.5),
        (35.6, 39.2, 43.4, 48.9),
        (32.3, 35.5, 39.5, 45.7),
        (29.4, 32.3, 36.7, 42.1),
    ],
    "female": [
        (36.1, 39.5, 43.9, 49.6),
        (34.4, 37.8, 42.4, 47.4),
        (33, 36.3, 39.7, 45.3),
        (30.1, 33, 36.7, 41.1),
        (27.5, 30, 33, 37.8),
        (25.9, 28.1, 30.9, 36.7),
    ],
}
NAMES = ("Poor", "Fair", "Good", "Excellent", "Superior")


@pytest.mark.parametrize("sex", ["male", "female"])
@pytest.mark.parametrize("decade", range(6))
def test_on_the_limit(sex: Literal["male", "female"], decade: int) -> None:
    """spec: health / VO2 max rating / On the limit"""
    born = date(TODAY.year - 25 - 10 * decade, 1, 1)
    limits = LIMITS[sex][decade]
    for i, limit in enumerate(limits):
        assert rate(limit, sex, born, TODAY) == (NAMES[i + 1], limits)
        assert rate(round(limit - 0.1, 1), sex, born, TODAY) == (NAMES[i], limits)


@pytest.mark.parametrize(
    ("age", "decade"), [(10, 0), (19, 0), (20, 0), (29, 0), (30, 1), (79, 5), (80, 5), (99, 5)]
)
def test_rating_ages(age: int, decade: int) -> None:
    """spec: health / VO2 max rating (below 20 as 20-29, above 79 as 70-79)"""
    born = date(TODAY.year - age, 1, 1)
    assert rate(50, "male", born, TODAY)[1] == LIMITS["male"][decade]


def test_birthday() -> None:
    """spec: health / VO2 max rating / Birthday"""
    born = date(1986, 12, 27)
    assert rate(52.6, "male", born, TODAY) == ("Superior", LIMITS["male"][2])
    assert rate(52.6, "male", born, date(2026, 12, 26)) == ("Excellent", LIMITS["male"][1])


@pytest.mark.parametrize(
    ("day", "decade"),
    [
        (date(2026, 2, 28), 0),  # 29 years: no 29 February this year, not yet 30
        (date(2026, 3, 1), 1),
        (date(2036, 2, 28), 1),  # 39
        (date(2036, 2, 29), 2),  # 40 on the birthday itself
    ],
)
def test_birthday_on_29_february(day: date, decade: int) -> None:
    """spec: health / VO2 max rating / Birthday (born on a leap day)"""
    assert rate(50, "female", date(1996, 2, 29), day)[1] == LIMITS["female"][decade]
