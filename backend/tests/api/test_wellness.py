from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.domain.recovery import window_stats
from app.domain.training import GarminDay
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
                "restingHR": 50 if i < 7 else 48,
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
    assert (b["rhr_7d"], b["rhr_mean_60d"]) == (50, pytest.approx((7 * 50 + 53 * 48) / 60))
    assert b["rhr_sd_60d"] == pytest.approx((7 * 53 * 2**2 / 60**2) ** 0.5)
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


def series(client: TestClient, start: str, end: str) -> Any:
    return client.get("/api/wellness/series", params={"from": start, "to": end})


def test_series_day_with_all_values(client: TestClient) -> None:
    """spec: health / Wellness series API / Day with all values"""
    seed(
        client,
        {
            0: {
                "hrv": 54,
                "restingHR": 48,
                "sleepSecs": 25800,
                "sleepScore": 82,
                "sleepQuality": 2,
                "steps": 9812,
                "floorsClimbed": 12,
            }
        },
    )
    r = series(client, "2026-12-01", "2026-12-20")
    assert r.status_code == 200
    assert r.json() == [
        {
            "date": "2026-12-20",
            "hrv": 54,
            "resting_hr": 48,
            "sleep_s": 25800,
            "sleep_score": 82,
            "sleep_quality": 2,
            "steps": 9812,
            "floors": 12,
        }
    ]


def test_series_value_not_reported(client: TestClient) -> None:
    """spec: health / Wellness series API / Value not reported"""
    seed(client, {1: {"steps": 100}, 0: {"hrv": 50, "steps": 200}})
    rows = series(client, "2026-12-01", "2026-12-20").json()
    assert [r["date"] for r in rows] == ["2026-12-19", "2026-12-20"]
    assert rows[0]["floors"] is None and rows[0]["sleep_quality"] is None


@pytest.mark.parametrize(
    ("start", "end"), [("2025-11-01", "2026-12-20"), ("2026-12-20", "2026-12-01")]
)
def test_series_range_too_long(client: TestClient, start: str, end: str) -> None:
    """spec: health / Wellness series API / Range too long"""
    r = series(client, start, end)
    assert r.status_code == 422 and r.json()["detail"]


def test_series_range_boundaries(client: TestClient) -> None:
    """spec: health / Wellness series API / Range too long (edges)"""
    seed(client, {0: {"steps": 1}})
    assert series(client, "2026-12-20", "2026-12-20").json()[0]["steps"] == 1
    assert series(client, "2025-12-20", "2026-12-20").status_code == 200  # 366 days
    assert series(client, "2025-12-19", "2026-12-20").status_code == 422  # 367 days
    assert series(client, "2026-12-20", "2026-12-20").json() != []
    assert series(client, "2026-01-01", "2026-01-31").json() == []


def garmin(client: TestClient, ago: int, low: float | None, high: float | None) -> None:
    with Session(_engine(client)) as s, s.begin():
        day = TODAY - timedelta(days=ago)
        s.add(GarminDay(date=day, hrv_low=low, hrv_high=high, raw_json="{}", fetched_at=NOW))


def test_last_night(client: TestClient) -> None:
    """spec: training-data / Newest and average recovery values / Last night"""
    seed(client, {i: {"hrv": 55.0, "restingHR": 50, "sleepSecs": 25800} for i in range(3)})
    b = get(client)
    assert (b["hrv"], b["resting_hr"], b["hrv_7d"], b["rhr_7d"]) == (55, 50, 55, 50)
    assert b["sleep_7d_s"] == 25800


def test_newest_values_from_yesterday_only(client: TestClient) -> None:
    """spec: training-data / Newest and average recovery values / Last night (the day before)"""
    seed(client, {1: {"hrv": 41.0}, 2: {"restingHR": 50}})
    b = get(client)
    assert (b["hrv"], b["resting_hr"]) == (41, None)


def test_few_nights(client: TestClient) -> None:
    """spec: training-data / Newest and average recovery values / Few nights"""
    seed(client, {0: {"sleepSecs": 25000}, 6: {"sleepSecs": 25000}, 7: {"sleepSecs": 25000}})
    assert get(client)["sleep_7d_s"] is None


def test_garmin_range_preferred(client: TestClient) -> None:
    """spec: training-data / HRV range / Garmin range preferred"""
    seed(client, {i: {"hrv": 55.0} for i in range(9)})
    garmin(client, 3, 40, 50)
    garmin(client, 1, 48, 62)
    garmin(client, 0, None, None)  # a day without a range does not hide the newest one
    b = get(client)
    assert b["hrv_range"] == {"low": 48, "high": 62, "source": "Garmin"}
    assert b["hrv_mean_60d"] is None


def test_range_from_the_baseline(client: TestClient) -> None:
    """spec: training-data / HRV range / Range from the baseline"""
    seed(client, {i: {"hrv": 46.0 if i % 2 else 58.0} for i in range(14)})
    garmin(client, 7, 1, 2)  # older than 7 days
    assert get(client)["hrv_range"] == {"low": 46, "high": 58, "source": "baseline"}


def test_no_range(client: TestClient) -> None:
    """spec: training-data / HRV range / No range"""
    seed(client, {0: {"hrv": 50.0}})
    assert get(client)["hrv_range"] is None
