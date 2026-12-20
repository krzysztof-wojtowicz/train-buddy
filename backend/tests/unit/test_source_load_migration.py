import json
from pathlib import Path
from typing import Any

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text

from app.db.migrate import MIGRATIONS_DIR
from app.domain.training import activity_from_payload

FIXTURES = Path(__file__).parents[1] / "fixtures" / "intervals"


def _upgrade(engine: Any, rev: str) -> None:
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = engine
    command.upgrade(cfg, rev)


def test_existing_activities_filled_on_upgrade(tmp_path: Path) -> None:
    """spec: training-data / Source training load / Existing activities filled on upgrade"""
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    _upgrade(engine, "0006")
    payloads = json.loads((FIXTURES / "activities.json").read_text())
    payloads.append({**payloads[0], "id": "nol", "icu_training_load": None})
    payloads.append({**payloads[0], "id": "str", "icu_training_load": "9"})
    payloads.append({**payloads[0], "id": "src", "icu_training_load": 7, "power_load": 1})
    with engine.begin() as c:
        for p in payloads:
            c.execute(
                text(
                    "INSERT INTO activity (id, source, external_type, start_time, utc_offset_s,"
                    " name, source_rpe, source_feel, raw_json, detail_status, detail_attempts,"
                    " fetched_at) VALUES (:id, 'intervals.icu', 'x', '2026-01-01', 0, '', NULL,"
                    " NULL, :raw, 'pending', 0, '2026-01-01')"
                ),
                {"id": p["id"], "raw": json.dumps(p)},
            )
    _upgrade(engine, "head")
    with engine.connect() as c:
        rows = c.execute(
            text("SELECT id, source_load, source_load_method FROM activity")
        ).fetchall()
    assert len(rows) == len(payloads)
    by_id = {p["id"]: p for p in payloads}
    for id_, load, method in rows:
        a = activity_from_payload(by_id[id_])
        assert (load, method) == (a["source_load"], a["source_load_method"])
