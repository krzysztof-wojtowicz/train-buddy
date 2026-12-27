from datetime import date
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from tests.api.test_activities import NOW

TODAY = date(2026, 12, 27)
URL = f"/api/check-in/{TODAY}"
EMPTY = {"energy": None, "soreness": None, "stress": None, "mood": None}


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
    assert b["stress"] is None and b["mood"] is None and b["unwell"] is False


def test_saving_replaces_the_day(c: TestClient) -> None:
    """spec: check-in / Daily check-in record / Save and read (PUT replaces the day)"""
    c.put(URL, json={"energy": 4, "note": "a", "unwell": True})
    c.put(URL, json={"mood": 3})
    b = c.get(URL).json()
    assert (b["energy"], b["mood"], b["note"], b["unwell"]) == (None, 3, "", False)


def test_nothing_saved(c: TestClient) -> None:
    """spec: check-in / Daily check-in record / Nothing saved"""
    r = c.get(URL)
    assert r.status_code == 200
    assert r.json() == {
        "date": str(TODAY),
        **EMPTY,
        "unwell": False,
        "note": "",
        "updated_at": None,
    }


@pytest.mark.parametrize("body", [{"energy": 6}, {"mood": 0}, {"stress": 2.5}, {"note": "x" * 501}])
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
