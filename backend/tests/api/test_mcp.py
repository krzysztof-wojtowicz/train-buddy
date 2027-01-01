import json
import re
from collections.abc import Iterator
from datetime import UTC, date, datetime, timedelta
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator, FormatChecker
from pydantic import SecretStr
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.domain.goals import Goal
from app.domain.training import ActivitySegment, AthleteSettings, GarminDay, SyncState
from app.integrations.intervals import IntervalsClient
from app.main import create_app
from app.sync.store import upsert_wellness
from tests.api.test_activities import _engine, _payload, _seed
from tests.api.test_plan import SETTINGS
from tests.api.test_plan import FakeIntervals as FakePush
from tests.unit.test_sync_service import FakeIntervals

HEADERS = {"Accept": "application/json, text/event-stream"}
MONDAY = "2026-12-28"
NOW = datetime(2026, 12, 29, 10, 0).astimezone()  # a Tuesday
LENGTH_1H = {"unit": "s", "value": 3600}
WRITE_TOOLS = {
    "change_workouts",
    "set_season_weeks",
    "save_event",
    "save_feedback",
    "push_week",
    "save_athlete_notes",
    "save_goal",
}
READ_TOOLS = {
    "get_training_context",
    "get_weeks",
    "get_season",
    "list_activities",
    "get_activity",
    "get_zones",
    "get_health_history",
}
TOOLS = READ_TOOLS | WRITE_TOOLS


class Clock:
    def __init__(self) -> None:
        self.now = NOW
        self.calls = 0

    def __call__(self) -> datetime:
        self.calls += 1
        return self.now


@pytest.fixture
def clock() -> Clock:
    return Clock()


@pytest.fixture
def mcp(settings: Settings, clock: Clock) -> Iterator[TestClient]:
    with TestClient(create_app(settings, clock=clock), base_url="http://localhost:8420") as c:
        yield c


def rpc(c: TestClient, method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
    body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}
    r = c.post("/mcp", json=body, headers=HEADERS, follow_redirects=False)
    assert r.status_code == 200, r.text
    return r.json()["result"]  # type: ignore[no-any-return]


def call(c: TestClient, tool: str, **args: Any) -> dict[str, Any]:
    return rpc(c, "tools/call", {"name": tool, "arguments": args})


def ok(c: TestClient, tool: str, **args: Any) -> Any:
    result = call(c, tool, **args)
    assert not result.get("isError"), result
    content = result["structuredContent"]
    return content.get("result", content)


def error(c: TestClient, tool: str, **args: Any) -> str:
    result = call(c, tool, **args)
    assert result["isError"], result
    return result["content"][0]["text"]  # type: ignore[no-any-return]


def add(c: TestClient, date: str, **kw: Any) -> None:
    body = {"date": date, "sport_key": "run", "name": "Intervals", **kw}
    r = c.post("/api/plan/workouts", params={"today": "2026-12-01"}, json=body)
    assert r.status_code == 201, r.text


def store_settings(c: TestClient) -> None:
    with Session(_engine(c)) as s, s.begin():
        s.add(AthleteSettings(id=1, raw_json=json.dumps(SETTINGS), fetched_at=datetime.now(UTC)))


def test_connect_and_list_tools(mcp: TestClient) -> None:
    """spec: mcp-server / MCP endpoint / Connect and list tools; Server name / Client connects"""
    init = rpc(
        mcp,
        "initialize",
        {
            "protocolVersion": "2025-06-18",
            "capabilities": {},
            "clientInfo": {"name": "test", "version": "1"},
        },
    )
    assert init["serverInfo"]["name"] == "runtime"
    assert init["instructions"].startswith("runtime holds")
    tools = rpc(mcp, "tools/list")["tools"]
    assert {t["name"] for t in tools} == TOOLS
    assert all(t["description"] and t["inputSchema"]["type"] == "object" for t in tools)


def test_read_tools_during_a_write(mcp: TestClient) -> None:
    """spec: data-store / Concurrent writes wait / Read during a write"""
    with Session(_engine(mcp)) as s, s.begin():
        s.connection()  # holds the write lock, as a sync does
        ok(mcp, "get_training_context")
        ok(mcp, "get_weeks", start="2026-12-21")
        ok(mcp, "get_season", start="2026-12-21", count=1)
        ok(mcp, "list_activities", start="2026-12-21", end="2026-12-27")
        ok(mcp, "get_zones", sport_key="run")
        assert "not found" in error(mcp, "get_activity", activity_id="x")
        ok(mcp, "get_health_history", start="2026-12-21", end="2026-12-27")


def test_path_without_a_trailing_slash(mcp: TestClient) -> None:
    """spec: mcp-server / MCP endpoint / Path without a trailing slash"""
    assert rpc(mcp, "tools/list")["tools"]  # rpc posts to /mcp and follows no redirect


def test_mcp_path_is_not_a_frontend_route(mcp: TestClient) -> None:
    """spec: service-operations / Single-process serving / MCP path is not a frontend route"""
    r = mcp.get("/mcp", headers={"Accept": "text/html"}, follow_redirects=False)
    assert r.status_code in (405, 406) and "index" not in r.text
    assert r.headers["content-type"].startswith("application/json")


@pytest.mark.parametrize(
    ("headers", "status"),
    [
        pytest.param({"Host": "evil.example"}, 421, id="Foreign host"),
        pytest.param({"Origin": "http://evil.example"}, 403, id="Foreign origin"),
    ],
)
def test_foreign_requests_refused(
    mcp: TestClient, clock: Clock, headers: dict[str, str], status: int
) -> None:
    """spec: mcp-server / Accepted hosts and origins / Foreign host, Foreign origin"""
    body = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "tools/call",
        "params": {"name": "get_weeks", "arguments": {"start": MONDAY}},
    }
    r = mcp.post("/mcp", json=body, headers=HEADERS | headers)
    assert r.status_code == status and clock.calls == 0


def test_two_apps_in_one_process(settings: Settings) -> None:
    """spec: mcp-server / MCP endpoint / Connect and list tools (a fresh session manager per app)"""
    for _ in range(2):
        with TestClient(create_app(settings), base_url="http://localhost:8420") as c:
            assert rpc(c, "tools/list")["tools"]


def test_todays_workout(mcp: TestClient) -> None:
    """spec: mcp-server / Read weeks / Today's workout"""
    store_settings(mcp)
    pace = {"kind": "pace", "mode": "absolute", "low": 4.0}
    steps = [
        {"kind": "step", "type": "warmup", "length": {"unit": "s", "value": 600}},
        {
            "kind": "repeat",
            "count": 5,
            "steps": [
                {
                    "kind": "step",
                    "type": "interval",
                    "length": {"unit": "m", "value": 1000},
                    "target": pace,
                },
                {"kind": "step", "type": "rest", "length": {"unit": "lap", "value": 90}},
            ],
        },
        {
            "kind": "step",
            "type": "cooldown",
            "length": {"unit": "s", "value": 600},
            "target": {"kind": "hr", "mode": "zone", "low": 1},
        },
    ]
    add(mcp, "2026-12-29", note="Easy on the first one", steps=steps)

    (week,) = ok(mcp, "get_weeks", start=MONDAY)

    day = week["days"][1]
    assert day["date"] == "2026-12-29" and {"fitness", "fatigue", "form"} <= day.keys()
    (w,) = day["workouts"]
    assert w["id"] == 1 and w["note"] == "Easy on the first one" and w["status"] == "planned"
    assert w["time_s"] > 1200 and w["load"] > 0
    warmup, repeat, cooldown = w["steps"]
    assert warmup["type"] == "warmup" and cooldown["target"]["low"] == 1
    assert repeat["count"] == 5 and repeat["steps"][1]["length"] == {"unit": "lap", "value": 90}
    target = repeat["steps"][0]["target"]
    assert (target["low"], target["pace"]) == (4.0, "4:10/km")
    assert week["planned"]["time_s"] == w["time_s"] and week["push_state"] == "not_pushed"


def test_week_carries_plan_done_totals_and_activities(mcp: TestClient) -> None:
    """spec: mcp-server / Read weeks / Today's workout (week plan, totals, activities)"""
    body = {"focus": "Build", "target_time_s": 3600}
    assert mcp.put(f"/api/season/weeks/{MONDAY}", json=body).status_code == 200
    add(mcp, "2026-12-28", name="Easy", steps=[])
    start = datetime(2026, 12, 28, 8, 0, tzinfo=UTC).isoformat()
    at = {"start_date": start, "start_date_local": "2026-12-28T09:00:00"}
    _seed(
        mcp,
        _payload("n1", "Run", 0, moving_time=1800, distance=5000) | at,
        _payload("r1", "Ride", 0, moving_time=600) | at,
    )

    (week,) = ok(mcp, "get_weeks", start=MONDAY)

    assert (week["focus"], week["target_time_s"]) == ("Build", 3600)
    assert week["done"]["time_s"] == 2400
    monday = week["days"][0]
    assert monday["workouts"][0]["activity"]["id"] == "n1"
    assert monday["workouts"][0]["activity"]["start_local"] == "2026-12-28T09:00:00"
    assert [a["id"] for a in monday["unplanned"]] == ["r1"]


def test_not_a_monday(mcp: TestClient) -> None:
    """spec: mcp-server / Read weeks / Not a Monday"""
    assert "Week must start on a Monday" in error(mcp, "get_weeks", start="2026-12-29")


def test_shortly_after_midnight(mcp: TestClient, clock: Clock) -> None:
    """spec: mcp-server / Today on the server / Shortly after midnight (week view)"""
    clock.now = datetime(2026, 12, 29, 0, 30).astimezone()
    add(mcp, "2026-12-28")
    add(mcp, "2026-12-29")
    (week,) = ok(mcp, "get_weeks", start=MONDAY)
    monday, tuesday = week["days"][:2]
    assert (monday["workouts"][0]["status"], tuesday["workouts"][0]["status"]) == (
        "skipped",
        "planned",
    )
    assert (monday["projected"], tuesday["projected"]) == (False, True)


def test_no_profile_segments(mcp: TestClient) -> None:
    """spec: mcp-server / Read weeks (compact: no profiles, tracks or streams)"""
    add(
        mcp,
        "2026-12-29",
        steps=[{"kind": "step", "type": "warmup", "length": {"unit": "s", "value": 600}}],
    )
    _seed(mcp, _payload("n1", "Run", 0, start_date="2026-12-28T08:00:00+00:00"))
    text_ = call(mcp, "get_weeks", start=MONDAY, count=2)["content"]
    dumped = json.dumps(text_)
    for absent in ("profile", "segments", "track", "streams"):
        assert absent not in dumped


def test_week_count_is_capped(mcp: TestClient) -> None:
    """spec: mcp-server / Read weeks (1 to 12 weeks)"""
    assert len(ok(mcp, "get_weeks", start=MONDAY)) == 1
    assert len(ok(mcp, "get_weeks", start=MONDAY, count=12)) == 12
    for count in (0, 13):
        assert "count" in error(mcp, "get_weeks", start=MONDAY, count=count)


@pytest.mark.parametrize("args", [{}, {"start": ""}, {"start": "2026-02-30"}])
def test_bad_start_is_a_tool_error(mcp: TestClient, args: dict[str, str]) -> None:
    """spec: mcp-server / Readable tool errors (missing or invalid date)"""
    assert "start" in error(mcp, "get_weeks", **args)


def test_empty_app(mcp: TestClient, clock: Clock) -> None:
    """spec: mcp-server / Read weeks, Read zones (nothing stored; the clock is read once)"""
    (week,) = ok(mcp, "get_weeks", start=MONDAY)
    assert clock.calls == 1
    assert (week["focus"], week["target_time_s"], week["push_state"]) == (None, None, "empty")
    assert all(d["workouts"] == d["unplanned"] == [] for d in week["days"])
    z = ok(mcp, "get_zones", sport_key="run")
    assert z["threshold_pace"] is None and z["ftp_w"] is None
    assert z["hr_zones"] == z["power_zones"] == z["pace_zones"] == []


def test_week_edges_across_the_new_year_in_local_time(mcp: TestClient) -> None:
    """spec: mcp-server / Read weeks (Monday to Sunday, activities by their local time)"""
    add(mcp, "2027-01-03", name="Bieg w śniegu 🏔")
    add(mcp, "2027-01-04")
    at = {"start_date": "2026-12-27T23:30:00+00:00", "start_date_local": "2026-12-28T00:30:00"}
    _seed(mcp, _payload("n1", "Run", 0) | at)

    (week,) = ok(mcp, "get_weeks", start=MONDAY)

    assert [d["date"] for d in week["days"]][::6] == [MONDAY, "2027-01-03"]
    assert [a["start_local"] for a in week["days"][0]["unplanned"]] == ["2026-12-28T00:30:00"]
    assert [w["name"] for d in week["days"] for w in d["workouts"]] == ["Bieg w śniegu 🏔"]


@pytest.mark.parametrize(
    ("sport", "target", "pace"),
    [
        (
            "run",
            {"kind": "pace", "mode": "absolute", "low": 4.0, "high": 5.0},
            "4:10/km to 3:20/km",
        ),
        ("swim", {"kind": "pace", "mode": "absolute", "low": 1.0}, "1:40/100m"),
        ("run", {"kind": "pace", "mode": "zone", "low": 2}, None),
        ("ride", {"kind": "power", "mode": "absolute", "low": 200}, None),
    ],
)
def test_step_pace_in_min_s(
    mcp: TestClient, sport: str, target: dict[str, Any], pace: str | None
) -> None:
    """spec: mcp-server / Read weeks / Today's workout (every step and target)"""
    step = {
        "kind": "step",
        "type": "warmup",
        "length": {"unit": "s", "value": 600},
        "target": target,
    }
    add(mcp, "2026-12-29", sport_key=sport, steps=[step])
    (week,) = ok(mcp, "get_weeks", start=MONDAY)
    got = week["days"][1]["workouts"][0]["steps"][0]["target"]
    assert got["pace"] == pace and (got["low"], got["high"]) == (target["low"], target.get("high"))


def test_unexpected_failure_has_no_details(
    mcp: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    """spec: mcp-server / Readable tool errors (unexpected failure)"""
    with Session(_engine(mcp)) as s, s.begin():
        s.execute(text("DROP TABLE planned_workout"))
    message = error(mcp, "get_weeks", start=MONDAY)
    assert message == "Error executing tool get_weeks"
    assert "planned_workout" in caplog.text  # the cause is logged, only for the operator


def test_ride_zones(mcp: TestClient) -> None:
    """spec: mcp-server / Read zones / Ride zones"""
    store_settings(mcp)
    z = ok(mcp, "get_zones", sport_key="ride")
    assert z["ftp_w"] == 200 and z["lthr_bpm"] == 187
    assert z["power_zones"][1] == {"zone": 2, "low_w": 111, "high_w": 150}
    assert z["power_zones"][6] == {"zone": 7, "low_w": 301, "high_w": None}
    assert z["hr_zones"][0] == {"zone": 1, "low_bpm": 0, "high_bpm": 150}


@pytest.mark.parametrize(
    ("sport", "unit", "label"), [("run", "km", "4:19"), ("swim", "100m", "2:00")]
)
def test_pace_given_as_speed_and_min_s(mcp: TestClient, sport: str, unit: str, label: str) -> None:
    """spec: mcp-server / Read zones / Ride zones (units named: pace as speed and min:s)"""
    store_settings(mcp)
    z = ok(mcp, "get_zones", sport_key=sport)
    speed = z["threshold_pace_mps"]
    assert z["threshold_pace"] == f"{label}/{unit}" and speed > 0
    if sport == "run":  # the swim settings in the fixture have no pace zones
        first, last = z["pace_zones"][0], z["pace_zones"][-1]
        assert first["slowest_pace"] is None and first["fastest_pace"].endswith(f"/{unit}")
        assert first["high_mps"] > 0
        assert last["fastest_pace"] is None and last["slowest_pace"].endswith(f"/{unit}")


def test_unknown_sport_is_a_tool_error(mcp: TestClient) -> None:
    """spec: mcp-server / Readable tool errors (unknown sport)"""
    assert "Unknown sport: nope" in error(mcp, "get_zones", sport_key="nope")


def local(day: str, hour: int = 9) -> dict[str, str]:
    """Payload times of an activity that started on `day` at `hour` local time (UTC+1)."""
    return {
        "start_date": f"{day}T{hour - 1:02}:00:00+00:00",
        "start_date_local": f"{day}T{hour:02}:00:00",
    }


def event(c: TestClient, name: str, start: str, **kw: Any) -> None:
    body = {
        "type": "race",
        "name": name,
        "start_date": start,
        "end_date": start,
        "priority": "A",
    }
    assert c.post("/api/season/events", json={**body, **kw}).status_code == 201


def week_plan(c: TestClient, monday: str, **body: Any) -> None:
    assert c.put(f"/api/season/weeks/{monday}", json=body).status_code == 200


def test_weeks_before_a_race(mcp: TestClient) -> None:
    """spec: mcp-server / Read the season / Weeks before a race"""
    event(mcp, "Mazury Cup", "2027-04-03")
    event(mcp, "Later", "2027-04-05")
    week_plan(mcp, MONDAY, focus="Base", target_time_s=7200)
    add(mcp, "2026-12-29", steps=[{"kind": "step", "type": "warmup", "length": LENGTH_1H}])
    _seed(mcp, _payload("n1", "Run", 0, moving_time=1800, icu_training_load=30, **local(MONDAY)))

    season = ok(mcp, "get_season", start=MONDAY, count=14)

    assert len(season["weeks"]) == 14
    assert [e["name"] for e in season["events"]] == ["Mazury Cup"]
    first = season["weeks"][0]
    assert (first["week_start"], first["focus"], first["target_time_s"]) == (MONDAY, "Base", 7200)
    assert first["planned"]["time_s"] == 3600 and first["done"] == {"time_s": 1800, "load": 30}
    assert season["weeks"][-1]["week_start"] == "2027-03-29"


def test_53_weeks(mcp: TestClient) -> None:
    """spec: mcp-server / Read the season (1 to 53 weeks from a Monday)"""
    assert len(ok(mcp, "get_season", start=MONDAY, count=53)["weeks"]) == 53
    assert "count" in error(mcp, "get_season", start=MONDAY, count=54)
    assert "Monday" in error(mcp, "get_season", start="2026-12-29", count=1)


def test_yesterdays_activity_with_feedback(mcp: TestClient, clock: Clock) -> None:
    """spec: mcp-server / Read activities / Yesterday's activity with feedback"""
    run = {"moving_time": 1800, "distance": 5000, "average_heartrate": 150}
    _seed(mcp, _payload("n1", "Run", 0, **run, **local("2026-12-28")))
    _seed(mcp, _payload("r1", "Ride", 0, **local("2026-12-27")))
    body = {"rpe": 8, "feel": 2, "comment": "Heavy legs"}
    assert mcp.put("/api/activities/n1/feedback", json=body).status_code == 200

    (row,) = ok(mcp, "list_activities", start="2026-12-28", end="2026-12-28")

    assert (row["id"], row["rpe"], row["feel"], row["comment"]) == ("n1", 8, 2, "Heavy legs")
    assert (row["time_s"], row["distance_m"], row["avg_hr"]) == (1800, 5000, 150)
    assert row["load"] > 0 and row["start_local"] == "2026-12-28T09:00:00"
    both = ok(mcp, "list_activities", start="2026-12-27", end="2026-12-28")
    assert [a["id"] for a in both] == ["n1", "r1"]
    rides = ok(mcp, "list_activities", start="2026-12-27", end="2026-12-28", sport_key="ride")
    assert [a["id"] for a in rides] == ["r1"]
    args = {"start": "2026-12-27", "end": "2026-12-28", "sport_key": "nope"}
    assert "Unknown sport: nope" in error(mcp, "list_activities", **args)


def test_hidden_activity(mcp: TestClient) -> None:
    """spec: mcp-server / Read activities / Hidden activity"""
    _seed(mcp, _payload("n1", "Run", 0, **local("2026-12-28")))
    assert mcp.put("/api/activities/n1/hidden", json={"hidden": True}).status_code == 200
    assert ok(mcp, "list_activities", start="2026-12-28", end="2026-12-28") == []
    assert "Activity not found" in error(mcp, "get_activity", activity_id="n1")


def test_range_over_366_days_refused(mcp: TestClient) -> None:
    """spec: mcp-server / Read activities (a date range of up to 366 days)"""
    assert ok(mcp, "list_activities", start="2026-01-01", end="2027-01-01") == []
    for end in ("2027-01-02", "2025-12-31"):
        message = error(mcp, "list_activities", start="2026-01-01", end=end)
        assert "Range must be 1 to 366 days" in message


def add_lap(c: TestClient, activity_id: str, seconds: int) -> None:
    with Session(_engine(c)) as s, s.begin():
        s.add(
            ActivitySegment(
                activity_id=activity_id,
                source="device",
                idx=0,
                start_offset_s=0,
                duration_s=seconds,
                distance_m=1000,
                avg_speed=4.0,
                avg_hr=150,
                avg_power=None,
                intensity=0.8,
                type="interval",
            )
        )


def test_compare_with_the_plan(mcp: TestClient) -> None:
    """spec: mcp-server / Read activities / Compare with the plan"""
    store_settings(mcp)
    target = {"kind": "hr", "mode": "zone", "low": 2}
    steps = [{"kind": "step", "type": "warmup", "length": LENGTH_1H, "target": target}]
    add(mcp, "2026-12-28", name="Long run", steps=steps)
    hr = {"icu_hr_zones": [140, 160], "icu_hr_zone_times": [100, 3500], "lthr": 170}
    _seed(mcp, _payload("n1", "Run", 0, moving_time=3600, **hr, **local("2026-12-28")))
    add_lap(mcp, "n1", 3600)

    result = call(mcp, "get_activity", activity_id="n1")

    detail = result["structuredContent"]
    assert detail["name"] and detail["feedback"]["rpe"] is None
    plan = detail["plan"]
    assert (plan["workout_name"], plan["planned_time_s"]) == ("Long run", 3600)
    (step_,) = plan["steps"]
    assert (step_["type"], step_["time_s"], step_["target"]) == ("warmup", 3600, "Z2 HR")
    assert detail["zones"]["hr"][1] == {"zone": 2, "low_bpm": 140, "high_bpm": None, "time_s": 3500}
    assert plan["compared_with"] == "device" and detail["laps"][0]["time_s"] == 3600
    assert step_["score"] is not None and plan["score"] is not None
    for absent in ("profile", "streams", "track"):
        assert absent not in result["content"][0]["text"]


@pytest.mark.parametrize(
    ("type_", "pace"), [("Run", "4:10/km"), ("Swim", "0:25/100m"), ("Ride", None)]
)
def test_activity_laps(mcp: TestClient, type_: str, pace: str | None) -> None:
    """spec: mcp-server / Read activities (one activity in detail with its laps)"""
    _seed(mcp, _payload("n1", type_, 0, **local("2026-12-28")))
    add_lap(mcp, "n1", 300)
    (lap,) = ok(mcp, "get_activity", activity_id="n1")["laps"]
    assert (lap["type"], lap["time_s"], lap["avg_speed_mps"]) == ("interval", 300, 4.0)
    assert lap["avg_pace"] == pace and lap["avg_hr"] == 150


def test_context_for_planning(mcp: TestClient) -> None:
    """spec: mcp-server / Training context / Context for planning"""
    week_plan(mcp, "2027-01-04", focus="Build")
    week_plan(mcp, "2026-12-21", focus="Recovery", target_time_s=3600)
    event(mcp, "Mazury Cup", "2027-03-23")
    event(mcp, "Past", "2026-11-01")
    _seed(mcp, _payload("n1", "Run", 0, icu_training_load=80, **local("2026-12-22")))

    c = ok(mcp, "get_training_context")

    assert (c["today"], c["weekday"]) == ("2026-12-29", "Tuesday")
    assert [w["week_start"] for w in c["weeks"]] == [MONDAY, "2027-01-04"]
    assert c["weeks"][1]["focus"] == "Build" and len(c["weeks"][0]["days"]) == 7
    (race,) = c["events"]
    assert (race["name"], race["start_date"], race["priority"]) == ("Mazury Cup", "2027-03-23", "A")
    past = c["past_weeks"]
    assert len(past) == 6 and past[-1]["week_start"] == "2026-12-21"
    assert past[-1]["focus"] == "Recovery" and past[-1]["done"]["load"] == 80
    assert c["fitness"]["fitness"] > 0 and c["fitness"]["fitness_change_28d"] > 0
    assert {"form", "fatigue", "form_change_28d", "fatigue_change_28d"} <= c["fitness"].keys()
    assert "hrv_7d" in c["recovery"]
    assert {"key": "run", "family": "run"}.items() <= next(
        x for x in c["sports"] if x["key"] == "run"
    ).items()


def test_context_of_an_empty_app(mcp: TestClient) -> None:
    """spec: mcp-server / Training context / Empty app"""
    c = ok(mcp, "get_training_context")
    assert c["events"] == [] and c["sync"]["last_success_at"] is None
    assert c["fitness"]["fitness"] == 0 and c["recovery"]["sleep"] is None
    assert all(not d["workouts"] and not d["unplanned"] for w in c["weeks"] for d in w["days"])


def test_sync_not_configured(mcp: TestClient) -> None:
    """spec: mcp-server / MCP endpoint / Sync not configured"""
    assert ok(mcp, "get_training_context")["sync"]["configured"] is False


@pytest.mark.parametrize(
    ("now", "weekday", "monday", "last_past"),
    [
        (datetime(2026, 12, 29, 0, 30), "Tuesday", MONDAY, "2026-12-21"),
        (datetime(2027, 1, 3, 23, 30), "Sunday", MONDAY, "2026-12-21"),
        (datetime(2027, 1, 4, 0, 30), "Monday", "2027-01-04", MONDAY),
    ],
)
def test_context_shortly_after_midnight(
    mcp: TestClient, clock: Clock, now: datetime, weekday: str, monday: str, last_past: str
) -> None:
    """spec: mcp-server / Today on the server / Shortly after midnight (and week boundaries)"""
    clock.now = now.astimezone()
    c = ok(mcp, "get_training_context")
    assert (c["today"], c["weekday"]) == (str(now.date()), weekday)
    assert (c["weeks"][0]["week_start"], c["past_weeks"][-1]["week_start"]) == (monday, last_past)


def test_sync_configured(settings: Settings, clock: Clock) -> None:
    """spec: mcp-server / Training context (last sync time, no key in the answer)"""
    configured = settings.model_copy(
        update={"intervals_athlete_id": "i1", "intervals_api_key": SecretStr("sekret-key")}
    )
    intervals = IntervalsClient(
        "i1",
        SecretStr("sekret-key"),
        transport=httpx.MockTransport(FakeIntervals()),
        sleep=lambda s: None,
    )
    app = create_app(configured, intervals, clock=clock)
    with TestClient(app, base_url="http://localhost:8420") as c:
        app.state.worker.stop()  # joins the thread, so the state below is not overwritten
        synced_at = datetime(2026, 12, 29, 6, 0, tzinfo=UTC)
        with Session(_engine(c)) as s, s.begin():
            state = s.get(SyncState, 1) or SyncState(
                id=1, history_complete=False, auth_failed=False
            )
            state.last_success_at = synced_at
            s.add(state)

        result = call(c, "get_training_context")

    sync = result["structuredContent"]["sync"]
    assert sync["configured"] is True
    assert datetime.fromisoformat(sync["last_success_at"]) == synced_at
    assert "sekret-key" not in json.dumps(result)


def test_season_agrees_with_the_week_view(mcp: TestClient) -> None:
    """spec: mcp-server / Read the season (planned and done per week, overlapping events)"""
    event(mcp, "Camp", "2026-12-20", type="camp", end_date=MONDAY, priority=None)
    steps = [{"kind": "step", "type": "warmup", "length": LENGTH_1H}]
    add(mcp, "2026-12-28", steps=steps)  # skipped by now
    add(mcp, "2026-12-30", steps=steps)
    add(mcp, "2026-12-31", steps=steps)
    assert mcp.delete("/api/plan/workouts/3", params={"today": "2026-12-01"}).status_code == 204
    _seed(mcp, _payload("n1", "Run", 0, icu_training_load=40, **local("2027-01-03", 23)))
    _seed(mcp, _payload("n2", "Run", 0, **local("2027-01-04", 1)))
    assert mcp.put("/api/activities/n2/hidden", json={"hidden": True}).status_code == 200

    season = ok(mcp, "get_season", start=MONDAY, count=2)
    (week,) = ok(mcp, "get_weeks", start=MONDAY)

    first, second = season["weeks"]
    assert (first["number"], second["number"]) == (53, 1)
    assert first["planned"] == week["planned"] and first["planned"]["time_s"] == 7200
    assert first["done"] == {k: week["done"][k] for k in ("time_s", "load")}
    assert second["done"] == second["planned"] == {"time_s": 0, "load": 0}
    assert [e["name"] for e in season["events"]] == ["Camp"]
    assert [e["name"] for e in ok(mcp, "get_training_context")["events"]] == []
    assert "count" in error(mcp, "get_season", start=MONDAY, count=0)


def test_context_keeps_an_ongoing_event(mcp: TestClient) -> None:
    """spec: mcp-server / Training context (events from today on)"""
    event(mcp, "Zgrupowanie \u0141\u00f3d\u017a", "2026-12-20", end_date="2026-12-29")
    (e,) = ok(mcp, "get_training_context")["events"]
    assert e["name"] == "Zgrupowanie \u0141\u00f3d\u017a"


def test_activities_are_dated_locally(mcp: TestClient) -> None:
    """spec: mcp-server / Read activities (the date range is in local days)"""
    at = {"start_date": "2026-12-27T23:30:00+00:00", "start_date_local": "2026-12-28T00:30:00"}
    _seed(mcp, _payload("n1", "Run", 0) | at)
    (row,) = ok(mcp, "list_activities", start=MONDAY, end=MONDAY)
    assert row["start_local"] == "2026-12-28T00:30:00"
    assert ok(mcp, "list_activities", start="2026-12-27", end="2026-12-27") == []
    assert "Activity not found" in error(mcp, "get_activity", activity_id="nope")


def test_compare_without_laps_or_steps(mcp: TestClient) -> None:
    """spec: mcp-server / Read activities / Compare with the plan (nothing to score, no steps)"""
    lap = {"kind": "step", "type": "interval", "length": {"unit": "lap", "value": 60}}
    add(mcp, "2026-12-28", steps=[{"kind": "repeat", "count": 2, "steps": [lap]}])
    add(mcp, "2026-12-27")
    _seed(mcp, _payload("n1", "Run", 0, **local("2026-12-28")))
    _seed(mcp, _payload("n2", "Run", 0, **local("2026-12-27")))

    detail = ok(mcp, "get_activity", activity_id="n1")  # no recording yet
    assert (detail["laps_source"], detail["laps"]) == ("detected", [])
    plan = detail["plan"]
    assert (plan["workout_name"], plan["score"], plan["compared_with"]) == ("Intervals", None, None)
    assert [(x["press_lap"], x["score"]) for x in plan["steps"]] == [(True, None)] * 2
    add_lap(mcp, "n1", 60)  # one lap for two planned steps
    plan = ok(mcp, "get_activity", activity_id="n1")["plan"]
    first, second = plan["steps"]
    assert (first["press_lap"], second["press_lap"], second["score"]) == (True, True, None)
    assert ok(mcp, "get_activity", activity_id="n2")["plan"] is None


def test_unrecorded_comparison_is_of_the_fulfilled_workout(mcp: TestClient) -> None:
    """spec: mcp-server / Read activities / Compare with the plan (nothing recorded)"""
    pace = {"kind": "pace", "mode": "absolute", "low": 1.0}
    steps = [{"kind": "step", "type": "warmup", "length": LENGTH_1H, "target": pace}]
    add(mcp, "2026-12-28", name="Bike", sport_key="ride", steps=steps)
    add(mcp, "2026-12-28", name="Pool", sport_key="swim", steps=steps)
    add(mcp, "2026-12-27", sport_key="ride", steps=steps)
    _seed(mcp, _payload("s1", "Swim", 0, moving_time=3600, **local("2026-12-28")))
    _seed(mcp, _payload("n1", "Run", 0, **local("2026-12-27")))

    plan = ok(mcp, "get_activity", activity_id="s1")["plan"]

    assert (plan["workout_name"], plan["planned_time_s"]) == ("Pool", 3600)
    assert plan["steps"][0]["target"] == "1:40/100m Pace"
    assert ok(mcp, "get_activity", activity_id="n1")["plan"] is None  # another sport's workout
    assert mcp.get("/api/activities/s1").json()["plan"] is None  # the REST answer is unchanged


def test_context_is_below_40_kb(mcp: TestClient) -> None:
    """spec: mcp-server / Training context (compact answer, design Risks)"""
    store_settings(mcp)
    monday = date.fromisoformat(MONDAY)
    _seed(
        mcp,
        *(
            _payload(f"a{i}", "Run", 0, **local(str(monday - timedelta(days=i))))
            for i in range(-1, 180)
        ),
    )
    hr = {"kind": "hr", "mode": "zone", "low": 2}
    steps = [
        {"kind": "step", "type": "warmup", "length": LENGTH_1H, "target": hr},
        {
            "kind": "repeat",
            "count": 5,
            "steps": [{"kind": "step", "type": "interval", "length": LENGTH_1H, "target": hr}] * 2,
        },
        {"kind": "step", "type": "cooldown", "length": LENGTH_1H, "target": hr},
    ]
    for i in (1, 2, 3, 5, 6, 8, 9, 11, 12, 13):
        add(mcp, str(monday + timedelta(days=i)), note="Keep it relaxed. " * 5, steps=steps)
    for i in range(10):
        event(mcp, f"Race {i}", str(monday + timedelta(weeks=i + 2)), note="Sprint and middle")
    assert mcp.put("/api/athlete-notes", json={"text": "n" * 4000}).status_code == 200
    for i in range(7):
        day = monday - timedelta(days=i)
        assert mcp.put(f"/api/check-in/{day}", json={"note": "n" * 500}).status_code == 200

    result = call(mcp, "get_training_context")

    assert not result.get("isError")
    assert len(result["content"][0]["text"].encode()) < 40_000


def test_ill_athlete(mcp: TestClient) -> None:
    """spec: mcp-server / Daily state in the training context / Ill athlete"""
    with Session(_engine(mcp)) as s, s.begin():
        upsert_wellness(s, {"id": "2026-12-29", "sleepScore": 90, "sleepSecs": 28000}, NOW)
        upsert_wellness(s, {"id": "2026-12-20", "vo2max": 51}, NOW)
    assert mcp.put("/api/check-in/2026-12-29", json={"note": "Fever"}).status_code == 200
    event(mcp, "Flu", "2026-12-29", type="illness", priority=None)
    mcp.put("/api/check-in/2026-12-23", json={"energy": 4})
    mcp.put("/api/check-in/2026-12-22", json={"energy": 1})  # 8 days back

    c = ok(mcp, "get_training_context")

    assert [x["date"] for x in c["check_ins"]] == ["2026-12-23", "2026-12-29"]
    assert c["check_ins"][-1]["note"] == "Fever" and "unwell" not in c["check_ins"][-1]
    assert [(e["type"], e["name"]) for e in c["events"]] == [("illness", "Flu")]
    ready = c["readiness"]
    assert (ready["score"], ready["level"], ready["provisional"]) == (24, "Very low", True)
    assert ready["parts"]["sleep"] == 90
    assert c["vo2max_run"]["value"] == 51 and c["vo2max_ride"] is None


def test_no_check_ins(mcp: TestClient) -> None:
    """spec: mcp-server / Daily state in the training context / No check-ins"""
    c = ok(mcp, "get_training_context")
    assert c["check_ins"] == [] and c["readiness"]["score"] is None


def test_check_in_on_a_day(mcp: TestClient) -> None:
    """spec: mcp-server / Read weeks / Check-in on a day"""
    mcp.put("/api/check-in/2026-12-30", json={"soreness": 4, "note": "Heavy legs"})
    days = ok(mcp, "get_weeks", start=MONDAY)[0]["days"]
    wednesday, thursday = days[2], days[3]
    assert (wednesday["check_in"]["soreness"], wednesday["check_in"]["note"]) == (4, "Heavy legs")
    assert thursday["check_in"] is None


def test_relate_sleep_and_stress(mcp: TestClient) -> None:
    """spec: mcp-server / Read health history / Relate sleep and stress"""
    with Session(_engine(mcp)) as s, s.begin():
        sleep = {"sleepSecs": 28000, "sleepScore": 80, "hrv": 55, "restingHR": 48}
        upsert_wellness(s, {"id": "2026-12-28", **sleep}, NOW)
        upsert_wellness(s, {"id": "2026-12-27", "sleepSecs": 20000}, NOW)
        upsert_wellness(s, {"id": "2026-12-26", "ctl": 40}, NOW)  # nothing the tool reports
    mcp.put("/api/check-in/2026-12-28", json={"stress": 2, "alcohol": 1, "note": "Calm"})

    days = ok(mcp, "get_health_history", start="2026-10-01", end="2026-12-29")

    assert [d["date"] for d in days] == ["2026-12-27", "2026-12-28"]
    assert days[1] == {
        "date": "2026-12-28",
        "hrv": 55,
        "resting_hr": 48,
        "sleep_s": 28000,
        "sleep_score": 80,
        "energy": None,
        "soreness": None,
        "stress": 2,
        "mood": None,
        "alcohol": 1,
        "note": "Calm",
    }
    assert (days[0]["sleep_s"], days[0]["stress"], days[0]["note"]) == (20000, None, None)
    tools = {t["name"]: t for t in rpc(mcp, "tools/list")["tools"]}
    text_ = " ".join(tools["get_health_history"]["description"].split())
    assert "Energy and mood 5 is best" in text_ and "soreness and stress 1 is best" in text_
    assert "0 none, 1 some, 2 a lot" in text_


def test_only_a_check_in(mcp: TestClient) -> None:
    """spec: mcp-server / Read health history / Only a check-in"""
    with Session(_engine(mcp)) as s, s.begin():
        upsert_wellness(s, {"id": "2026-12-28", "ctl": 40}, NOW)  # a row without health values
    mcp.put("/api/check-in/2026-12-28", json={"energy": 4})
    [day] = ok(mcp, "get_health_history", start=MONDAY, end="2026-12-29")
    assert (day["date"], day["energy"]) == ("2026-12-28", 4)
    assert [day[k] for k in ("hrv", "resting_hr", "sleep_s", "sleep_score")] == [None] * 4


def test_health_history_range_too_long(mcp: TestClient) -> None:
    """spec: mcp-server / Read health history / Range too long"""
    assert "366" in error(mcp, "get_health_history", start="2025-11-25", end="2026-12-29")
    assert "366" in error(mcp, "get_health_history", start="2025-12-28", end="2026-12-29")
    assert "366" in error(mcp, "get_health_history", start="2026-12-29", end="2026-12-28")


def test_health_history_at_the_limits(mcp: TestClient) -> None:
    """spec: mcp-server / Read health history / Range too long (the values just inside)"""
    assert ok(mcp, "get_health_history", start="2025-12-29", end="2026-12-29") == []
    mcp.put("/api/check-in/2026-12-29", json={"note": "Zakwasy w łydkach 🤕"})  # no answers
    [day] = ok(mcp, "get_health_history", start="2026-12-29", end="2026-12-29")
    assert (day["note"], day["energy"]) == ("Zakwasy w łydkach 🤕", None)


def test_instructions_delivered(mcp: TestClient) -> None:
    """spec: mcp-server / Working guidance / Instructions delivered"""
    params = {
        "protocolVersion": "2025-06-18",
        "capabilities": {},
        "clientInfo": {"name": "test", "version": "1"},
    }
    text_ = rpc(mcp, "initialize", params)["instructions"]
    assert "get_training_context first" in text_
    assert "Preview workout changes and show the proposal" in text_
    assert "Save only after the user agrees" in text_
    assert "one step with a time and an intensity" in text_
    assert "Push to intervals.icu only when the user asks" in text_
    assert "after saving, say when a week is not pushed" in text_
    assert "Respect an illness event, or a check-in note that reports illness or injury" in text_
    assert "get_health_history" in text_


def test_step_types_explained(mcp: TestClient) -> None:
    """spec: mcp-server / Working guidance / Step types explained"""
    params = {
        "protocolVersion": "2025-06-18",
        "capabilities": {},
        "clientInfo": {"name": "test", "version": "1"},
    }
    text_ = rpc(mcp, "initialize", params)["instructions"]
    assert "an easy continuous session is one warm-up step" in text_
    assert "any other continuous session one interval step" in text_
    assert "steady" not in text_.lower()
    tools = {t["name"]: t for t in rpc(mcp, "tools/list")["tools"]}
    assert "steady" not in tools["change_workouts"]["description"]
    assert "unwell" not in str(tools["get_training_context"])


def test_read_only_marks(mcp: TestClient) -> None:
    """spec: mcp-server / Tool hints / Read-only marks"""
    hints = {t["name"]: t["annotations"] for t in rpc(mcp, "tools/list")["tools"]}
    assert hints.keys() == TOOLS
    assert {n for n, h in hints.items() if h["readOnlyHint"]} == READ_TOOLS
    assert {n for n, h in hints.items() if h["openWorldHint"]} == {"push_week"}
    assert {n for n, h in hints.items() if h["destructiveHint"]} == {
        "change_workouts",
        "save_athlete_notes",
        "push_week",
    }
    assert {n for n, h in hints.items() if not h["idempotentHint"]} == {
        "change_workouts",
        "save_event",
        "save_goal",
    }


def test_step_fields_are_described(mcp: TestClient) -> None:
    """spec: mcp-server / Read weeks (design D3: field descriptions explain steps)"""
    tools = rpc(mcp, "tools/list")["tools"]
    defs = next(t for t in tools if t["name"] == "get_weeks")["outputSchema"]["$defs"]
    assert all(defs["ReadTarget"]["properties"][k]["description"] for k in ("low", "high", "pace"))
    assert "600" in defs["LapLength"]["properties"]["value"]["description"]
    assert defs["TimedLength"]["properties"]["value"]["description"]


def test_activity_detail_fields_are_described(mcp: TestClient) -> None:
    """spec: mcp-server / Read activities / Compare with the plan (null and scales explained)"""
    tools = rpc(mcp, "tools/list")["tools"]
    schema = next(t for t in tools if t["name"] == "get_activity")["outputSchema"]
    defs = schema["$defs"]
    assert "no workout with steps" in schema["properties"]["plan"]["description"]
    assert "nothing to compare" in defs["Comparison"]["properties"]["score"]["description"]
    assert defs["Comparison"]["properties"]["approximate"]["description"]
    assert all(defs["ReadFeedback"]["properties"][k]["description"] for k in ("rpe", "feel"))


EASY = [
    {
        "kind": "step",
        "type": "warmup",
        "length": LENGTH_1H,
        "target": {"kind": "hr", "mode": "zone", "low": 3},
    }
]
NEXT = "2027-01-04"


def new(day: str, **kw: Any) -> dict[str, Any]:
    return {"action": "add", "date": day, "sport_key": "run", "name": "Run", **kw}


def planned_week(c: TestClient, monday: str = NEXT) -> dict[str, Any]:
    (week,) = ok(c, "get_weeks", start=monday)
    return week  # type: ignore[no-any-return]


def names(week: dict[str, Any]) -> list[list[str]]:
    return [[w["name"] for w in d["workouts"]] for d in week["days"]]


def test_plan_a_week(mcp: TestClient) -> None:
    """spec: mcp-server / Change workouts as one batch / Plan a week"""
    changes = [new(f"2027-01-0{d}", name=f"W{d}", steps=EASY) for d in range(4, 9)]
    out = ok(mcp, "change_workouts", changes=changes, save=True)
    assert out["saved"] is True and out["without_load"] == []
    (week,) = out["weeks"]
    assert names(week)[:5] == [["W4"], ["W5"], ["W6"], ["W7"], ["W8"]]
    assert week["planned"]["time_s"] == 5 * 3600 and week["planned"]["load"] > 0
    assert week["days"][4]["fatigue"] > 0 and week["days"][4]["projected"]
    assert all(w["id"] for d in week["days"] for w in d["workouts"])
    r = mcp.get(f"/api/plan/weeks/{NEXT}", params={"today": "2026-12-29"})
    assert [len(d["workouts"]) for d in r.json()["days"]] == [1, 1, 1, 1, 1, 0, 0]


def test_rearrange_a_week(mcp: TestClient) -> None:
    """spec: mcp-server / Change workouts as one batch / Rearrange a week"""
    add(mcp, "2027-01-05", name="Tuesday")
    add(mcp, "2027-01-07", name="Long", note="Easy", steps=EASY)
    disc = new("2027-01-07", sport_key="disc_golf", name="Disc golf", steps=EASY)
    changes = [
        {"action": "delete", "id": 1},
        {"action": "update", "id": 2, "date": "2027-01-06"},
        disc,
    ]
    ok(mcp, "change_workouts", changes=changes, save=True)
    week = planned_week(mcp)
    assert names(week)[1:4] == [[], ["Long"], ["Disc golf"]]
    moved = week["days"][2]["workouts"][0]
    assert (moved["name"], moved["note"], len(moved["steps"])) == ("Long", "Easy", 1)


def test_one_invalid_change(mcp: TestClient) -> None:
    """spec: mcp-server / Change workouts as one batch / One invalid change"""
    changes = [new("2027-01-04"), new("2027-01-05", sport_key="xyz"), new("2027-01-06")]
    message = error(mcp, "change_workouts", changes=changes, save=True)
    assert "Change 2 (add): Unknown sport: xyz" in message
    assert names(planned_week(mcp)) == [[]] * 7


def test_removed_step_type_names_the_allowed_ones(mcp: TestClient) -> None:
    """spec: training-plan / Workout steps / Steady is unknown (through MCP, design D5)"""
    change = new("2027-01-04", steps=[{**EASY[0], "type": "steady"}])
    message = error(mcp, "change_workouts", changes=[change], save=True)
    assert all(t in message for t in ("warmup", "interval", "rest", "cooldown", "other"))
    assert names(planned_week(mcp)) == [[]] * 7


@pytest.mark.parametrize(
    "change",
    [new("2026-12-28"), {"action": "update", "id": 1, "date": "2026-12-28"}],
    ids=["add", "move"],
)
def test_change_in_the_past(mcp: TestClient, change: dict[str, Any]) -> None:
    """spec: mcp-server / Change workouts as one batch / Change in the past"""
    add(mcp, "2027-01-05")
    message = error(mcp, "change_workouts", changes=[new("2027-01-06"), change], save=True)
    assert "Change 2" in message and "Date is in the past" in message
    assert [len(x) for x in names(planned_week(mcp))] == [0, 1, 0, 0, 0, 0, 0]


def test_preview_by_default(mcp: TestClient) -> None:
    """spec: mcp-server / Preview of workout changes / Preview by default"""
    changes = [new("2027-01-04", steps=EASY), new("2027-01-05", steps=EASY)]
    out = ok(mcp, "change_workouts", changes=changes)
    (week,) = out["weeks"]
    assert out["saved"] is False and week["planned"]["load"] > 0
    assert week["days"][1]["fatigue"] > 0
    assert [w["id"] for d in week["days"] for w in d["workouts"]] == [None, None]
    assert names(planned_week(mcp)) == [[]] * 7


def test_preview_then_save(mcp: TestClient) -> None:
    """spec: mcp-server / Preview of workout changes / Preview then save"""
    add(mcp, "2027-01-05", steps=EASY)
    changes = [{"action": "delete", "id": 1}, new("2027-01-06", steps=EASY * 2)]
    preview = ok(mcp, "change_workouts", changes=changes)["weeks"][0]
    assert [len(x) for x in names(planned_week(mcp))] == [0, 1, 0, 0, 0, 0, 0]
    saved = ok(mcp, "change_workouts", changes=changes, save=True)["weeks"][0]
    assert preview["planned"] == saved["planned"]
    for key in ("load", "fitness", "fatigue", "form"):
        assert [d[key] for d in preview["days"]] == [d[key] for d in saved["days"]]


def test_workout_without_load(mcp: TestClient) -> None:
    """spec: mcp-server / Preview of workout changes / Workout without load"""
    changes = [new("2027-01-04", steps=EASY), new("2027-01-05", name="Padel")]
    out = ok(mcp, "change_workouts", changes=changes)
    assert out["without_load"] == [{"id": None, "date": "2027-01-05", "name": "Padel"}]


def test_unknown_workout(mcp: TestClient) -> None:
    """spec: mcp-server / Readable tool errors / Unknown workout"""
    changes = [{"action": "update", "id": 999, "name": "x"}]
    message = error(mcp, "change_workouts", changes=changes)
    assert "Change 1 (update 999): Workout not found" in message


def test_update_keeps_fields_not_given(mcp: TestClient) -> None:
    """spec: mcp-server / Change workouts as one batch (an update changes only given fields)"""
    add(mcp, "2027-01-05", name="Long", note="Easy", steps=EASY)
    change = {"action": "update", "id": 1, "name": "Longer"}
    ok(mcp, "change_workouts", changes=[change], save=True)
    (w,) = planned_week(mcp)["days"][1]["workouts"]
    assert (w["name"], w["note"], w["sport_key"]) == ("Longer", "Easy", "run")
    assert w["time_s"] == 3600
    message = error(mcp, "change_workouts", changes=[{**change, "name": None}])
    assert "Change 1 (update 1): name:" in message


def test_move_between_weeks_returns_both(mcp: TestClient) -> None:
    """spec: mcp-server / Change workouts as one batch (every touched week in the answer)"""
    add(mcp, "2026-12-30")
    change = {"action": "update", "id": 1, "date": "2027-01-06"}
    out = ok(mcp, "change_workouts", changes=[change])
    assert [w["week_start"] for w in out["weeks"]] == [MONDAY, NEXT]
    assert out["weeks"][1]["days"][2]["workouts"][0]["id"] == 1  # an existing one keeps its ID


@pytest.mark.parametrize("size", [0, 51])
def test_batch_size_limits(mcp: TestClient, size: int) -> None:
    """spec: mcp-server / Change workouts as one batch (1 to 50 changes)"""
    assert "changes" in error(mcp, "change_workouts", changes=[new("2027-01-04")] * size)


def focus(c: TestClient, size: int = 12) -> list[tuple[str | None, int | None]]:
    weeks = ok(c, "get_season", start=NEXT, count=size)["weeks"]
    return [(w["focus"], w["target_time_s"]) for w in weeks]


def test_phases_before_a_race(mcp: TestClient) -> None:
    """spec: mcp-server / Plan the season's weeks / Phases before a race"""
    phases = ["Base"] * 4 + ["Build"] * 4 + ["Recovery", "Peak", "Taper", "Race"]
    first = date.fromisoformat(NEXT)
    weeks = [
        {"week_start": str(first + timedelta(weeks=i)), "focus": f} for i, f in enumerate(phases)
    ]
    out = ok(mcp, "set_season_weeks", weeks=weeks)
    assert [w["focus"] for w in out] == phases
    assert [f for f, _ in focus(mcp)] == phases


def test_target_time_kept_and_fields_cleared(mcp: TestClient) -> None:
    """spec: mcp-server / Plan the season's weeks / Target time kept"""
    week_plan(mcp, NEXT, focus="Build", target_time_s=28800)
    ok(mcp, "set_season_weeks", weeks=[{"week_start": NEXT, "focus": "Taper"}])
    assert focus(mcp, 1) == [("Taper", 28800)]
    # an empty field is cleared; clearing both removes the week plan
    ok(mcp, "set_season_weeks", weeks=[{"week_start": NEXT, "target_time_s": None}])
    assert focus(mcp, 1) == [("Taper", None)]
    ok(mcp, "set_season_weeks", weeks=[{"week_start": NEXT, "focus": ""}])
    assert focus(mcp, 1) == [(None, None)]


def test_unknown_focus(mcp: TestClient) -> None:
    """spec: mcp-server / Plan the season's weeks / Unknown focus"""
    weeks = [{"week_start": NEXT, "focus": "Base"}, {"week_start": "2027-01-11", "focus": "Hard"}]
    message = error(mcp, "set_season_weeks", weeks=weeks)
    for allowed in ("Base", "Build", "Peak", "Taper", "Race", "Recovery", "Transition"):
        assert allowed in message
    assert focus(mcp, 2) == [(None, None)] * 2


def test_season_week_not_a_monday_saves_nothing(mcp: TestClient) -> None:
    """spec: mcp-server / Plan the season's weeks (all or none)"""
    weeks = [{"week_start": NEXT, "focus": "Base"}, {"week_start": "2027-01-12", "focus": "Base"}]
    assert "Monday" in error(mcp, "set_season_weeks", weeks=weeks)
    assert focus(mcp, 2) == [(None, None)] * 2


def test_race_mentioned_in_the_chat(mcp: TestClient) -> None:
    """spec: mcp-server / Save an event / Race mentioned in the chat"""
    fields = {"type": "race", "name": "Mazury Cup", "priority": "A"}
    fields |= {"start_date": "2027-06-25", "end_date": "2027-06-27"}
    assert ok(mcp, "save_event", event_id=None, fields=fields)["id"] == 1
    (stored,) = mcp.get("/api/season/events").json()
    assert (stored["name"], stored["end_date"], stored["priority"]) == (
        "Mazury Cup",
        "2027-06-27",
        "A",
    )


def test_partial_event_update(mcp: TestClient) -> None:
    """spec: mcp-server / Save an event (an update changes only the given fields)"""
    event(mcp, "Cup", "2027-03-23", note="Sprint")
    out = ok(mcp, "save_event", event_id=1, fields={"name": "Spring Cup"})
    assert (out["name"], out["start_date"], out["priority"], out["note"]) == (
        "Spring Cup",
        "2027-03-23",
        "A",
        "Sprint",
    )
    assert "Priority" in error(mcp, "save_event", event_id=1, fields={"type": "trip"})
    cleared = {"type": "trip", "priority": None}
    assert ok(mcp, "save_event", event_id=1, fields=cleared)["priority"] is None
    assert "Event not found" in error(mcp, "save_event", event_id=9, fields={"name": "x"})
    assert "start_date" in error(
        mcp, "save_event", event_id=None, fields={"type": "trip", "name": "x"}
    )


def test_comment_added(mcp: TestClient) -> None:
    """spec: mcp-server / Save feedback / Comment added"""
    _seed(mcp, _payload("n1", "Run", 0, **local("2026-12-28")))
    mcp.put("/api/activities/n1/feedback", json={"rpe": 7})
    comment = "Exhausted the day after"
    out = ok(mcp, "save_feedback", activity_id="n1", fields={"comment": comment})
    assert (out["rpe"], out["rpe_origin"], out["comment"]) == (7, "user", comment)
    out = ok(mcp, "save_feedback", activity_id="n1", fields={"comment": None})
    assert (out["rpe"], out["comment"]) == (7, None)
    assert "Activity not found" in error(mcp, "save_feedback", activity_id="x", fields={})


def test_source_rpe_not_stored_as_the_users(mcp: TestClient) -> None:
    """spec: mcp-server / Save feedback (the base is the user's own annotation)"""
    _seed(mcp, _payload("n1", "Run", 0, icu_rpe=4, **local("2026-12-28")))
    out = ok(mcp, "save_feedback", activity_id="n1", fields={"comment": "ok"})
    assert (out["rpe"], out["rpe_origin"]) == (4, "source")


@pytest.fixture
def intervals(mcp: TestClient) -> FakePush:
    fake = FakePush()
    mcp.app.state.settings.env = "prod"  # type: ignore[attr-defined]
    mcp.app.state.intervals = fake  # type: ignore[attr-defined]
    return fake


def test_push_after_saving(mcp: TestClient, intervals: FakePush) -> None:
    """spec: mcp-server / Push on request / Push after saving"""
    changes = [new(f"2027-01-0{d}", steps=EASY) for d in (4, 5, 6)]
    ok(mcp, "change_workouts", changes=changes, save=True)
    out = ok(mcp, "push_week", week_start=NEXT)
    assert (out["push_state"], out["failed"]) == ("pushed", [])
    assert [kind for kind, _ in intervals.calls] == ["create"] * 3
    assert "Monday" in error(mcp, "push_week", week_start="2027-01-05")


def test_saving_does_not_push(mcp: TestClient, intervals: FakePush) -> None:
    """spec: mcp-server / Push on request / Saving does not push"""
    out = ok(mcp, "change_workouts", changes=[new("2027-01-04")], save=True)
    assert intervals.calls == [] and out["weeks"][0]["push_state"] == "not_pushed"


def test_push_from_development(mcp: TestClient, intervals: FakePush) -> None:
    """spec: plan-push / Push only in production / Push from a development instance (MCP)"""
    mcp.app.state.settings.env = "dev"  # type: ignore[attr-defined]
    add(mcp, "2027-01-04")
    assert "Pushing works only in production" in error(mcp, "push_week", week_start=NEXT)
    assert intervals.calls == []
    assert ok(mcp, "get_weeks", start=NEXT)[0]["push_state"] == "not_pushed"


def test_push_without_credentials(mcp: TestClient) -> None:
    """spec: mcp-server / Push on request / Push without credentials"""
    assert "Sync is not configured" in error(mcp, "push_week", week_start=NEXT)


@pytest.mark.parametrize("status", [401, 422, None])
def test_no_key_in_push_errors(mcp: TestClient, status: int | None) -> None:
    """spec: mcp-server / Readable tool errors (never the intervals.icu key)"""

    def handler(request: httpx.Request) -> httpx.Response:
        if status is None:
            raise httpx.ConnectError(f"boom {request.headers['authorization']}", request=request)
        return httpx.Response(status, text=request.headers["authorization"])

    mcp.app.state.settings.env = "prod"  # type: ignore[attr-defined]
    mcp.app.state.intervals = IntervalsClient(  # type: ignore[attr-defined]
        "i1", SecretStr("sekret-key"), httpx.MockTransport(handler), sleep=lambda _: None
    )
    add(mcp, "2027-01-04")
    dumped = json.dumps(call(mcp, "push_week", week_start=NEXT))
    assert "sekret" not in dumped and "Basic" not in dumped
    assert ("credentials" if status == 401 else "failed") in dumped


def dump(c: TestClient) -> dict[str, list[Any]]:
    """Every row of every table."""
    with _engine(c).connect() as db:
        tables = db.execute(text("SELECT name FROM sqlite_master WHERE type = 'table'")).scalars()
        return {t: sorted(map(repr, db.execute(text(f'SELECT * FROM "{t}"')))) for t in tables}


BATCH = [
    new("2027-01-05", steps=EASY),
    {"action": "update", "id": 1, "date": "2027-01-12", "name": "Moved"},
    {"action": "delete", "id": 2},  # sent to intervals.icu: would become a tombstone
    {"action": "delete", "id": 3},
]


@pytest.mark.parametrize(
    "last",
    [
        pytest.param(None, id="preview"),
        pytest.param({"action": "delete", "id": 999}, id="unknown workout"),
        pytest.param({"action": "update", "id": 3, "name": "x"}, id="deleted earlier"),
        pytest.param({"action": "update", "id": 1, "name": ""}, id="invalid value"),
        pytest.param(new("2027-01-06", name="boom"), id="database failure"),
    ],
)
def test_nothing_is_left_behind(mcp: TestClient, last: dict[str, Any] | None) -> None:
    """spec: mcp-server / Preview of workout changes, Change workouts as one batch (all or none)"""
    for day in ("2027-01-04", "2027-01-04", "2027-01-04", "2027-01-04"):
        add(mcp, day, steps=EASY)
    with _engine(mcp).begin() as db:
        db.execute(text("UPDATE planned_workout SET event_id = 'ev1' WHERE id = 2"))
        db.execute(
            text(
                "CREATE TRIGGER boom BEFORE INSERT ON planned_workout WHEN NEW.name = 'boom' "
                "BEGIN SELECT RAISE(ABORT, 'boom'); END"
            )
        )
    before = dump(mcp)

    if last is None:
        assert ok(mcp, "change_workouts", changes=BATCH)["saved"] is False
    else:
        error(mcp, "change_workouts", changes=[*BATCH, last], save=True)

    assert dump(mcp) == before


@pytest.mark.parametrize(
    "fields",
    [
        {"name": None},
        {"note": None},
        {"end_date": None},
        {"end_date": "2027-03-22"},
        {"priority": None},
    ],
)
def test_refused_event_update_changes_nothing(mcp: TestClient, fields: dict[str, Any]) -> None:
    """spec: mcp-server / Save an event (null is not "not given"; the season rules apply)"""
    event(mcp, "Cup", "2027-03-23", note="Sprint")
    before = dump(mcp)
    error(mcp, "save_event", event_id=1, fields=fields)
    assert dump(mcp) == before


def test_feedback_null_clears_only_that_field(mcp: TestClient) -> None:
    """spec: mcp-server / Save feedback (changing only the given fields)"""
    _seed(mcp, _payload("n1", "Run", 0, icu_rpe=4, **local("2026-12-28")))
    ok(mcp, "save_feedback", activity_id="n1", fields={"rpe": 9, "feel": 2, "comment": "\u017ale"})
    out = ok(mcp, "save_feedback", activity_id="n1", fields={"rpe": None})
    assert (out["rpe"], out["rpe_origin"]) == (4, "source")
    assert (out["feel"], out["comment"]) == (2, "\u017ale")
    before = dump(mcp)
    for bad in ({"rpe": 11}, {"feel": 0}, {"comment": "x" * 2001}):
        error(mcp, "save_feedback", activity_id="n1", fields=bad)
    assert dump(mcp) == before


def test_push_reports_failed_workouts(mcp: TestClient, intervals: FakePush) -> None:
    """spec: mcp-server / Push on request (the push state and any failed workouts)"""
    add(mcp, "2027-01-04", name="Good")
    add(mcp, "2027-01-05", name="Bad")
    intervals.fail_create_on = {"Bad"}
    out = ok(mcp, "push_week", week_start=NEXT)
    assert out["push_state"] == "not_pushed"
    assert [(f["workout_id"], f["name"]) for f in out["failed"]] == [(2, "Bad")]


def test_unexpected_push_failure_has_no_key(mcp: TestClient) -> None:
    """spec: mcp-server / Readable tool errors (unexpected failure, never the key)"""

    class Broken(FakePush):
        def create_event(self, body: dict[str, Any]) -> str:
            raise RuntimeError("Authorization: sekret-key")

    mcp.app.state.settings.env = "prod"  # type: ignore[attr-defined]
    mcp.app.state.intervals = Broken()  # type: ignore[attr-defined]
    add(mcp, "2027-01-04")
    assert error(mcp, "push_week", week_start=NEXT) == "Error executing tool push_week"


@pytest.mark.parametrize(
    ("tool", "args"),
    [
        ("change_workouts", {"changes": [new("2027-01-04") | {"notes": "x"}]}),
        ("change_workouts", {"changes": [{"action": "update", "id": 1, "notes": "x"}]}),
        ("change_workouts", {"changes": [{"action": "delete", "id": 1, "notes": "x"}]}),
        ("set_season_weeks", {"weeks": [{"week_start": NEXT, "focsu": "Base"}]}),
        ("save_event", {"event_id": 1, "fields": {"notes": "x"}}),
        ("save_feedback", {"activity_id": "n1", "fields": {"notes": "x"}}),
    ],
    ids=["add", "update", "delete", "season week", "event", "feedback"],
)
def test_unknown_field_refused(mcp: TestClient, tool: str, args: dict[str, Any]) -> None:
    """spec: mcp-server / Readable tool errors (an unknown field is not silently dropped)"""
    add(mcp, "2027-01-05")
    event(mcp, "Cup", "2027-03-23")
    _seed(mcp, _payload("n1", "Run", 0, **local("2026-12-28")))
    before = dump(mcp)
    save = {"save": True} if tool == "change_workouts" else {}
    message = error(mcp, tool, **args, **save)
    assert ("focsu" if tool == "set_season_weeks" else "notes") in message
    assert dump(mcp) == before


def test_step_without_a_target_is_without_load(mcp: TestClient) -> None:
    """spec: mcp-server / Preview of workout changes / Workout without load"""
    steps = [{"kind": "step", "type": "warmup", "length": LENGTH_1H}]
    out = ok(mcp, "change_workouts", changes=[new("2027-01-05", name="Padel", steps=steps)])
    assert out["without_load"] == [{"id": None, "date": "2027-01-05", "name": "Padel"}]


def test_misnamed_event_id_creates_no_duplicate(mcp: TestClient) -> None:
    """spec: mcp-server / Save an event (update one by ID)"""
    event(mcp, "Cup", "2027-03-23")
    fields = {"type": "race", "name": "Cup", "priority": "A"}
    fields |= {"start_date": "2027-03-23", "end_date": "2027-03-23"}
    before = dump(mcp)
    assert "event_id" in error(mcp, "save_event", id=1, fields=fields)
    assert dump(mcp) == before


def test_note_from_the_chat(mcp: TestClient) -> None:
    """spec: mcp-server / Save goals and notes / Note from the chat"""
    assert ok(mcp, "get_training_context")["athlete_notes"] == ""
    out = ok(mcp, "save_athlete_notes", text="No training on Fridays")
    assert out["text"] == "No training on Fridays" and out["updated_at"]
    assert mcp.get("/api/athlete-notes").json()["text"] == "No training on Fridays"
    assert ok(mcp, "get_training_context")["athlete_notes"] == "No training on Fridays"


@pytest.mark.parametrize(
    ("args", "named"),
    [({}, "text"), ({"notes": "x"}, "text"), ({"text": "x" * 4001}, "4000")],
    ids=["missing", "misnamed", "too long"],
)
def test_refused_notes_keep_the_former_text(
    mcp: TestClient, args: dict[str, str], named: str
) -> None:
    """spec: athlete-notes / Notes text / Too long"""
    ok(mcp, "save_athlete_notes", text="keep")
    assert named in error(mcp, "save_athlete_notes", **args)
    assert mcp.get("/api/athlete-notes").json()["text"] == "keep"


FTP_GOAL = {"type": "ftp", "name": "FTP 280", "target_value": 280, "deadline": "2027-06-01"}


def goals(c: TestClient) -> list[dict[str, Any]]:
    r = c.get("/api/goals", params={"today": "2026-12-29"})
    return r.json()["goals"]  # type: ignore[no-any-return]


def test_goal_from_the_chat(mcp: TestClient) -> None:
    """spec: mcp-server / Save goals and notes / Goal from the chat"""
    store_settings(mcp)
    out = ok(mcp, "save_goal", goal_id=None, fields=FTP_GOAL)
    assert (out["id"], out["start_value"], out["current"], out["progress"]) == (1, 200, 200, 0)
    (g,) = goals(mcp)
    assert (g["name"], g["target_value"], g["deadline"]) == ("FTP 280", 280, "2027-06-01")


def test_partial_goal_update(mcp: TestClient) -> None:
    """spec: mcp-server / Save goals and notes (only the given fields change, status included)"""
    ok(mcp, "save_goal", goal_id=None, fields=FTP_GOAL)
    out = ok(mcp, "save_goal", goal_id=1, fields={"status": "achieved"})
    assert (out["status"], out["name"], out["deadline"]) == ("achieved", "FTP 280", "2027-06-01")
    assert ok(mcp, "save_goal", goal_id=1, fields={"deadline": None})["deadline"] is None
    before = dump(mcp)
    assert "Goal not found" in error(mcp, "save_goal", goal_id=9, fields={"name": "x"})
    assert "type" in error(mcp, "save_goal", goal_id=1, fields={"type": "fitness"})
    assert "target" in error(mcp, "save_goal", goal_id=1, fields={"target_value": None})
    assert dump(mcp) == before


@pytest.mark.parametrize(
    ("args", "named"),
    [
        ({"id": 1, "fields": FTP_GOAL}, "goal_id"),
        ({"goal_id": 1, "fields": {"target": 290}}, "target"),
    ],
    ids=["misnamed id", "misnamed field"],
)
def test_refused_goal_saves_nothing(mcp: TestClient, args: dict[str, Any], named: str) -> None:
    """spec: mcp-server / Readable tool errors (an unknown field is not silently dropped)"""
    ok(mcp, "save_goal", goal_id=None, fields=FTP_GOAL)
    before = dump(mcp)
    assert named in error(mcp, "save_goal", **args)
    assert dump(mcp) == before


def test_context_holds_the_active_goals(mcp: TestClient) -> None:
    """spec: mcp-server / Training context / Context for planning"""
    store_settings(mcp)
    pace = {"type": "threshold_pace", "family": "run", "name": "Sub 20", "target_value": 4.0}
    ok(mcp, "save_goal", goal_id=None, fields=pace)
    ok(mcp, "save_goal", goal_id=None, fields=FTP_GOAL | {"status": "dropped"})
    (g,) = ok(mcp, "get_training_context")["goals"]
    assert (g["name"], g["progress"]) == ("Sub 20", 0)
    assert (g["target_pace"], g["current_pace"]) == ("4:10/km", "4:19/km")


@pytest.mark.parametrize(
    "fields",
    [
        {"name": None},
        {"name": "x" * 121},
        {"status": None},
        {"type": None},
        {"target_value": 0},
        {"target_value": "Infinity"},
        {"family": "run"},
        {"event_id": 7},
    ],
)
def test_refused_goal_update_changes_nothing(mcp: TestClient, fields: dict[str, Any]) -> None:
    """spec: mcp-server / Save goals and notes (null is not "not given"; the goal rules apply)"""
    ok(mcp, "save_goal", goal_id=None, fields=FTP_GOAL)
    before = dump(mcp)
    error(mcp, "save_goal", goal_id=1, fields=fields)
    assert dump(mcp) == before


def test_goal_event_link_kept_until_cleared(mcp: TestClient) -> None:
    """spec: mcp-server / Save goals and notes (only the given fields change)"""
    event(mcp, "Cup", "2027-05-01")
    now = datetime.now(UTC)
    with Session(_engine(mcp)) as s, s.begin():  # a swim goal can no longer be created
        s.add(
            Goal(
                type="threshold_pace",
                name="Swim",
                family="swim",
                target_value=1.0,
                status="active",
                created_at=now,
                updated_at=now,
            )
        )
    out = ok(mcp, "save_goal", goal_id=1, fields={"event_id": 1})
    assert (out["target_pace"], out["current_pace"]) == ("1:40/100m", None)
    out = ok(mcp, "save_goal", goal_id=1, fields={"name": "Faster"})
    assert (out["event_id"], out["family"], out["target_value"]) == (1, "swim", 1.0)
    assert ok(mcp, "save_goal", goal_id=1, fields={"event_id": None})["event_id"] is None


def rfc3339(value: object) -> bool:
    """Our own date-time check: jsonschema skips the format without rfc3339-validator."""
    pattern = r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)"
    return not isinstance(value, str) or re.fullmatch(pattern, value) is not None


def test_answers_match_their_output_schemas(mcp: TestClient, intervals: FakePush) -> None:
    """spec: mcp-server / MCP endpoint (a client that checks output schemas accepts every answer)"""
    checker = FormatChecker(formats=["date"])
    checker.checks("date-time")(rfc3339)
    store_settings(mcp)
    with Session(_engine(mcp)) as s, s.begin():
        state = s.get(SyncState, 1) or SyncState(id=1, history_complete=False, auth_failed=False)
        state.last_success_at = datetime.now(UTC)
        s.add(state)
    add(mcp, "2026-12-28", name="Long run", steps=EASY)  # fulfilled by the first activity
    _seed(mcp, _payload("n1", "Run", 0, moving_time=3600, **local("2026-12-28")))
    _seed(mcp, _payload("r1", "Ride", 0, **local("2026-12-28", 18)))  # unplanned
    add_lap(mcp, "n1", 3600)
    goal_fields = {"type": "ftp", "name": "FTP 280", "target_value": 280}
    race = {"type": "race", "name": "Mazury Cup", "priority": "A"}
    race |= {"start_date": "2027-03-23", "end_date": "2027-03-23"}
    calls: list[tuple[str, dict[str, Any]]] = [
        ("save_event", {"event_id": None, "fields": race}),
        ("save_goal", {"goal_id": None, "fields": goal_fields}),
        ("save_athlete_notes", {"text": "No running on Fridays"}),
        ("save_feedback", {"activity_id": "n1", "fields": {"rpe": 7}}),
        ("set_season_weeks", {"weeks": [{"week_start": NEXT, "focus": "Build"}]}),
        (
            "change_workouts",  # the second change brings this week, with its activities, along
            {"changes": [new("2027-01-05", steps=EASY), new("2026-12-29")], "save": True},
        ),
        ("push_week", {"week_start": NEXT}),
        ("get_training_context", {}),
        ("get_weeks", {"start": MONDAY, "count": 2}),
        ("get_season", {"start": MONDAY, "count": 2}),
        ("list_activities", {"start": MONDAY, "end": "2026-12-29"}),
        ("get_activity", {"activity_id": "n1"}),
        ("get_zones", {"sport_key": "run"}),
        ("get_health_history", {"start": MONDAY, "end": "2026-12-29"}),
    ]
    assert {name for name, _ in calls} == TOOLS
    schemas = {t["name"]: t["outputSchema"] for t in rpc(mcp, "tools/list")["tools"]}
    for name, args in calls:
        result = call(mcp, name, **args)
        assert not result.get("isError"), (name, result)
        validator = Draft202012Validator(schemas[name], format_checker=checker)
        problems = [
            f"{e.json_path}: {e.message}"
            for e in validator.iter_errors(result["structuredContent"])
        ]
        assert not problems, (name, problems[:3])


@pytest.mark.parametrize("target", [{"target_value": 6300}, {}], ids=["with time", "without"])
def test_race_goal_from_the_chat(mcp: TestClient, target: dict[str, Any]) -> None:
    """spec: mcp-server / Save goals and notes / Race goal from the chat"""
    race = {"type": "race", "name": "City Half", "priority": "A"}
    race |= {"start_date": "2027-05-16", "end_date": "2027-05-16"}
    event_id = mcp.post("/api/season/events", json=race).json()["id"]
    fields = {"type": "race", "name": "City Half", "event_id": event_id} | target
    out = ok(mcp, "save_goal", goal_id=None, fields=fields)
    assert (out["target_value"], out["progress"]) == (target.get("target_value"), None)
    (g,) = ok(mcp, "get_training_context")["goals"]
    assert (g["type"], g["event_id"], g["status"]) == ("race", event_id, "active")


def test_pace_goals_from_the_chat(mcp: TestClient) -> None:
    """spec: goals / Pace goals are for running / Pace goal without a family"""
    pace = {"type": "threshold_pace", "name": "Sub 20", "target_value": 4.0}
    assert "run" in error(mcp, "save_goal", goal_id=None, fields=pace | {"family": "swim"})
    assert goals(mcp) == []
    assert ok(mcp, "save_goal", goal_id=None, fields=pace)["family"] == "run"


def test_context_holds_no_athlete_profile(mcp: TestClient) -> None:
    """spec: settings / Athlete profile (neither value is given to Claude)"""
    profile = {"birth_date": "1992-05-10", "sex": "male"}
    assert mcp.put("/api/athlete-profile", json=profile).status_code == 200
    with Session(_engine(mcp)) as s, s.begin():
        s.add(
            GarminDay(
                date=date(2026, 12, 29),
                vo2max_run=52,
                vo2max_ride=39,
                raw_json="{}",
                fetched_at=datetime.now(UTC),
            )
        )
    c = ok(mcp, "get_training_context")
    # the rating and its limits would give the sex and the age decade away
    for key in ("vo2max_run", "vo2max_ride"):
        assert set(c[key]) == {"value", "date", "source"}
    text = json.dumps(c)
    assert not any(w in text for w in ("1992", "male", "birth", "Excellent", "Superior"))
