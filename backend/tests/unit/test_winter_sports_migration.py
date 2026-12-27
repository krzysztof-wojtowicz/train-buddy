from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, text
from sqlalchemy.exc import IntegrityError

from app.db.engine import make_engine
from app.db.migrate import MIGRATIONS_DIR


def _config(engine: Engine) -> Config:
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = engine
    return cfg


def _upgrade(engine: Engine, rev: str) -> None:
    command.upgrade(_config(engine), rev)


def _downgrade(engine: Engine, rev: str) -> None:
    command.downgrade(_config(engine), rev)


def _map(engine: Engine, external_type: str, sport: str, auto: int) -> None:
    with engine.begin() as c:
        c.execute(
            text(
                "INSERT OR REPLACE INTO sport_mapping (source, external_type, sport_key, auto) "
                "VALUES ('intervals.icu', :t, :k, :a)"
            ),
            {"t": external_type, "k": sport, "a": auto},
        )


def _count(engine: Engine, what: str) -> int:
    with engine.connect() as c:
        return int(c.execute(text(f"SELECT count(*) FROM {what}")).scalar_one())


def _mapping(engine: Engine, external_type: str) -> tuple[str, int]:
    with engine.connect() as c:
        row = c.execute(
            text("SELECT sport_key, auto FROM sport_mapping WHERE external_type = :t"),
            {"t": external_type},
        ).one()
        return row[0], row[1]


def test_stored_activity_moves_to_nordic_ski(tmp_path: Path) -> None:
    """spec: sport-catalog / Winter sport mappings / Stored activity"""
    engine = make_engine(tmp_path / "t.db")
    _upgrade(engine, "0019")
    _map(engine, "NordicSki", "other", 1)
    _upgrade(engine, "head")
    assert _mapping(engine, "NordicSki") == ("nordic_ski", 0)
    assert _mapping(engine, "IceSkate") == ("ice_skating", 0)


@pytest.mark.parametrize("sport", ["mobility", "other"])
def test_user_mapping_kept(tmp_path: Path, sport: str) -> None:
    """spec: sport-catalog / Winter sport mappings / User mapping kept"""
    engine = make_engine(tmp_path / "t.db")
    _upgrade(engine, "0019")
    _map(engine, "IceSkate", sport, 0)
    _upgrade(engine, "head")
    assert _mapping(engine, "IceSkate") == (sport, 0)
    _downgrade(engine, "0019")
    assert _mapping(engine, "IceSkate") == (sport, 0)


def test_downgrade_returns_mappings_to_other_and_can_be_redone(tmp_path: Path) -> None:
    engine = make_engine(tmp_path / "t.db")
    _upgrade(engine, "head")
    _downgrade(engine, "0019")
    assert _mapping(engine, "NordicSki") == ("other", 1)
    assert _count(engine, "sport WHERE family = 'winter'") == 0
    _upgrade(engine, "head")
    assert _mapping(engine, "NordicSki") == ("nordic_ski", 0)


def test_downgrade_with_a_winter_sport_in_use_changes_nothing(tmp_path: Path) -> None:
    engine = make_engine(tmp_path / "t.db")
    _upgrade(engine, "head")
    _map(engine, "Workout", "ice_skating", 0)  # a user's own reference
    with pytest.raises(IntegrityError):
        _downgrade(engine, "0019")
    assert _mapping(engine, "NordicSki") == ("nordic_ski", 0)
    assert _count(engine, "sport WHERE family = 'winter'") == 2
    assert _count(engine, "alembic_version WHERE version_num = '0020'") == 1
