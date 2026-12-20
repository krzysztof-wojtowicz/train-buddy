from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.domain.plan import PlannedWorkout
from app.sync.store import delete_activity
from tests.api.test_activities import _engine, _payload, _seed

WEEK = "2026-12-21"  # Monday
BODY: dict[str, Any] = {
    "date": "2026-12-22",
    "sport_key": "indoor_ride",
    "name": "Sweet spot",
    "description": "- 10m Z2",
}


def add(c: TestClient, **kw: Any) -> dict[str, Any]:
    r = c.post("/api/plan/workouts", json={**BODY, **kw})
    assert r.status_code == 201, r.text
    return r.json()  # type: ignore[no-any-return]


def week(c: TestClient, today: str = "2026-12-23", monday: str = WEEK) -> dict[str, Any]:
    r = c.get(f"/api/plan/weeks/{monday}", params={"today": today})
    assert r.status_code == 200, r.text
    return r.json()  # type: ignore[no-any-return]


def day(c: TestClient, d: str, **kw: str) -> dict[str, Any]:
    return next(x for x in week(c, **kw)["days"] if x["date"] == d)


def count(c: TestClient) -> int:
    with Session(_engine(c)) as s:
        return s.scalar(select(func.count()).select_from(PlannedWorkout)) or 0


def act(id_: str, type_: str, hours_ago: int, moving: int, load: int) -> dict[str, Any]:
    # hours_ago is relative to 2026-12-19 00:00 UTC; negative reaches the week of 2026-12-21
    return _payload(id_, type_, hours_ago, moving_time=moving, icu_training_load=load)


# --- 3.1 workouts ----------------------------------------------------------------------


def test_create_a_planned_workout(client: TestClient) -> None:
    """spec: training-plan / Planned workout records / Create a planned workout"""
    w = add(client)
    assert w["id"] and w["date"] == "2026-12-22" and w["sport_key"] == "indoor_ride"
    assert [x["id"] for x in day(client, "2026-12-22")["workouts"]] == [w["id"]]


def test_unknown_sport_rejected(client: TestClient) -> None:
    """spec: training-plan / Planned workout records / Unknown sport rejected"""
    assert client.post("/api/plan/workouts", json={**BODY, "sport_key": "nope"}).status_code == 422
    assert count(client) == 0
    w = add(client)
    r = client.put(f"/api/plan/workouts/{w['id']}", json={**BODY, "sport_key": "nope"})
    assert r.status_code == 422
    assert day(client, "2026-12-22")["workouts"][0]["sport_key"] == "indoor_ride"


@pytest.mark.parametrize(
    "bad",
    [{"name": ""}, {"description": "x" * 4001}, {"manual_duration_s": 0}, {"manual_load": -1}],
)
def test_invalid_values_rejected(client: TestClient, bad: dict[str, Any]) -> None:
    """spec: training-plan / Planned workout records / Invalid values rejected"""
    assert client.post("/api/plan/workouts", json={**BODY, **bad}).status_code == 422
    assert count(client) == 0
    w = add(client)
    assert client.put(f"/api/plan/workouts/{w['id']}", json={**BODY, **bad}).status_code == 422
    assert day(client, "2026-12-22")["workouts"][0]["name"] == "Sweet spot"


def test_move_to_another_day(client: TestClient) -> None:
    """spec: training-plan / Edit and delete planned workouts / Move to another day"""
    w = add(client)
    assert (
        client.put(f"/api/plan/workouts/{w['id']}", json={**BODY, "date": "2026-12-24"}).json()[
            "revision"
        ]
        == 2
    )
    assert day(client, "2026-12-22")["workouts"] == []
    assert len(day(client, "2026-12-24")["workouts"]) == 1


def test_delete_a_workout(client: TestClient) -> None:
    """spec: training-plan / Edit and delete planned workouts / Delete a workout"""
    w = add(client)
    assert client.delete(f"/api/plan/workouts/{w['id']}").status_code == 204
    assert day(client, "2026-12-22")["workouts"] == []
    assert count(client) == 0


def test_unknown_workout(client: TestClient) -> None:
    """spec: training-plan / Edit and delete planned workouts / Unknown workout"""
    assert client.put("/api/plan/workouts/99", json=BODY).status_code == 404
    assert client.delete("/api/plan/workouts/99").status_code == 404


def test_preview_while_typing(client: TestClient) -> None:
    """spec: training-plan / Estimate preview / Preview while typing"""
    r = client.post("/api/plan/estimate", json={"description": "- 1h Z2"})
    assert r.json() == {"duration_s": 3600, "load": 42, "complete": True}
    assert count(client) == 0
    assert client.post("/api/plan/estimate", json={"description": "free text"}).json() is None


# --- 3.2 week view ---------------------------------------------------------------------


def test_week_with_plans_and_activities(client: TestClient) -> None:
    """spec: training-plan / Week view API / Week with plans and activities"""
    add(client, description="- 1h Z2")  # Tue 22nd, ride family
    _seed(client, act("r1", "Ride", -84, 3300, 45), act("n1", "Run", -108, 1800, 20))  # Tue, Wed
    body = week(client)
    assert [d["date"] for d in body["days"]] == [f"2026-12-{i}" for i in range(21, 28)]
    tue = body["days"][1]
    assert tue["workouts"][0]["status"] == "done"
    assert tue["workouts"][0]["activity"]["id"] == "r1"
    assert [a["id"] for a in body["days"][2]["unplanned"]] == ["n1"]


def test_not_a_monday(client: TestClient) -> None:
    """spec: training-plan / Week view API / Not a Monday"""
    r = client.get("/api/plan/weeks/2026-12-22", params={"today": "2026-12-23"})
    assert r.status_code == 422


def test_override_changes_the_match(client: TestClient) -> None:
    """spec: training-plan / Matching activities to planned workouts / Override changes the match"""
    add(client, sport_key="run", description="- 30m Z2")
    _seed(client, act("n1", "Run", -84, 1800, 30))
    assert day(client, "2026-12-22")["workouts"][0]["activity"]["id"] == "n1"
    assert client.put("/api/activities/n1/sport", json={"sport_key": "padel"}).status_code == 200
    d = day(client, "2026-12-22")
    assert d["workouts"][0]["activity"] is None
    assert [a["id"] for a in d["unplanned"]] == ["n1"]


def test_sync_leaves_plans_alone(client: TestClient) -> None:
    """spec: training-plan / Plans are independent of sync / Sync leaves plans alone"""
    add(client)
    _seed(client, act("a", "Ride", -84, 3600, 40), act("b", "Ride", -86, 3600, 40))
    _seed(client, act("a", "Ride", -84, 1800, 20))
    with Session(_engine(client)) as s:
        delete_activity(s, client.app.state.settings.data_dir, "b")  # type: ignore[attr-defined]
    assert {k: day(client, "2026-12-22")["workouts"][0][k] for k in BODY} == BODY
    assert count(client) == 1


def test_totals_of_a_week(client: TestClient) -> None:
    """spec: training-plan / Planned vs done totals / Totals of a week"""
    add(client, sport_key="ride", manual_duration_s=3600, manual_load=50, description="")
    add(client, sport_key="run", manual_duration_s=5400, manual_load=70, description="")
    _seed(client, act("r1", "Ride", -84, 3300, 45), act("x", "Swim", -108, 1800, 20))
    body = week(client)
    assert body["planned"] == {"moving_time_s": 9000, "load": 120}
    assert body["done"] == {"moving_time_s": 5100, "load": 65}


def test_rest_of_week_projected(client: TestClient) -> None:
    """spec: training-plan / Projected form / Rest of week projected"""
    add(client, date="2026-12-24", manual_load=80, description="")
    days = week(client, today="2026-12-23")["days"]
    assert [d["projected"] for d in days] == [False, False] + [True] * 5
    assert days[3]["load"] == 80
    # only `today` changes the projection
    assert day(client, "2026-12-24", today="2026-12-25")["load"] == 0


def test_done_workout_is_not_counted_twice(client: TestClient) -> None:
    """spec: training-plan / Projected form / Done workout is not counted twice"""
    add(client, date="2026-12-23", sport_key="ride", manual_load=60, manual_duration_s=3600)
    _seed(client, act("r1", "Ride", -108, 3600, 55))  # Wed 12-23 12:00
    assert day(client, "2026-12-23")["load"] == 55


def test_deleted_pushed_workout_not_listed(client: TestClient) -> None:
    """Task 3.2 check: tombstone rows are not listed."""
    w = add(client)
    with Session(_engine(client)) as s, s.begin():
        s.get(PlannedWorkout, w["id"]).event_id = "e1"  # type: ignore[union-attr]
    assert client.delete(f"/api/plan/workouts/{w['id']}").status_code == 204
    assert day(client, "2026-12-22")["workouts"] == []
    assert count(client) == 1
    assert client.put(f"/api/plan/workouts/{w['id']}", json=BODY).status_code == 404


def test_future_week_builds_on_plans_before_it(client: TestClient) -> None:
    """spec: training-plan / Projected form / Future week builds on plans before it"""
    nxt = {"monday": "2026-12-28", "today": "2026-12-23"}
    before = week(client, **nxt)["days"][0]
    add(client, date="2026-12-24", manual_load=100, description="")
    after = week(client, **nxt)["days"][0]
    assert after["projected"] and after["ctl"] > before["ctl"] and after["atl"] > before["atl"]


def test_past_week_is_not_projected(client: TestClient) -> None:
    """spec: training-plan / Projected form / Past week"""
    add(client, manual_load=80, description="")  # planned, never done
    _seed(client, act("r1", "Ride", -84, 3300, 45))
    days = week(client, today="2026-12-30")["days"]
    assert not any(d["projected"] for d in days)
    r = client.get("/api/load/daily", params={"start": "2026-12-21", "end": "2026-12-27"})
    assert [(d["load"], d["ctl"], d["atl"]) for d in days] == [
        (d["load"], d["ctl"], d["atl"]) for d in r.json()
    ]
