import re
from collections.abc import Iterator
from datetime import datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.domain.plan import PlannedWorkout
from app.main import create_app
from tests.api.test_activities import _engine, _payload, _seed

TODAY = "2027-01-03"


@pytest.fixture
def feed(settings: Settings) -> Iterator[TestClient]:
    clock = lambda: datetime.fromisoformat(f"{TODAY}T12:00:00+01:00")  # noqa: E731
    with TestClient(create_app(settings, clock=clock)) as c:
        yield c


def step(seconds: int) -> dict[str, Any]:
    return {"kind": "step", "type": "warmup", "length": {"unit": "s", "value": seconds}}


def add(c: TestClient, day: str, today: str = TODAY, **kw: Any) -> int:
    body = {"date": day, "sport_key": "run", "name": "Tempo", "steps": [step(3600)], **kw}
    r = c.post("/api/plan/workouts", params={"today": today}, json=body)
    assert r.status_code == 201, r.text
    return int(r.json()["id"])


def address(c: TestClient) -> str:
    return str(c.get("/api/calendar-address").json()["path"])


def events(c: TestClient) -> list[dict[str, str]]:
    """A minimal RFC 5545 reader: unfold, split into events, unescape text."""
    r = c.get(address(c))
    assert r.status_code == 200
    assert r.headers["content-type"] == "text/calendar; charset=utf-8"
    lines = r.content.decode().replace("\r\n ", "").split("\r\n")
    assert lines[0] == "BEGIN:VCALENDAR" and lines[-2:] == ["END:VCALENDAR", ""]
    assert "VERSION:2.0" in lines and "REFRESH-INTERVAL;VALUE=DURATION:PT1H" in lines
    out: list[dict[str, str]] = []
    for line in lines:
        if line == "BEGIN:VEVENT":
            out.append({})
        elif out and line not in ("END:VEVENT", "END:VCALENDAR", ""):
            key, value = line.split(":", 1)
            out[-1][key] = re.sub(r"\\(.)", lambda m: "\n" if m[1] in "nN" else m[1], value)
    return out


def test_planned_run(feed: TestClient) -> None:
    """spec: calendar-feed / Calendar feed / Planned run"""
    add(feed, "2027-01-04")
    (e,) = events(feed)
    assert e["DTSTART;VALUE=DATE"] == "20270104"
    assert e["DTEND;VALUE=DATE"] == "20270105"
    assert e["SUMMARY"] == "Run: Tempo (60 min)"
    assert e["DESCRIPTION"].startswith("60 min, load ")
    assert e["DESCRIPTION"].endswith("\nWarm up 1 h")
    assert re.fullmatch(r"\d{8}T\d{6}Z", e["DTSTAMP"])
    assert e["LAST-MODIFIED"] == e["DTSTAMP"]


def test_special_characters(feed: TestClient) -> None:
    """spec: calendar-feed / Calendar feed / Special characters"""
    note = "Łąka, żółć; 50\\50\nsecond line\r\n\\n is not a break"
    add(feed, "2027-01-04", note=note, steps=[])
    (e,) = events(feed)
    assert e["DESCRIPTION"] == note.replace("\r\n", "\n")


def test_skipped_workout(feed: TestClient) -> None:
    """spec: calendar-feed / Calendar feed / Skipped workout"""
    add(feed, "2027-01-02", today="2027-01-01", name="Yesterday")
    add(feed, "2027-01-03", name="Today")
    add(feed, "2027-03-01", name="Far ahead")
    assert [e["SUMMARY"].split(" (")[0] for e in events(feed)] == ["Run: Today", "Run: Far ahead"]


def test_past_days_reach_28_days_back(feed: TestClient) -> None:
    """spec: calendar-feed / Calendar feed / Skipped workout (done ones stay, 28 days back)"""
    for day, name in (("2026-12-05", "Too old"), ("2026-12-06", "Oldest")):
        add(feed, day, today="2026-12-01", name=name)
        _seed(feed, _payload(name, "Run", 0, start_date_local=f"{day}T10:00:00"))
    assert [e["SUMMARY"].split(" (")[0] for e in events(feed)] == ["Run: Oldest"]


def test_empty_plan(feed: TestClient) -> None:
    """spec: calendar-feed / Calendar feed / Empty plan"""
    assert events(feed) == []


def test_moved_workout(feed: TestClient) -> None:
    """spec: calendar-feed / Stable calendar events / Moved workout"""
    wid = add(feed, "2027-01-05")
    (before,) = events(feed)
    body = {"date": "2027-01-07", "sport_key": "run", "name": "Tempo", "steps": [step(3600)]}
    r = feed.put(f"/api/plan/workouts/{wid}", params={"today": TODAY}, json=body)
    assert r.status_code == 200, r.text
    (after,) = events(feed)
    assert after["DTSTART;VALUE=DATE"] == "20270107"
    assert before["UID"] == after["UID"] == f"workout-{wid}@train-buddy"


def test_calendar_name(feed: TestClient) -> None:
    """spec: calendar-feed / Calendar name / Subscribed calendar; Subscribed before the rename"""
    wid = add(feed, "2027-01-05")
    lines = feed.get(address(feed)).text.split("\r\n")
    assert "X-WR-CALNAME:runtime" in lines
    assert f"UID:workout-{wid}@train-buddy" in lines  # the old name: a new UID would duplicate


def test_deleted_workout(feed: TestClient) -> None:
    """spec: calendar-feed / Stable calendar events / Deleted workout"""
    wid = add(feed, "2027-01-05")
    add(feed, "2027-01-06", name="Stays")
    assert feed.delete(f"/api/plan/workouts/{wid}").status_code == 204
    (e,) = events(feed)
    assert e["SUMMARY"].startswith("Run: Stays")


def test_deleted_pushed_workout(feed: TestClient) -> None:
    """spec: calendar-feed / Stable calendar events / Deleted workout (tombstone until push)"""
    wid = add(feed, "2027-01-05")
    with Session(_engine(feed)) as s, s.begin():
        s.get_one(PlannedWorkout, wid).event_id = "7"
    assert feed.delete(f"/api/plan/workouts/{wid}").status_code == 204
    assert events(feed) == []


def test_skipped_starts_at_local_midnight(settings: Settings) -> None:
    """spec: calendar-feed / Calendar feed / Skipped workout (local date, not the UTC one)"""
    clock = lambda: datetime.fromisoformat(f"{TODAY}T00:30:00+01:00")  # noqa: E731
    with TestClient(create_app(settings, clock=clock)) as c:
        add(c, "2027-01-02", today="2027-01-01")
        assert events(c) == []


def test_planned_run_with_unknown_distance_time(feed: TestClient) -> None:
    """spec: calendar-feed / Calendar feed / Planned run (no known speed: no partial minutes)"""
    far = {"kind": "step", "type": "warmup", "length": {"unit": "m", "value": 5000}}
    add(feed, "2027-01-04", steps=[step(600), far])
    (e,) = events(feed)
    assert e["SUMMARY"] == "Run: Tempo"


@pytest.mark.parametrize("path", ["/api/calendar.ics", "/api/calendar/ż.ics", "/api/calendar/.ics"])
def test_wrong_address(feed: TestClient, path: str) -> None:
    """spec: calendar-feed / Secret feed address / Wrong address"""
    add(feed, "2027-01-04")
    assert feed.get(path).status_code == 404  # no address exists yet
    secret = address(feed).removeprefix("/api/calendar/").removesuffix(".ics")
    assert len(secret) >= 22  # 128 bits in base64
    for p in (path, f"/api/calendar/{secret[:-1]}.ics", f"/api/calendar/{secret}"):
        r = feed.get(p)
        assert r.status_code == 404 and "Tempo" not in r.text


def test_address_survives_a_restart(settings: Settings) -> None:
    """spec: calendar-feed / Secret feed address / Restart"""
    seen = set()
    for _ in range(2):
        with TestClient(create_app(settings)) as c:
            seen |= {address(c), address(c)}
    assert len(seen) == 1


def test_replaced_address(feed: TestClient) -> None:
    """spec: calendar-feed / Replace the feed address / Address leaked"""
    old = address(feed)
    assert feed.get(old).headers["cache-control"] == "no-store"
    new = feed.post("/api/calendar-address").json()["path"]
    assert new == address(feed) != old
    assert (feed.get(new).status_code, feed.get(old).status_code) == (200, 404)
