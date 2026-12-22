import json
from pathlib import Path
from typing import Any

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text

from app.db.migrate import MIGRATIONS_DIR

PAYLOADS = {
    "w": {"device_name": "Garmin Forerunner 965", "source": "GARMIN_CONNECT"},
    "b": {"device_name": "Garmin Edge 840", "source": "GARMIN_CONNECT"},
    "z": {"source": "ZWIFT"},
    "o": {"source": "STRAVA"},
    "e": {"device_name": "", "source": "STRAVA"},
}


def _upgrade(engine: Any, rev: str) -> None:
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = engine
    command.upgrade(cfg, rev)


def test_existing_activities_get_device_and_defaults(tmp_path: Path) -> None:
    """spec: training-data / Recording device (existing activities filled on upgrade)"""
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    _upgrade(engine, "0010")
    with engine.begin() as c:
        for id_, p in PAYLOADS.items():
            c.execute(
                text(
                    "INSERT INTO activity (id, source, external_type, start_time, utc_offset_s,"
                    " name, raw_json, detail_status, detail_attempts, fetched_at) VALUES"
                    " (:id, 'intervals.icu', 'x', '2026-01-01', 0, '', :raw, 'pending', 0,"
                    " '2026-01-01')"
                ),
                {"id": id_, "raw": json.dumps(p)},
            )
        c.execute(text("INSERT INTO activity_annotation (activity_id) VALUES ('w')"))
    _upgrade(engine, "head")
    with engine.connect() as c:
        rows = c.execute(
            text(
                "SELECT id, device_name, device_kind, streams_version, laps_status"
                " FROM activity ORDER BY id"
            )
        ).fetchall()
        hidden = c.execute(text("SELECT hidden FROM activity_annotation")).scalar()
    assert rows == [
        ("b", "Garmin Edge 840", "bike_computer", 0, None),
        ("e", None, "other", 0, None),
        ("o", None, "other", 0, None),
        ("w", "Garmin Forerunner 965", "watch", 0, None),
        ("z", None, "zwift", 0, None),
    ]
    assert hidden == 0
