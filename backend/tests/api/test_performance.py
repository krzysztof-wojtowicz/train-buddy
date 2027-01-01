import json
from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.domain.performance import race_times
from app.domain.training import ActivityAnnotation, AthleteSettings, GarminDay, WellnessDay
from tests.api.test_activities import _engine, _payload, _seed

NOW = datetime(2026, 12, 27, tzinfo=UTC)


def seed(c: TestClient, *rows: Any) -> None:
    with Session(_engine(c)) as s, s.begin():
        s.add_all(rows)


def wellness(day: date, vo2max: float | None) -> WellnessDay:
    return WellnessDay(date=day, raw_json=json.dumps({"vo2max": vo2max}), fetched_at=NOW)


def garmin(day: date, run: float | None, ride: float | None) -> GarminDay:
    return GarminDay(date=day, vo2max_run=run, vo2max_ride=ride, raw_json="{}", fetched_at=NOW)


NO_EXTRAS = {"previous": None, "rating": None, "limits": None}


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
    assert body["vo2max_run"] == {
        "value": 51.5,
        "date": "2026-12-20",
        "source": "Garmin",
        **NO_EXTRAS,
    }
    assert body["vo2max_ride"] == {
        "value": 53,
        "date": "2026-12-21",
        "source": "Garmin",
        **NO_EXTRAS,
    }


def test_only_intervals(client: TestClient) -> None:
    """spec: health / Performance API / Only intervals.icu"""
    seed(client, wellness(date(2026, 12, 26), 48), wellness(date(2026, 12, 27), None))
    body = get(client)
    assert body["vo2max_run"] == {
        "value": 48,
        "date": "2026-12-26",
        "source": "intervals.icu",
        **NO_EXTRAS,
    }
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
    # a reading older than 14 days is also the value of 14 days ago
    assert body["vo2max_run"] == {
        "value": 48,
        "date": "2026-09-29",
        "source": "intervals.icu",
        **NO_EXTRAS,
        "previous": {"value": 48, "date": "2026-09-29"},
    }
    assert body["vo2max_ride"] is None


@pytest.mark.parametrize("params", [{}, {"today": "2026-02-30"}])
def test_today_is_required(client: TestClient, params: dict[str, str]) -> None:
    """spec: health / Performance API (today)"""
    assert client.get("/api/performance", params=params).status_code == 422


THEN = date(2026, 12, 13)  # 14 days before


def threshold(c: TestClient) -> None:
    entry = [{"types": ["Run"], "threshold_pace": 1000 / 240}]
    seed(c, AthleteSettings(id=1, raw_json=json.dumps(entry), fetched_at=NOW))


def run(id_: str, day: date, pace: float | None, kind: str = "Run") -> Any:
    local = f"{day}T09:00:00"
    return _payload(
        id_, kind, 0, start_date_local=local, start_date=local + "Z", threshold_pace=pace
    )


def test_earlier_vo2max_of_the_same_source(client: TestClient) -> None:
    """spec: health / Performance API / Earlier VO2 max"""
    seed(
        client,
        garmin(date(2026, 12, 27), 57.4, 60),
        garmin(date(2026, 12, 14), 57, 59),  # 13 days before: too new
        garmin(THEN, 56.8, None),
        garmin(date(2026, 12, 1), 55, 58),
        wellness(date(2026, 12, 13), 40),
    )
    body = get(client)
    assert body["vo2max_run"]["previous"] == {"value": 56.8, "date": "2026-12-13"}
    assert body["vo2max_ride"]["previous"] == {"value": 58, "date": "2026-12-01"}


def test_earlier_vo2max_from_intervals(client: TestClient) -> None:
    """spec: health / Performance API / Earlier VO2 max (intervals.icu)"""
    seed(client, wellness(date(2026, 12, 27), 48), wellness(date(2026, 9, 15), 46))
    assert get(client)["vo2max_run"]["previous"] == {"value": 46, "date": "2026-09-15"}


def test_earlier_estimates(client: TestClient) -> None:
    """spec: health / Performance API / Earlier estimates"""
    threshold(client)
    _seed(
        client,
        run("new", date(2026, 12, 20), 1000 / 230),
        run("then", THEN, 1000 / 245),
        run("older", date(2026, 12, 1), 1000 / 260),
        run("ride", THEN, 9, "Ride"),
    )
    _seed(client, run("none", THEN, None))
    races = get(client)["races"]
    expected = [s for _, s in race_times(1000 / 245)]
    assert [r["previous_seconds"] for r in races] == expected
    assert races[1]["seconds"] < races[1]["previous_seconds"]


def test_nothing_earlier(client: TestClient) -> None:
    """spec: health / Performance API / Nothing earlier"""
    threshold(client)
    _seed(
        client,
        run("new", THEN + timedelta(days=1), 4),
        run("old", date(2026, 12, 27) - timedelta(days=104), 4),
    )
    seed(client, garmin(date(2026, 12, 27), 50, None), garmin(date(2026, 9, 14), 49, None))
    body = get(client)
    assert body["vo2max_run"]["previous"] is None
    assert [r["previous_seconds"] for r in body["races"]] == [None] * 4


def test_the_oldest_day_of_the_earlier_window(client: TestClient) -> None:
    """spec: health / Performance API / Nothing earlier (day 103 still counts)"""
    threshold(client)
    _seed(client, run("old", date(2026, 12, 27) - timedelta(days=103), 4))
    assert get(client)["races"][0]["previous_seconds"]


def test_rating(client: TestClient) -> None:
    """spec: health / Performance API / Rating"""
    client.put("/api/athlete-profile", json={"birth_date": "1992-05-10", "sex": "male"})
    seed(client, garmin(date(2026, 12, 27), 52, 39))
    body = get(client)
    assert body["vo2max_run"]["rating"] == "Excellent"
    assert body["vo2max_run"]["limits"] == [40.5, 44, 48.3, 54]
    assert body["vo2max_ride"]["rating"] == "Poor"


@pytest.mark.parametrize(
    "profile",
    [None, {"birth_date": "1992-05-10", "sex": None}, {"birth_date": None, "sex": "male"}],
)
def test_no_profile(client: TestClient, profile: dict[str, str | None] | None) -> None:
    """spec: health / Performance API / No profile"""
    if profile:
        assert client.put("/api/athlete-profile", json=profile).status_code == 200
    seed(client, garmin(date(2026, 12, 27), 52, None))
    vo2max = get(client)["vo2max_run"]
    assert vo2max["rating"] is None and vo2max["limits"] is None


def test_earlier_pace_skips_hidden_and_unusable_runs(client: TestClient) -> None:
    """spec: health / Performance API / Earlier estimates (hidden, missing or invalid pace)"""
    threshold(client)
    _seed(
        client,
        run("hidden", THEN, 9),
        run("zero", THEN - timedelta(days=1), 0),
        run("negative", THEN - timedelta(days=2), -4),
        run("text", THEN - timedelta(days=3), "4:00"),  # type: ignore[arg-type]
        run("used", THEN - timedelta(days=4), 4),
    )
    seed(client, ActivityAnnotation(activity_id="hidden", hidden=True))
    assert get(client)["races"][0]["previous_seconds"] == race_times(4)[0][1]


@pytest.mark.parametrize(
    ("local", "utc", "counts"),
    [
        ("2026-12-13T23:30:00", "2026-12-14T07:30:00Z", True),  # day 14 locally, 13 in UTC
        ("2026-12-14T00:30:00", "2026-12-13T16:30:00Z", False),  # the other way round
        ("2026-09-15T00:30:00", "2026-09-14T16:30:00Z", True),  # day 103 locally, 104 in UTC
        ("2026-09-14T23:30:00", "2026-09-15T07:30:00Z", False),
    ],
)
def test_earlier_pace_goes_by_the_local_day(
    client: TestClient, local: str, utc: str, counts: bool
) -> None:
    """spec: health / Performance API / Earlier estimates (local day of the run)"""
    threshold(client)
    _seed(client, _payload("r", "Run", 0, start_date_local=local, start_date=utc, threshold_pace=4))
    assert (get(client)["races"][0]["previous_seconds"] is not None) is counts


@pytest.mark.parametrize(
    ("born", "rating"), [("1986-12-27", "Superior"), ("1986-12-28", "Excellent")]
)
def test_rated_by_the_age_on_the_shown_day(client: TestClient, born: str, rating: str) -> None:
    """spec: health / VO2 max rating / Birthday (through the API)"""
    client.put("/api/athlete-profile", json={"birth_date": born, "sex": "male"})
    seed(client, garmin(date(2026, 12, 27), 52.6, None))
    assert get(client)["vo2max_run"]["rating"] == rating


def history(c: TestClient) -> Any:
    r = c.get("/api/performance/vo2max")
    assert r.status_code == 200, r.text
    return r.json()


def test_history_all_years(client: TestClient) -> None:
    """spec: health / VO2 max history API / All years"""
    seed(
        client,
        garmin(date(2026, 12, 16), 57.4, 59),
        garmin(date(2019, 10, 4), 50, None),
        garmin(date(2023, 5, 10), 61, None),
    )
    assert history(client) == {
        "run": [
            {"date": "2019-10-04", "value": 50},
            {"date": "2023-05-10", "value": 61},
            {"date": "2026-12-16", "value": 57.4},
        ],
        "ride": [{"date": "2026-12-16", "value": 59}],
    }


def test_history_both_sources_on_a_day(client: TestClient) -> None:
    """spec: health / VO2 max history API / Both sources on a day"""
    seed(client, wellness(date(2026, 12, 20), 57), garmin(date(2026, 12, 20), 57.4, None))
    assert history(client)["run"] == [{"date": "2026-12-20", "value": 57.4}]


def test_history_only_intervals_on_a_day(client: TestClient) -> None:
    """spec: health / VO2 max history API / Only intervals.icu on a day"""
    seed(
        client,
        wellness(date(2026, 12, 20), 57),
        garmin(date(2026, 12, 20), None, 59),
        garmin(date(2026, 12, 21), 57.4, None),
    )
    assert history(client) == {
        "run": [{"date": "2026-12-20", "value": 57}, {"date": "2026-12-21", "value": 57.4}],
        "ride": [{"date": "2026-12-20", "value": 59}],
    }


def test_history_zero(client: TestClient) -> None:
    """spec: health / VO2 max history API / Zero in history"""
    seed(
        client,
        wellness(date(2026, 12, 20), 0),
        wellness(date(2026, 12, 21), None),
        garmin(date(2026, 12, 22), 0, 0),
    )
    assert history(client) == {"run": [], "ride": []}


def test_history_no_readings(client: TestClient) -> None:
    """spec: health / VO2 max history API / No readings"""
    assert history(client) == {"run": [], "ride": []}
