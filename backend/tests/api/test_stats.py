from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.sync.store import upsert_wellness
from tests.api.test_activities import NOW, _engine, _payload, _seed
from tests.api.test_plan import HOUR_Z2, act, add

# NOW is Saturday 2026-12-19 00:00 UTC; hours_ago 84 is Tuesday 12-15 12:00, 60 is Wednesday 12-16
RUN = {"moving_time": 3600, "distance": 10_000, "total_elevation_gain": 120}
RUN_ZONES = {"icu_hr_zones": [140, 160, 180], "icu_hr_zone_times": [100, 1200, 0]}
WEEK = {"from": "2026-12-14", "to": "2026-12-20", "today": "2026-12-23"}


def weeks(c: TestClient, **kw: str) -> Any:
    r = c.get("/api/stats/weeks", params={**WEEK, **kw})
    assert r.status_code == 200, r.text
    return r.json()


def test_week_with_two_groups(client: TestClient) -> None:
    """spec: stats / Weekly stats API / Week with two groups"""
    _seed(
        client,
        _payload("n1", "Run", 84, **RUN, **RUN_ZONES),
        _payload("r1", "Ride", 60, moving_time=5400, distance=40_000, total_elevation_gain=None),
    )
    (w,) = weeks(client)
    assert (w["moving_time_s"], w["sessions"], w["distance_m"], w["ascent_m"]) == (
        9000,
        2,
        50_000,
        120,
    )
    g = {x["group"]: x for x in w["groups"]}
    assert g["all_run"]["moving_time_s"] == 3600 and g["all_ride"]["moving_time_s"] == 5400
    assert g["all_run"]["hr_zones_s"] == [100, 1200, 0]  # zone seconds reach the API


def test_empty_week_is_returned(client: TestClient) -> None:
    """spec: stats / Weekly stats API / Empty week inside the range"""
    ws = weeks(client, **{"from": "2026-12-07"})
    assert [w["week_start"] for w in ws] == ["2026-12-14", "2026-12-07"]
    assert ws[0]["moving_time_s"] == 0 and ws[0]["groups"] == [] and ws[0]["plan"] is None


def test_hidden_activity_counts_nowhere(client: TestClient) -> None:
    """spec: stats / Weekly stats API / Hidden activity"""
    _seed(client, _payload("n1", "Run", 84, **RUN))
    assert client.put("/api/activities/n1/hidden", json={"hidden": True}).status_code < 300
    assert weeks(client)[0]["sessions"] == 0


def test_range_too_long_or_reversed(client: TestClient) -> None:
    """spec: stats / Weekly stats API / Range too long"""
    for path in ("weeks", "thresholds"):
        for kw in ({"from": "2024-01-01"}, {"to": "2026-12-01"}):
            r = client.get(f"/api/stats/{path}", params={**WEEK, **kw})
            assert r.status_code == 422 and r.json()["detail"]


def planned_week(client: TestClient, *days: str) -> None:
    for d in days:
        add(client, date=d, steps=HOUR_Z2)


def week_plan(client: TestClient) -> Any:
    return weeks(client, **{"from": "2026-12-21", "to": "2026-12-27"})[0]["plan"]


def test_week_mostly_done(client: TestClient) -> None:
    """spec: stats / Plan compliance per week / Week mostly done"""
    planned_week(client, "2026-12-21", "2026-12-22", "2026-12-23")
    _seed(client, act("r1", "VirtualRide", -60, 3600, 50), act("r2", "VirtualRide", -84, 1800, 25))
    # the workout of 12-23 is still open (today), so it is planned but not done
    assert week_plan(client) == {"planned": 3, "done": 2, "planned_s": 10800, "done_s": 5400}


def test_future_workouts_not_counted(client: TestClient) -> None:
    """spec: stats / Plan compliance per week / Future workouts not counted"""
    planned_week(client, "2026-12-21", "2026-12-22", "2026-12-25", "2026-12-26", "2026-12-27")
    _seed(client, act("r1", "VirtualRide", -60, 3600, 50), act("r2", "VirtualRide", -84, 3600, 50))
    p = week_plan(client)
    assert (p["planned"], p["done"]) == (2, 2)


# --- thresholds -----------------------------------------------------------------------


def thresholds(c: TestClient) -> Any:
    r = c.get("/api/stats/thresholds", params={"from": "2026-10-01", "to": "2026-12-31"})
    assert r.status_code == 200, r.text
    return r.json()


def test_ftp_raised(client: TestClient) -> None:
    """spec: stats / Threshold history API / FTP raised"""
    _seed(
        client,
        _payload("r1", "Ride", 24 * 47, icu_ftp=255),
        _payload("r2", "Ride", 10, icu_ftp=265),
    )
    ftp = thresholds(client)["ftp"]
    assert [p["value"] for p in ftp] == [255, 265] and ftp[0]["date"] < ftp[1]["date"]


def test_eftp_from_wellness(client: TestClient) -> None:
    """spec: stats / Threshold history API / eFTP from wellness"""
    raw = {"id": "2026-12-17", "sportInfo": [{"type": "Ride", "eftp": 156.6}]}
    with Session(_engine(client)) as s, s.begin():
        upsert_wellness(s, raw, NOW)
    assert thresholds(client)["eftp"] == [{"date": "2026-12-17", "value": 156.6}]


def test_no_values(client: TestClient) -> None:
    """spec: stats / Threshold history API / No values"""
    _seed(client, _payload("r1", "Ride", 10, icu_ftp=265, lthr=None))
    t = thresholds(client)
    assert t["lthr"] == [] and t["eftp"] == [] and len(t["ftp"]) == 1


def test_week_without_plan_has_no_compliance(client: TestClient) -> None:
    """spec: stats / Plan compliance per week (no plan, no compliance)"""
    _seed(client, _payload("n1", "Run", 84, **RUN))
    assert weeks(client)[0]["plan"] is None


def test_activities_outside_the_range_are_ignored(client: TestClient) -> None:
    """spec: stats / Weekly stats API / Week with two groups (range bounds)"""
    _seed(client, _payload("n1", "Run", 84, **RUN))  # Tuesday 12-15
    assert weeks(client, **{"from": "2026-12-16"})[0]["sessions"] == 0


def test_mid_week_start_cannot_cover_too_many_weeks(client: TestClient) -> None:
    """spec: stats / Weekly stats API / Range too long (counted from the Monday of `from`)"""
    r = client.get(
        "/api/stats/weeks", params={"from": "2024-12-18", "to": "2026-12-20", "today": "2026-12-23"}
    )  # Wednesday start: 105 Monday weeks
    assert r.status_code == 422
