from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.engine import make_engine
from app.db.migrate import MIGRATIONS_DIR, upgrade_to_head
from app.domain.plan import PlannedWorkout


def _upgrade(engine: Any, rev: str) -> None:
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = engine
    command.upgrade(cfg, rev)


def test_fresh_db_has_plan_tables(tmp_path: Path) -> None:
    """Task 1.2 check."""
    engine = make_engine(tmp_path / "t.db")
    upgrade_to_head(engine)
    assert {"planned_workout", "plan_week_push"} <= set(inspect(engine).get_table_names())
    with engine.connect() as c:
        assert c.execute(text("SELECT version_num FROM alembic_version")).scalar() == "0011"


def test_upgrade_from_0007_keeps_activities(tmp_path: Path) -> None:
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    _upgrade(engine, "0007")
    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO activity (id, source, external_type, start_time, utc_offset_s,"
                " name, raw_json, detail_status, detail_attempts, fetched_at) VALUES"
                " ('a1', 'intervals.icu', 'x', '2026-01-01', 0, '', '{}', 'pending', 0,"
                " '2026-01-01')"
            )
        )
    _upgrade(engine, "head")
    with engine.connect() as c:
        assert c.execute(text("SELECT id FROM activity")).scalars().all() == ["a1"]


def test_unknown_sport_key_rejected(tmp_path: Path) -> None:
    engine = make_engine(tmp_path / "t.db")
    upgrade_to_head(engine)
    now = datetime.now(UTC)
    with Session(engine) as s, pytest.raises(IntegrityError):
        s.add(
            PlannedWorkout(
                date=date(2026, 12, 22),
                sport_key="nope",
                name="x",
                created_at=now,
                updated_at=now,
            )
        )
        s.commit()
