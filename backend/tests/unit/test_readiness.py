from dataclasses import replace

import pytest

from app.domain import readiness as r
from app.domain.readiness import Parts, level, total

ALL = Parts(hrv=90, sleep=80, load=70, rhr=60, check_in=50)


def test_all_parts() -> None:
    """spec: readiness / Readiness score / All parts"""
    assert total(ALL, unwell=False) == 76


def test_missing_part() -> None:
    """spec: readiness / Readiness score / Missing part"""
    assert total(Parts(hrv=90, sleep=80, load=70, rhr=60), unwell=False) == 79


def test_nothing_to_go_by() -> None:
    """spec: readiness / Readiness score / Nothing to go by"""
    assert total(Parts(load=70, rhr=60, check_in=50), unwell=True) is None
    assert total(Parts(hrv=90), unwell=False) == 90
    assert total(Parts(sleep=80), unwell=False) == 80


@pytest.mark.parametrize(
    ("parts", "score"),
    [
        (Parts(hrv=90, load=30), 66),
        (Parts(sleep=80, rhr=0, check_in=100), 68),
    ],
)
def test_reweighting(parts: Parts, score: int) -> None:
    """spec: readiness / Readiness score / Missing part (other combinations)"""
    assert total(parts, unwell=False) == score


def test_good_sleep() -> None:
    """spec: readiness / Part scores / Good sleep"""
    assert r.sleep_part(91, 6 * 3600) == 91


def test_sleep_without_a_score() -> None:
    """spec: readiness / Part scores / Sleep without a score"""
    assert r.sleep_part(None, 6 * 3600) == 75
    assert r.sleep_part(None, 10 * 3600) == 100


@pytest.mark.parametrize(
    ("avg", "score"),
    [
        (55, 90),
        (48, 90),
        (62, 90),
        (41, 45),
        (34, 0),
        (20, 0),
        (69, 70),
        (200, 50),
        (44.5, 67.5),
        (65.5, 80),
    ],
)
def test_low_hrv(avg: float, score: float) -> None:
    """spec: readiness / Part scores / Low HRV"""
    assert r.hrv_part(avg, 48, 62) == pytest.approx(score)


def test_hrv_range_without_width() -> None:
    """spec: readiness / Part scores / Low HRV (a baseline without spread)"""
    assert r.hrv_part(50, 50, 50) == 90
    assert r.hrv_part(49, 50, 50) == 45
    assert r.hrv_part(49.5, 49.8, 50.2) == pytest.approx(76.5)  # half-width at least 1 ms


@pytest.mark.parametrize(
    ("tsb", "score"),
    [
        (20, 100),
        (5, 100),
        (-10, 70),
        (-20, 50),
        (-30, 30),
        (-50, 0),
        (-80, 0),
        (-2.5, 85),
        (-40, 15),
    ],
)
def test_tired_from_training(tsb: float, score: float) -> None:
    """spec: readiness / Part scores / Tired from training"""
    assert r.load_part(tsb) == pytest.approx(score)


@pytest.mark.parametrize(
    ("diff", "score"), [(-4, 100), (0, 100), (3, 60), (8, 0), (12, 0), (1.5, 80), (5.5, 30)]
)
def test_resting_heart_rate(diff: float, score: float) -> None:
    """spec: readiness / Part scores (resting heart rate)"""
    assert r.rhr_part(diff) == pytest.approx(score)


@pytest.mark.parametrize(
    ("answers", "score"),
    [
        ((5, 1, 1, 5), 100),
        ((1, 5, 5, 1), 0),
        ((4, None, None, None), 75),
        ((None, 2, None, None), 75),
        ((None, None, None, None), None),
    ],
)
def test_check_in_part(answers: tuple[int | None, ...], score: float | None) -> None:
    """spec: readiness / Part scores (check-in)"""
    assert r.check_in_part(*answers) == score


def test_no_hrv_range_is_provisional() -> None:
    """spec: readiness / Provisional score / No HRV range yet"""
    assert r.provisional(Parts(sleep=80, load=70, rhr=60, check_in=50))


@pytest.mark.parametrize("missing", ["hrv", "sleep", "load", "rhr"])
def test_provisional_while_a_part_is_missing(missing: str) -> None:
    """spec: readiness / Provisional score / No HRV range yet (each measured part)"""
    assert r.provisional(replace(ALL, **{missing: None}))


def test_morning_before_the_check_in() -> None:
    """spec: readiness / Provisional score / Morning before the check-in"""
    assert not r.provisional(Parts(hrv=90, sleep=80, load=70, rhr=60))


def test_illness_limits_readiness() -> None:
    """spec: readiness / Illness or injury limits readiness / Ill with good values"""
    parts = Parts(hrv=82, sleep=82, load=82, rhr=82)
    assert total(parts, unwell=False) == 82
    assert total(parts, unwell=True) == 24
    assert level(24) == "Very low"
    assert total(Parts(hrv=10), unwell=True) == 10  # a cap, not a fixed value


def test_level_limits() -> None:
    """spec: readiness / Readiness levels / Level limits"""
    assert [level(s) for s in (75, 74, 50, 49, 25, 24)] == [
        "Ready",
        "Moderate",
        "Moderate",
        "Low",
        "Low",
        "Very low",
    ]
    assert level(None) is None
