import json
from datetime import UTC, date, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.domain.training import AthleteSettings, GarminDay, WellnessDay
from tests.api.test_activities import _engine

NOW = datetime(2026, 12, 27, tzinfo=UTC)


def seed(c: TestClient, *rows: Any) -> None:
    with Session(_engine(c)) as s, s.begin():
        s.add_all(rows)


def wellness(day: date, vo2max: float | None) -> WellnessDay:
    return WellnessDay(date=day, raw_json=json.dumps({"vo2max": vo2max}), fetched_at=NOW)


def garmin(day: date, run: float | None, ride: float | None) -> GarminDay:
    return GarminDay(date=day, vo2max_run=run, vo2max_ride=ride, raw_json="{}", fetched_at=NOW)


def get(c: TestClient) -> Any:
    r = c.get("/api/performance", params={"today": "2026-12-27"})
    assert r.status_code == 200, r.text
    return r.json()


def test_garmin_first(client: TestClient) -> None:
    """spec: health / Performance API / Garmin first"""
    seed(
        client,
        wellness(date(2026, 12, 27), 45),
        garmin(date(2026, 12, 20), 51.5, None),
        garmin(date(2026, 12, 21), None, 53),
    )
    body = get(client)
    assert body["vo2max_run"] == {"value": 51.5, "date": "2026-12-20", "source": "Garmin"}
    assert body["vo2max_ride"] == {"value": 53, "date": "2026-12-21", "source": "Garmin"}


def test_only_intervals(client: TestClient) -> None:
    """spec: health / Performance API / Only intervals.icu"""
    seed(client, wellness(date(2026, 12, 26), 48), wellness(date(2026, 12, 27), None))
    body = get(client)
    assert body["vo2max_run"] == {"value": 48, "date": "2026-12-26", "source": "intervals.icu"}
    assert body["vo2max_ride"] is None


def test_estimates_from_the_run_threshold(client: TestClient) -> None:
    """spec: health / Performance API / Estimates"""
    entry = [{"types": ["Run"], "threshold_pace": 1000 / 240}]
    seed(client, AthleteSettings(id=1, raw_json=json.dumps(entry), fetched_at=NOW))
    races = get(client)["races"]
    assert [r["distance_m"] for r in races] == [5000, 10000, 21097.5, 42195]
    assert 38 * 60 <= races[1]["seconds"] <= 40 * 60


def test_no_threshold(client: TestClient) -> None:
    """spec: health / Performance API / No threshold"""
    assert get(client) == {"vo2max_run": None, "vo2max_ride": None, "races": []}


def test_stale_garmin_value_falls_back(client: TestClient) -> None:
    """spec: health / Performance API / Only intervals.icu (Garmin older than 90 days)"""
    seed(client, garmin(date(2026, 9, 28), 55, 56), wellness(date(2026, 9, 29), 48))
    body = get(client)
    assert body["vo2max_run"] == {"value": 48, "date": "2026-09-29", "source": "intervals.icu"}
    assert body["vo2max_ride"] is None


@pytest.mark.parametrize("params", [{}, {"today": "2026-02-30"}])
def test_today_is_required(client: TestClient, params: dict[str, str]) -> None:
    """spec: health / Performance API (today)"""
    assert client.get("/api/performance", params=params).status_code == 422
