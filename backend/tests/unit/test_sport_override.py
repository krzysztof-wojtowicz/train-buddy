import json
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.db.engine import make_engine
from app.db.migrate import upgrade_to_head
from app.domain.feedback import set_name, set_sport_override
from app.domain.sports import set_mapping
from app.domain.training import Activity
from app.sync.store import rebuild_normalized, upsert_activity

FIXTURES = Path(__file__).parents[1] / "fixtures" / "intervals"
NOW = datetime(2026, 12, 19, tzinfo=UTC)


@pytest.fixture
def engine(tmp_path: Path) -> Iterator[Engine]:
    e = make_engine(tmp_path / "t.db")
    upgrade_to_head(e)
    yield e
    e.dispose()


@pytest.fixture
def run() -> dict[str, Any]:
    acts = json.loads((FIXTURES / "activities.json").read_text())
    base = next(a for a in acts if a["type"] == "VirtualRide")
    return {**base, "type": "Run"}


def _two_runs(engine: Engine, run: dict[str, Any]) -> None:
    with Session(engine) as s, s.begin():
        upsert_activity(s, run, NOW)
        upsert_activity(s, {**run, "id": "other-run"}, NOW)
        set_sport_override(s, s.get_one(Activity, run["id"]), "orienteering")


def test_override_takes_precedence_over_the_mapping(engine: Engine, run: dict[str, Any]) -> None:
    """spec: training-data / Sport resolved through the mapping /
    Override takes precedence over the mapping"""
    _two_runs(engine, run)
    with Session(engine) as s, s.begin():
        set_mapping(s, "intervals.icu", "Run", "trail_run")
    with Session(engine) as s:
        a = s.get_one(Activity, run["id"])
        assert (a.sport_key, a.mapped_sport_key) == ("orienteering", "trail_run")
        assert s.get_one(Activity, "other-run").sport_key == "trail_run"


def test_mapping_change_applies_only_without_override(engine: Engine, run: dict[str, Any]) -> None:
    """spec: training-data / Sport resolved through the mapping /
    Mapping change applies to stored activities"""
    _two_runs(engine, run)
    with Session(engine) as s, s.begin():
        set_mapping(s, "intervals.icu", "Run", "trail_run")
    with Session(engine) as s:
        assert s.get_one(Activity, "other-run").sport_key == "trail_run"
        assert s.get_one(Activity, run["id"]).sport_key == "orienteering"


def test_type_changed_at_the_source(engine: Engine, run: dict[str, Any]) -> None:
    """spec: training-data / Sport override survives source updates / Type changed at the source"""
    _two_runs(engine, run)
    with Session(engine) as s, s.begin():
        upsert_activity(s, {**run, "type": "TrailRun", "name": "renamed"}, NOW)
    with Session(engine) as s:
        a = s.get_one(Activity, run["id"])
        assert (a.sport_key, a.external_type, a.name) == ("orienteering", "TrailRun", "renamed")


def test_rebuild_keeps_override(engine: Engine, run: dict[str, Any], tmp_path: Path) -> None:
    """spec: training-data / Sport override survives source updates / Rebuild keeps override"""
    _two_runs(engine, run)
    with Session(engine) as s, s.begin():
        rebuild_normalized(s, tmp_path)
    with Session(engine) as s:
        assert s.get_one(Activity, run["id"]).sport_key == "orienteering"


def test_clear_override_keeps_row(engine: Engine, run: dict[str, Any]) -> None:
    """spec: activity-log / Change the sport of one activity / Clear override through the API
    (domain)
    """
    _two_runs(engine, run)
    with Session(engine) as s, s.begin():
        a = s.get_one(Activity, run["id"])
        set_sport_override(s, a, None)
        assert a.annotation is not None and a.sport_key == "run"


def test_unknown_sport_override_raises(engine: Engine, run: dict[str, Any]) -> None:
    """spec: activity-log / Change the sport of one activity / Unknown sport rejected (domain)"""
    with Session(engine) as s, s.begin():
        a = upsert_activity(s, run, NOW)
        with pytest.raises(KeyError):
            set_sport_override(s, a, "curling")


def test_rebuild_keeps_name_override(engine: Engine, run: dict[str, Any], tmp_path: Path) -> None:
    """spec: training-data / Name override is user data / Rebuild keeps the name override"""
    with Session(engine) as s, s.begin():
        set_name(s, upsert_activity(s, run, NOW), "Mine")
        rebuild_normalized(s, tmp_path)
    with Session(engine) as s:
        a = s.get_one(Activity, run["id"])
        assert a.annotation is not None and a.annotation.name == "Mine"
