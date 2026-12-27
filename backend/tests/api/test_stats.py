from typing import Any

from fastapi.testclient import TestClient

from tests.api.test_activities import _payload, _seed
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
    for kw in ({"from": "2024-01-01"}, {"to": "2026-12-01"}):
        r = client.get("/api/stats/weeks", params={**WEEK, **kw})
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


def days(c: TestClient, from_: str, to: str) -> Any:
    return c.get("/api/stats/days", params={"from": from_, "to": to})


def test_two_sports_on_a_day(client: TestClient) -> None:
    """spec: stats / Daily stats API / Two sports on a day"""
    _seed(client, _payload("n1", "Run", 84, **RUN), _payload("r1", "Ride", 84, moving_time=5400))
    r = days(client, "2026-12-14", "2026-12-20")
    assert r.status_code == 200, r.text
    out = r.json()
    assert [d["date"] for d in out] == [f"2026-12-{n}" for n in range(14, 21)]
    (day,) = [d for d in out if d["groups"]]
    assert {g["group"]: g["moving_time_s"] for g in day["groups"]} == {
        "all_run": 3600,
        "all_ride": 5400,
    }


def test_day_without_training(client: TestClient) -> None:
    """spec: stats / Daily stats API / Day without training"""
    r = days(client, "2026-12-20", "2026-12-20")
    assert r.json() == [{"date": "2026-12-20", "groups": []}]


def test_days_range_too_long(client: TestClient) -> None:
    """spec: stats / Daily stats API / Range too long"""
    assert days(client, "2026-11-23", "2026-12-23").status_code == 200  # 31 days
    for from_, to in (("2026-11-22", "2026-12-23"), ("2026-12-23", "2026-12-22")):
        r = days(client, from_, to)
        assert r.status_code == 422 and r.json()["detail"]


def test_days_bounds_local_date_and_hidden(client: TestClient) -> None:
    """spec: stats / Daily stats API (local days, bounds included, hidden left out)"""
    stamps = {
        "before": "2026-12-30T23:59:00",
        "first": "2026-12-31T00:05:00",
        "hidden": "2026-12-31T12:00:00",
        "last": "2027-01-01T23:59:00",
        "after": "2027-01-02T00:00:00",
    }
    _seed(client, *(_payload(i, "Run", 1, start_date_local=t, **RUN) for i, t in stamps.items()))
    assert client.put("/api/activities/hidden/hidden", json={"hidden": True}).status_code == 200

    out = days(client, "2026-12-31", "2027-01-01").json()

    assert [(d["date"], [g["sessions"] for g in d["groups"]]) for d in out] == [
        ("2026-12-31", [1]),
        ("2027-01-01", [1]),
    ]
