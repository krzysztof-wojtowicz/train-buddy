import json
from collections.abc import Callable
from concurrent.futures import Future, ThreadPoolExecutor, wait
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.domain.plan import PlannedWorkout
from app.domain.training import AthleteSettings
from app.sync.store import delete_activity
from tests.api.test_activities import _engine, _payload, _seed


def step(seconds: int, kind: str, zone: int, type_: str = "interval") -> dict[str, Any]:
    return {
        "kind": "step",
        "type": type_,
        "length": {"unit": "s", "value": seconds},
        "target": {"kind": kind, "mode": "zone", "low": zone},
    }


HOUR_Z2 = [step(3600, "power", 2)]
Z4_HOUR = [step(3600, "power", 4)]
SETTINGS = json.loads(
    (Path(__file__).parents[1] / "fixtures" / "intervals" / "athlete.json").read_text()
)["sportSettings"]
WEEK = "2026-12-21"  # Monday
TODAY = {"today": "2026-12-20"}  # before every workout the tests plan
BODY: dict[str, Any] = {
    "date": "2026-12-22",
    "sport_key": "indoor_ride",
    "name": "Sweet spot",
    "note": "Keep cadence high",
    "steps": [step(600, "power", 2)],
}


def add(c: TestClient, **kw: Any) -> dict[str, Any]:
    r = c.post("/api/plan/workouts", params=TODAY, json={**BODY, **kw})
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


def test_check_forward_is_wired_into_the_api(client: TestClient) -> None:
    """spec: training-plan / Planning only forward / Create today"""
    r = client.post("/api/plan/workouts", params={"today": "2026-12-22"}, json=BODY)
    assert r.status_code == 201


def test_create_in_the_past_rejected(client: TestClient) -> None:
    """spec: training-plan / Planning only forward / Create in the past rejected"""
    r = client.post("/api/plan/workouts", params={"today": "2026-12-23"}, json=BODY)
    assert r.status_code == 422 and r.json()["detail"] == "Date is in the past"
    assert count(client) == 0


def test_move_into_the_past_rejected(client: TestClient) -> None:
    """spec: training-plan / Planning only forward / Move into the past rejected"""
    w = add(client, date="2026-12-24")
    r = client.put(f"/api/plan/workouts/{w['id']}", params={"today": "2026-12-23"}, json=BODY)
    assert r.status_code == 422
    assert day(client, "2026-12-24")["workouts"][0]["id"] == w["id"]


def test_past_workout_not_editable(client: TestClient) -> None:
    """spec: training-plan / Planning only forward / Past workout not editable"""
    w = add(client, date="2026-12-21")
    r = client.put(
        f"/api/plan/workouts/{w['id']}",
        params={"today": "2026-12-23"},
        json={**BODY, "date": "2026-12-25", "name": "x"},
    )
    assert r.status_code == 422 and r.json()["detail"] == "Past workouts cannot be edited"
    assert day(client, "2026-12-21")["workouts"][0]["name"] == "Sweet spot"


def test_current_date_missing(client: TestClient) -> None:
    """spec: training-plan / Planning only forward / Current date missing"""
    assert client.post("/api/plan/workouts", json=BODY).status_code == 422
    w = add(client)
    assert client.put(f"/api/plan/workouts/{w['id']}", json=BODY).status_code == 422
    assert count(client) == 1


def test_delete_a_past_workout(client: TestClient) -> None:
    """spec: training-plan / Edit and delete planned workouts / Delete a past workout"""
    w = add(client, date="2026-12-21")
    assert client.delete(f"/api/plan/workouts/{w['id']}").status_code == 204
    assert count(client) == 0


def test_activity_with_feedback(client: TestClient) -> None:
    """spec: training-plan / Activity references in the week view / Activity with feedback"""
    _seed(client, _payload("n1", "Run", -108, moving_time=1800, icu_rpe=4, feel=2, distance=12100))
    client.put("/api/activities/n1/feedback", json={"rpe": 7})
    a = week(client)["days"][2]["unplanned"][0]
    assert (a["distance_m"], a["rpe"], a["feel"]) == (12100, 7, 4)  # icu feel 2 -> ours 4


def test_activity_without_feedback(client: TestClient) -> None:
    """spec: training-plan / Activity references in the week view / Activity without feedback"""
    add(client, steps=HOUR_Z2)
    bare = {"distance": None, "icu_rpe": None, "feel": None}
    _seed(
        client,
        {**act("r1", "Ride", -84, 3300, 45), **bare},
        {**act("n1", "Run", -108, 1800, 20), **bare},
    )
    body = week(client)
    for a in (body["days"][1]["workouts"][0]["activity"], body["days"][2]["unplanned"][0]):
        assert (a["distance_m"], a["rpe"], a["feel"]) == (None, None, None)


def test_fulfilling_activity_carries_feedback(client: TestClient) -> None:
    """spec: training-plan / Activity references in the week view / Activity with feedback"""
    add(client, steps=HOUR_Z2)
    _seed(client, _payload("r1", "Ride", -84, moving_time=3300, icu_training_load=45, icu_rpe=3))
    client.put("/api/activities/r1/feedback", json={"feel": 2})
    a = week(client)["days"][1]["workouts"][0]["activity"]
    assert (a["rpe"], a["feel"]) == (3, 2)  # own feel overrides, source rpe kept


# --- 3.1 workouts ----------------------------------------------------------------------


def test_create_a_planned_workout(client: TestClient) -> None:
    """spec: training-plan / Planned workout records / Create a planned workout"""
    w = add(client)
    assert w["id"] and w["date"] == "2026-12-22" and w["sport_key"] == "indoor_ride"
    assert (w["note"], w["steps"][0]["length"]) == (
        "Keep cadence high",
        {"unit": "s", "value": 600},
    )
    assert [x["id"] for x in day(client, "2026-12-22")["workouts"]] == [w["id"]]


def test_unknown_sport_rejected(client: TestClient) -> None:
    """spec: training-plan / Planned workout records / Unknown sport rejected"""
    assert (
        client.post(
            "/api/plan/workouts", params=TODAY, json={**BODY, "sport_key": "nope"}
        ).status_code
        == 422
    )
    assert count(client) == 0
    w = add(client)
    r = client.put(
        f"/api/plan/workouts/{w['id']}", params=TODAY, json={**BODY, "sport_key": "nope"}
    )
    assert r.status_code == 422
    assert day(client, "2026-12-22")["workouts"][0]["sport_key"] == "indoor_ride"


@pytest.mark.parametrize(
    "bad",
    [{"name": ""}, {"note": "x" * 4001}],
)
def test_invalid_values_rejected(client: TestClient, bad: dict[str, Any]) -> None:
    """spec: training-plan / Planned workout records / Invalid values rejected"""
    assert client.post("/api/plan/workouts", params=TODAY, json={**BODY, **bad}).status_code == 422
    assert count(client) == 0
    w = add(client)
    assert (
        client.put(f"/api/plan/workouts/{w['id']}", params=TODAY, json={**BODY, **bad}).status_code
        == 422
    )
    assert day(client, "2026-12-22")["workouts"][0]["name"] == "Sweet spot"


def test_move_to_another_day(client: TestClient) -> None:
    """spec: training-plan / Edit and delete planned workouts / Move to another day"""
    w = add(client)
    assert (
        client.put(
            f"/api/plan/workouts/{w['id']}", params=TODAY, json={**BODY, "date": "2026-12-24"}
        ).json()["revision"]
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
    assert client.put("/api/plan/workouts/99", params=TODAY, json=BODY).status_code == 404
    assert client.delete("/api/plan/workouts/99").status_code == 404


def test_preview_while_typing(client: TestClient) -> None:
    """spec: training-plan / Estimate preview / Preview while typing"""
    r = client.post("/api/plan/estimate", json={"sport_key": "indoor_ride", "steps": HOUR_Z2})
    assert r.json() == {
        "duration_s": 3600,
        "load": 42,
        "complete": True,
        "missing": [],
        "segments": [{"type": "interval", "duration_s": 3600, "intensity": 0.65}],
    }
    assert count(client) == 0
    assert (
        client.post("/api/plan/estimate", json={"sport_key": "padel", "steps": []}).json() is None
    )


def test_preview_invalid_steps(client: TestClient) -> None:
    """Edge: the preview validates steps like a save."""
    bad = [{"kind": "step", "type": "interval", "length": {"unit": "s", "value": 0}}]
    assert (
        client.post("/api/plan/estimate", json={"sport_key": "run", "steps": bad}).status_code
        == 422
    )


def test_preview_unknown_sport(client: TestClient) -> None:
    """spec: training-plan / Planned workout records / Unknown sport rejected (estimate preview)"""
    r = client.post("/api/plan/estimate", json={"sport_key": "nope", "steps": HOUR_Z2})
    assert r.status_code == 422


def test_other_step_saved(client: TestClient) -> None:
    """spec: training-plan / Workout steps / Other step saved"""
    other = {**step(300, "power", 2), "type": "other"}
    w = add(client, steps=[other])
    assert w["steps"][0]["type"] == "other"
    assert day(client, "2026-12-22")["workouts"][0]["steps"][0]["type"] == "other"


def test_steady_step_saved(client: TestClient) -> None:
    """spec: training-plan / Workout steps / Steady step saved"""
    w = add(client, steps=[{**step(1, "hr", 2), "length": {"unit": "m", "value": 6000}}])
    assert w["steps"][0]["type"] == "interval"
    assert [s["type"] for s in w["estimate"]["segments"]] == ["interval"]


def test_steady_is_unknown(client: TestClient) -> None:
    """spec: training-plan / Workout steps / Steady is unknown"""
    body = {"date": "2026-12-22", "sport_key": "run", "name": "Easy"}
    body["steps"] = [step(600, "hr", 2, "steady")]
    r = client.post("/api/plan/workouts", params={"today": "2026-12-21"}, json=body)
    assert r.status_code == 422
    assert day(client, "2026-12-22")["workouts"] == []


def test_estimate_is_effective(client: TestClient) -> None:
    """spec: training-plan / Planned values from the estimate / Estimate is effective"""
    steps = [
        step(600, "power", 2),
        {"kind": "repeat", "count": 3, "steps": [step(240, "power", 4), step(120, "power", 1)]},
        step(600, "power", 1),
    ]
    w = add(client, steps=steps)
    assert (w["duration_s"], w["load"]) == (2280, 32)
    assert (w["estimate"]["duration_s"], w["estimate"]["load"]) == (2280, 32)
    listed = day(client, "2026-12-22")["workouts"][0]
    assert (listed["duration_s"], listed["load"]) == (2280, 32)


def test_no_steps_no_values(client: TestClient) -> None:
    """spec: training-plan / Planned values from the estimate / No steps, no values"""
    w = add(client, sport_key="padel", steps=[], manual_duration_s=5400, manual_load=70)
    assert (w["estimate"], w["duration_s"], w["load"]) == (None, None, None)
    assert "manual_load" not in w


def test_ride_zones_in_watts(client: TestClient) -> None:
    """spec: training-plan / Zones for the builder / Ride zones in watts"""
    _seed(
        client,
        act("r1", "Ride", -84, 3300, 45)
        | {"icu_ftp": 200, "icu_power_zones": [55, 75, 90, 105, 120, 150, 999], "lthr": 170},
    )
    r = client.get("/api/plan/zones", params={"sport_key": "indoor_ride", **TODAY})
    body = r.json()
    assert body["power"][1] == {"zone": 2, "low": 111, "high": 150}
    assert body["power"][6] == {"zone": 7, "low": 301, "high": None}
    assert (body["ftp"], body["lthr"], body["pace"]) == (200, 170, [])


def test_no_pace_zones_and_unknown_sport(client: TestClient) -> None:
    """spec: training-plan / Zones for the builder / No pace zones"""
    body = client.get("/api/plan/zones", params={"sport_key": "run", **TODAY}).json()
    assert body["pace"] == [] and body["threshold_pace"] is None
    r = client.get("/api/plan/zones", params={"sport_key": "nope"})
    assert r.status_code == 422


def test_average_speed_of_the_family(client: TestClient) -> None:
    """spec: training-plan / Thresholds from athlete settings / Average speed of the family"""
    _seed(
        client,
        act("n1", "Run", -24, 3600, 30) | {"distance": 10_000},  # 2026-12-20
        act("n2", "Run", -48, 7200, 30) | {"distance": 20_000},
        act("old", "Run", 24 * 70, 7200, 30) | {"distance": 10_000},  # older than 56 days
    )
    step_m = {**step(0, "hr", 2), "length": {"unit": "m", "value": 5000}}
    r = client.post(
        "/api/plan/estimate", params=TODAY, json={"sport_key": "run", "steps": [step_m]}
    )
    assert r.json()["duration_s"] == 1800  # 5000 m at 30 km / 3 h


def test_week_workout_carries_segments(client: TestClient) -> None:
    """spec: training-plan / Profile segments (week view)"""
    add(client)
    est = day(client, "2026-12-22")["workouts"][0]["estimate"]
    assert [s["type"] for s in est["segments"]] == ["interval"]


def test_nested_repeat_rejected(client: TestClient) -> None:
    """spec: training-plan / Workout steps / Nested repeat rejected"""
    nested = {"kind": "repeat", "count": 2, "steps": [{"kind": "repeat", "count": 2, "steps": []}]}
    r = client.post("/api/plan/workouts", params=TODAY, json={**BODY, "steps": [nested]})
    assert r.status_code == 422 and count(client) == 0


RUN_STEP = {
    "kind": "step",
    "type": "interval",
    "length": {"unit": "s", "value": 3600},
    "target": {"kind": "power", "mode": "absolute", "low": 150},
}


def test_other_family_ignored(client: TestClient) -> None:
    """spec: training-plan / Thresholds from athlete settings / Other family ignored"""
    _seed(
        client,
        act("r1", "Ride", -84, 3300, 45) | {"icu_ftp": 300},
        act("r2", "Ride", -100, 3300, 45) | {"icu_ftp": 250},  # newest, hidden below
    )
    client.put("/api/activities/r2/hidden", json={"hidden": True})
    run = client.post("/api/plan/estimate", json={"sport_key": "run", "steps": [RUN_STEP]}).json()
    assert run["missing"] == ["ftp"]
    ride = client.post(
        "/api/plan/estimate", json={"sport_key": "indoor_ride", "steps": [RUN_STEP]}
    ).json()
    assert ride["missing"] == [] and ride["load"] == 25  # hidden r2 skipped: ftp 300, 150/300


def test_newest_value_wins(client: TestClient) -> None:
    """spec: training-plan / Thresholds from athlete settings / Newest value wins"""
    _seed(
        client,
        act("r1", "Ride", -84, 3300, 45) | {"icu_ftp": 300},
        act("r2", "Ride", -100, 3300, 45) | {"icu_ftp": 150},
    )
    est = client.post("/api/plan/estimate", json={"sport_key": "ride", "steps": [RUN_STEP]}).json()
    assert est["load"] == 100


def store_settings(c: TestClient) -> None:
    with Session(_engine(c)) as s, s.begin():
        s.add(AthleteSettings(id=1, raw_json=json.dumps(SETTINGS), fetched_at=datetime.now(UTC)))


def test_settings_win_over_activities(client: TestClient) -> None:
    """spec: training-plan / Thresholds from athlete settings / Settings win over activities"""
    store_settings(client)
    _seed(client, act("n1", "Run", -24, 3600, 30) | {"threshold_pace": 3.0, "lthr": 150})
    body = client.get("/api/plan/zones", params={"sport_key": "run", **TODAY}).json()
    assert body["threshold_pace"] == 3.8610039 and body["lthr"] == 187  # not the activity's
    assert body["pace"][0]["zone"] == 1 and len(body["pace"]) == 7
    assert body["pace"][6]["high"] is None


@pytest.mark.parametrize(
    "raw",
    [
        {"sportSettings": 1},
        ["x", {"types": "Run"}, {"types": ["Run"], "hr_zones": [150, None], "ftp": "a"}],
    ],
)
def test_malformed_settings_are_ignored(client: TestClient, raw: Any) -> None:
    """spec: training-plan / Thresholds from athlete settings (malformed: unknown)"""
    with Session(_engine(client)) as s, s.begin():
        s.add(AthleteSettings(id=1, raw_json=json.dumps(raw), fetched_at=datetime.now(UTC)))
    r = client.get("/api/plan/zones", params={"sport_key": "run", **TODAY})
    assert r.status_code == 200 and r.json()["hr"] == [] and r.json()["ftp"] is None


def test_settings_of_another_family_ignored(client: TestClient) -> None:
    """spec: training-plan / Thresholds from athlete settings / Other family ignored"""
    store_settings(client)
    body = client.get("/api/plan/zones", params={"sport_key": "run", **TODAY}).json()
    ride = client.get("/api/plan/zones", params={"sport_key": "indoor_ride", **TODAY}).json()
    assert (body["ftp"], ride["ftp"]) == (333, 200)  # each family keeps its own


def test_ride_settings_zone_7_open(client: TestClient) -> None:
    """spec: training-plan / Zones for the builder / Ride zones in watts"""
    store_settings(client)
    body = client.get("/api/plan/zones", params={"sport_key": "indoor_ride", **TODAY}).json()
    assert body["power"][6] == {"zone": 7, "low": 301, "high": None}


# --- 3.2 week view ---------------------------------------------------------------------


def test_week_with_plans_and_activities(client: TestClient) -> None:
    """spec: training-plan / Week view API / Week with plans and activities"""
    add(client, steps=HOUR_Z2)  # Tue 22nd, ride family
    _seed(client, act("r1", "Ride", -84, 3300, 45), act("n1", "Run", -108, 1800, 20))  # Tue, Wed
    body = week(client)
    assert [d["date"] for d in body["days"]] == [f"2026-12-{i}" for i in range(21, 28)]
    tue = body["days"][1]
    assert tue["workouts"][0]["status"] == "done"
    assert tue["workouts"][0]["activity"]["id"] == "r1"
    assert [a["id"] for a in body["days"][2]["unplanned"]] == ["n1"]


def test_week_reports_the_renamed_activity(client: TestClient) -> None:
    """spec: activity-log / Rename an activity / Rename through the API (every other place)"""
    _seed(client, act("n1", "Run", -108, 1800, 20))
    assert client.put("/api/activities/n1/name", json={"name": "Mine"}).status_code == 200
    assert week(client)["days"][2]["unplanned"][0]["name"] == "Mine"
    client.put("/api/activities/n1/name", json={"name": None})
    assert week(client)["days"][2]["unplanned"][0]["name"] != "Mine"


def test_not_a_monday(client: TestClient) -> None:
    """spec: training-plan / Week view API / Not a Monday"""
    r = client.get("/api/plan/weeks/2026-12-22", params={"today": "2026-12-23"})
    assert r.status_code == 422


def test_override_changes_the_match(client: TestClient) -> None:
    """spec: training-plan / Matching activities to planned workouts / Override changes the match"""
    add(client, sport_key="run", steps=[step(1800, "power", 2)])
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
    assert {k: day(client, "2026-12-22")["workouts"][0][k] for k in BODY if k != "steps"} == {
        k: v for k, v in BODY.items() if k != "steps"
    }
    assert count(client) == 1


def test_totals_of_a_week(client: TestClient) -> None:
    """spec: training-plan / Planned vs done totals / Totals of a week"""
    add(client, sport_key="ride", steps=HOUR_Z2)  # 3600 s, load 42
    add(client, sport_key="run", steps=[step(5400, "hr", 2)])  # 5400 s, load 63
    _seed(client, act("r1", "Ride", -84, 3300, 45), act("x", "Swim", -108, 1800, 20))
    body = week(client)
    assert body["planned"] == {"moving_time_s": 9000, "load": 105}
    assert body["done"] == {"moving_time_s": 5100, "load": 65, "distance_m": 42818.02}


def test_rest_of_week_projected(client: TestClient) -> None:
    """spec: training-plan / Projected form / Rest of week projected"""
    add(client, date="2026-12-24", steps=Z4_HOUR)  # load 90
    days = week(client, today="2026-12-23")["days"]
    assert [d["projected"] for d in days] == [False, False] + [True] * 5
    assert days[3]["load"] == 90
    # only `today` changes the projection
    assert day(client, "2026-12-24", today="2026-12-25")["load"] == 0


def test_done_workout_is_not_counted_twice(client: TestClient) -> None:
    """spec: training-plan / Projected form / Done workout is not counted twice"""
    add(client, date="2026-12-23", sport_key="ride", steps=Z4_HOUR)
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
    assert client.put(f"/api/plan/workouts/{w['id']}", params=TODAY, json=BODY).status_code == 404


def test_future_week_builds_on_plans_before_it(client: TestClient) -> None:
    """spec: training-plan / Projected form / Future week builds on plans before it"""
    nxt = {"monday": "2026-12-28", "today": "2026-12-23"}
    before = week(client, **nxt)["days"][0]
    add(client, date="2026-12-24", steps=Z4_HOUR)
    after = week(client, **nxt)["days"][0]
    assert after["projected"] and after["ctl"] > before["ctl"] and after["atl"] > before["atl"]


def test_past_week_is_not_projected(client: TestClient) -> None:
    """spec: training-plan / Projected form / Past week"""
    add(client, steps=Z4_HOUR)  # planned, never done
    _seed(client, act("r1", "Ride", -84, 3300, 45))
    days = week(client, today="2026-12-30")["days"]
    assert not any(d["projected"] for d in days)
    r = client.get("/api/load/daily", params={"start": "2026-12-21", "end": "2026-12-27"})
    assert [(d["load"], d["ctl"], d["atl"]) for d in days] == [
        (d["load"], d["ctl"], d["atl"]) for d in r.json()
    ]


# --- 4.3 push ---------------------------------------------------------------------------

from app.integrations.intervals import (  # noqa: E402
    EventNotFound,
    IntervalsAuthError,
    IntervalsError,
)


class FakeIntervals:
    def __init__(self) -> None:
        self.calls: list[tuple[str, Any]] = []
        self.fail_create_on: set[str] = set()  # event names that get rejected
        self.missing: set[str] = set()  # event ids deleted by hand
        self.auth_error = False
        self.network_error = False
        self.n = 0
        self.on_delete: Callable[[], object] = lambda: None
        self.on_create: Callable[[], object] = lambda: None  # while intervals.icu answers
        self.on_update: Callable[[], object] = lambda: None

    def create_event(self, body: dict[str, Any]) -> str:
        self.calls.append(("create", body))
        if self.auth_error:
            raise IntervalsAuthError("401")
        if self.network_error:
            raise httpx.ConnectError("boom")
        if body["name"] in self.fail_create_on:
            raise IntervalsError("POST -> 422")
        self.on_create()
        self.n += 1
        return f"ev{self.n}"

    def update_event(self, event_id: str, body: dict[str, Any]) -> None:
        self.calls.append(("update", (event_id, body)))
        if event_id in self.missing:
            raise EventNotFound("404")
        self.on_update()

    def delete_event(self, event_id: str) -> None:
        self.calls.append(("delete", event_id))
        self.on_delete()
        if event_id in self.missing:
            raise EventNotFound("404")


@pytest.fixture
def fake(client: TestClient) -> FakeIntervals:
    f = FakeIntervals()
    client.app.state.intervals = f  # type: ignore[attr-defined]
    client.app.state.settings.env = "prod"  # type: ignore[attr-defined]
    return f


def push(c: TestClient, monday: str = WEEK, today: str = TODAY["today"]) -> Any:
    return c.post(f"/api/plan/weeks/{monday}/push", params={"today": today})


def test_editing_makes_no_request(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Push a week on request / Editing makes no request"""
    w = add(client)
    client.put(f"/api/plan/workouts/{w['id']}", params=TODAY, json={**BODY, "name": "x"})
    client.delete(f"/api/plan/workouts/{w['id']}")
    assert fake.calls == []


def test_push_sends_the_week(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Push a week on request / Push sends the week"""
    for n in "abc":
        add(client, name=n)
    add(client, name="other week", date="2026-12-29")
    r = push(client)
    assert r.status_code == 200 and r.json()["push_state"] == "pushed"
    assert [c[0] for c in fake.calls] == ["create"] * 3
    assert {c[1]["name"] for c in fake.calls} == {"a", "b", "c"}


def test_pushed_week_reports_time(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Push state of a week / Pushed week"""
    add(client)
    assert week(client)["pushed_at"] is None
    push(client)
    v = week(client)
    assert v["push_state"] == "pushed" and v["pushed_at"] is not None
    assert day(client, "2026-12-22")["workouts"][0]["pushed"] is True


def test_past_week_is_not_sent(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Past workouts are not sent / Imported week"""
    add(client)
    assert push(client, today="2026-12-28").json()["push_state"] == "empty"
    assert fake.calls == []


def test_rest_of_the_week(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Past workouts are not sent / Rest of the week"""
    add(client, name="Monday", date=WEEK)
    add(client, name="Thursday", date="2026-12-24")
    assert push(client, today="2026-12-23").json()["push_state"] == "pushed"
    assert [c[1]["name"] for c in fake.calls] == ["Thursday"]


def test_second_push_without_changes(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Only changes are sent / Second push without changes"""
    add(client)
    push(client)
    fake.calls.clear()
    assert push(client).json()["push_state"] == "pushed"
    assert fake.calls == []


def test_moved_workout_updates_event(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Only changes are sent / Moved workout"""
    w = add(client)
    push(client)
    client.put(f"/api/plan/workouts/{w['id']}", params=TODAY, json={**BODY, "date": "2026-12-24"})
    fake.calls.clear()
    push(client)
    assert [c[0] for c in fake.calls] == ["update"]
    assert fake.calls[0][1][1]["start_date_local"] == "2026-12-24T00:00:00"


def test_deleted_workout_removes_event_and_tombstone(
    client: TestClient, fake: FakeIntervals
) -> None:
    """spec: plan-push / Only changes are sent / Deleted workout"""
    w = add(client)
    push(client)
    client.delete(f"/api/plan/workouts/{w['id']}")
    assert count(client) == 1  # tombstone
    # spec: plan-push / Push state of a week / Deletion pending
    assert week(client)["push_state"] == "not_pushed"
    push(client)
    assert fake.calls[-1] == ("delete", "ev1")
    assert count(client) == 0
    assert week(client)["push_state"] == "empty"


def test_edit_after_push(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Push state of a week / Edit after push"""
    w = add(client)
    push(client)
    client.put(f"/api/plan/workouts/{w['id']}", params=TODAY, json={**BODY, "name": "renamed"})
    assert week(client)["push_state"] == "not_pushed"


def test_foreign_events_untouched(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Only own events are touched / Foreign event on the same day"""
    add(client)
    push(client)
    assert {c[0] for c in fake.calls} == {"create"}  # only ids the service created are ever used
    assert all(c[0] != "update" and c[0] != "delete" for c in fake.calls)


def test_event_deleted_by_hand_workout_changed(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Events removed at the source / Event deleted by hand, workout changed"""
    w = add(client)
    push(client)
    fake.missing.add("ev1")
    client.put(f"/api/plan/workouts/{w['id']}", params=TODAY, json={**BODY, "name": "renamed"})
    push(client)
    assert [c[0] for c in fake.calls] == ["create", "update", "create"]
    assert week(client)["push_state"] == "pushed"


def test_event_deleted_by_hand_workout_deleted(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Events removed at the source / Event deleted by hand, workout deleted"""
    w = add(client)
    push(client)
    fake.missing.add("ev1")
    client.delete(f"/api/plan/workouts/{w['id']}")
    r = push(client)
    assert r.status_code == 200 and r.json()["failed"] == []
    assert count(client) == 0


def test_push_from_development(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Push only in production / Push from a development instance"""
    client.app.state.settings.env = "dev"  # type: ignore[attr-defined]
    add(client)
    r = push(client)
    assert r.status_code == 409 and r.json()["detail"] == "Pushing works only in production"
    assert fake.calls == []
    assert week(client, TODAY["today"])["push_state"] == "not_pushed"


def test_push_not_configured(client: TestClient) -> None:
    """spec: plan-push / Push failures / Not configured"""
    add(client)
    r = push(client)
    assert r.status_code == 409 and "not configured" in r.json()["detail"]
    assert week(client, TODAY["today"])["push_state"] == "not_pushed"


def test_one_workout_fails(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Push failures / One workout fails"""
    for n in "abc":
        add(client, name=n)
    fake.fail_create_on.add("b")
    r = push(client).json()
    assert [f["name"] for f in r["failed"]] == ["b"]
    assert r["push_state"] == "not_pushed" and r["pushed_at"] is None
    ws = day(client, "2026-12-22")["workouts"]
    assert [w["pushed"] for w in ws] == [True, False, True]


def test_push_sends_open_zone_as_lower_bound(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Open top zone sent as its lower bound / Power zone 7 (indoor ride push)"""
    store_settings(client)
    add(client, steps=[step(300, "power", 7)])
    push(client)
    assert fake.calls[0][1]["description"].endswith("- Interval 5m 301w intensity=interval")


def test_credentials_rejected(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Push failures / Credentials rejected"""
    add(client)
    add(client)
    fake.auth_error = True
    r = push(client)
    assert r.status_code == 502 and "rejected the credentials" in r.json()["detail"]
    assert len(fake.calls) == 1  # stopped at the first request
    assert week(client, TODAY["today"])["push_state"] == "not_pushed"


def test_workout_changed_while_it_is_sent(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Edits during a push / Workout changed while it is sent"""
    w = add(client)
    renamed = {**BODY, "name": "Renamed"}
    fake.on_create = lambda: client.put(
        f"/api/plan/workouts/{w['id']}", params=TODAY, json=renamed
    ).raise_for_status()
    assert push(client).json()["push_state"] == "not_pushed"
    assert day(client, "2026-12-22")["workouts"][0]["name"] == "Renamed"
    push(client)
    assert [c[0] for c in fake.calls] == ["create", "update"]  # the event ID was kept
    assert week(client)["push_state"] == "pushed"


@pytest.mark.parametrize("replaced", [False, True])
def test_workout_deleted_while_it_is_created(
    client: TestClient, fake: FakeIntervals, replaced: bool
) -> None:
    """spec: plan-push / Edits during a push / Workout deleted while it is created"""
    w = add(client)

    def delete() -> None:
        client.delete(f"/api/plan/workouts/{w['id']}").raise_for_status()
        if replaced:  # SQLite gives the new workout the ID of the deleted one
            assert add(client, name="New")["id"] == w["id"]

    fake.on_create = delete
    r = push(client).json()
    assert [c[0] for c in fake.calls] == ["create", "delete"] and fake.calls[1][1] == "ev1"
    assert r["failed"] == []
    assert r["push_state"] == ("not_pushed" if replaced else "empty")


@pytest.mark.parametrize("edit", ["move", "delete"])
def test_workout_moved_or_deleted_while_it_is_updated(
    client: TestClient, fake: FakeIntervals, edit: str
) -> None:
    """spec: plan-push / Edits during a push (what was sent is recorded, so the edit still goes)"""
    w = add(client)
    push(client)
    url = f"/api/plan/workouts/{w['id']}"
    client.put(url, params=TODAY, json={**BODY, "name": "renamed"}).raise_for_status()
    moved = {**BODY, "date": "2026-12-29"}
    fake.on_update = lambda: (
        client.put(url, params=TODAY, json=moved) if edit == "move" else client.delete(url)
    ).raise_for_status()
    assert push(client).json()["failed"] == []
    fake.on_update = lambda: None
    fake.calls.clear()
    push(client, "2026-12-28" if edit == "move" else WEEK)
    assert [c[0] for c in fake.calls] == ["update" if edit == "move" else "delete"]


def test_overlapping_pushes_create_one_event(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Only changes are sent / Second push without changes (at the same time)"""
    add(client)
    second: list[Future[Any]] = []

    def overlap() -> None:
        fake.on_create = lambda: None
        second.append(pool.submit(push, client))
        wait(second, timeout=0.2)  # without the lock it finishes here

    with ThreadPoolExecutor(1) as pool:
        fake.on_create = overlap
        assert push(client).json()["push_state"] == "pushed"
        assert second[0].result().json()["push_state"] == "pushed"
    assert [c[0] for c in fake.calls] == ["create"]


def test_overlapping_deletes_keep_a_new_workout(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Edits during a push (a new workout may reuse the ID of the deleted one)"""
    w = add(client)
    push(client)
    client.delete(f"/api/plan/workouts/{w['id']}")
    second: list[Future[Any]] = []

    def overlap() -> None:
        fake.on_delete = lambda: None
        second.append(pool.submit(push, client))
        wait(second, timeout=0.2)
        add(client, name="New")

    with ThreadPoolExecutor(1) as pool:
        fake.on_delete = overlap
        push(client)
        assert second[0].result().json()["failed"] == []
    assert [x["name"] for x in day(client, "2026-12-22")["workouts"]] == ["New"]


def test_push_non_monday_is_422(client: TestClient, fake: FakeIntervals) -> None:
    """Task 4.3 check."""
    assert push(client, "2026-12-22").status_code == 422


def test_moved_to_another_week_api(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Only changes are sent / Moved to another week"""
    w = add(client)
    push(client)
    client.put(f"/api/plan/workouts/{w['id']}", params=TODAY, json={**BODY, "date": "2026-12-29"})
    fake.calls.clear()
    push(client)
    assert fake.calls == []
    push(client, "2026-12-28")
    assert [c[0] for c in fake.calls] == ["update"]
    assert fake.calls[0][1][1]["start_date_local"] == "2026-12-29T00:00:00"


def test_push_empty_week_sends_nothing(client: TestClient, fake: FakeIntervals) -> None:
    """Edge: nothing planned."""
    r = push(client)
    assert r.status_code == 200 and r.json()["push_state"] == "empty"
    assert fake.calls == []


def test_network_error_listed_as_failed(client: TestClient, fake: FakeIntervals) -> None:
    """Task 4.3 check."""
    add(client)
    add(client)
    fake.network_error = True
    r = push(client).json()
    assert len(r["failed"]) == 2 and r["failed"][0]["detail"] == "create -> network error"
    assert r["push_state"] == "not_pushed"


# --- templates ---------------------------------------------------------------------------


def tpl(c: TestClient, **kw: Any) -> Any:
    return c.post("/api/plan/templates", json={"sport_key": "run", "name": "Easy run", **kw})


def test_save_a_template(client: TestClient) -> None:
    """spec: workout-library / Template records / Save a template"""
    rep = {"kind": "repeat", "count": 10, "steps": [step(180, "hr", 4), step(60, "hr", 1, "rest")]}
    r = tpl(client, name="Intervals 10x1km", steps=[step(900, "hr", 1, "warmup"), rep])
    assert r.status_code == 201
    body = r.json()
    assert body["id"] and body["name"] == "Intervals 10x1km" and body["steps"][1]["count"] == 10


@pytest.mark.parametrize(
    ("bad", "field"),
    [
        ({"sport_key": "nope"}, "sport"),
        ({"name": ""}, "name"),
        ({"note": "x" * 4001}, "note"),
        ({"steps": [HOUR_Z2[0]] * 51}, "steps"),
        ({"steps": [{"kind": "repeat", "count": 2, "steps": [{"kind": "repeat"}]}]}, "steps"),
    ],
)
def test_invalid_template_rejected(client: TestClient, bad: dict[str, Any], field: str) -> None:
    """spec: workout-library / Template records / Invalid template rejected"""
    r = tpl(client, **bad)
    assert r.status_code == 422
    assert field in str(r.json()["detail"])  # names the invalid field
    assert client.get("/api/plan/templates").json() == []


def test_list_templates(client: TestClient) -> None:
    """spec: workout-library / Template list and delete / List templates"""
    tpl(client, name="Long run")
    tpl(client, name="Easy run")
    tpl(client, sport_key="indoor_ride", name="Sweet spot")
    got = [(t["name"], t["sport_key"]) for t in client.get("/api/plan/templates").json()]
    assert got == [
        ("Easy run", "run"),
        ("Long run", "run"),
        ("Sweet spot", "indoor_ride"),
    ]


def test_delete_a_template_used_before(client: TestClient) -> None:
    """spec: workout-library / Template list and delete / Delete a template used before"""
    t = tpl(client, steps=HOUR_Z2).json()
    w = add(client, name=t["name"], steps=t["steps"])
    assert client.delete(f"/api/plan/templates/{t['id']}").status_code == 204
    assert client.get("/api/plan/templates").json() == []
    assert day(client, "2026-12-22")["workouts"][0]["steps"] == w["steps"]


def test_unknown_template(client: TestClient) -> None:
    """spec: workout-library / Template list and delete / Unknown template"""
    r = client.delete("/api/plan/templates/99")
    assert r.status_code == 404 and "detail" in r.json()


def test_push_event_has_no_time_or_load(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Event content from steps / Indoor ride"""
    add(client)
    push(client)
    body = fake.calls[0][1]
    assert body["description"] == "Keep cadence high\n\n- Interval 10m Z2 intensity=interval"
    assert body["type"] == "VirtualRide" and body["indoor"] is True
    assert "moving_time" not in body and "icu_training_load" not in body


def test_push_workout_without_steps(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Event content from steps / Workout without steps"""
    add(client, sport_key="padel", note="Club night", steps=[])
    push(client)
    body = fake.calls[0][1]
    assert (body["type"], body["description"]) == ("Padel", "Club night")
    assert "moving_time" not in body and "icu_training_load" not in body


def test_save_template_with_default_warmup_as_the_dialog_sends_it(client: TestClient) -> None:
    """spec: workout-library / Save as template in the dialog /
    Save the current workout as a template (frontend body, high null)
    """
    warmup = {
        "kind": "step",
        "type": "warmup",
        "length": {"unit": "s", "value": 900},
        "target": {"kind": "hr", "mode": "zone", "low": 1, "high": None},
    }
    r = client.post(
        "/api/plan/templates",
        json={"sport_key": "run", "name": "New", "note": "", "steps": [warmup]},
    )
    assert r.status_code == 201, r.text


def names(c: TestClient, d: str) -> list[str]:
    return [w["name"] for w in day(c, d)["workouts"]]


def test_drop_above_another_workout(client: TestClient) -> None:
    """spec: planner / Order within a day / Drop above another workout"""
    add(client, date="2026-12-26", name="Easy run")
    add(client, date="2026-12-26", name="Strength")
    w = add(client, date="2026-12-24", name="Intervals")
    r = client.put(
        f"/api/plan/workouts/{w['id']}",
        params={**TODAY, "position": 0},
        json={**BODY, "date": "2026-12-26", "name": "Intervals"},
    )
    assert r.status_code == 200
    assert names(client, "2026-12-26") == ["Intervals", "Easy run", "Strength"]


def test_reorder_within_a_day(client: TestClient) -> None:
    """spec: planner / Order within a day / Reorder within a day"""
    add(client, date="2026-12-26", name="Easy run")
    w = add(client, date="2026-12-26", name="Strength")
    client.put(
        f"/api/plan/workouts/{w['id']}",
        params={**TODAY, "position": 0},
        json={**BODY, "date": "2026-12-26", "name": "Strength"},
    )
    assert names(client, "2026-12-26") == ["Strength", "Easy run"]


def put_at(c: TestClient, w: dict, **kw: object) -> object:
    params = {**TODAY, **{k: v for k, v in kw.items() if k == "position"}}
    body = {
        **BODY,
        "date": w["date"],
        "name": w["name"],
        **{k: v for k, v in kw.items() if k != "position"},
    }
    return c.put(f"/api/plan/workouts/{w['id']}", params=params, json=body)


def test_new_workout_goes_last(client: TestClient) -> None:
    """spec: planner / Order within a day (new workout last)"""
    for n in ("A", "B", "C"):
        add(client, date="2026-12-26", name=n)
    assert names(client, "2026-12-26") == ["A", "B", "C"]


def test_position_negative_is_rejected(client: TestClient) -> None:
    """spec: planner / Order within a day (negative position)"""
    w = add(client, date="2026-12-26", name="A")
    assert put_at(client, w, position=-1).status_code == 422  # type: ignore[attr-defined]


@pytest.mark.parametrize(("pos", "expected"), [(99, ["B", "C", "A"]), (1, ["B", "A", "C"])])
def test_position_out_of_range_clamps_to_end(
    client: TestClient, pos: int, expected: list[str]
) -> None:
    """spec: planner / Order within a day (position beyond the day)"""
    w = add(client, date="2026-12-26", name="A")
    add(client, date="2026-12-26", name="B")
    add(client, date="2026-12-26", name="C")
    assert put_at(client, w, position=pos).status_code == 200  # type: ignore[attr-defined]
    assert names(client, "2026-12-26") == expected


def test_move_to_other_day_without_position_goes_last(client: TestClient) -> None:
    """spec: planner / Order within a day (move without position)"""
    add(client, date="2026-12-26", name="A")
    w = add(client, date="2026-12-24", name="X")
    put_at(client, w, date="2026-12-26")
    assert names(client, "2026-12-26") == ["A", "X"]
    assert names(client, "2026-12-24") == []


def test_deleted_workouts_do_not_count_for_position(client: TestClient) -> None:
    """spec: planner / Order within a day (deleted not counted)"""
    a = add(client, date="2026-12-26", name="A")
    add(client, date="2026-12-26", name="B")
    client.delete(f"/api/plan/workouts/{a['id']}")
    w = add(client, date="2026-12-24", name="X")
    put_at(client, w, date="2026-12-26", position=0)
    assert names(client, "2026-12-26") == ["X", "B"]


def test_pure_reorder_does_not_bump_revision(client: TestClient) -> None:
    """spec: planner / Order within a day (revision on pure reorder)"""
    add(client, date="2026-12-26", name="A")
    w = add(client, date="2026-12-26", name="B")
    r = put_at(client, w, position=0).json()  # type: ignore[attr-defined]
    assert r["revision"] == w["revision"]


# --- week range -------------------------------------------------------------------------


def weeks(c: TestClient, frm: str, count: int, today: str = "2026-12-23") -> list[dict[str, Any]]:
    r = c.get("/api/plan/weeks", params={"from": frm, "count": count, "today": today})
    assert r.status_code == 200, r.text
    return r.json()  # type: ignore[no-any-return]


def test_range_four_weeks(client: TestClient) -> None:
    """spec: training-plan / Week range API / Four weeks"""
    got = [w["week_start"] for w in weeks(client, "2026-12-14", 4)]
    assert got == ["2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04"]


def test_range_same_as_single_weeks(client: TestClient) -> None:
    """spec: training-plan / Week range API / Same as single weeks"""
    add(client, date="2026-12-24")
    add(client, date="2026-12-28", name="Next week")
    _seed(client, act("a1", "Ride", -100, 3600, 50))
    got = weeks(client, "2026-12-21", 3)
    for w in got:
        assert w == week(client, monday=w["week_start"])
    assert got[0]["days"][3]["projected"] and got[1]["days"][0]["workouts"]


@pytest.mark.parametrize(
    "params",
    [{"from": "2026-12-22", "count": 1}, {"from": WEEK, "count": 13}, {"from": WEEK, "count": 0}],
)
def test_range_invalid(client: TestClient, params: dict[str, Any]) -> None:
    """spec: training-plan / Week range API / Invalid range"""
    r = client.get("/api/plan/weeks", params={**params, "today": "2026-12-23"})
    assert r.status_code == 422


def test_week_number_at_year_boundary(client: TestClient) -> None:
    """spec: training-plan / Week header data / Week number at the year boundary"""
    assert [w["number"] for w in weeks(client, "2026-12-28", 2)] == [53, 1]


def test_sport_split(client: TestClient) -> None:
    """spec: training-plan / Week header data / Sport split"""
    _seed(
        client,
        {**act("a1", "Ride", -100, 4860, 32), "distance": 21000},
        {**act("a2", "Run", -90, 1860, 31), "distance": 3600},
    )
    add(client, date="2026-12-25", sport_key="strength", steps=[step(2700, "power", 2)])
    w = weeks(client, WEEK, 1)[0]
    by = {s["family"]: s for s in w["sports"]}
    assert (by["ride"]["done_s"], by["ride"]["distance_m"], by["ride"]["load"]) == (4860, 21000, 32)
    assert by["ride"]["planned_s"] == 0
    assert (by["run"]["done_s"], by["run"]["distance_m"], by["run"]["load"]) == (1860, 3600, 31)
    assert (by["gym"]["done_s"], by["gym"]["planned_s"]) == (0, 2700)
    assert by["gym"]["distance_m"] is None
    assert w["done"]["distance_m"] == 24600
    assert [s["family"] for s in w["sports"]] == ["ride", "gym", "run"]


def test_ride_without_distance(client: TestClient) -> None:
    """spec: training-plan / Week header data (a ride without distance has none)"""
    _seed(client, {**act("a1", "Ride", -100, 3600, 50), "distance": None})
    w = weeks(client, WEEK, 1)[0]
    assert w["sports"][0]["distance_m"] is None and w["done"]["distance_m"] is None


def test_week_plan_included(client: TestClient) -> None:
    """spec: training-plan / Week header data / Week plan included"""
    client.put("/api/season/weeks/2027-06-21", json={"focus": "taper and race"})
    a, b = weeks(client, "2027-06-21", 2)
    assert a["plan"]["focus"] == "taper and race" and b["plan"] is None


def test_range_upper_bound_and_past_weeks(client: TestClient) -> None:
    """spec: training-plan / Week range API (12 weeks accepted, past weeks equal single views)"""
    _seed(client, act("a1", "Ride", -100, 3600, 50))
    got = weeks(client, "2026-10-05", 12)
    assert len(got) == 12
    assert got[11] == week(client, monday=got[11]["week_start"])
    assert got[11]["days"][6]["projected"] and not got[0]["days"][0]["projected"]


@pytest.mark.parametrize(
    ("sport", "type_"), [("nordic_ski", "NordicSki"), ("ice_skating", "IceSkate")]
)
@pytest.mark.parametrize("source", ["settings", "activity"])
def test_plan_a_winter_session(
    client: TestClient, fake: FakeIntervals, sport: str, type_: str, source: str
) -> None:
    """spec: sport-catalog / Winter sports / Plan a ski session"""
    if source == "settings":
        raw = [{"types": [type_], "lthr": 150, "hr_zones": [120, 140, 150, 160, 180]}]
        with Session(_engine(client)) as s, s.begin():
            s.add(AthleteSettings(id=1, raw_json=json.dumps(raw), fetched_at=datetime.now(UTC)))
    else:
        _seed(client, _payload("w1", type_, 30, lthr=150, icu_hr_zones=[120, 140, 150, 160, 180]))
    z = client.get("/api/plan/zones", params={"sport_key": sport}).json()
    assert z["lthr"] == 150 and len(z["hr"]) == 5
    assert client.get("/api/plan/zones", params={"sport_key": "ride"}).json()["lthr"] is None

    zone2 = add(client, sport_key=sport, name="zone", steps=[step(3600, "hr", 2)])
    assert zone2["duration_s"] == 3600 and zone2["load"] > 0
    bpm = step(3600, "hr", 0)
    bpm["target"] = {"kind": "hr", "mode": "absolute", "low": 150}
    at_lthr = add(client, sport_key=sport, name="bpm", steps=[bpm])
    assert at_lthr["load"] == 100  # one hour at threshold

    assert push(client).json()["push_state"] == "pushed"
    body = next(c[1] for c in fake.calls if c[1]["name"] == "zone")
    assert body["type"] == type_ and "Z2 HR" in body["description"]


def test_list_templates_winter_before_other(client: TestClient) -> None:
    """spec: workout-library / Template list and delete / List templates (winter family)"""
    tpl(client, sport_key="other", name="Yoga")
    tpl(client, sport_key="nordic_ski", name="Skate")
    got = [t["sport_key"] for t in client.get("/api/plan/templates").json()]
    assert got == ["nordic_ski", "other"]


def test_note_of_a_skipped_workout(client: TestClient, fake: Any) -> None:
    """spec: training-plan / Note of a past workout / Reason for skipping"""
    w = add(client)
    url, later = f"/api/plan/workouts/{w['id']}", {"today": "2027-02-01"}
    r = client.put(f"{url}/note", params=later, json={"note": "Ill"})
    assert r.status_code == 200
    assert (r.json()["note"], r.json()["name"]) == ("Ill", w["name"])
    assert client.put(url, params=later, json=BODY).status_code == 422  # the rest stays read-only
    assert client.put(f"{url}/note", params=later, json={"note": "x" * 4001}).status_code == 422
    assert (
        client.put("/api/plan/workouts/99/note", params=later, json={"note": ""}).status_code == 404
    )


def test_past_note_is_not_pushed(client: TestClient, fake: Any) -> None:
    """spec: training-plan / Note of a past workout / Stays in the app"""
    w = add(client)
    assert push(client).json()["push_state"] == "pushed"
    url, monday = f"/api/plan/workouts/{w['id']}/note", "2026-12-21"

    def state(today: str) -> str:
        return str(
            client.get(f"/api/plan/weeks/{monday}", params={"today": today}).json()["push_state"]
        )

    client.put(url, params={"today": "2027-02-01"}, json={"note": "Ill"})
    assert state("2026-12-20") == "pushed"
    client.put(url, params=TODAY, json={"note": "Slower"})  # a workout still to come
    assert state("2026-12-20") == "not_pushed"
