import json
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.engine import make_engine
from app.db.migrate import MIGRATIONS_DIR, upgrade_to_head
from app.domain.plan import PlannedWorkout, week_push_state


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
        assert c.execute(text("SELECT version_num FROM alembic_version")).scalar() == "0030"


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


def _downgrade(engine: Any, rev: str) -> None:
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = engine
    command.downgrade(cfg, rev)


def _seed_0012(engine: Any) -> None:
    _upgrade(engine, "0012")
    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO planned_workout (date, sport_key, name, description, revision,"
                " event_id, pushed_revision, pushed_date, deleted, created_at, updated_at)"
                " VALUES ('2026-12-22', 'run', 'x', '- 1h Z2', 3, 'e1', 3, '2026-12-22', 0,"
                " '2026-12-01', '2026-12-01')"
            )
        )
        c.execute(text("INSERT INTO plan_week_push VALUES ('2026-12-21', '2026-12-20')"))


def test_description_migrated_to_note(tmp_path: Path) -> None:
    """spec: training-plan / Text workouts moved to the note / Description migrated"""
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    _seed_0012(engine)
    upgrade_to_head(engine)
    with engine.connect() as c:
        row = c.execute(text("SELECT note, steps, revision FROM planned_workout")).one()
        assert row == ("- 1h Z2", "[]", 3)
    with Session(engine) as s:
        assert (
            week_push_state(
                list(s.scalars(select(PlannedWorkout))), date(2026, 12, 21), date(2026, 12, 21)
            )
            == "pushed"
        )
    assert "description" not in {c["name"] for c in inspect(engine).get_columns("planned_workout")}
    assert "workout_template" in inspect(engine).get_table_names()


def test_downgrade_restores_description(tmp_path: Path) -> None:
    """spec: training-plan / Text workouts moved to the note (downgrade restores description)"""
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    _seed_0012(engine)
    upgrade_to_head(engine)
    _downgrade(engine, "0012")
    with engine.connect() as c:
        assert c.execute(text("SELECT description FROM planned_workout")).scalar() == "- 1h Z2"
    assert "workout_template" not in inspect(engine).get_table_names()


def test_percent_target_dropped(tmp_path: Path) -> None:
    """spec: training-plan / Manual values removed / Percent target dropped"""
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    _upgrade(engine, "0013")
    pct = {"kind": "step", "type": "interval", "length": {"unit": "s", "value": 60}}
    steps = [
        {**pct, "target": {"kind": "power", "mode": "percent", "low": 95, "high": None}},
        {**pct, "press_lap": True, "target": {"kind": "hr", "mode": "zone", "low": 2, "high": 3}},
        {"kind": "repeat", "count": 2, "steps": [{**pct, "press_lap": False}]},
    ]
    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO planned_workout (date, sport_key, name, steps, revision, deleted,"
                " manual_load, created_at, updated_at) VALUES ('2026-12-22', 'run', 'x', :s, 3, 0,"
                " 50, '2026-12-01', '2026-12-01')"
            ),
            {"s": json.dumps(steps)},
        )
        c.execute(
            text(
                "INSERT INTO workout_template (sport_key, name, steps, manual_load, created_at)"
                " VALUES ('run', 't', :s, 50, '2026-12-01')"
            ),
            {"s": json.dumps(steps)},
        )
    _upgrade(engine, "head")
    with engine.connect() as c:
        raw, rev = c.execute(text("SELECT steps, revision FROM planned_workout")).one()
        assert json.loads(c.execute(text("SELECT steps FROM workout_template")).scalar_one()) == (
            json.loads(raw)
        )
    got = json.loads(raw)
    assert rev == 3
    assert got[0]["target"] is None
    assert got[1]["length"] == {"unit": "lap"} and "press_lap" not in got[1]
    assert got[1]["target"] == {"kind": "hr", "mode": "zone", "low": 2, "high": None}
    assert got[2]["steps"][0] == pct
    for table in ("planned_workout", "workout_template"):
        cols = {c["name"] for c in inspect(engine).get_columns(table)}
        assert not {"manual_duration_s", "manual_load"} & cols


def test_steps_v2_downgrade(tmp_path: Path) -> None:
    """spec: training-plan / Manual values removed (downgrade re-adds empty manual columns)"""
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    _seed_0012(engine)
    upgrade_to_head(engine)
    _downgrade(engine, "0013")
    for table in ("planned_workout", "workout_template"):
        assert {"manual_duration_s", "manual_load"} <= {
            c["name"] for c in inspect(engine).get_columns(table)
        }
    with engine.connect() as c:
        assert c.execute(text("SELECT note, manual_load FROM planned_workout")).one() == (
            "- 1h Z2",
            None,
        )
