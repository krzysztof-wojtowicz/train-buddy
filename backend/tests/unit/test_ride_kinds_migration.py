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


def _mapped(engine: Engine, external_type: str) -> str:
    with engine.connect() as c:
        return c.execute(
            text("SELECT sport_key FROM sport_mapping WHERE external_type = :t"),
            {"t": external_type},
        ).scalar_one()


def test_gravel_ride_after_upgrade(tmp_path: Path) -> None:
    """spec: sport-catalog / Ride kind and yoga mappings / Gravel ride after upgrade"""
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    _upgrade(engine, "0009")
    assert _mapped(engine, "GravelRide") == "ride"
    _upgrade(engine, "head")
    assert _mapped(engine, "GravelRide") == "gravel_ride"
    assert _mapped(engine, "MountainBikeRide") == "mtb_ride"
    assert _mapped(engine, "Yoga") == "yoga"


def test_user_mapping_kept(tmp_path: Path) -> None:
    """spec: sport-catalog / Ride kind and yoga mappings / User mapping kept"""
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    _upgrade(engine, "0009")
    with engine.begin() as c:
        c.execute(
            text("UPDATE sport_mapping SET sport_key = 'strength' WHERE external_type = 'Yoga'")
        )
    _upgrade(engine, "head")
    assert _mapped(engine, "Yoga") == "strength"


def test_override_kept(tmp_path: Path) -> None:
    """spec: sport-catalog / Ride kind and yoga mappings / Override kept"""
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    _upgrade(engine, "0009")
    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO activity (id, source, external_type, start_time, utc_offset_s,"
                " name, raw_json, detail_status, detail_attempts, fetched_at) VALUES"
                " ('a1', 'intervals.icu', 'MountainBikeRide', '2026-01-01', 0, '', '{}',"
                " 'pending', 0, '2026-01-01')"
            )
        )
        c.execute(
            text("INSERT INTO activity_annotation (activity_id, sport_key) VALUES ('a1', 'ride')")
        )
    _upgrade(engine, "head")
    with engine.connect() as c:
        assert c.execute(text("SELECT sport_key FROM activity_annotation")).scalar_one() == "ride"
