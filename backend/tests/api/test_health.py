from fastapi.testclient import TestClient

from app import __version__
from app.core.config import Settings
from app.db.engine import make_engine


def test_health_healthy_service(client: TestClient) -> None:
    """spec: service-operations / Health endpoint / Healthy service"""
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"version": __version__, "database": "ok", "schema_revision": "0015"}


def test_health_database_unavailable(client: TestClient, settings: Settings) -> None:
    """spec: service-operations / Health endpoint / Database unavailable"""
    bad = settings.data_dir / "dir.db"
    bad.mkdir()  # a directory in place of the DB file cannot be opened
    client.app.state.engine = make_engine(bad)  # type: ignore[attr-defined]
    r = client.get("/api/health")
    assert r.status_code == 503
    assert r.json()["database"] == "error"
