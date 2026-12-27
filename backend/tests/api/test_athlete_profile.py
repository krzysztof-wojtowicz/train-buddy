from datetime import datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

URL = "/api/athlete-profile"
SAVED = {"birth_date": "1992-05-10", "sex": "male"}
EMPTY = {"birth_date": None, "sex": None}


def test_save_the_profile(client: TestClient) -> None:
    """spec: settings / Athlete profile / Save the profile"""
    assert client.put(URL, json=SAVED).json() == SAVED
    assert client.get(URL).json() == SAVED
    assert client.put(URL, json=EMPTY).json() == EMPTY  # both optional, clearable
    assert client.get(URL).json() == EMPTY


def test_nothing_saved(client: TestClient) -> None:
    """spec: settings / Athlete profile / Nothing saved"""
    r = client.get(URL)
    assert r.status_code == 200 and r.json() == EMPTY


@pytest.mark.parametrize(
    ("today", "born", "status"),
    [
        ("2026-12-27", "2026-12-28", 422),  # tomorrow
        ("2026-12-27", "2026-12-27", 200),
        ("2026-12-27", "1906-12-27", 200),  # 120 years ago to the day
        ("2026-12-27", "1906-12-26", 422),
        ("2028-02-29", "1908-02-29", 200),  # today is a leap day
        ("2028-02-29", "1908-02-28", 422),
        ("2026-12-27", "1992-02-29", 200),
    ],
)
def test_birth_date_in_the_future(settings: Settings, today: str, born: str, status: int) -> None:
    """spec: settings / Athlete profile / Birth date in the future (and 120 years back)"""
    now = datetime.fromisoformat(f"{today}T12:00:00+00:00")
    with TestClient(create_app(settings, clock=lambda: now)) as c:
        c.put(URL, json=SAVED)
        r = c.put(URL, json={**SAVED, "birth_date": born})
        assert r.status_code == status
        assert c.get(URL).json() == (SAVED if status == 422 else {**SAVED, "birth_date": born})


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"sex": "male"},
        {**SAVED, "sex": "other"},
        {**SAVED, "sex": "kobieta ♀"},
        {**SAVED, "sex": ""},
        {**SAVED, "birth_date": ""},
        {**SAVED, "birth_date": "1993-02-29"},
    ],
)
def test_invalid_profile(client: TestClient, body: dict[str, Any]) -> None:
    """spec: settings / Athlete profile (male or female, the whole profile is saved)"""
    client.put(URL, json=SAVED)
    assert client.put(URL, json=body).status_code == 422
    assert client.get(URL).json() == SAVED
