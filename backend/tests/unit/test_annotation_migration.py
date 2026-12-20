import json
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text

from app.db.migrate import MIGRATIONS_DIR


def _upgrade(engine: object, rev: str) -> None:
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = engine
    command.upgrade(cfg, rev)


def test_backfill_fills_source_values_from_raw_json(tmp_path: Path) -> None:
    """spec: training-data / Source subjective values / Source RPE and feel stored (migration)"""
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    _upgrade(engine, "0004")
    rows = [
        ("a", {"icu_rpe": 6, "feel": 2}),
        ("b", {"icu_rpe": None}),
        ("c", {"icu_rpe": 11, "feel": 2.5}),
    ]
    with engine.begin() as c:
        for id_, raw in rows:
            c.execute(
                text(
                    "INSERT INTO activity (id, source, external_type, start_time, utc_offset_s,"
                    " name, raw_json, fetched_at) VALUES (:id, 'intervals.icu', 'Run',"
                    " '2026-12-01 10:00:00', 0, '', :raw, '2026-12-01 10:00:00')"
                ),
                {"id": id_, "raw": json.dumps(raw)},
            )
    _upgrade(engine, "head")
    with engine.connect() as c:
        got = dict(
            (r[0], (r[1], r[2]))
            for r in c.execute(text("SELECT id, source_rpe, source_feel FROM activity"))
        )
    assert got == {"a": (6, 4), "b": (None, None), "c": (None, None)}
