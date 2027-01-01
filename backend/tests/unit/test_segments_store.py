import json
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from sqlalchemy import Engine, inspect, select, text, update
from sqlalchemy.orm import Session

from app.db.engine import make_engine
from app.db.migrate import upgrade_to_head
from app.domain.training import (
    Activity,
    ActivitySegment,
    AthleteSettings,
    SegmentCorrection,
)
from app.sync.store import (
    fill_missing,
    fill_segments,
    rebuild_normalized,
    save_segments,
    store_details,
    upsert_activity,
)
from tests.fit_files import START, make_fit
from tests.unit.test_store import FIXTURES, NOW


@pytest.fixture
def run() -> dict[str, Any]:
    acts = json.loads((FIXTURES / "activities.json").read_text())
    r = next(a for a in acts if a["type"] == "Run")
    r["start_date"] = START.strftime("%Y-%m-%dT%H:%M:%SZ")
    return r  # type: ignore[no-any-return]


def _streams() -> Any:
    return json.loads((FIXTURES / "streams_outdoor.json").read_text())


@pytest.fixture
def engine(tmp_path: Path) -> Iterator[Engine]:
    e = make_engine(tmp_path / "t.db")
    upgrade_to_head(e)
    yield e
    e.dispose()


def _settings(engine: Engine, lthr: float) -> None:
    zones = [round(lthr * x) for x in (0.84, 0.89, 0.94, 0.99, 1.02, 1.05, 1.1)]
    entry = [{"types": ["Run"], "lthr": lthr, "hr_zones": zones, "threshold_pace": 4.0}]
    with Session(engine) as s, s.begin():
        s.merge(AthleteSettings(id=1, raw_json=json.dumps(entry), fetched_at=datetime.now(UTC)))


def _import(
    engine: Engine,
    tmp_path: Path,
    run: dict[str, Any],
    original: bytes | None,
    streams: bool = True,
) -> None:
    with Session(engine) as s, s.begin():
        a = upsert_activity(s, run, NOW)
        store_details(s, tmp_path, a, original, _streams() if streams else None)


def _rows(engine: Engine, source: str | None = None) -> list[ActivitySegment]:
    q = select(ActivitySegment).order_by(ActivitySegment.source, ActivitySegment.idx)
    if source:
        q = q.where(ActivitySegment.source == source)
    with Session(engine) as s:
        return list(s.scalars(q))


def _snapshot(engine: Engine) -> list[tuple[Any, ...]]:
    return [
        (r.source, r.idx, r.start_offset_s, r.duration_s, r.intensity, r.type)
        for r in _rows(engine)
    ]


def test_upgrade_and_downgrade(tmp_path: Path) -> None:
    """Task 3.1 check."""
    from alembic import command
    from alembic.config import Config

    from app.db.migrate import MIGRATIONS_DIR

    e = make_engine(tmp_path / "m.db")
    upgrade_to_head(e)
    assert {"activity_segment", "segment_correction"} <= set(inspect(e).get_table_names())
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = e
    command.downgrade(cfg, "0017")
    assert "activity_segment" not in inspect(e).get_table_names()
    assert "segments_key" not in {c["name"] for c in inspect(e).get_columns("activity")}
    e.dispose()


def test_activity_with_laps(engine: Engine, tmp_path: Path, run: dict[str, Any]) -> None:
    """spec: activity-segments / Segment sources / Activity with laps"""
    _settings(engine, 170)
    _import(engine, tmp_path, run, make_fit(3, lap_s=40))
    device = _rows(engine, "device")
    assert [(r.idx, r.start_offset_s, r.duration_s) for r in device] == [
        (0, 0, 40),
        (1, 40, 40),
        (2, 80, 40),
    ]
    assert all(r.intensity and r.intensity < 1 for r in device)  # HR over the lap's stream range
    assert _rows(engine, "detected")


def test_activity_without_laps(engine: Engine, tmp_path: Path, run: dict[str, Any]) -> None:
    """spec: activity-segments / Segment sources / Activity without laps"""
    _import(engine, tmp_path, run, b"<gpx/>")
    assert not _rows(engine, "device") and _rows(engine, "detected")


def test_nothing_to_detect_from(engine: Engine, tmp_path: Path, run: dict[str, Any]) -> None:
    """spec: activity-segments / Segment sources / Nothing to detect from"""
    _import(engine, tmp_path, run, None, streams=False)
    (seg,) = _rows(engine)
    with Session(engine) as s:
        moving = s.get_one(Activity, run["id"]).moving_time_s
    assert (seg.source, seg.start_offset_s, seg.duration_s, seg.intensity) == (
        "detected",
        0,
        moving,
        None,
    )


def test_earlier_activities_filled(engine: Engine, tmp_path: Path, run: dict[str, Any]) -> None:
    """spec: activity-segments / Segments kept as derived data / Earlier activities filled"""
    _import(engine, tmp_path, run, make_fit(2, lap_s=60))
    before = _snapshot(engine)
    with Session(engine) as s, s.begin():
        s.execute(text("DELETE FROM activity_segment"))
        s.execute(update(Activity).values(segments_key=None))
    with Session(engine) as s, s.begin():
        fill_missing(s, tmp_path)
    assert _snapshot(engine) == before


def test_new_threshold_recomputes(engine: Engine, tmp_path: Path, run: dict[str, Any]) -> None:
    """spec: activity-segments / Segments kept as derived data / New FTP"""
    _settings(engine, 170)
    _import(engine, tmp_path, run, make_fit(2, lap_s=60))
    before = _rows(engine, "device")[0].intensity or 0
    _settings(engine, 120)
    with Session(engine) as s, s.begin():
        fill_segments(s)
    after = _rows(engine, "device")[0]
    assert after.intensity and after.intensity > before  # the same heart rate, lower zones
    assert after.hr_intensity == after.intensity and after.pace_intensity


def test_measures_and_link_columns_downgrade(tmp_path: Path) -> None:
    """Migration 0028 both ways (better-segments-and-matching design D3, D8)."""
    from alembic import command
    from alembic.config import Config

    from app.db.migrate import MIGRATIONS_DIR

    e = make_engine(tmp_path / "m.db")
    upgrade_to_head(e)

    def columns(table: str) -> set[str]:
        return {c["name"] for c in inspect(e).get_columns(table)}

    assert {"hr_intensity", "pace_intensity"} <= columns("activity_segment")
    assert "workout_link" in columns("activity_annotation")
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = e
    command.downgrade(cfg, "0027")
    assert not {"hr_intensity", "pace_intensity"} & columns("activity_segment")
    assert "workout_link" not in columns("activity_annotation")
    e.dispose()


def test_old_detect_version_recomputes(engine: Engine, tmp_path: Path, run: dict[str, Any]) -> None:
    """spec: activity-segments / Segments kept as derived data (old rule version recomputed)"""
    _import(engine, tmp_path, run, make_fit(2, lap_s=60))
    before = _snapshot(engine)
    with Session(engine) as s, s.begin():
        key = s.get_one(Activity, run["id"]).segments_key or ""
        old = "1:" + key.partition(":")[2]
        s.execute(update(Activity).values(segments_key=old))
        s.execute(update(ActivitySegment).values(type="other"))
    with Session(engine) as s, s.begin():
        fill_segments(s)
    assert _snapshot(engine) == before


def test_recomputed_equals_computed(engine: Engine, tmp_path: Path, run: dict[str, Any]) -> None:
    """spec: activity-segments / Segments kept as derived data / Recomputed equals computed"""
    _settings(engine, 170)
    _import(engine, tmp_path, run, make_fit(3, lap_s=40))
    before = _snapshot(engine)
    with Session(engine) as s, s.begin():
        s.execute(text("DELETE FROM activity_segment"))
        save_segments(s, s.get_one(Activity, run["id"]))
    assert _snapshot(engine) == before


def test_rebuild_keeps_corrections(engine: Engine, tmp_path: Path, run: dict[str, Any]) -> None:
    """spec: activity-segments / Corrections are user data / Rebuild keeps corrections"""
    _import(engine, tmp_path, run, make_fit(3, lap_s=40))
    with Session(engine) as s, s.begin():
        s.add(SegmentCorrection(activity_id=run["id"], source="device", idx=1, type="rest"))
    with Session(engine) as s, s.begin():
        rebuild_normalized(s, tmp_path)
    with Session(engine) as s:
        assert [c.type for c in s.scalars(select(SegmentCorrection))] == ["rest"]


def test_new_detection_drops_detected_corrections(
    engine: Engine, tmp_path: Path, run: dict[str, Any]
) -> None:
    """spec: activity-segments / Corrections are user data /
    New detection drops detected corrections
    """
    _import(engine, tmp_path, run, make_fit(3, lap_s=40))
    with Session(engine) as s, s.begin():
        s.add_all(
            SegmentCorrection(activity_id=run["id"], source=src, idx=0, type="rest")
            for src in ("device", "detected")
        )
        s.execute(
            update(ActivitySegment).where(ActivitySegment.source == "detected").values(duration_s=5)
        )
    with Session(engine) as s, s.begin():
        save_segments(s, s.get_one(Activity, run["id"]))
    with Session(engine) as s:
        assert [c.source for c in s.scalars(select(SegmentCorrection))] == ["device"]


def test_new_ftp_recomputes(engine: Engine, tmp_path: Path) -> None:
    """spec: activity-segments / Segments kept as derived data / New FTP"""
    acts = json.loads((FIXTURES / "activities.json").read_text())
    ride = next(a for a in acts if a["type"] == "VirtualRide")
    ride["start_date"] = START.strftime("%Y-%m-%dT%H:%M:%SZ")

    def ftp(w: float) -> None:
        entry = [{"types": ["VirtualRide"], "ftp": w}]
        with Session(engine) as s, s.begin():
            s.merge(AthleteSettings(id=1, raw_json=json.dumps(entry), fetched_at=datetime.now(UTC)))

    ftp(200)
    _import(engine, tmp_path, ride, make_fit(2, lap_s=60))
    before = _rows(engine, "device")[0].intensity
    assert before
    ftp(100)
    with Session(engine) as s, s.begin():
        fill_segments(s)
    assert _rows(engine, "device")[0].intensity == pytest.approx(2 * before)


def test_detected_correction_survives_recompute(
    engine: Engine, tmp_path: Path, run: dict[str, Any]
) -> None:
    """spec: activity-segments / Corrections are user data (recomputed equals computed)"""
    _import(engine, tmp_path, run, make_fit(3, lap_s=40))
    with Session(engine) as s, s.begin():
        s.add(SegmentCorrection(activity_id=run["id"], source="detected", idx=0, type="rest"))
        s.execute(text("DELETE FROM activity_segment"))
        save_segments(s, s.get_one(Activity, run["id"]))
    with Session(engine) as s:
        assert [c.source for c in s.scalars(select(SegmentCorrection))] == ["detected"]
