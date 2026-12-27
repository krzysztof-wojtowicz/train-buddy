from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.api.test_activities import _payload, _seed
from tests.api.test_wellness import TODAY, garmin, seed


def get(c: TestClient) -> Any:
    r = c.get("/api/readiness", params={"today": str(TODAY)})
    assert r.status_code == 200, r.text
    return r.json()


def ride(c: TestClient, id_: str, ago: int) -> None:
    day = TODAY - timedelta(days=ago)
    local = {"start_date": f"{day}T10:00:00Z", "start_date_local": f"{day}T12:00:00"}
    _seed(c, _payload(id_, "Ride", 0, icu_training_load=150, **local))


def good_days(c: TestClient) -> None:
    night = {"hrv": 50, "restingHR": 50, "sleepSecs": 25000, "sleepScore": 80}
    seed(c, {i: night for i in range(20)})


def test_empty_app_has_no_score(client: TestClient) -> None:
    """spec: readiness / Readiness score / Nothing to go by (API)"""
    assert get(client) == {
        "date": str(TODAY),
        "score": None,
        "level": None,
        "provisional": True,
        "parts": {"hrv": None, "sleep": None, "load": None, "rhr": None, "check_in": None},
    }


def test_parts_from_stored_data(client: TestClient) -> None:
    """spec: readiness / Readiness score / Missing part (no check-in yet)"""
    good_days(client)
    ride(client, "a1", 3)
    b = get(client)
    parts = b["parts"]
    assert (parts["hrv"], parts["sleep"], parts["rhr"], parts["check_in"]) == (90, 80, 100, None)
    assert parts["load"] is not None and b["provisional"] is False
    assert b["score"] is not None and b["level"] == "Ready"


def test_training_today_leaves_the_load_part(client: TestClient) -> None:
    """spec: readiness / Part scores / Training today"""
    good_days(client)
    ride(client, "a1", 1)
    before = get(client)["parts"]["load"]
    ride(client, "a2", 0)
    assert get(client)["parts"]["load"] == before and before < 100


def test_report_illness(client: TestClient) -> None:
    """spec: check-in / Check-in updates readiness / Report illness"""
    good_days(client)
    r = client.put(f"/api/check-in/{TODAY}", json={"unwell": True, "energy": 5})
    assert r.status_code == 200, r.text
    b = get(client)
    assert (b["score"], b["level"], b["parts"]["check_in"]) == (24, "Very low", 100)


def test_load_part_is_yesterdays_form(client: TestClient) -> None:
    """spec: readiness / Part scores / Tired from training (from stored rides)"""
    good_days(client)
    ride(client, "a0", 0)
    assert get(client)["parts"]["load"] is None  # no history up to yesterday
    ride(client, "a1", 1)
    b = get(client)
    # load 150 yesterday: form 150/42 - 150/7 = -17.86, part 70 - 2 * 7.86 = 54.3
    assert (b["parts"]["load"], b["score"], b["provisional"]) == (54, 80, False)


@pytest.mark.parametrize(("ago", "part"), [(6, 45), (7, 90)])
def test_garmin_range_within_7_days(client: TestClient, ago: int, part: int) -> None:
    """spec: training-data / HRV range / Garmin range preferred (and its age limit)"""
    good_days(client)  # HRV 50 every day, so the baseline fallback is 50..50
    garmin(client, ago, 57, 71)
    assert get(client)["parts"]["hrv"] == part


def test_no_hrv_range_yet(client: TestClient) -> None:
    """spec: readiness / Provisional score / No HRV range yet (from stored data)"""
    seed(client, {i: {"hrv": 50, "sleepSecs": 25000, "sleepScore": 80} for i in range(10)})
    b = get(client)
    assert (b["parts"]["hrv"], b["score"], b["provisional"]) == (None, 80, True)


@pytest.mark.parametrize(("ago", "part"), [(1, 75), (2, None)])
def test_sleep_of_today_or_yesterday(client: TestClient, ago: int, part: int | None) -> None:
    """spec: readiness / Part scores / Sleep without a score (which night counts)"""
    seed(client, {ago: {"sleepSecs": 6 * 3600}})
    assert get(client)["parts"]["sleep"] == part


def test_yesterdays_check_in_does_not_count(client: TestClient) -> None:
    """spec: readiness / Illness or injury limits readiness (today's check-in only)"""
    good_days(client)
    day = TODAY - timedelta(days=1)
    assert client.put(f"/api/check-in/{day}", json={"unwell": True}).status_code == 200
    b = get(client)
    assert b["score"] > 24 and b["parts"]["check_in"] is None
