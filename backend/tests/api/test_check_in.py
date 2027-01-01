from datetime import date
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event

from app.core.config import Settings
from app.main import create_app
from tests.api.test_activities import NOW

TODAY = date(2026, 12, 27)
URL = f"/api/check-in/{TODAY}"
EMPTY = {"energy": None, "soreness": None, "stress": None, "mood": None, "alcohol": None}


@pytest.fixture
def c(settings: Settings) -> Any:
    clock = lambda: NOW.replace(year=2026, month=12, day=27)  # noqa: E731
    with TestClient(create_app(settings, clock=clock)) as client:
        yield client


def test_save_and_read(c: TestClient) -> None:
    """spec: check-in / Daily check-in record / Save and read"""
    r = c.put(URL, json={"energy": 4, "soreness": 2, "note": "Slept badly"})
    assert r.status_code == 200, r.text
    b = c.get(URL).json()
    assert (b["energy"], b["soreness"], b["note"]) == (4, 2, "Slept badly")
    assert b["stress"] is None and b["mood"] is None


def test_saving_replaces_the_day(c: TestClient) -> None:
    """spec: check-in / Daily check-in record / Save and read (PUT replaces the day)"""
    c.put(URL, json={"energy": 4, "note": "a"})
    c.put(URL, json={"mood": 3})
    b = c.get(URL).json()
    assert (b["energy"], b["mood"], b["note"]) == (None, 3, "")


def test_alcohol_of_the_day_before(c: TestClient) -> None:
    """spec: check-in / Daily check-in record / Alcohol of the day before"""
    for answer in (0, 1, 2, None):
        assert c.put(URL, json={"alcohol": answer}).json()["alcohol"] == answer
        rows = c.get("/api/check-ins", params={"from": str(TODAY), "to": str(TODAY)}).json()
        assert [r["alcohol"] for r in rows] == ([] if answer is None else [answer])


def test_nothing_saved(c: TestClient) -> None:
    """spec: check-in / Daily check-in record / Nothing saved"""
    r = c.get(URL)
    assert r.status_code == 200
    assert r.json() == {
        "date": str(TODAY),
        **EMPTY,
        "note": "",
        "updated_at": None,
    }


@pytest.mark.parametrize(
    "body", [{"energy": 6}, {"mood": 0}, {"stress": 2.5}, {"alcohol": 3}, {"note": "x" * 501}]
)
def test_invalid_answer(c: TestClient, body: dict[str, Any]) -> None:
    """spec: check-in / Daily check-in record / Invalid answer"""
    c.put(URL, json={"energy": 3})
    assert c.put(URL, json=body).status_code == 422
    b = c.get(URL).json()
    assert (b["energy"], b["mood"], b["note"]) == (3, None, "")


def test_future_date(c: TestClient) -> None:
    """spec: check-in / Daily check-in record / Future date"""
    r = c.put("/api/check-in/2027-01-03", json={"energy": 3})
    assert r.status_code == 422 and r.json()["detail"]
    assert c.get("/api/check-in/2027-01-03").json()["updated_at"] is None
    # tomorrow is allowed: the phone may be a time zone ahead of the server
    assert c.put("/api/check-in/2026-12-28", json={"energy": 3}).status_code == 200
    assert c.put("/api/check-in/2026-12-29", json={"energy": 3}).status_code == 422


def test_limits_are_accepted(c: TestClient) -> None:
    """spec: check-in / Daily check-in record / Invalid answer (the values just inside)"""
    note = "ż🤒" * 250  # 500 characters, more bytes
    body = {"energy": 1, "soreness": 5, "stress": None, "note": note}
    assert c.put(URL, json=body).status_code == 200
    b = c.get(URL).json()
    assert (b["energy"], b["soreness"], b["stress"], b["note"]) == (1, 5, None, note)


def test_read_a_range(c: TestClient) -> None:
    """spec: check-in / Check-in history / Read a range"""
    c.put("/api/check-in/2026-12-22", json={"mood": 2})
    c.put("/api/check-in/2026-12-20", json={"energy": 4, "note": "Heavy legs"})
    c.put("/api/check-in/2026-12-18", json={"energy": 1})  # before the range
    c.put("/api/check-in/2026-12-24", json={"energy": 1})  # after it
    r = c.get("/api/check-ins", params={"from": "2026-12-19", "to": "2026-12-23"})
    assert r.status_code == 200, r.text
    assert [(x["date"], x["energy"], x["mood"], x["note"]) for x in r.json()] == [
        ("2026-12-20", 4, None, "Heavy legs"),
        ("2026-12-22", None, 2, ""),
    ]
    # both ends belong to the range, and days without a check-in have no entry
    for start, end, days in [("20", "22", ["20", "22"]), ("22", "22", ["22"]), ("21", "21", [])]:
        r = c.get("/api/check-ins", params={"from": f"2026-12-{start}", "to": f"2026-12-{end}"})
        assert [x["date"][-2:] for x in r.json()] == days


@pytest.mark.parametrize(
    ("start", "end", "status"),
    [
        ("2026-01-01", "2027-01-01", 200),  # 366 days
        ("2026-01-01", "2027-01-02", 422),
        ("2026-12-20", "2026-12-19", 422),
    ],
)
def test_range_too_long(c: TestClient, start: str, end: str, status: int) -> None:
    """spec: check-in / Check-in history / Range too long"""
    r = c.get("/api/check-ins", params={"from": start, "to": end})
    assert r.status_code == status


def test_week_days_carry_the_check_in(c: TestClient) -> None:
    """spec: check-in / Check-in history (the Planner's weeks carry each day's check-in)"""
    c.put(URL, json={"soreness": 4})
    r = c.get("/api/plan/weeks", params={"from": "2026-12-21", "today": str(TODAY)})
    assert r.status_code == 200, r.text
    days = [d for w in r.json() for d in w["days"]]
    assert [d["check_in"] and d["check_in"]["soreness"] for d in days] == [None] * 6 + [4]


@pytest.mark.parametrize(
    ("path", "params"),
    [
        ("/api/check-ins", {"from": "2026-01-01", "to": "2026-12-27"}),
        ("/api/plan/weeks", {"from": "2026-10-05", "count": 12, "today": str(TODAY)}),
    ],
)
def test_one_query_per_range(c: TestClient, path: str, params: dict[str, Any]) -> None:
    """spec: check-in / Check-in history (task 2.1: one query, however many days or weeks)"""
    for day in ("2026-12-14", "2026-12-21", str(TODAY)):
        c.put(f"/api/check-in/{day}", json={"mood": 3})
    queries: list[str] = []

    def record(conn: Any, cursor: Any, statement: str, *args: Any) -> None:
        if "FROM check_in" in statement:
            queries.append(statement)

    event.listen(c.app.state.engine, "before_cursor_execute", record)  # type: ignore[attr-defined]
    assert c.get(path, params=params).status_code == 200
    assert len(queries) == 1, queries


def test_cleared_check_in(c: TestClient) -> None:
    """spec: check-in / Check-in history / Cleared check-in"""
    c.put(URL, json={"energy": 3, "note": "a"})
    c.put(URL, json={})  # everything cleared, the row stays
    c.put("/api/check-in/2026-12-26", json={"note": "Only a note"})
    r = c.get("/api/check-ins", params={"from": "2026-12-21", "to": str(TODAY)})
    assert [x["date"] for x in r.json()] == ["2026-12-26"]
    r = c.get("/api/plan/weeks", params={"from": "2026-12-21", "today": str(TODAY)})
    days = r.json()[0]["days"]
    assert days[6]["check_in"] is None and days[5]["check_in"]["note"] == "Only a note"
