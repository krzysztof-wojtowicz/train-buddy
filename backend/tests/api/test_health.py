import sqlite3

from fastapi.testclient import TestClient

from app import __version__
from app.core.config import Settings
from app.main import create_app


def test_health_healthy_service(client: TestClient, settings: Settings) -> None:
    """spec: service-operations / Health endpoint / Healthy service"""
    with sqlite3.connect(settings.db_path) as db:
        db.execute("CREATE TABLE alembic_version (version_num TEXT)")
        db.execute("INSERT INTO alembic_version VALUES ('abc123')")
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"version": __version__, "database": "ok", "schema_revision": "abc123"}


def test_health_database_unavailable(client: TestClient, settings: Settings) -> None:
    """spec: service-operations / Health endpoint / Database unavailable"""
    settings.db_path.mkdir()  # a directory in place of the DB file cannot be opened
    r = client.get("/api/health")
    assert r.status_code == 503
    assert r.json()["database"] == "error"


def test_health_missing_data_dir_is_503(settings: Settings) -> None:
    """spec: service-operations / Health endpoint / Database unavailable"""
    with TestClient(create_app(settings)) as c:  # data dir never created
        assert c.get("/api/health").status_code == 503


def test_health_before_migrations(client: TestClient, settings: Settings) -> None:
    """spec: service-operations / Health endpoint / Healthy service"""
    sqlite3.connect(settings.db_path).close()  # empty DB file, no alembic_version yet
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["schema_revision"] is None


def test_health_missing_db_not_created(client: TestClient, settings: Settings) -> None:
    """spec: service-operations / Health endpoint / Database unavailable"""
    assert client.get("/api/health").status_code == 503
    assert not settings.db_path.exists()
