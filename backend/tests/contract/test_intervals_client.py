import json
import logging
from collections.abc import Callable
from datetime import date
from pathlib import Path

import httpx
import pytest
from pydantic import SecretStr

from app.integrations.intervals import (
    EventNotFound,
    IntervalsAuthError,
    IntervalsClient,
    IntervalsError,
    NoRecording,
    RetriesExhausted,
)

FIX = Path(__file__).parents[1] / "fixtures" / "intervals"
KEY = "secret-key-123"
D = date(2026, 12, 1)


class FakeClock:
    def __init__(self) -> None:
        self.t = 100.0
        self.sleeps: list[float] = []

    def monotonic(self) -> float:
        return self.t

    def sleep(self, s: float) -> None:
        self.sleeps.append(s)
        self.t += s


def make(handler: Callable[[httpx.Request], httpx.Response], clock: FakeClock) -> IntervalsClient:
    return IntervalsClient(
        "i1",
        SecretStr(KEY),
        transport=httpx.MockTransport(handler),
        monotonic=clock.monotonic,
        sleep=clock.sleep,
    )


def fixture(name: str) -> object:
    return json.loads((FIX / name).read_text())


def test_payloads_parse_and_auth_header_sent() -> None:
    """Task 3.1 check: payloads parse into the models and the auth header is sent."""
    seen: list[httpx.Request] = []

    def handler(req: httpx.Request) -> httpx.Response:
        seen.append(req)
        path = req.url.path
        if path.endswith("/activities"):
            return httpx.Response(200, json=fixture("activities.json"))
        if path.endswith("/wellness"):
            return httpx.Response(200, json=fixture("wellness.json"))
        if path.endswith("/streams.json"):
            return httpx.Response(200, json=fixture("streams_indoor.json"))
        return httpx.Response(200, content=b"FIT")

    c = make(handler, FakeClock())
    acts = c.activities(D, D)
    assert acts[0].id == "i224864215" and acts[0].model_dump()["icu_ftp"] == 200
    assert c.wellness(D, D)[0].id == "2026-12-17"
    assert [s.type for s in c.streams("i1")] == ["time", "heartrate"]
    assert c.original_file("i1") == b"FIT"
    assert all(r.headers["authorization"].startswith("Basic ") for r in seen)
    assert seen[0].url.path == "/api/v1/athlete/i1/activities"
    assert seen[0].url.params["oldest"] == "2026-12-01"


def test_athlete_settings_parse() -> None:
    """spec: intervals-sync / Athlete sport settings (recorded shape parses)"""
    paths: list[str] = []

    def handler(req: httpx.Request) -> httpx.Response:
        paths.append(req.url.path)
        return httpx.Response(200, json=fixture("athlete.json"))

    settings = make(handler, FakeClock()).athlete()
    assert paths == ["/api/v1/athlete/i1"]
    assert (
        settings[1]["types"][0] == "Run"
        and settings[1]["threshold_pace"] > 3.8
        and settings[0]["pace_zones"] is None
    )


def test_min_gap_between_requests() -> None:
    """Task 3.1 check: at least 1 s between requests."""
    clock = FakeClock()
    c = make(lambda r: httpx.Response(200, json=[]), clock)
    c.activities(D, D)
    c.activities(D, D)
    assert clock.sleeps == [1.0]


def test_rate_limited() -> None:
    """spec: intervals-sync / Polite and resilient requests / Rate limited"""
    clock = FakeClock()
    replies = iter(
        [
            httpx.Response(429, headers={"Retry-After": "7"}),
            httpx.Response(503),
            httpx.Response(503),
            httpx.Response(200, json=[]),
        ]
    )
    c = make(lambda r: next(replies), clock)
    assert c.activities(D, D) == []
    # Retry-After honoured, then 30 s, then 60 s; the 1 s gap is already covered by waits
    assert [s for s in clock.sleeps if s > 1] == [7.0, 30.0, 60.0]


def test_backoff_capped(monkeypatch: pytest.MonkeyPatch) -> None:
    """Task 3.2 check: backoff is capped at 15 minutes."""
    monkeypatch.setattr("app.integrations.intervals.MAX_RETRIES", 8)
    clock = FakeClock()
    replies = iter([httpx.Response(500)] * 8 + [httpx.Response(200, json=[])])
    make(lambda r: next(replies), clock).activities(D, D)
    assert max(clock.sleeps) == 900.0


def test_retry_after_capped() -> None:
    """Edge: a huge numeric Retry-After is capped at the backoff cap."""
    clock = FakeClock()
    replies = iter(
        [httpx.Response(429, headers={"Retry-After": "86400"}), httpx.Response(200, json=[])]
    )
    make(lambda r: next(replies), clock).activities(D, D)
    assert max(clock.sleeps) == 900.0


def test_invalid_credentials() -> None:
    """spec: intervals-sync / Polite and resilient requests / Invalid credentials"""
    for status in (401, 403):
        c = make(lambda r, s=status: httpx.Response(s), FakeClock())
        with pytest.raises(IntervalsAuthError):
            c.activities(D, D)


def test_no_recording_and_other_errors() -> None:
    """Task 3.2 check: 404 on file/streams is no recording; elsewhere it is an error."""
    c = make(lambda r: httpx.Response(404), FakeClock())
    with pytest.raises(NoRecording):
        c.original_file("i1")
    with pytest.raises(NoRecording):
        c.streams("i1")
    with pytest.raises(IntervalsError) as e:
        c.activities(D, D)
    assert not isinstance(e.value, NoRecording)


def test_failed_request_logged_without_key(caplog: pytest.LogCaptureFixture) -> None:
    """spec: intervals-sync / API key is never exposed / Failed request is logged without the key"""
    c = make(lambda r: httpx.Response(401), FakeClock())
    with caplog.at_level(logging.DEBUG), pytest.raises(IntervalsAuthError) as e:
        c.activities(D, D)
    text = caplog.text + str(e.value)
    assert "401" in text and "/activities" in text
    assert KEY not in text and "authorization" not in text.lower() and "Basic" not in text


def test_retry_after_not_a_number_falls_back_to_backoff() -> None:
    """Edge: an HTTP-date Retry-After is ignored in favour of exponential backoff."""
    clock = FakeClock()
    replies = iter(
        [
            httpx.Response(429, headers={"Retry-After": "Wed, 21 Oct 2026 07:28:00 GMT"}),
            httpx.Response(200, json=[]),
        ]
    )
    make(lambda r: next(replies), clock).activities(D, D)
    assert [s for s in clock.sleeps if s > 1] == [30.0]


def test_retried_failures_logged_without_key(caplog: pytest.LogCaptureFixture) -> None:
    """spec: intervals-sync / API key is never exposed / Failed request is logged without the key
    (retry path)
    """
    replies = iter([httpx.Response(503), httpx.Response(200, json=[])])
    c = make(lambda r: next(replies), FakeClock())
    with caplog.at_level(logging.DEBUG):
        c.activities(D, D)
    assert "503" in caplog.text
    assert KEY not in caplog.text and "authorization" not in caplog.text.lower()


def test_persistent_server_error_gives_up() -> None:
    """spec: intervals-sync / Polite and resilient requests / One activity fails"""
    clock = FakeClock()
    c = make(lambda r: httpx.Response(503), clock)
    with pytest.raises(RetriesExhausted):
        c.streams("i1")
    assert [s for s in clock.sleeps if s > 1] == [30.0, 60.0, 120.0, 240.0, 480.0]
    c.close()


# --- weekly-planner 4.1: event writes ---------------------------------------------------


def _event_client(handler: Callable[[httpx.Request], httpx.Response]) -> IntervalsClient:
    return make(handler, FakeClock())


def test_create_update_delete_event_requests() -> None:
    """Task 4.1 check: method, path and body of each write; create returns the id as string."""
    seen: list[httpx.Request] = []

    def handler(req: httpx.Request) -> httpx.Response:
        seen.append(req)
        return httpx.Response(200, json=fixture("event.json") if req.method == "POST" else {})

    c = _event_client(handler)
    assert c.create_event({"name": "a"}) == "171571205"  # id in the recorded fixture
    c.update_event("987654", {"name": "b"})
    c.delete_event("987654")
    assert [(r.method, r.url.path) for r in seen] == [
        ("POST", "/api/v1/athlete/i1/events"),
        ("PUT", "/api/v1/athlete/i1/events/987654"),
        ("DELETE", "/api/v1/athlete/i1/events/987654"),
    ]
    assert json.loads(seen[0].content) == {"name": "a"}
    assert json.loads(seen[1].content) == {"name": "b"}


def test_event_404_on_update_and_delete() -> None:
    """Task 4.1 check."""
    c = _event_client(lambda r: httpx.Response(404))
    with pytest.raises(EventNotFound):
        c.update_event("1", {})
    with pytest.raises(EventNotFound):
        c.delete_event("1")
    with pytest.raises(IntervalsError) as e:
        c.create_event({})
    assert not isinstance(e.value, EventNotFound)


def test_event_write_401_is_auth_error() -> None:
    """Task 4.1 check."""
    with pytest.raises(IntervalsAuthError):
        _event_client(lambda r: httpx.Response(401)).create_event({})


def test_rate_limited_during_push() -> None:
    """spec: plan-push / Push requests follow the sync rules / Rate limited during push"""
    replies = iter([httpx.Response(429), httpx.Response(200, json={"id": 5})])
    seen: list[str] = []

    def handler(req: httpx.Request) -> httpx.Response:
        seen.append(req.method)
        return next(replies)

    clock = FakeClock()
    assert make(handler, clock).create_event({}) == "5"
    assert seen == ["POST", "POST"] and 30.0 in clock.sleeps


def test_failed_push_request_logged_without_key(caplog: pytest.LogCaptureFixture) -> None:
    """spec: plan-push / Push requests follow the sync rules /
    Failed push request logged without the key
    """
    c = _event_client(lambda r: httpx.Response(401))
    with caplog.at_level(logging.DEBUG), pytest.raises(IntervalsAuthError) as e:
        c.create_event({"name": "x"})
    text = caplog.text + str(e.value)
    assert "401" in text and "POST" in text
    assert KEY not in text and "authorization" not in text.lower() and "Basic" not in text


def test_streams_request_asks_for_running_dynamics() -> None:
    """spec: intervals-sync / Extended stream channels / Run streams with running dynamics"""
    seen: list[httpx.Request] = []

    def handler(r: httpx.Request) -> httpx.Response:
        seen.append(r)
        return httpx.Response(200, json=fixture("streams_run_dynamics.json"))

    streams = make(handler, FakeClock()).streams("i1")
    asked = set(seen[0].url.params["types"].split(","))
    assert {"grade_smooth", "stance_time", "stance_time_balance", "vertical_oscillation"} <= asked
    assert {"vertical_ratio", "step_length"} <= asked and "gap" not in asked
    assert "stance_time" in {s.type for s in streams}
