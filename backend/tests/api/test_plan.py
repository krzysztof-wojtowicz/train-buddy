from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.domain.plan import PlannedWorkout
from app.sync.store import delete_activity
from tests.api.test_activities import _engine, _payload, _seed

WEEK = "2026-12-21"  # Monday
TODAY = {"today": "2026-12-20"}  # before every workout the tests plan
BODY: dict[str, Any] = {
    "date": "2026-12-22",
    "sport_key": "indoor_ride",
    "name": "Sweet spot",
    "description": "- 10m Z2",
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
    add(client, description="- 1h Z2")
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
    add(client, description="- 1h Z2")
    _seed(client, _payload("r1", "Ride", -84, moving_time=3300, icu_training_load=45, icu_rpe=3))
    client.put("/api/activities/r1/feedback", json={"feel": 2})
    a = week(client)["days"][1]["workouts"][0]["activity"]
    assert (a["rpe"], a["feel"]) == (3, 2)  # own feel overrides, source rpe kept


# --- 3.1 workouts ----------------------------------------------------------------------


def test_create_a_planned_workout(client: TestClient) -> None:
    """spec: training-plan / Planned workout records / Create a planned workout"""
    w = add(client)
    assert w["id"] and w["date"] == "2026-12-22" and w["sport_key"] == "indoor_ride"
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
    [{"name": ""}, {"description": "x" * 4001}, {"manual_duration_s": 0}, {"manual_load": -1}],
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
    r = client.post("/api/plan/estimate", json={"description": "- 1h Z2"})
    assert r.json() == {"duration_s": 3600, "load": 42, "complete": True, "ignored_repeats": []}
    assert count(client) == 0
    assert client.post("/api/plan/estimate", json={"description": "free text"}).json() is None


def test_ignored_repeats_in_preview_and_week(client: TestClient) -> None:
    """spec: training-plan / Repeat headers start a block / Repeat header inside a block"""
    text = "- 10m Z2\n3x\n- 4m 95%"
    r = client.post("/api/plan/estimate", json={"description": text})
    assert r.json()["ignored_repeats"] == ["3x"]
    add(client, description=text)
    assert week(client)["days"][1]["workouts"][0]["estimate"]["ignored_repeats"] == ["3x"]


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
    assert client.put(f"/api/plan/workouts/{w['id']}", params=TODAY, json=BODY).status_code == 404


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

    def create_event(self, body: dict[str, Any]) -> str:
        self.calls.append(("create", body))
        if self.auth_error:
            raise IntervalsAuthError("401")
        if self.network_error:
            raise httpx.ConnectError("boom")
        if body["name"] in self.fail_create_on:
            raise IntervalsError("POST -> 422")
        self.n += 1
        return f"ev{self.n}"

    def update_event(self, event_id: str, body: dict[str, Any]) -> None:
        self.calls.append(("update", (event_id, body)))
        if event_id in self.missing:
            raise EventNotFound("404")

    def delete_event(self, event_id: str) -> None:
        self.calls.append(("delete", event_id))
        if event_id in self.missing:
            raise EventNotFound("404")


@pytest.fixture
def fake(client: TestClient) -> FakeIntervals:
    f = FakeIntervals()
    client.app.state.intervals = f  # type: ignore[attr-defined]
    return f


def push(c: TestClient, monday: str = WEEK) -> Any:
    return c.post(f"/api/plan/weeks/{monday}/push")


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
    assert week(client)["push_state"] == "not_pushed"  # spec: Deletion pending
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


def test_push_not_configured(client: TestClient) -> None:
    """spec: plan-push / Push failures / Not configured"""
    add(client)
    r = push(client)
    assert r.status_code == 409 and "not configured" in r.json()["detail"]
    assert week(client)["push_state"] == "not_pushed"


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


def test_credentials_rejected(client: TestClient, fake: FakeIntervals) -> None:
    """spec: plan-push / Push failures / Credentials rejected"""
    add(client)
    add(client)
    fake.auth_error = True
    r = push(client)
    assert r.status_code == 502 and "rejected the credentials" in r.json()["detail"]
    assert len(fake.calls) == 1  # stopped at the first request
    assert week(client)["push_state"] == "not_pushed"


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
