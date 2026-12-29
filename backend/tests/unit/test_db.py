import sqlite3
from concurrent.futures import ThreadPoolExecutor, wait
from datetime import UTC, date, datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.engine import make_engine, read_session
from app.db.migrate import MIGRATIONS_DIR, upgrade_to_head
from app.domain.check_in import CheckIn
from app.main import create_app


def test_pragmas_active(tmp_path: Path) -> None:
    """spec: data-store / Single-file relational database / Database created on first start"""
    with make_engine(tmp_path / "t.db").connect() as c:
        assert c.execute(text("PRAGMA journal_mode")).scalar() == "wal"
        assert c.execute(text("PRAGMA foreign_keys")).scalar() == 1


def test_foreign_key_violation_rejected(tmp_path: Path) -> None:
    """spec: data-store / Single-file relational database / Foreign key violation rejected"""
    engine = make_engine(tmp_path / "t.db")
    with engine.begin() as c:
        c.execute(text("CREATE TABLE p (id INTEGER PRIMARY KEY)"))
        c.execute(text("CREATE TABLE c (p_id INTEGER REFERENCES p(id))"))
    with pytest.raises(IntegrityError), engine.begin() as c:
        c.execute(text("INSERT INTO c VALUES (1)"))
    with engine.connect() as c:
        assert c.execute(text("SELECT count(*) FROM c")).scalar() == 0


def test_error_text_holds_no_values(tmp_path: Path) -> None:
    """spec: notifications / Private notifications / Failed send in the log (a failed write)"""
    with pytest.raises(OperationalError) as e, make_engine(tmp_path / "t.db").begin() as c:
        c.execute(text("INSERT INTO missing VALUES (:v)"), {"v": "SECRET"})
    assert "SECRET" not in str(e.value)


def test_fresh_start_creates_db_at_head(settings: Settings) -> None:
    """spec: data-store / Single-file relational database / Database created on first start"""
    assert not settings.data_dir.exists()
    with TestClient(create_app(settings)):
        pass
    with sqlite3.connect(settings.db_path) as db:
        assert db.execute("SELECT version_num FROM alembic_version").fetchone() == ("0025",)


def _scripts(tmp_path: Path, bad: bool) -> Path:
    d = tmp_path / "mig"
    (d / "versions").mkdir(parents=True)
    (d / "env.py").write_text((MIGRATIONS_DIR / "env.py").read_text())
    (d / "versions" / "a.py").write_text(
        'revision = "a"\ndown_revision = None\n'
        "from alembic import op\n"
        'def upgrade(): op.execute("CREATE TABLE a (id INTEGER)")\n'
    )
    if bad:
        (d / "versions" / "b.py").write_text(
            'revision = "b"\ndown_revision = "a"\n'
            "from alembic import op\n"
            "def upgrade():\n"
            '    op.execute("CREATE TABLE b (id INTEGER)")\n'
            '    raise RuntimeError("boom")\n'
        )
    return d


def test_upgrade_applies_pending_in_order(tmp_path: Path) -> None:
    """spec: data-store / Versioned schema migrations / Upgrade applies pending migrations"""
    engine = make_engine(tmp_path / "t.db")
    upgrade_to_head(engine, _scripts(tmp_path, bad=False))
    (tmp_path / "mig" / "versions" / "c.py").write_text(
        'revision = "c"\ndown_revision = "a"\n'
        "from alembic import op\n"
        'def upgrade(): op.execute("CREATE TABLE c (id INTEGER)")\n'
    )
    upgrade_to_head(engine, tmp_path / "mig")
    with engine.connect() as c:
        assert c.execute(text("SELECT version_num FROM alembic_version")).scalar() == "c"
        assert (
            c.execute(text("SELECT count(*) FROM sqlite_master WHERE name IN ('a','c')")).scalar()
            == 2
        )


def test_failed_migration_blocks_startup(tmp_path: Path) -> None:
    """spec: data-store / Versioned schema migrations / Failed migration blocks startup"""
    engine = make_engine(tmp_path / "t.db")
    with pytest.raises(RuntimeError, match="boom"):
        upgrade_to_head(engine, _scripts(tmp_path, bad=True))
    with engine.connect() as c:
        assert c.execute(text("SELECT version_num FROM alembic_version")).scalar() == "a"
        assert c.execute(text("SELECT count(*) FROM sqlite_master WHERE name='b'")).scalar() == 0


def test_startup_raises_when_migration_fails(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    """spec: data-store / Versioned schema migrations / Failed migration blocks startup"""

    def boom(*_: object) -> None:
        raise RuntimeError("boom")

    monkeypatch.setattr("app.main.upgrade_to_head", boom)
    with pytest.raises(RuntimeError, match="boom"), TestClient(create_app(settings)):
        pass


def test_restart_is_idempotent_and_keeps_data(settings: Settings) -> None:
    """spec: data-store / Versioned schema migrations / Upgrade applies pending migrations"""
    with TestClient(create_app(settings)) as c:
        with c.app.state.engine.begin() as conn:  # type: ignore[attr-defined]
            conn.execute(text("CREATE TABLE keep (id INTEGER)"))
            conn.execute(text("INSERT INTO keep VALUES (7)"))
    with TestClient(create_app(settings)) as c:
        assert c.get("/api/health").json()["schema_revision"] == "0025"
        with c.app.state.engine.connect() as conn:  # type: ignore[attr-defined]
            assert conn.execute(text("SELECT id FROM keep")).scalar() == 7


DAY = date(2026, 12, 22)


def _check_in(day: date, note: str = "") -> CheckIn:
    return CheckIn(date=day, note=note, updated_at=datetime.now(UTC))


def test_save_during_a_sync(tmp_path: Path) -> None:
    """spec: data-store / Concurrent writes wait / Save during a sync"""
    engine = make_engine(tmp_path / "t.db")
    upgrade_to_head(engine)

    def sync() -> None:
        with Session(engine) as s, s.begin():
            s.add(_check_in(date(2026, 12, 21), "sync"))

    with ThreadPoolExecutor(1) as pool:
        with Session(engine) as save, save.begin():
            assert save.get(CheckIn, DAY) is None
            other = pool.submit(sync)
            wait([other], timeout=0.1)  # without the lock it commits here and the save fails
            save.add(_check_in(DAY, "save"))
        other.result()
    with read_session(engine) as s:
        assert s.scalars(text("SELECT note FROM check_in ORDER BY date")).all() == ["sync", "save"]


@pytest.mark.parametrize("path", [f"check-in/{DAY}", "sync/status", "health"])
def test_read_during_a_write(client: TestClient, path: str) -> None:
    """spec: data-store / Concurrent writes wait / Read during a write"""
    before = client.get(f"/api/{path}").json()
    with Session(client.app.state.engine) as s, s.begin():  # type: ignore[attr-defined]
        s.add(_check_in(DAY, "not committed"))
        s.flush()
        r = client.get(f"/api/{path}")
    assert r.status_code == 200 and r.json() == before


def test_write_in_a_read_only_session_fails(tmp_path: Path) -> None:
    """spec: data-store / Concurrent writes wait (a write marked as a read cannot go unnoticed)"""
    engine = make_engine(tmp_path / "t.db")
    upgrade_to_head(engine)
    with read_session(engine) as s, pytest.raises(OperationalError, match="readonly"):
        s.add(_check_in(DAY))
        s.flush()
    with Session(engine) as s, s.begin():  # the same pooled connection writes again
        s.add(_check_in(DAY))
