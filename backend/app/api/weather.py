import logging
from datetime import datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field

from app.api.deps import SessionDep
from app.domain.weather import Place, condition
from app.integrations.open_meteo import Daily, OpenMeteoError

router = APIRouter()

CACHE_FOR = timedelta(hours=1)


class PlaceIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


class PlaceOut(PlaceIn):
    model_config = ConfigDict(from_attributes=True)


class TownOut(PlaceIn):
    region: str | None
    country: str | None


class WeatherOut(BaseModel):
    place: str
    condition: str | None
    temp_min: float | None
    temp_max: float | None
    rain_pct: int | None
    wind_kmh: float | None


def _unavailable(error: OpenMeteoError) -> HTTPException:
    logging.getLogger("app").warning("%s", error)
    return HTTPException(status_code=502, detail="Weather unavailable")


@router.get("/places", response_model=list[TownOut])
def places(
    request: Request, q: Annotated[str, Query(min_length=2, max_length=100)]
) -> list[TownOut]:
    try:
        towns = request.app.state.weather.search(q)
    except OpenMeteoError as e:
        raise _unavailable(e) from e
    return [
        TownOut(
            name=t.name,
            region=t.admin1,
            country=t.country,
            lat=round(t.latitude, 2),
            lon=round(t.longitude, 2),
        )
        for t in towns
    ]


@router.get("/place", response_model=PlaceOut | None)
def get_place(session: SessionDep) -> Place | None:
    return session.get(Place, 1)


@router.put("/place", response_model=PlaceOut)
def put_place(body: PlaceIn, session: SessionDep) -> Place:
    return session.merge(
        Place(id=1, name=body.name, lat=round(body.lat, 2), lon=round(body.lon, 2))
    )


@router.delete("/place", status_code=204)
def delete_place(session: SessionDep) -> None:
    if place := session.get(Place, 1):
        session.delete(place)


@router.get("/weather", response_model=WeatherOut | None)
def weather(request: Request, session: SessionDep) -> WeatherOut | None:
    place = session.get(Place, 1)
    if place is None:
        return None
    now: datetime = request.app.state.clock()
    cache: dict[tuple[float, float], tuple[datetime, Daily]] = request.app.state.forecasts
    key = (place.lat, place.lon)
    hit = cache.get(key)
    if hit and now - hit[0] < CACHE_FOR and hit[0].date() == now.date():
        daily = hit[1]
    else:
        try:
            daily = request.app.state.weather.today(*key)
        except OpenMeteoError as e:
            raise _unavailable(e) from e
        cache[key] = (now, daily)
    return WeatherOut(
        place=place.name,
        condition=condition(daily.weather_code[0]),
        temp_min=daily.temperature_2m_min[0],
        temp_max=daily.temperature_2m_max[0],
        rain_pct=daily.precipitation_probability_max[0],
        wind_kmh=daily.wind_speed_10m_max[0],
    )
