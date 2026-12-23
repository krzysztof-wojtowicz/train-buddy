from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.season import SeasonEvent
from tests.api.test_activities import _engine, _seed
from tests.api.test_plan import BODY, HOUR_Z2, act

RACE: dict[str, Any] = {
    "type": "race",
    "name": "Mazury Cup",
    "start_date": "2027-06-25",
    "end_date": "2027-06-27",
    "priority": "A",
    "note": "",
}
TRIP: dict[str, Any] = {
    "type": "trip",
    "name": "Trip",
    "start_date": "2027-05-31",
    "end_date": "2027-06-13",
    "priority": None,
}


def mk(c: TestClient, **kw: Any) -> dict[str, Any]:
    r = c.post("/api/season/events", json={**RACE, **kw})
    assert r.status_code == 201, r.text
    return r.json()  # type: ignore[no-any-return]


def stored(c: TestClient) -> int:
    with Session(_engine(c)) as s:
        return len(s.scalars(select(SeasonEvent)).all())


def season(c: TestClient, year: int, today: str = "2026-12-23") -> dict[str, Any]:
    r = c.get(f"/api/season/{year}", params={"today": today})
    assert r.status_code == 200, r.text
    return r.json()  # type: ignore[no-any-return]


def wk(s: dict[str, Any], monday: str) -> dict[str, Any]:
    return next(w for w in s["weeks"] if w["week_start"] == monday)


# --- events -----------------------------------------------------------------------------


def test_create_a_race(client: TestClient) -> None:
    """spec: season-plan / Season events / Create a race"""
    e = mk(client)
    assert e["id"] > 0
    assert (e["name"], e["start_date"], e["end_date"], e["priority"]) == (
        "Mazury Cup",
        "2027-06-25",
        "2027-06-27",
        "A",
    )


def test_priority_only_for_races(client: TestClient) -> None:
    """spec: season-plan / Season events / Priority only for races"""
    for bad in ({"priority": None}, {**TRIP, "priority": "B"}):
        assert client.post("/api/season/events", json={**RACE, **bad}).status_code == 422
    assert stored(client) == 0


def test_invalid_range_rejected(client: TestClient) -> None:
    """spec: season-plan / Season events / Invalid range rejected"""
    for bad in (
        {"end_date": "2027-06-24"},
        {"end_date": "2028-06-25"},
        {"name": ""},
    ):
        assert client.post("/api/season/events", json={**RACE, **bad}).status_code == 422
    assert stored(client) == 0
    ok = {**RACE, "end_date": "2028-06-24"}  # exactly 366 days
    assert client.post("/api/season/events", json=ok).status_code == 201


def test_move_a_trip(client: TestClient) -> None:
    """spec: season-plan / Edit and delete events / Move a trip"""
    e = mk(client, **TRIP)
    r = client.put(
        f"/api/season/events/{e['id']}",
        json={**TRIP, "start_date": "2027-06-07", "end_date": "2027-06-20"},
    )
    assert r.status_code == 200
    listed = client.get("/api/season/events", params={"from": "2027-01-01", "to": "2027-12-31"})
    assert [(x["start_date"], x["end_date"]) for x in listed.json()] == [
        ("2027-06-07", "2027-06-20")
    ]
    assert client.delete(f"/api/season/events/{e['id']}").status_code == 204
    assert stored(client) == 0


def test_unknown_event(client: TestClient) -> None:
    """spec: season-plan / Edit and delete events / Unknown event"""
    assert client.put("/api/season/events/99", json=RACE).status_code == 404
    r = client.delete("/api/season/events/99")
    assert r.status_code == 404
    assert "detail" in r.json()


def test_event_untouched_by_sync(client: TestClient) -> None:
    """spec: season-plan / Season events (user data, never changed by sync)"""
    mk(client)
    from app.sync.store import rebuild_normalized

    _seed(client, act("a1", "Ride", 10, 3600, 50))
    with Session(_engine(client), expire_on_commit=False) as s, s.begin():
        rebuild_normalized(s, client.app.state.settings.data_dir)
    assert stored(client) == 1


def test_list_events_overlapping_range(client: TestClient) -> None:
    """spec: season-plan / Edit and delete events (from/to list)"""
    mk(client)
    r = client.get("/api/season/events", params={"from": "2027-06-27", "to": "2027-07-01"})
    assert len(r.json()) == 1
    r = client.get("/api/season/events", params={"from": "2027-06-28", "to": "2027-07-01"})
    assert r.json() == []


# --- week plans -------------------------------------------------------------------------


def put_week(c: TestClient, monday: str, **kw: Any) -> Any:
    return c.put(f"/api/season/weeks/{monday}", json=kw)


def test_save_a_week_plan(client: TestClient) -> None:
    """spec: season-plan / Week plans / Save a week plan"""
    r = put_week(
        client, "2027-06-21", focus="taper and race", target_time_s=21600, note="easy legs"
    )
    assert r.status_code == 200
    plan = wk(season(client, 2027), "2027-06-21")["plan"]
    assert plan == {"focus": "taper and race", "target_time_s": 21600, "note": "easy legs"}


def test_clear_a_week_plan(client: TestClient) -> None:
    """spec: season-plan / Week plans / Clear a week plan"""
    put_week(client, "2027-06-21", focus="x")
    assert put_week(client, "2027-06-21", focus="", note="").status_code == 204
    assert wk(season(client, 2027), "2027-06-21")["plan"] is None


def test_week_plan_not_a_monday(client: TestClient) -> None:
    """spec: season-plan / Week plans / Not a Monday"""
    assert put_week(client, "2027-06-22", focus="x").status_code == 422


def test_past_week_plan_editable(client: TestClient) -> None:
    """spec: season-plan / Week plans (plans of past weeks stay editable)"""
    assert put_week(client, "2020-01-06", focus="old").status_code == 200
    assert put_week(client, "2020-01-06", target_time_s=0).status_code == 422


# --- season year ------------------------------------------------------------------------


def test_53_week_year(client: TestClient) -> None:
    """spec: season-plan / Season year API / 53-week year"""
    s = season(client, 2026)
    assert len(s["weeks"]) == 53
    assert (s["weeks"][0]["week_start"], s["weeks"][52]["week_start"]) == (
        "2025-12-29",
        "2026-12-28",
    )
    assert s["weeks"][52]["number"] == 53


def test_year_starting_on_4_january(client: TestClient) -> None:
    """spec: season-plan / Season year API / Year starting on 4 January"""
    s = season(client, 2027)
    assert len(s["weeks"]) == 52
    assert s["weeks"][0]["week_start"] == "2027-01-04"


def test_done_values_only_up_to_now(client: TestClient) -> None:
    """spec: season-plan / Season year API / Done values only up to now"""
    _seed(client, act("a1", "Ride", -100, 3600, 50))  # 2026-12-23
    s = season(client, 2026)
    w52 = wk(s, "2026-12-21")
    assert w52["done"]["load"] == 50
    d = client.get("/api/load/daily", params={"start": "2026-12-23", "end": "2026-12-23"}).json()
    assert w52["ctl"] == d[0]["ctl"] > 0
    assert wk(s, "2026-12-28")["done"] is None
    assert wk(s, "2026-12-28")["ctl"] is None


def test_event_across_the_year_boundary(client: TestClient) -> None:
    """spec: season-plan / Season year API / Event across the year boundary"""
    mk(client, type="camp", priority=None, start_date="2026-12-30", end_date="2027-01-06")
    assert len(season(client, 2026)["events"]) == 1
    assert len(season(client, 2027)["events"]) == 1
    assert season(client, 2025)["events"] == []


def test_past_week_stats(client: TestClient) -> None:
    """spec: season-plan / Year calendar / Past week stats (API values)"""
    _seed(client, act("a1", "Ride", 252, 33000, 410))  # 2026-12-08, week 50
    w = wk(season(client, 2026), "2026-12-07")
    assert w["done"]["moving_time_s"] == 33000
    assert w["done"]["load"] == 410
    assert w["ctl"] == round(w["ctl"], 2) and 0 < w["ctl"] < 410


def test_hidden_activities_not_counted(client: TestClient) -> None:
    """spec: season-plan / Season year API (done values as in training-load weekly totals)"""
    _seed(client, act("a1", "Ride", 252, 33000, 410))
    assert client.put("/api/activities/a1/hidden", json={"hidden": True}).status_code == 200
    w = wk(season(client, 2026), "2026-12-07")
    assert w["done"]["load"] == 0
    assert w["ctl"] == 0


def test_planned_load_per_week(client: TestClient) -> None:
    """spec: season-plan / Season year API (planned load of workouts)"""
    body = {**BODY, "date": "2026-12-22", "steps": HOUR_Z2}
    r = client.post("/api/plan/workouts", params={"today": "2026-12-20"}, json=body)
    assert r.status_code == 201
    s = season(client, 2026, today="2026-12-20")
    assert wk(s, "2026-12-21")["planned_load"] == r.json()["load"] > 0
    assert wk(s, "2026-12-14")["planned_load"] == 0


# --- summary ----------------------------------------------------------------------------


def summary(c: TestClient, today: str) -> dict[str, Any]:
    r = c.get("/api/season/summary", params={"today": today})
    assert r.status_code == 200, r.text
    return r.json()  # type: ignore[no-any-return]


def test_next_races(client: TestClient) -> None:
    """spec: season-plan / Season summary / Next races"""
    mk(client, name="C", priority="C", start_date="2027-06-12", end_date="2027-06-12")
    mk(client, name="A", start_date="2027-06-25", end_date="2027-06-25")
    s = summary(client, "2027-06-07")
    assert (s["next_race"]["name"], s["next_a_race"]["name"]) == ("C", "A")
    assert summary(client, "2027-07-01")["next_race"] is None


def test_fitness_change(client: TestClient) -> None:
    """spec: season-plan / Season summary (fitness change, API values)"""
    _seed(client, act("a1", "Ride", -100, 3600, 100))  # 2026-12-23
    f = summary(client, "2026-12-23")["fitness"]
    d = client.get("/api/load/daily", params={"start": "2026-11-25", "end": "2026-12-23"}).json()
    assert f["ctl"] == d[-1]["ctl"] and f["tsb"] == d[-1]["tsb"]
    assert f["ctl_change"] == round(d[-1]["ctl"] - d[0]["ctl"], 2)
    assert f["tsb_change"] == round(d[-1]["tsb"] - d[0]["tsb"], 2)


def test_completion_of_four_weeks(client: TestClient) -> None:
    """spec: season-plan / Season summary / completion of the last 4 completed weeks"""
    body = {**BODY, "steps": HOUR_Z2}
    planned = 0.0
    for d in ("2026-12-08", "2026-12-15"):
        r = client.post("/api/plan/workouts", params={"today": d}, json={**body, "date": d})
        planned += r.json()["load"]
    _seed(client, act("a1", "Ride", 252, 3600, 100))  # 2026-12-08
    s = summary(client, "2026-12-23")
    assert s["completion_pct"] == round(100 * 100 / planned)
    assert s["week"] == {"planned_load": 0, "done_load": 0}
    assert summary(client, "2025-01-01")["completion_pct"] is None


def test_upcoming_includes_ongoing(client: TestClient) -> None:
    """spec: season-plan / Season summary (events in the next 28 days)"""
    mk(
        client,
        type="camp",
        name="now",
        priority=None,
        start_date="2027-06-01",
        end_date="2027-06-10",
    )
    mk(client, name="edge", start_date="2027-07-05", end_date="2027-07-05")
    mk(client, name="far", start_date="2027-07-06", end_date="2027-07-06")
    names = [e["name"] for e in summary(client, "2027-06-08")["upcoming"]]
    assert names == ["now", "edge"]


def test_edges_clear_missing_plan_and_bad_year(client: TestClient) -> None:
    """spec: season-plan / Week plans, Season year API (edges)"""
    assert put_week(client, "2027-06-21").status_code == 204
    put_week(client, "2027-06-21", focus="a")
    put_week(client, "2027-06-21", focus="b")
    assert wk(season(client, 2027), "2027-06-21")["plan"]["focus"] == "b"
    assert client.get("/api/season/99999", params={"today": "2026-12-23"}).status_code == 422
