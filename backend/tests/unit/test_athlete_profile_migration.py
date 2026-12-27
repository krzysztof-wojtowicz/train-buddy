from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect, text

from app.db.engine import make_engine
from app.db.migrate import MIGRATIONS_DIR, upgrade_to_head


def test_upgrade_from_0023_adds_the_table_and_keeps_data(tmp_path: Path) -> None:
    """spec: settings / Athlete profile (user data, added without touching stored data)"""
    engine = make_engine(tmp_path / "t.db")
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = engine
    command.upgrade(cfg, "0023")
    with engine.begin() as c:
        c.execute(
            text("INSERT INTO athlete_notes (id, text, updated_at) VALUES (1, 'x', '2026-12-01')")
        )

    upgrade_to_head(engine)

    assert "athlete_profile" in inspect(engine).get_table_names()
    with engine.begin() as c:
        assert c.execute(text("SELECT text FROM athlete_notes")).scalar() == "x"
