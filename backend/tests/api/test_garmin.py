from collections.abc import Callable
from datetime import date

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.config import Settings
from app.integrations.garmin import GarminClient
from app.integrations.intervals import IntervalsClient
from app.main import create_app
from tests.api.test_performance import garmin as garmin_day
from tests.api.test_performance import seed


def wait_until(check: Callable[[], bool]) -> None:
    # the worker thread has no hook to wait on; each poll is a request, not a sleep
    for _ in range(3000):
        if check():
            return
    raise AssertionError("condition not met")


def intervals() -> IntervalsClient:
    def handle(r: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=[] if r.url.path.endswith(("s", ".json")) else {})

    return IntervalsClient("i1", SecretStr("k"), httpx.MockTransport(handle), sleep=lambda s: None)


def configured(settings: Settings, **kw: object) -> Settings:
    return settings.model_copy(
        update={"intervals_athlete_id": "i1", "intervals_api_key": SecretStr("k"), **kw}
    )


@pytest.mark.parametrize("key", [{}, {"garmin_api_key": SecretStr("")}], ids=["unset", "empty"])
def test_no_key(settings: Settings, key: dict[str, SecretStr]) -> None:
    """spec: garmin-sync / Garmin key from local configuration / No key"""
    seen: list[httpx.Request] = []

    def handle(r: httpx.Request) -> httpx.Response:
        seen.append(r)
        return httpx.Response(500)

    garmin = GarminClient(SecretStr("unused"), httpx.MockTransport(handle))
    app = create_app(configured(settings, **key), client=intervals(), garmin=garmin)
    with TestClient(app) as c:
        wait_until(lambda: c.get("/api/sync/status").json()["last_success_at"] is not None)
        assert c.get("/api/sync/status").json()["garmin"]["configured"] is False
    assert seen == []


def test_garmin_down(settings: Settings) -> None:
    """spec: garmin-sync / Garmin failures stay isolated / Garmin down"""
    garmin = GarminClient(
        SecretStr("key-SECRET"),
        httpx.MockTransport(lambda r: httpx.Response(503, text="key-SECRET")),
        sleep=lambda s: None,
    )
    s = configured(settings, garmin_api_key=SecretStr("key-SECRET"))
    with TestClient(create_app(s, client=intervals(), garmin=garmin)) as c:
        wait_until(lambda: c.get("/api/sync/status").json()["garmin"]["last_error"] is not None)
        seed(c, garmin_day(date.today(), 51, None))  # after the pass: a second writer would clash
        r = c.get("/api/sync/status")
        body = r.json()
        assert body["garmin"]["configured"] is True
        assert body["garmin"]["last_error"] == "Garmin answered 503"
        assert body["last_error"] is None and body["last_success_at"] is not None
        assert "SECRET" not in r.text
        perf = c.get("/api/performance", params={"today": str(date.today())}).json()
        assert perf["vo2max_run"]["value"] == 51
