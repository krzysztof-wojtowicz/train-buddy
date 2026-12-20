from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, create_engine, text

from app.db.migrate import MIGRATIONS_DIR


def _upgrade(engine: Engine, rev: str) -> None:
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = engine
    command.upgrade(cfg, rev)


def _mappings(engine: Engine) -> dict[str, tuple[str, int]]:
    with engine.connect() as c:
        rows = c.execute(text("SELECT external_type, sport_key, auto FROM sport_mapping"))
        return {r[0]: (r[1], r[2]) for r in rows}


def test_padel_and_golf_defaults_replace_auto_rows_only(tmp_path: Path) -> None:
    """design D11: migration maps padel and disc golf, updates auto rows, keeps user overrides."""
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    _upgrade(engine, "0003")
    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO sport_mapping VALUES "
                "('intervals.icu','Padel','other',1), ('intervals.icu','Golf','run',0), "
                "('intervals.icu','Hike','other',1)"
            )
        )
    _upgrade(engine, "head")
    m = _mappings(engine)
    assert m["Padel"] == ("padel", 0)  # auto row updated
    assert m["Golf"] == ("run", 0)  # user override survives
    assert m["Hike"] == ("other", 1)  # untouched


def test_defaults_inserted_on_fresh_database(tmp_path: Path) -> None:
    """design D11: new defaults resolve to the right sports."""
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    _upgrade(engine, "head")
    m = _mappings(engine)
    assert m["Padel"] == ("padel", 0)
    assert m["Golf"] == ("disc_golf", 0)
