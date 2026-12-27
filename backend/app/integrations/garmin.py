"""Garmin Personal API client: key -> access token, 1 request/s. No DB access (design D5).

Error messages are safe to log and show: no body, header or exception text ever goes into them.
"""

import re
import time
from collections.abc import Callable
from datetime import date
from typing import Any

import httpx
from pydantic import BaseModel, ConfigDict, SecretStr, TypeAdapter, ValidationError

BASE_URL = "https://personal.connectapi.garmin.com"
TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token"
BARE_TOKEN = re.compile(r"[A-Za-z0-9._~+/=-]{20,}")
MIN_GAP_S = 1.0
REJECTED = "Garmin key rejected or expired"


class GarminError(Exception):
    pass


class GarminAuthError(GarminError):
    pass


class _Payload(BaseModel):
    model_config = ConfigDict(extra="allow")  # keep the rest for raw storage


class Vo2(_Payload):
    calendarDate: date
    vo2MaxPreciseValue: float | None = None
    vo2MaxValue: float | None = None


class MaxMet(_Payload):
    generic: Vo2 | None = None  # running
    cycling: Vo2 | None = None


class HrvBaseline(_Payload):
    balancedLow: float | None = None
    balancedUpper: float | None = None


class HrvDay(_Payload):
    calendarDate: date
    baseline: HrvBaseline | None = None


class _Hrv(_Payload):
    hrvSummaries: list[HrvDay]


class GarminClient:
    def __init__(
        self,
        key: SecretStr,
        transport: httpx.BaseTransport | None = None,
        monotonic: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._key = key
        self._http = httpx.Client(base_url=BASE_URL, transport=transport, timeout=30)
        self._monotonic, self._sleep = monotonic, sleep
        self._last: float | None = None
        self._token: str | None = None  # in memory only

    def max_met(self, start: date, end: date) -> list[MaxMet]:
        data = self._get(f"/metrics-service/metrics/maxmet/daily/{start}/{end}")
        return [] if data is None else _parse(TypeAdapter(list[MaxMet]), data)

    def hrv(self, start: date, end: date) -> list[HrvDay]:
        data = self._get(f"/hrv-service/hrv/daily/{start}/{end}")
        return [] if data is None else _parse(TypeAdapter(_Hrv), data).hrvSummaries

    def _send(self, method: str, path: str, auth: str) -> httpx.Response:
        if self._last is not None:
            self._sleep(max(0.0, self._last + MIN_GAP_S - self._monotonic()))
        self._last = self._monotonic()
        try:
            return self._http.request(method, path, headers={"Authorization": auth})
        except (httpx.HTTPError, ValueError) as e:  # their text can quote the header
            raise GarminError(f"Garmin request failed ({type(e).__name__})") from None

    def _exchange(self) -> str:
        r = self._send("POST", TOKEN_PATH, f"ApiKey {self._key.get_secret_value()}")
        if r.status_code in (400, 401, 403):
            raise GarminAuthError(REJECTED)
        _check(r)
        token = r.text.strip().strip('"')  # plain text, not JSON
        if not BARE_TOKEN.fullmatch(token):
            raise GarminError("Garmin sent no access token")
        return token

    def _get(self, path: str) -> Any:
        """The parsed JSON, or None for 204 (no data)."""
        fresh = self._token is None
        self._token = self._token or self._exchange()
        r = self._send("GET", path, f"Bearer {self._token}")
        if r.status_code == 401 and not fresh:
            self._token = self._exchange()
            r = self._send("GET", path, f"Bearer {self._token}")
        if r.status_code == 401:
            self._token = None
            raise GarminAuthError(REJECTED)
        if r.status_code == 204:
            return None
        _check(r)
        try:
            return r.json()
        except ValueError:
            raise GarminError("Garmin sent an answer that is not JSON") from None


def _check(r: httpx.Response) -> None:
    if r.status_code != 200:
        raise GarminError(f"Garmin answered {r.status_code}")


def _parse[T](adapter: TypeAdapter[T], data: Any) -> T:
    try:
        return adapter.validate_python(data)
    except ValidationError:
        raise GarminError("Garmin sent an unexpected answer") from None
