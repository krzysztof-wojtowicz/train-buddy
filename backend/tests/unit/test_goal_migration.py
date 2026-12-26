from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect, text

from app.db.engine import make_engine
from app.db.migrate import MIGRATIONS_DIR, upgrade_to_head


def test_upgrade_from_0018_adds_the_tables_and_keeps_data(tmp_path: Path) -> None:
    """spec: athlete-notes / Notes text (user data tables, added without touching stored data)"""
    engine = make_engine(tmp_path / "t.db")
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = engine
    command.upgrade(cfg, "0018")
    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO season_event (type, name, start_date, end_date, created_at,"
                " updated_at) VALUES ('trip', 'Alps', '2027-01-01', '2027-01-02',"
                " '2026-12-01', '2026-12-01')"
            )
        )

    upgrade_to_head(engine)

    assert {"athlete_notes", "goal"} <= set(inspect(engine).get_table_names())
    with engine.begin() as c:
        assert c.execute(text("SELECT name FROM season_event")).scalar() == "Alps"
        c.execute(
            text(
                "INSERT INTO goal (type, name, event_id, created_at, updated_at)"
                " VALUES ('other', 'x', 1, '2026-12-01', '2026-12-01')"
            )
        )
        c.execute(text("DELETE FROM season_event"))
        # a deleted event leaves the goal, unlinked
        assert c.execute(text("SELECT status, event_id FROM goal")).one() == ("active", None)
