from collections.abc import Iterator
from datetime import timedelta
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.domain.weather import condition
from app.integrations.open_meteo import OpenMeteoClient
from app.main import create_app
from tests.api.test_activities import NOW

TOWNS = {
    "results": [
        {
            "name": "Kraków",
            "admin1": "Lesser Poland",
            "country": "Poland",
            "latitude": 50.06143,
            "longitude": 19.93658,
        }
    ]
}
DAILY = {
    "daily": {
        "time": ["2026-12-27"],
        "weather_code": [61],
        "temperature_2m_min": [-2.0],
        "temperature_2m_max": [3.0],
        "precipitation_probability_max": [40],
        "wind_speed_10m_max": [18.4],
    }
}
WARSAW = {"name": "Warszawa", "lat": 52.22977, "lon": 21.01178}


class Meteo:
    """The mock Open-Meteo: records every request."""

    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []
        self.towns: Any = TOWNS
        self.status = 200
        self.daily: Any = DAILY
        self.now = NOW

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        body = self.towns if request.url.host.startswith("geocoding") else self.daily
        return httpx.Response(self.status, json=body)


@pytest.fixture
def meteo() -> Meteo:
    return Meteo()


@pytest.fixture
def c(settings: Settings, meteo: Meteo) -> Iterator[TestClient]:
    weather = OpenMeteoClient(transport=httpx.MockTransport(meteo))
    app = create_app(settings, clock=lambda: meteo.now, weather_client=weather)
    with TestClient(app) as client:
        yield client


def test_forecast(c: TestClient, meteo: Meteo) -> None:
    """spec: daily-briefing / Today's weather / Forecast"""
    assert c.put("/api/place", json=WARSAW).status_code == 200
    r = c.get("/api/weather")
    assert r.status_code == 200, r.text
    assert r.json() == {
        "place": "Warszawa",
        "condition": "Rain",
        "temp_min": -2.0,
        "temp_max": 3.0,
        "rain_pct": 40,
        "wind_kmh": 18.4,
    }
    params = meteo.requests[0].url.params
    assert (params["latitude"], params["longitude"]) == ("52.23", "21.01")
    assert set(params) == {"latitude", "longitude", "daily", "timezone", "forecast_days"}


def test_no_place(c: TestClient, meteo: Meteo) -> None:
    """spec: daily-briefing / Today's weather / No place"""
    assert c.get("/api/place").json() is None
    r = c.get("/api/weather")
    assert r.status_code == 200 and r.json() is None
    assert meteo.requests == []


def test_forecast_is_cached_for_an_hour(c: TestClient, meteo: Meteo) -> None:
    """spec: daily-briefing / Today's weather / Forecast (cached for 1 h per place and day)"""
    c.put("/api/place", json=WARSAW)
    c.get("/api/weather")
    meteo.now = NOW + timedelta(minutes=59)
    c.get("/api/weather")
    assert len(meteo.requests) == 1
    meteo.now = NOW + timedelta(minutes=60)
    c.get("/api/weather")
    assert len(meteo.requests) == 2
    c.put("/api/place", json={"name": "Kraków", "lat": 50.06, "lon": 19.94})
    assert c.get("/api/weather").json()["place"] == "Kraków"
    assert len(meteo.requests) == 3
    meteo.now = NOW.replace(hour=23, minute=50)
    c.get("/api/weather")
    meteo.now += timedelta(minutes=20)  # the next day: yesterday's forecast is not today's
    c.get("/api/weather")
    assert len(meteo.requests) == 5


def test_weather_failure(c: TestClient, meteo: Meteo) -> None:
    """spec: daily-briefing / Today screen / One part fails"""
    c.put("/api/place", json=WARSAW)
    meteo.status = 500
    r = c.get("/api/weather")
    assert r.status_code == 502 and r.json() == {"detail": "Weather unavailable"}
    meteo.status = 200  # a failure is not cached
    assert c.get("/api/weather").status_code == 200


def test_pick_a_town(c: TestClient, meteo: Meteo) -> None:
    """spec: daily-briefing / Weather place / Pick a town"""
    r = c.get("/api/places", params={"q": "Krak"})
    assert r.status_code == 200, r.text
    town = r.json()[0]
    assert town == {
        "name": "Kraków",
        "region": "Lesser Poland",
        "country": "Poland",
        "lat": 50.06,
        "lon": 19.94,
    }
    assert meteo.requests[0].url.params["name"] == "Krak"
    c.put("/api/place", json={"name": "Kraków", "lat": 50.06143, "lon": 19.93658})
    assert c.get("/api/place").json() == {"name": "Kraków", "lat": 50.06, "lon": 19.94}
    c.put("/api/place", json=WARSAW)  # one row: the new town replaces the old
    assert c.get("/api/place").json()["name"] == "Warszawa"
    assert c.delete("/api/place").status_code == 204
    assert c.get("/api/place").json() is None
    assert c.delete("/api/place").status_code == 204


def test_no_match(c: TestClient, meteo: Meteo) -> None:
    """spec: daily-briefing / Weather place / No match"""
    meteo.towns = {"generationtime_ms": 0.1}  # Open-Meteo leaves "results" out
    assert c.get("/api/places", params={"q": "Qqqq"}).json() == []


def test_place_search_failure_and_validation(c: TestClient, meteo: Meteo) -> None:
    """spec: daily-briefing / Weather place / No match (edges: bad input, service down)"""
    assert c.get("/api/places", params={"q": "K"}).status_code == 422
    assert c.put("/api/place", json={"name": "X", "lat": 91, "lon": 0}).status_code == 422
    assert c.put("/api/place", json={"name": "", "lat": 0, "lon": 0}).status_code == 422
    assert meteo.requests == []
    meteo.status = 500
    r = c.get("/api/places", params={"q": "Krak"})
    assert r.status_code == 502 and r.json() == {"detail": "Weather unavailable"}


@pytest.mark.parametrize("body", [{}, {"daily": {**DAILY["daily"], "weather_code": []}}, "oops"])
def test_unusable_forecast(c: TestClient, meteo: Meteo, body: Any) -> None:
    """spec: daily-briefing / Today screen / One part fails (edge: a malformed answer)"""
    c.put("/api/place", json=WARSAW)
    meteo.daily = body
    assert c.get("/api/weather").status_code == 502


@pytest.mark.parametrize(
    ("code", "text"),
    [
        (0, "Clear"),
        (3, "Overcast"),
        (48, "Fog"),
        (71, "Snow"),
        (99, "Thunderstorm"),
        (100, None),
        (-1, None),
        (None, None),
    ],
)
def test_condition(code: int | None, text: str | None) -> None:
    """spec: daily-briefing / Today's weather / Forecast (the condition wording)"""
    assert condition(code) == text


def test_check_in_saved_during_a_slow_forecast(c: TestClient, meteo: Meteo) -> None:
    """spec: data-store / Concurrent writes wait (no write waits for an external service)"""
    c.put("/api/place", json=WARSAW).raise_for_status()
    saved: list[int] = []

    def slow(request: httpx.Request) -> httpx.Response:
        saved.append(c.put(f"/api/check-in/{NOW.date()}", json={"energy": 3}).status_code)
        return meteo(request)

    transport = httpx.MockTransport(slow)
    c.app.state.weather = OpenMeteoClient(transport=transport)  # type: ignore[attr-defined]
    assert c.get("/api/weather").status_code == 200 and saved == [200]
