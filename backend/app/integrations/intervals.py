"""intervals.icu API client: Basic auth, 1 request/s, retry with backoff. No DB access."""

import logging
import threading
import time
from collections.abc import Callable
from datetime import date
from typing import Any

import httpx
from pydantic import BaseModel, ConfigDict, SecretStr

BASE_URL = "https://intervals.icu/api/v1"
MIN_GAP_S = 1.0
BACKOFF_START_S = 30.0
BACKOFF_CAP_S = 15 * 60.0
MAX_RETRIES = 5
STREAM_TYPES = (
    "time,watts,heartrate,cadence,velocity_smooth,altitude,distance,latlng,temp,grade_smooth,"
    "stance_time,stance_time_balance,vertical_oscillation,vertical_ratio,step_length"
)

log = logging.getLogger(__name__)


class IntervalsError(Exception):
    """Non-retryable failure (unexpected status)."""


class IntervalsAuthError(IntervalsError):
    """401/403: the credentials were rejected."""


class RetriesExhausted(IntervalsError):
    """429/5xx persisted through every retry; the caller may count it as a failed attempt."""


class NoRecording(IntervalsError):
    """404 on an activity file or streams (e.g. manual entries)."""


class EventNotFound(IntervalsError):
    """404 on updating or deleting a calendar event."""


class _Payload(BaseModel):
    model_config = ConfigDict(extra="allow")  # keep the whole payload for raw storage


class ActivityPayload(_Payload):
    id: str
    start_date: str
    start_date_local: str
    type: str


class WellnessPayload(_Payload):
    id: str


class StreamPayload(_Payload):
    type: str
    data: list[Any]


class IntervalsClient:
    def __init__(
        self,
        athlete_id: str,
        api_key: SecretStr,
        transport: httpx.BaseTransport | None = None,
        monotonic: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._athlete = f"/athlete/{athlete_id}"
        self._http = httpx.Client(
            base_url=BASE_URL,
            auth=httpx.BasicAuth("API_KEY", api_key.get_secret_value()),
            transport=transport,
            timeout=30,
        )
        self._monotonic = monotonic
        self._sleep = sleep
        self._last: float | None = None
        self._lock = threading.Lock()  # keeps the 1 s gap across the sync thread and pushes

    def close(self) -> None:
        self._http.close()

    def activities(self, oldest: date, newest: date) -> list[ActivityPayload]:
        data = self._get(f"{self._athlete}/activities", oldest=str(oldest), newest=str(newest))
        return [ActivityPayload.model_validate(a) for a in data.json()]

    def wellness(self, oldest: date, newest: date) -> list[WellnessPayload]:
        data = self._get(f"{self._athlete}/wellness", oldest=str(oldest), newest=str(newest))
        return [WellnessPayload.model_validate(w) for w in data.json()]

    def athlete(self) -> list[dict[str, Any]]:
        """The athlete's `sportSettings`: thresholds and zones per sport type."""
        data = self._get(self._athlete, missing=True).json()
        return list(data.get("sportSettings") or [])

    def original_file(self, activity_id: str) -> bytes:
        return self._get(f"/activity/{activity_id}/file", missing=True).content

    def streams(self, activity_id: str) -> list[StreamPayload]:
        r = self._get(f"/activity/{activity_id}/streams.json", missing=True, types=STREAM_TYPES)
        return [StreamPayload.model_validate(s) for s in r.json()]

    def create_event(self, body: dict[str, Any]) -> str:
        r = self._request("POST", f"{self._athlete}/events", json=body)
        return str(r.json()["id"])

    def update_event(self, event_id: str, body: dict[str, Any]) -> None:
        self._request("PUT", f"{self._athlete}/events/{event_id}", json=body, missing=EventNotFound)

    def delete_event(self, event_id: str) -> None:
        self._request("DELETE", f"{self._athlete}/events/{event_id}", missing=EventNotFound)

    def _get(self, path: str, missing: bool = False, **params: str) -> httpx.Response:
        return self._request("GET", path, params=params, missing=NoRecording if missing else None)

    def _request(
        self,
        method: str,
        path: str,
        *,
        json: dict[str, Any] | None = None,
        missing: type[IntervalsError] | None = None,
        params: dict[str, str] | None = None,
    ) -> httpx.Response:
        delay = BACKOFF_START_S
        retries = 0
        while True:
            with self._lock:
                if self._last is not None:
                    self._sleep(max(0.0, self._last + MIN_GAP_S - self._monotonic()))
                r = self._http.request(method, path, params=params, json=json)
                self._last = self._monotonic()
            status = r.status_code
            if status < 400:
                return r
            log.warning("intervals.icu request failed: %s %s -> %s", method, path, status)
            if status == 429 or status >= 500:
                if retries == MAX_RETRIES:
                    raise RetriesExhausted(f"{method} {path} -> {status}")
                retries += 1
                # shortcut: Retry-After HTTP-date is not parsed and falls back to backoff
                retry_after = r.headers.get("Retry-After")
                if retry_after and retry_after.isdigit():
                    self._sleep(min(float(retry_after), BACKOFF_CAP_S))
                else:
                    self._sleep(delay)
                    delay = min(delay * 2, BACKOFF_CAP_S)
                continue
            if status in (401, 403):
                raise IntervalsAuthError(f"{method} {path} -> {status}")
            if status == 404 and missing:
                raise missing(f"{method} {path} -> 404")
            raise IntervalsError(f"{method} {path} -> {status}")
