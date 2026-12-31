import gzip
import json
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

from app.db.engine import make_engine
from app.db.migrate import upgrade_to_head
from app.domain.sports import SportMapping, set_mapping
from app.domain.training import (
    Activity,
    ActivityAnnotation,
    ActivityStream,
    WellnessDay,
    decode_channel,
)
from app.sync.store import (
    delete_activity,
    rebuild_normalized,
    store_details,
    upsert_activity,
    upsert_wellness,
)

FIXTURES = Path(__file__).parents[1] / "fixtures" / "intervals"
NOW = datetime(2026, 12, 19, tzinfo=UTC)


def _load(name: str) -> Any:
    return json.loads((FIXTURES / name).read_text())


@pytest.fixture
def engine(tmp_path: Path) -> Iterator[Engine]:
    e = make_engine(tmp_path / "t.db")
    upgrade_to_head(e)
    yield e
    e.dispose()


@pytest.fixture
def ride() -> dict[str, Any]:
    return next(a for a in _load("activities.json") if a["type"] == "VirtualRide")


def test_migration_cascade_delete_removes_stream(
    engine: Engine, tmp_path: Path, ride: dict[str, Any]
) -> None:
    """spec: training-data / Activity streams / Ride with power (schema)"""
    with Session(engine) as s, s.begin():
        a = upsert_activity(s, ride, NOW)
        store_details(s, tmp_path, a, None, _load("streams_outdoor.json"))
    with Session(engine) as s, s.begin():
        s.delete(s.get(Activity, ride["id"]))
    with Session(engine) as s:
        assert s.scalar(select(func.count()).select_from(ActivityStream)) == 0


def test_activity_imported_twice(engine: Engine, ride: dict[str, Any]) -> None:
    """spec: training-data / Activity records / Activity imported twice"""
    with Session(engine) as s, s.begin():
        upsert_activity(s, ride, NOW)
        upsert_activity(s, {**ride, "distance": 1234}, NOW)
        assert s.scalar(select(func.count()).select_from(Activity)) == 1
        assert s.get(Activity, ride["id"]).distance_m == 1234  # type: ignore[union-attr]


def test_unknown_type_on_import(engine: Engine, ride: dict[str, Any]) -> None:
    """spec: training-data / Sport resolved through the mapping / Unknown type on import"""
    with Session(engine) as s, s.begin():
        a = upsert_activity(s, {**ride, "type": "Curling"}, NOW)
        assert a.sport_key == "other"
        assert s.get(SportMapping, ("intervals.icu", "Curling")).auto is True  # type: ignore[union-attr]


def test_mapping_change_applies_to_stored_activities(engine: Engine, ride: dict[str, Any]) -> None:
    """spec: training-data / Sport resolved through the mapping /
    Mapping change applies to stored activities
    """
    with Session(engine) as s, s.begin():
        upsert_activity(s, ride, NOW)
    with Session(engine) as s, s.begin():
        set_mapping(s, "intervals.icu", "VirtualRide", "ride")
    with Session(engine) as s:
        assert s.get(Activity, ride["id"]).sport_key == "ride"  # type: ignore[union-attr]


def test_wellness_day_updated_later(engine: Engine) -> None:
    """spec: training-data / Daily wellness / Wellness day updated later"""
    with Session(engine) as s, s.begin():
        upsert_wellness(s, {"id": "2026-12-03", "restingHR": 48}, NOW)
        upsert_wellness(s, {"id": "2026-12-03", "restingHR": 47, "sleepSecs": 25200}, NOW)
        assert s.scalar(select(func.count()).select_from(WellnessDay)) == 1
        w = s.get(WellnessDay, datetime(2026, 12, 3).date())
        assert (w.resting_hr, w.sleep_s) == (47, 25200)  # type: ignore[union-attr]


@pytest.mark.parametrize("compress", [False, True])
def test_original_file_kept(
    engine: Engine, tmp_path: Path, ride: dict[str, Any], compress: bool
) -> None:
    """spec: training-data / Raw source kept for every record / Original file kept"""
    blob = b"\x0e\x10\x00\x00\x00\x00\x00\x00.FIT" + b"\x01" * 20
    with Session(engine) as s, s.begin():
        a = upsert_activity(s, ride, NOW)
        store_details(s, tmp_path, a, gzip.compress(blob) if compress else blob, None)
        assert a.detail_status == "done"
    day = ride["start_date"][:10]
    path = tmp_path / "raw" / "fit" / day[:4] / day[5:7] / f"{ride['id']}.fit"
    assert path.read_bytes() == blob


def test_no_recording_marks_none(engine: Engine, tmp_path: Path, ride: dict[str, Any]) -> None:
    """spec: training-data / Activity streams / Indoor workout without GPS (no recording)"""
    with Session(engine) as s, s.begin():
        a = upsert_activity(s, ride, NOW)
        store_details(s, tmp_path, a, None, None)
        assert a.detail_status == "none"


@pytest.mark.parametrize(
    ("payload", "expected"),
    [
        ({"restingHR": 65, "tempRestingHR": True, "sleepSecs": 25200}, (None, None, 25200)),
        ({"weight": 65, "tempWeight": True}, (None, None, None)),
        ({"restingHR": 57, "tempRestingHR": False, "weight": 64.5}, (57, 64.5, None)),
        ({"restingHR": 57, "tempRestingHR": None}, (57, None, None)),
    ],
)
def test_temporary_values(
    engine: Engine, payload: dict[str, Any], expected: tuple[float | None, ...]
) -> None:
    """spec: training-data / Temporary source values are not measurements / Temporary resting heart
    rate; Temporary weight; Measured value"""
    with Session(engine) as s, s.begin():
        w = upsert_wellness(s, {"id": "2026-06-30", **payload}, NOW)
        assert (w.resting_hr, w.weight_kg, w.sleep_s) == expected
        assert json.loads(w.raw_json) == {"id": "2026-06-30", **payload}


def _snapshot(s: Session) -> list[Any]:
    acts = [
        {c.name: getattr(a, c.name) for c in Activity.__table__.columns}
        for a in s.scalars(select(Activity).order_by(Activity.id))
    ]
    streams = [
        {c.name: getattr(r, c.name) for c in ActivityStream.__table__.columns}
        for r in s.scalars(select(ActivityStream))
    ]
    wellness = [
        {c.name: getattr(w, c.name) for c in WellnessDay.__table__.columns}
        for w in s.scalars(select(WellnessDay))
    ]
    return [acts, streams, wellness]


def test_rebuild_from_raw(engine: Engine, tmp_path: Path, ride: dict[str, Any]) -> None:
    """spec: training-data / Raw source kept for every record / Rebuild from raw"""
    with Session(engine) as s, s.begin():
        a = upsert_activity(s, ride, NOW)
        store_details(s, tmp_path, a, None, _load("streams_outdoor.json"))
        upsert_wellness(s, _load("wellness.json")[0], NOW)
    with Session(engine) as s:
        before = _snapshot(s)
    with Session(engine) as s, s.begin():
        s.query(ActivityStream).delete()
        for a in s.scalars(select(Activity)):
            a.distance_m, a.name, a.source_load = None, "broken", None
        for w in s.scalars(select(WellnessDay)):
            w.ctl = None
    with Session(engine) as s, s.begin():
        rebuild_normalized(s, tmp_path)
    with Session(engine) as s:
        assert _snapshot(s) == before
        assert s.get(Activity, ride["id"]).source_load == 22  # type: ignore[union-attr]
        assert len(decode_channel("lat", s.get(ActivityStream, ride["id"]).lat or b"")) == 120  # type: ignore[union-attr]


def test_deleted_activity_leaves_no_raw_files(
    engine: Engine, tmp_path: Path, ride: dict[str, Any]
) -> None:
    """spec: training-data / Raw source kept for every record / Rebuild from raw (deletion)"""
    with Session(engine) as s, s.begin():
        a = upsert_activity(s, ride, NOW)
        store_details(s, tmp_path, a, b"orig", _load("streams_outdoor.json"))
    assert len(list((tmp_path / "raw").rglob("*.*"))) == 2
    with Session(engine) as s:
        delete_activity(s, tmp_path, ride["id"])
    with Session(engine) as s:
        assert s.scalar(select(func.count()).select_from(Activity)) == 0
        assert s.scalar(select(func.count()).select_from(ActivityStream)) == 0
    assert list((tmp_path / "raw").rglob("*.*")) == []


def test_reimport_keeps_detail_state(engine: Engine, tmp_path: Path, ride: dict[str, Any]) -> None:
    """spec: training-data / Activity records / Activity imported twice (edge: detail kept)"""
    with Session(engine) as s, s.begin():
        a = upsert_activity(s, ride, NOW)
        store_details(s, tmp_path, a, b"orig", None)
        assert upsert_activity(s, ride, NOW).detail_status == "done"


def test_delete_missing_activity_is_noop(engine: Engine, tmp_path: Path) -> None:
    """spec: training-data / Raw source kept for every record / Rebuild from raw (edge)"""
    with Session(engine) as s, s.begin():
        delete_activity(s, tmp_path, "nope")
        rebuild_normalized(s, tmp_path)  # empty DB


def test_streams_without_original(engine: Engine, tmp_path: Path, ride: dict[str, Any]) -> None:
    """spec: training-data / Activity streams / Indoor workout without GPS (edge: empty streams)"""
    with Session(engine) as s, s.begin():
        a = upsert_activity(s, ride, NOW)
        store_details(s, tmp_path, a, None, [])
        assert a.detail_status == "done"
        assert s.get(ActivityStream, ride["id"]).sample_count == 0  # type: ignore[union-attr]


def test_failed_commit_keeps_raw_files(
    engine: Engine, tmp_path: Path, ride: dict[str, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    """spec: training-data / Raw source kept for every record / Rebuild from raw (deletion)"""
    with Session(engine) as s, s.begin():
        a = upsert_activity(s, ride, NOW)
        store_details(s, tmp_path, a, b"orig", _load("streams_outdoor.json"))
    with Session(engine) as s:
        monkeypatch.setattr(s, "commit", lambda: (_ for _ in ()).throw(RuntimeError("boom")))
        with pytest.raises(RuntimeError):
            delete_activity(s, tmp_path, ride["id"])
    assert len(list((tmp_path / "raw").rglob("*.*"))) == 2


def test_deleting_activity_removes_annotation(engine: Engine, ride: dict[str, Any]) -> None:
    """spec: activity-feedback / Feedback survives source updates /
    Activity deleted at the source (schema)
    """
    with Session(engine) as s, s.begin():
        upsert_activity(s, ride, NOW)
        s.add(ActivityAnnotation(activity_id=ride["id"], rpe=5))
    with Session(engine) as s, s.begin():
        s.delete(s.get(Activity, ride["id"]))
    with Session(engine) as s:
        assert s.scalar(select(func.count()).select_from(ActivityAnnotation)) == 0
