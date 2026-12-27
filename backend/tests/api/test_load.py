from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.sync.store import upsert_wellness
from tests.api.test_activities import NOW, _engine, _payload, _seed

# _payload(hours_ago=24) starts 2026-12-18 00:00 UTC; 48 -> 12-17 and so on.
NO_LOAD: dict[str, Any] = {"icu_training_load": None, "moving_time": 3600}


def daily(c: TestClient, start: str, end: str) -> list[dict[str, Any]]:
    r = c.get("/api/load/daily", params={"start": start, "end": end})
    assert r.status_code == 200
    return r.json()  # type: ignore[no-any-return]


def test_series_for_a_range(client: TestClient) -> None:
    """spec: training-load / Daily series API / Series for a range"""
    _seed(client, _payload("a", "Ride", 24, icu_training_load=42))
    body = daily(client, "2026-12-01", "2026-12-14")
    assert [d["date"] for d in body] == [f"2026-12-{i:02d}" for i in range(1, 15)]
    assert {"load", "ctl", "atl", "tsb", "hrv", "resting_hr", "sleep_s"} <= body[0].keys()


def test_day_without_wellness(client: TestClient) -> None:
    """spec: training-load / Daily series API / Day without wellness"""
    _seed(client, _payload("a", "Ride", 24, icu_training_load=42))
    with Session(_engine(client)) as s, s.begin():
        upsert_wellness(
            s, {"id": "2026-12-17", "hrv": 55.5, "restingHR": 48, "sleepSecs": 25000}, NOW
        )
    by_date = {d["date"]: d for d in daily(client, "2026-12-17", "2026-12-18")}
    assert by_date["2026-12-17"]["hrv"] == 55.5 and by_date["2026-12-17"]["sleep_s"] == 25000
    d = by_date["2026-12-18"]
    assert (d["hrv"], d["resting_hr"], d["sleep_s"]) == (None, None, None)
    assert d["load"] == 42 and d["ctl"] == 1


@pytest.mark.parametrize(
    ("start", "end"), [("2026-12-10", "2026-12-09"), ("2025-11-24", "2026-12-29")]
)
def test_invalid_range(client: TestClient, start: str, end: str) -> None:
    """spec: training-load / Daily series API / Invalid range"""
    r = client.get("/api/load/daily", params={"start": start, "end": end})
    assert r.status_code == 422


def test_range_of_400_days_allowed(client: TestClient) -> None:
    """spec: training-load / Daily series API / Invalid range (limit is inclusive 400 days)"""
    assert len(daily(client, "2025-11-24", "2026-12-28")) == 400


def test_no_activities_stored(client: TestClient) -> None:
    """spec: training-load / Daily series API / No activities stored"""
    body = daily(client, "2026-12-01", "2026-12-03")
    assert all(d[k] == 0 for d in body for k in ("load", "ctl", "atl", "tsb"))


def test_week_split_by_sport(client: TestClient) -> None:
    """spec: training-load / Weekly totals API / Week split by sport"""
    _seed(
        client,
        _payload("r1", "Run", 96, icu_training_load=50, moving_time=3600),  # Mon 12-14
        _payload("r2", "Run", 72, icu_training_load=50, moving_time=3600),
        _payload("b1", "Ride", 48, icu_training_load=100, moving_time=7200),
    )
    (w, prev) = client.get("/api/load/weeks", params={"until": "2026-12-19", "count": 2}).json()
    assert (w["week_start"], w["moving_time_s"], w["load"]) == ("2026-12-14", 14400, 200)
    assert {(s["sport_key"], s["moving_time_s"], s["load"]) for s in w["sports"]} == {
        ("run", 7200, 100),
        ("ride", 7200, 100),
    }
    assert prev["sports"] == [] and prev["load"] == 0


def test_override_moves_time_between_sports(client: TestClient) -> None:
    """spec: training-load / Weekly totals API / Override moves time between sports"""
    _seed(client, _payload("r1", "Run", 48, icu_training_load=50, moving_time=3600))
    assert (
        client.put("/api/activities/r1/sport", json={"sport_key": "orienteering"}).status_code
        == 200
    )
    (w,) = client.get("/api/load/weeks", params={"until": "2026-12-19", "count": 1}).json()
    assert [s["sport_key"] for s in w["sports"]] == ["orienteering"]


@pytest.mark.parametrize("count", [0, 53])
def test_week_count_out_of_range(client: TestClient, count: int) -> None:
    """spec: training-load / Weekly totals API / Week count out of range"""
    r = client.get("/api/load/weeks", params={"until": "2026-12-19", "count": count})
    assert r.status_code == 422


def test_rpe_change_updates_load(client: TestClient) -> None:
    """spec: training-load / Loads always current / RPE change updates load"""
    _seed(client, _payload("s1", "WeightTraining", 24, **NO_LOAD))
    client.put("/api/activities/s1/feedback", json={"rpe": 7})
    assert daily(client, "2026-12-18", "2026-12-18")[0]["load"] == 70
    client.put("/api/activities/s1/feedback", json={"rpe": 9})
    assert daily(client, "2026-12-18", "2026-12-18")[0]["load"] == 90


def test_new_activity_after_a_sync(client: TestClient) -> None:
    """spec: training-load / Loads always current / New activity after a sync"""
    assert daily(client, "2026-12-18", "2026-12-18")[0]["load"] == 0
    _seed(client, _payload("a", "Ride", 24, icu_training_load=42))
    assert daily(client, "2026-12-18", "2026-12-18")[0]["load"] == 42


def test_full_recompute_matches_incremental(client: TestClient) -> None:
    """spec: data-store / Derived data is rebuildable / Full recompute matches incremental result"""
    _seed(
        client,
        _payload("a", "Ride", 24 * 40, icu_training_load=80),
        _payload("b", "Run", 24 * 5, icu_training_load=42),
    )
    full = daily(client, "2026-11-01", "2026-12-19")
    assert daily(client, "2026-12-10", "2026-12-19") == full[-10:]


def test_two_sessions_on_one_day(client: TestClient) -> None:
    """spec: training-load / Daily load / Two sessions on one day"""
    _seed(
        client,
        _payload("run", "Run", 24, icu_training_load=42),
        _payload("str", "WeightTraining", 23, icu_training_load=None, moving_time=1800, icu_rpe=6),
    )
    assert daily(client, "2026-12-18", "2026-12-18")[0]["load"] == 72


def test_load_in_the_list(client: TestClient) -> None:
    """spec: activity-log / Training load in the activity API / Load in the list"""
    _seed(client, _payload("r1", "Run", 24, icu_training_load=42, hr_load=42, power_load=None))
    item = client.get("/api/activities").json()["items"][0]
    assert (item["load"], item["load_method"]) == (42, "hr")


def test_load_in_the_detail(client: TestClient) -> None:
    """spec: activity-log / Training load in the activity API / Load in the detail"""
    _seed(client, _payload("s1", "WeightTraining", 24, **NO_LOAD))
    client.put("/api/activities/s1/feedback", json={"rpe": 7})
    d = client.get("/api/activities/s1").json()
    assert (d["load"], d["load_method"]) == (70, "rpe")
    assert client.get("/api/activities").json()["items"][0]["load"] == 70


def test_feedback_response_carries_new_load(client: TestClient) -> None:
    """spec: training-load / Loads always current / RPE change updates load (activity side)"""
    _seed(client, _payload("s1", "WeightTraining", 24, **NO_LOAD))
    client.put("/api/activities/s1/feedback", json={"rpe": 7})
    assert client.put("/api/activities/s1/feedback", json={"rpe": 9}).json()["load"] == 90


def test_no_load_in_the_list_and_detail(client: TestClient) -> None:
    """spec: activity-log / Training load in the activity API (method none edge)"""
    _seed(client, _payload("n1", "WeightTraining", 24, **NO_LOAD))
    assert client.get("/api/activities").json()["items"][0]["load_method"] == "none"
    d = client.get("/api/activities/n1").json()
    assert (d["load"], d["load_method"]) == (0, "none")


def test_distance_in_weeks(client: TestClient) -> None:
    """spec: training-load / Weekly totals API / Distance by sport"""
    _seed(
        client,
        _payload("r1", "Run", 96, distance=10000, moving_time=60),
        _payload("r2", "Run", 72, distance=12000, moving_time=60),
        _payload("b1", "Ride", 48, distance=45000, moving_time=60),
        _payload("g1", "WeightTraining", 48, distance=None, moving_time=60),
    )
    (w,) = client.get("/api/load/weeks", params={"until": "2026-12-19", "count": 1}).json()
    assert w["distance_m"] == 67000
    assert {s["sport_key"]: s["distance_m"] for s in w["sports"]}["run"] == 22000


def test_sport_without_distance_is_null(client: TestClient) -> None:
    """spec: training-load / Weekly totals API / Sport without distance"""
    _seed(
        client,
        _payload("g1", "WeightTraining", 48, distance=None, moving_time=60),
        _payload("r1", "Run", 48, distance=8000, moving_time=60),
    )
    (w,) = client.get("/api/load/weeks", params={"until": "2026-12-19", "count": 1}).json()
    assert {s["sport_key"]: s["distance_m"] for s in w["sports"]}["strength"] is None
    assert w["distance_m"] == 8000


def test_moving_time_per_day(client: TestClient) -> None:
    """spec: training-load / Daily series API / Moving time per day"""
    _seed(
        client,
        _payload("r1", "Run", 24, moving_time=2400),
        _payload("b1", "Ride", 23, moving_time=3600),
        _payload("w1", "Walk", 22, moving_time=1800),
    )
    assert client.put("/api/activities/w1/hidden", json={"hidden": True}).status_code == 200
    (d,) = daily(client, "2026-12-18", "2026-12-18")
    assert d["moving_time_s"] == 6000


def test_day_without_activities(client: TestClient) -> None:
    """spec: training-load / Daily series API / Day without activities"""
    (d,) = daily(client, "2026-12-18", "2026-12-18")
    assert d["moving_time_s"] == 0


def test_moving_time_per_local_day(client: TestClient) -> None:
    """spec: training-load / Daily series API / Moving time per day"""
    # 23:00 UTC on 12-17 is already 12-18 for the athlete
    late = _payload("a", "Run", 25, start_date_local="2026-12-18T00:30:00", moving_time=600)
    _seed(client, late, _payload("b", "Run", 20, moving_time=None))
    before, day = daily(client, "2026-12-17", "2026-12-18")
    assert (before["moving_time_s"], day["moving_time_s"]) == (0, 600)
