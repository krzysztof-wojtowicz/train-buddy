from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.domain.recovery import window_stats
from app.sync.store import upsert_wellness
from tests.api.test_activities import NOW, _engine

TODAY = date(2026, 12, 20)


def seed(client: TestClient, days: dict[int, dict[str, Any]]) -> None:
    """days maps 'days before today' to wellness fields."""
    with Session(_engine(client)) as s, s.begin():
        for ago, f in days.items():
            upsert_wellness(s, {"id": str(TODAY - timedelta(days=ago)), **f}, NOW)


def get(client: TestClient) -> dict[str, Any]:
    r = client.get("/api/wellness/recovery", params={"today": str(TODAY)})
    assert r.status_code == 200
    return r.json()  # type: ignore[no-any-return]


def test_full_summary(client: TestClient) -> None:
    """spec: training-data / Recovery summary API / Full summary"""
    # HRV is 40 for 53 days, then 60 for the last 7
    seed(
        client,
        {
            i: {
                "hrv": 60.0 if i < 7 else 40.0,
                "restingHR": 48,
                "sleepSecs": 25000,
                "sleepScore": 80,
            }
            for i in range(60)
        },
    )
    b = get(client)
    mean = (7 * 60 + 53 * 40) / 60
    sd = (7 * 53 * 20**2 / 60**2) ** 0.5  # two-point distribution: p*(1-p)*d^2
    assert (b["hrv_7d"], b["hrv_mean_60d"]) == (60, pytest.approx(mean))
    assert b["hrv_sd_60d"] == pytest.approx(sd)
    assert (b["rhr_7d"], b["rhr_mean_60d"]) == (48, 48)
    assert b["sleep"] == {"date": "2026-12-20", "seconds": 25000, "score": 80}


def test_too_little_data() -> None:
    """spec: training-data / Recovery summary API / Too little data"""
    assert window_stats([None] * 53 + [50.0, 51.0] + [None] * 5)[0] is None
    assert window_stats([None] * 57 + [50.0, 51.0, 52.0])[0] == 51
    assert window_stats([50.0] * 13 + [None] * 47)[1:] == (None, None)
    assert window_stats([50.0] * 14 + [None] * 46)[1] == 50


def test_sleep_from_yesterday(client: TestClient) -> None:
    """spec: training-data / Recovery summary API / Sleep from yesterday"""
    seed(client, {0: {"hrv": 50.0}, 1: {"sleepSecs": 25800, "sleepScore": 81}})
    assert get(client)["sleep"] == {"date": "2026-12-19", "seconds": 25800, "score": 81}


def test_no_recent_sleep(client: TestClient) -> None:
    """spec: training-data / Recovery summary API / No recent sleep"""
    seed(client, {2: {"sleepSecs": 25800}})
    assert get(client)["sleep"] is None


def test_window_and_sleep_edges(client: TestClient) -> None:
    """Rows older than 60 days are ignored, today's sleep wins, sd is population."""
    seed(
        client,
        {
            0: {"sleepSecs": 100, "hrv": 40.0},
            1: {"sleepSecs": 200},
            2: {"hrv": 60.0},
            3: {"hrv": 50.0},
            60: {"hrv": 1000.0},  # outside the 60-day window
        },
    )
    assert get(client)["sleep"]["seconds"] == 100
    assert window_stats([40.0, 60.0] * 7)[1:] == (50, 10)
