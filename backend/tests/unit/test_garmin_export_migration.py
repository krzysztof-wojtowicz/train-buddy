import json
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text

from app.db.migrate import MIGRATIONS_DIR

PAYLOADS = [
    {"id": "2022-01-01", "restingHR": 58, "tempRestingHR": True, "weight": 65, "tempWeight": True}
    | {"steps": 9812, "floorsClimbed": 12},
    {"id": "2022-01-02", "restingHR": 47, "tempRestingHR": False, "weight": 64.5},
]


def test_stored_placeholder_corrected(tmp_path: Path) -> None:
    """spec: training-data / Temporary source values are not measurements / Stored placeholder
    corrected"""
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = engine
    command.upgrade(cfg, "0026")
    with engine.begin() as c:
        for p in PAYLOADS:
            c.execute(
                text(
                    "INSERT INTO wellness_daily (date, resting_hr, weight_kg, raw_json, fetched_at)"
                    " VALUES (:d, :r, :w, :raw, '2026-01-01')"
                ),
                {"d": p["id"], "r": p["restingHR"], "w": p["weight"], "raw": json.dumps(p)},
            )
    command.upgrade(cfg, "0027")
    query = "SELECT resting_hr, weight_kg, steps, floors FROM wellness_daily ORDER BY date"
    with engine.connect() as c:
        assert c.execute(text(query)).fetchall() == [(None, None, 9812, 12), (47, 64.5, None, None)]
    command.downgrade(cfg, "0026")
    with engine.connect() as c:
        rows = c.execute(text("SELECT resting_hr, weight_kg FROM wellness_daily ORDER BY date"))
        assert rows.fetchall() == [(58, 65), (47, 64.5)]
    assert not inspect(engine).has_table("garmin_export_day")
