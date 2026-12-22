import io
import json
import math
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import fitdecode
import pytest
from fastapi.testclient import TestClient
from fit_tool.fit_file_builder import FitFileBuilder
from fit_tool.profile.messages.lap_message import LapMessage
from sqlalchemy import Engine, delete, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.engine import make_engine
from app.db.migrate import upgrade_to_head
from app.db.raw import raw_dir
from app.domain.training import (
    Activity,
    ActivityAnnotation,
    ActivityLap,
    ActivityTrackThumb,
    laps_from_fit,
    track_thumb,
)
from app.main import create_app
from app.sync.store import (
    fill_missing,
    rebuild_normalized,
    store_details,
    store_streams,
    upsert_activity,
)
from tests.fit_files import START, make_fit
from tests.unit.test_store import FIXTURES, NOW


@pytest.fixture
def engine(tmp_path: Path) -> Iterator[Engine]:
    e = make_engine(tmp_path / "t.db")
    upgrade_to_head(e)
    yield e
    e.dispose()


@pytest.fixture
def run() -> dict[str, Any]:
    r = next(
        a for a in json.loads((FIXTURES / "activities.json").read_text()) if a["type"] == "Run"
    )
    r["start_date"] = START.strftime("%Y-%m-%dT%H:%M:%SZ")
    return r  # type: ignore[no-any-return]


def _streams() -> Any:
    return json.loads((FIXTURES / "streams_outdoor.json").read_text())


def _import(engine: Engine, tmp_path: Path, run: dict[str, Any], original: bytes | None) -> None:
    with Session(engine) as s, s.begin():
        a = upsert_activity(s, run, NOW)
        store_details(s, tmp_path, a, original, _streams())


def _laps(engine: Engine) -> list[ActivityLap]:
    with Session(engine) as s:
        return list(s.scalars(select(ActivityLap).order_by(ActivityLap.idx)))


def test_fit_helper_output_decodes() -> None:
    """spec: training-data / Laps from the original file (test helper)"""
    with fitdecode.FitReader(io.BytesIO(make_fit(4))) as r:
        names = [f.name for f in r if isinstance(f, fitdecode.FitDataMessage)]
    assert names.count("lap") == 4


def test_laps_stored_on_import(engine: Engine, tmp_path: Path, run: dict[str, Any]) -> None:
    """spec: training-data / Laps from the original file / Laps stored on import"""
    _import(engine, tmp_path, run, make_fit(3))
    laps = _laps(engine)
    assert [(lap.idx, lap.start_offset_s, lap.elapsed_s) for lap in laps] == [
        (0, 0, 300),
        (1, 300, 300),
        (2, 600, 300),
    ]
    assert laps[0].avg_hr == 140 and laps[0].distance_m == 1000
    with Session(engine) as s:
        assert s.get_one(Activity, run["id"]).laps_status == "done"


def test_gpx_has_no_laps(engine: Engine, tmp_path: Path, run: dict[str, Any]) -> None:
    """spec: training-data / Laps from the original file / Not a FIT file"""
    _import(engine, tmp_path, run, b"<gpx></gpx>")
    assert _laps(engine) == []
    with Session(engine) as s:
        assert s.get_one(Activity, run["id"]).laps_status == "none"


def test_unreadable_fit_has_no_laps(
    engine: Engine, tmp_path: Path, run: dict[str, Any], caplog: pytest.LogCaptureFixture
) -> None:
    """spec: training-data / Laps from the original file / Unreadable file"""
    _import(engine, tmp_path, run, make_fit(3)[:20])
    assert _laps(engine) == []
    with Session(engine) as s:
        a = s.get_one(Activity, run["id"])
        assert a.laps_status == "none" and a.detail_status == "done"
    assert "unreadable" in caplog.text


def test_zero_duration_laps_dropped() -> None:
    """spec: training-data / Laps from the original file / Laps stored on import (edge)"""
    assert laps_from_fit(make_fit(2, lap_s=0), START) == []
    assert [lap["idx"] for lap in laps_from_fit(make_fit(2), START)] == [0, 1]


def test_rebuild_recomputes_laps_and_keeps_hidden(
    engine: Engine, tmp_path: Path, run: dict[str, Any]
) -> None:
    """spec: training-data / Raw source kept for every record / Rebuild from raw (laps)
    spec: training-data / Hidden flag is user data / Rebuild keeps hidden"""
    _import(engine, tmp_path, run, make_fit(3))
    with Session(engine) as s, s.begin():
        s.add(ActivityAnnotation(activity_id=run["id"], hidden=True))
    before = [(lap.idx, lap.elapsed_s, lap.avg_hr) for lap in _laps(engine)]
    with Session(engine) as s, s.begin():
        s.execute(delete(ActivityLap))
    with Session(engine) as s, s.begin():
        rebuild_normalized(s, tmp_path)
    assert [(lap.idx, lap.elapsed_s, lap.avg_hr) for lap in _laps(engine)] == before
    with Session(engine) as s:
        assert s.get_one(ActivityAnnotation, run["id"]).hidden is True


def test_thumbnail_after_streams_arrive(
    engine: Engine, tmp_path: Path, run: dict[str, Any]
) -> None:
    """spec: training-data / Track thumbnail kept as derived data / Thumbnail after streams arrive"""  # noqa: E501
    _import(engine, tmp_path, run, None)
    with Session(engine) as s:
        pts = json.loads(s.get_one(ActivityTrackThumb, run["id"]).points)
    assert 2 <= len(pts) <= 64
    assert all(0 <= x <= 96 and 0 <= y <= 64 for x, y in pts)


def test_thumbnails_recomputed(engine: Engine, tmp_path: Path, run: dict[str, Any]) -> None:
    """spec: training-data / Track thumbnail kept as derived data / Thumbnails recomputed"""
    _import(engine, tmp_path, run, None)
    with Session(engine) as s, s.begin():
        before = s.get_one(ActivityTrackThumb, run["id"]).points
        s.execute(delete(ActivityTrackThumb))
    with Session(engine) as s, s.begin():
        fill_missing(s, tmp_path)
    with Session(engine) as s:
        assert s.get_one(ActivityTrackThumb, run["id"]).points == before


def test_track_thumb_shape() -> None:
    """spec: training-data / Track thumbnail kept as derived data (shape)"""
    n = 500
    pts = track_thumb([50 + i / 10000 for i in range(n)], [20 + i / 5000 for i in range(n)])
    assert pts is not None and len(pts) <= 64
    # lng scaled by cos(50 deg): 1.28 times wider than tall, less than 96/64, so height fills
    assert max(y for _, y in pts) == pytest.approx(64, abs=0.1)
    assert 0 < max(x for x, _ in pts) < 96
    skipped = track_thumb([0, math.nan, 0, 0], [0, 5, 1, 2])
    assert skipped is not None and len(skipped) == 3
    assert track_thumb([], []) is None and track_thumb([1.0], [1.0]) is None
    assert track_thumb([math.nan] * 3, [math.nan] * 3) is None


def test_existing_activities_filled_on_upgrade(
    engine: Engine, tmp_path: Path, run: dict[str, Any]
) -> None:
    """spec: training-data / Laps from the original file / Existing activities filled on upgrade"""
    _import(engine, tmp_path, run, make_fit(3))
    with Session(engine) as s, s.begin():
        s.execute(delete(ActivityLap))
        s.get_one(Activity, run["id"]).laps_status = None
    with Session(engine) as s, s.begin():
        fill_missing(s, tmp_path)
    assert len(_laps(engine)) == 3
    # a second start does no work: the file is not read again
    for f in raw_dir(tmp_path, "fit", START.date()).glob("*"):
        f.unlink()
    with Session(engine) as s, s.begin():
        fill_missing(s, tmp_path)
    assert len(_laps(engine)) == 3


def test_startup_fills_laps(settings: Settings, run: dict[str, Any]) -> None:
    """spec: training-data / Laps from the original file / Existing activities filled on upgrade (lifespan)"""  # noqa: E501
    with TestClient(create_app(settings)) as c:
        _import(c.app.state.engine, settings.data_dir, run, make_fit(3))  # type: ignore[attr-defined]
        with Session(c.app.state.engine) as s, s.begin():  # type: ignore[attr-defined]
            s.execute(delete(ActivityLap))
            s.get_one(Activity, run["id"]).laps_status = None
    with TestClient(create_app(settings)) as c:
        assert len(_laps(c.app.state.engine)) == 3  # type: ignore[attr-defined]


def test_no_thumbnail_without_position_channel(
    engine: Engine, tmp_path: Path, run: dict[str, Any]
) -> None:
    """spec: training-data / Track thumbnail kept as derived data (no position channel)"""
    _import(engine, tmp_path, run, None)
    indoor = [s for s in _streams() if s["type"] not in ("latlng",)]
    with Session(engine) as s, s.begin():
        store_streams(s, tmp_path, s.get_one(Activity, run["id"]), indoor)  # replaces the old one
    with Session(engine) as s:
        assert s.get(ActivityTrackThumb, run["id"]) is None


def test_track_thumb_never_exceeds_64_points() -> None:
    """spec: training-data / Track thumbnail kept as derived data (at most 64 points)"""
    for n in (64, 65, 128, 129, 1000):
        pts = track_thumb([50 + i / 1000 for i in range(n)], [20 + i / 500 for i in range(n)])
        assert pts is not None and len(pts) <= 64


def test_lap_without_datetime_start_is_skipped() -> None:
    """spec: training-data / Laps from the original file / Unreadable file (odd timestamps)"""
    b = FitFileBuilder(auto_define=True)
    for start in (None, START):
        m = LapMessage()
        if start:
            m.start_time = int(start.timestamp() * 1000)
        m.total_elapsed_time = 60.0
        b.add(m)
    assert [lap["idx"] for lap in laps_from_fit(b.build().to_bytes(), START)] == [0]


def test_laps_from_fit_error_leaves_import_intact(
    engine: Engine, tmp_path: Path, run: dict[str, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    """spec: training-data / Laps from the original file / Unreadable file (odd timestamps)"""

    def boom(content: bytes, start: Any) -> Any:
        raise TypeError("int - datetime")

    monkeypatch.setattr("app.sync.store.laps_from_fit", boom)
    _import(engine, tmp_path, run, make_fit(3))
    with Session(engine) as s:
        a = s.get_one(Activity, run["id"])
        assert a.laps_status == "none" and a.detail_status == "done"
