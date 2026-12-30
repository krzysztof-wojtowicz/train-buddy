import time
from collections.abc import Iterator
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.config import Settings
from app.integrations.intervals import IntervalsClient
from app.main import create_app
from tests.unit.test_sync_service import FakeIntervals


@pytest.fixture
def configured(tmp_path: Path, settings: Settings) -> Settings:
    return settings.model_copy(
        update={"intervals_athlete_id": "i1", "intervals_api_key": SecretStr("sekret-key")}
    )


@pytest.fixture
def synced(configured: Settings) -> Iterator[tuple[TestClient, FakeIntervals]]:
    server = FakeIntervals()
    client = IntervalsClient(
        "i1", SecretStr("sekret-key"), transport=httpx.MockTransport(server), sleep=lambda s: None
    )
    with TestClient(create_app(configured, client)) as c:
        yield c, server


def _wait_idle(c: TestClient) -> dict[str, object]:
    for _ in range(200):
        body = c.get("/api/sync/status").json()
        if body["initial_complete"] and not body["running"]:
            return body  # type: ignore[no-any-return]
        time.sleep(0.05)
    raise AssertionError("sync did not finish")


def test_credentials_missing_no_worker(client: TestClient) -> None:
    """spec: intervals-sync / Credentials from local configuration / Credentials missing"""
    body = client.get("/api/sync/status").json()
    assert body["configured"] is False
    assert client.post("/api/sync").status_code == 409
    assert client.app.state.worker is None  # type: ignore[attr-defined]


def test_credentials_configured_first_sync_starts(
    synced: tuple[TestClient, FakeIntervals],
) -> None:
    """spec: intervals-sync / Credentials from local configuration / Credentials configured

    spec: plan-push / Push only in production / Sync from a development instance
    """
    c, _ = synced
    assert c.app.state.settings.env == "dev"  # type: ignore[attr-defined]
    body = _wait_idle(c)
    assert body["configured"] is True
    assert body["activity_count"] == 9


def test_status_does_not_reveal_key(synced: tuple[TestClient, FakeIntervals]) -> None:
    """spec: intervals-sync / API key is never exposed / Status does not reveal the key"""
    c, _ = synced
    _wait_idle(c)
    assert "sekret-key" not in c.get("/api/sync/status").text


def test_manual_trigger(synced: tuple[TestClient, FakeIntervals]) -> None:
    """spec: intervals-sync / Periodic polling / Manual trigger"""
    c, _ = synced
    _wait_idle(c)
    r = c.post("/api/sync")
    assert (r.status_code, r.json()) == (202, {"status": "started"})
