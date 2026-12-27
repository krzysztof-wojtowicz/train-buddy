"""Open-Meteo: town search and today's forecast, no key and no DB access (design D9).

Only a typed town name and a town's rounded coordinates are sent, never athlete data.
"""

from typing import Any

import httpx
from pydantic import BaseModel, Field, ValidationError

SEARCH_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
DAILY = (
    "weather_code,temperature_2m_min,temperature_2m_max,"
    "precipitation_probability_max,wind_speed_10m_max"
)


class OpenMeteoError(Exception):
    pass


class Town(BaseModel):
    name: str
    latitude: float
    longitude: float
    admin1: str | None = None
    country: str | None = None


class _Towns(BaseModel):
    results: list[Town] = []  # left out when nothing matches


class Daily(BaseModel):
    """One list per field, one entry per forecast day."""

    weather_code: list[int | None] = Field(min_length=1)
    temperature_2m_min: list[float | None] = Field(min_length=1)
    temperature_2m_max: list[float | None] = Field(min_length=1)
    precipitation_probability_max: list[int | None] = Field(min_length=1)
    wind_speed_10m_max: list[float | None] = Field(min_length=1)


class _Forecast(BaseModel):
    daily: Daily


class OpenMeteoClient:
    def __init__(self, transport: httpx.BaseTransport | None = None) -> None:
        self._http = httpx.Client(transport=transport, timeout=10)

    def search(self, name: str) -> list[Town]:
        params = {"name": name, "count": 5, "language": "en", "format": "json"}
        return self._get(SEARCH_URL, params, _Towns).results

    def today(self, lat: float, lon: float) -> Daily:
        params = {
            "latitude": lat,
            "longitude": lon,
            "daily": DAILY,
            "timezone": "auto",  # "today" at the place
            "forecast_days": 1,
        }
        return self._get(FORECAST_URL, params, _Forecast).daily

    def _get[T: BaseModel](self, url: str, params: dict[str, Any], model: type[T]) -> T:
        try:
            r = self._http.get(url, params=params)
            r.raise_for_status()
            return model.model_validate_json(r.content)
        except (httpx.HTTPError, ValidationError) as e:
            raise OpenMeteoError(f"Open-Meteo request failed ({type(e).__name__})") from e
