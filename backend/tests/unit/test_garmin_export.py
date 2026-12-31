"""Import of a Garmin data export, from made-up ZIP files."""

import json
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any
from zipfile import ZipFile

import pytest
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

from app.db.engine import make_engine
from app.db.migrate import upgrade_to_head
from app.domain.training import GarminDay, GarminExportDay, WellnessDay
from app.garmin_export import MAX_MEMBER_BYTES, Days, ExportError, main, read_export, store_export
from app.sync.store import rebuild_normalized, upsert_wellness

NOW = datetime(2026, 12, 30, tzinfo=UTC)
DAY = date(2023, 5, 10)
ACCOUNT = "12345678"
NAMES = {
    "uds": "DI_CONNECT/DI-Connect-Aggregator/UDSFile_2023-05-01_2023-08-08.json",
    "sleep": f"DI_CONNECT/DI-Connect-Wellness/2023-05-01_2023-08-08_{ACCOUNT}_sleepData.json",
    "status": f"DI_CONNECT/DI-Connect-Wellness/2023-05-01_2023-08-08_{ACCOUNT}_healthStatusData"
    ".json",
    "met": f"DI_CONNECT/DI-Connect-Metrics/MetricsMaxMetData_20230501_20230808_{ACCOUNT}.json",
    "act": f"DI_CONNECT/DI-Connect-Metrics/ActivityVo2Max_20230501_20230808_{ACCOUNT}.json",
}


def summary(day: date = DAY, **values: Any) -> dict[str, Any]:
    return {"calendarDate": str(day), "userProfilePK": int(ACCOUNT), **values}


def met(value: float, at: str, category: str = "GENERIC", day: date = DAY) -> dict[str, Any]:
    return {
        "calendarDate": str(day),
        "updateTimestamp": at,
        "maxMetCategory": category,
        "vo2MaxValue": value,
    }


def run_estimate(value: float, at: str, sport: str = "RUNNING") -> dict[str, Any]:
    return {"calendarDate": str(DAY), "timestampGmt": at, "sport": sport, "vo2MaxValue": value}


FULL = {
    "uds": [
        summary(currentDayRestingHeartRate=47, totalSteps=9812, floorsAscendedInMeters=30.48),
    ],
    "sleep": [
        {"calendarDate": str(DAY), "deepSleepSeconds": 9000, "sleepScores": {"overallScore": 82}}
    ],
    "status": [
        {
            "calendarDate": str(DAY),
            "metrics": [
                {"type": "HR", "value": 47.0},
                {
                    "type": "HRV",
                    "value": 57.0,
                    "baselineLowerLimit": 45.0,
                    "baselineUpperLimit": 71.0,
                },
            ],
        }
    ],
    "met": [met(57, "2023-05-10T10:00:00.0"), met(59, "2023-05-10T11:00:00.0", "CYCLING")],
}

MakeZip = Callable[..., Path]


@pytest.fixture
def make_zip(tmp_path: Path) -> MakeZip:
    def make(extra: dict[str, str] | None = None, **parts: list[dict[str, Any]]) -> Path:
        path = tmp_path / "export.zip"
        with ZipFile(path, "w") as z:
            z.writestr("DI_CONNECT/other/readme.json", "not json")
            for kind, records in parts.items():
                z.writestr(NAMES[kind], json.dumps(records))
            for name, text in (extra or {}).items():
                z.writestr(name, text)
        return path

    return make


@pytest.fixture
def db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """The database the command finds through its settings."""
    monkeypatch.chdir(tmp_path)  # no .env of the developer
    monkeypatch.setenv("TB_DATA_DIR", str(tmp_path))
    return tmp_path / "train-buddy.db"


@pytest.fixture
def engine(db: Path) -> Any:
    e = make_engine(db)
    upgrade_to_head(e)
    yield e
    e.dispose()


def run(path: Path) -> tuple[int, str]:
    lines: list[str] = []
    return main([str(path)], lines.append), "\n".join(lines)


def wellness(engine: Engine, day: date = DAY) -> WellnessDay:
    with Session(engine, expire_on_commit=False) as s:
        return s.get_one(WellnessDay, day)


def garmin(engine: Engine, day: date = DAY) -> GarminDay:
    with Session(engine, expire_on_commit=False) as s:
        return s.get_one(GarminDay, day)


def sync(engine: Engine, **payload: Any) -> None:
    with Session(engine) as s, s.begin():
        upsert_wellness(s, {"id": str(DAY), **payload}, NOW)


def everything(engine: Engine) -> list[Any]:
    with Session(engine) as s:
        return [
            s.execute(select(*t.__table__.columns).order_by(t.date)).all()
            for t in (WellnessDay, GarminExportDay, GarminDay)
        ]


def test_day_imported(engine: Engine, make_zip: MakeZip) -> None:
    """spec: garmin-export / Import a Garmin data export / Day imported; Sleep duration left
    alone"""
    sync(engine)
    assert run(make_zip(**FULL))[0] == 0
    w, g = wellness(engine), garmin(engine)
    assert (w.resting_hr, w.steps, w.floors, w.sleep_score, w.hrv) == (47, 9812, 10, 82, 57)
    assert w.sleep_s is None
    assert (g.vo2max_run, g.vo2max_ride, g.hrv_low, g.hrv_high) == (57, 59, 45, 71)


def test_day_unknown_so_far(engine: Engine, make_zip: MakeZip) -> None:
    """spec: garmin-export / Import a Garmin data export / Day unknown so far"""
    assert run(make_zip(**FULL))[0] == 0
    assert wellness(engine).steps == 9812


def test_resting_heart_rate_of_the_day(make_zip: MakeZip) -> None:
    """spec: garmin-export / Import a Garmin data export / Resting heart rate of the day"""
    path = make_zip(uds=[summary(currentDayRestingHeartRate=56, restingHeartRate=64)])
    assert read_export(path) == {DAY: {"resting_hr": 56}}


def test_sleep_record_without_a_night(make_zip: MakeZip) -> None:
    """spec: garmin-export / Import a Garmin data export / Day imported (real exports also hold
    records of naps alone, without a date)"""
    path = make_zip(sleep=[{"retro": False}, {"napList": [{}], "retro": False}, *FULL["sleep"]])
    assert read_export(path) == {DAY: {"sleep_score": 82}}


def test_zero_is_not_a_value(make_zip: MakeZip) -> None:
    """spec: garmin-export / Import a Garmin data export / Zero is not a value"""
    path = make_zip(
        uds=[summary(totalSteps=0, floorsAscendedInMeters=0.0)],
        sleep=[{"calendarDate": str(DAY)}, {"calendarDate": str(DAY), "sleepScores": None}],
        met=[met(0, "a")],
    )
    assert read_export(path) == {}


@pytest.mark.parametrize("newest_first", [False, True])
def test_several_estimates_on_a_day(make_zip: MakeZip, newest_first: bool) -> None:
    """spec: garmin-export / VO2 max from the export / Several estimates on a day"""
    found = [met(61, "2023-05-10T08:00:00.0"), met(60, "2023-05-10T19:00:00.0")]
    path = make_zip(met=found[::-1] if newest_first else found)
    assert read_export(path) == {DAY: {"vo2max_run": 60}}


def test_only_an_activity_estimate(make_zip: MakeZip) -> None:
    """spec: garmin-export / VO2 max from the export / Only an activity estimate"""
    late = "2023-05-10T20:00:00.0"
    activities = [run_estimate(55, late), run_estimate(58, late, "CYCLING")]
    assert read_export(make_zip(act=activities)) == {DAY: {"vo2max_run": 55, "vo2max_ride": 58}}
    # a daily estimate wins, also over a later activity
    path = make_zip(act=activities, met=[met(57, "2023-05-10T08:00:00.0")])
    assert read_export(path) == {DAY: {"vo2max_run": 57, "vo2max_ride": 58}}


def test_synced_value_kept(engine: Engine, make_zip: MakeZip) -> None:
    """spec: garmin-export / Imported values only fill gaps / Synced value kept"""
    sync(engine, hrv=54)
    run(make_zip(**FULL))
    assert (wellness(engine).hrv, wellness(engine).sleep_score) == (54, 82)


def test_placeholder_replaced(engine: Engine, make_zip: MakeZip) -> None:
    """spec: garmin-export / Imported values only fill gaps / Placeholder replaced"""
    sync(engine, restingHR=65, tempRestingHR=True)
    run(make_zip(**FULL))
    assert wellness(engine).resting_hr == 47


def test_source_catches_up(engine: Engine, make_zip: MakeZip) -> None:
    """spec: garmin-export / Imported values only fill gaps / Source catches up"""
    run(make_zip(**FULL))
    sync(engine, hrv=54)
    assert (wellness(engine).hrv, wellness(engine).steps) == (54, 9812)


def test_garmin_value_kept(engine: Engine, make_zip: MakeZip) -> None:
    """spec: garmin-export / Imported values only fill gaps / Garmin range kept"""
    with Session(engine) as s, s.begin():
        s.add(GarminDay(date=DAY, vo2max_run=57.4, raw_json='{"generic": 1}', fetched_at=NOW))
    run(make_zip(**FULL))
    g = garmin(engine)
    assert (g.vo2max_run, g.vo2max_ride, g.hrv_low) == (57.4, 59, 45)
    assert g.raw_json == '{"generic": 1}'


def test_daily_refresh_keeps_imported_values(engine: Engine, make_zip: MakeZip) -> None:
    """spec: garmin-export / Imported values last / Daily refresh"""
    run(make_zip(**FULL))
    sync(engine, sleepSecs=25200)
    w = wellness(engine)
    assert (w.sleep_s, w.resting_hr, w.steps) == (25200, 47, 9812)


def test_rebuild_keeps_imported_values(engine: Engine, make_zip: MakeZip, tmp_path: Path) -> None:
    """spec: garmin-export / Imported values last / Rebuild"""
    run(make_zip(**FULL))
    before = everything(engine)
    with Session(engine) as s, s.begin():
        s.get_one(WellnessDay, DAY).steps = None
    with Session(engine) as s, s.begin():
        rebuild_normalized(s, tmp_path)
    assert everything(engine) == before


def test_summary(engine: Engine, make_zip: MakeZip) -> None:
    """spec: garmin-export / Import result and failures / Summary"""
    days = [DAY + timedelta(days=i) for i in range(100)]
    with Session(engine) as s, s.begin():
        for d in days[:12]:
            upsert_wellness(s, {"id": str(d), "steps": 5}, NOW)
    code, out = run(make_zip(uds=[summary(d, totalSteps=43210) for d in days]))
    assert code == 0
    assert "Steps: 100 days in the export, 88 filled" in out.splitlines()
    assert "43210" not in out and ACCOUNT not in out


@pytest.mark.parametrize("zipped", [False, True])
def test_wrong_file(engine: Engine, make_zip: MakeZip, tmp_path: Path, zipped: bool) -> None:
    """spec: garmin-export / Import result and failures / Wrong file"""
    path = make_zip() if zipped else tmp_path / "photo.zip"
    if not zipped:
        path.write_bytes(b"no zip at all")
    code, out = run(path)
    assert code == 1
    assert ("not a Garmin data export" if zipped else "cannot be read as a ZIP") in out
    assert everything(engine) == [[], [], []]


@pytest.mark.parametrize("text", ["{", '[{"calendarDate": "2023-05-10", "sleepScores": 4711}]'])
def test_damaged_part(engine: Engine, make_zip: MakeZip, text: str) -> None:
    """spec: garmin-export / Import result and failures / Damaged part"""
    code, out = run(make_zip(uds=FULL["uds"], extra={NAMES["sleep"]: text}))
    assert code == 1
    assert "sleepData" in out
    assert ACCOUNT not in out and "4711" not in out
    assert everything(engine) == [[], [], []]


def test_damaged_bytes_and_oversized_part(make_zip: MakeZip, monkeypatch: Any) -> None:
    """spec: garmin-export / Import result and failures / Damaged part (checksum, size)"""
    path = make_zip(**FULL)
    good = path.read_bytes()
    path.write_bytes(good.replace(b"9812", b"9813"))
    with pytest.raises(ExportError, match="UDSFile"):
        read_export(path)
    path.write_bytes(good)
    assert MAX_MEMBER_BYTES > len(good)
    monkeypatch.setattr("app.garmin_export.MAX_MEMBER_BYTES", 10)
    with pytest.raises(ExportError, match="UDSFile"):
        read_export(path)


def test_second_run(engine: Engine, make_zip: MakeZip) -> None:
    """spec: garmin-export / Import result and failures / Second run"""
    path = make_zip(**FULL)
    run(path)
    before = everything(engine)
    code, out = run(path)
    assert code == 0
    assert all(line.endswith(", 0 filled") for line in out.splitlines())
    assert everything(engine) == before


def test_store_is_one_transaction(engine: Engine) -> None:
    """A failure midway leaves nothing behind."""
    bad: Days = {DAY: {"steps": 1}, DAY + timedelta(days=1): {"steps": "x"}}  # type: ignore[dict-item]
    with pytest.raises(Exception):  # noqa: B017
        store_export(engine, bad, "no date")  # type: ignore[arg-type]
    with Session(engine) as s:
        assert s.scalar(select(func.count()).select_from(WellnessDay)) == 0


def test_no_database_and_usage(db: Path, make_zip: MakeZip) -> None:
    """A wrong data directory gives an error instead of a new, empty database."""
    code, out = run(make_zip(**FULL))
    assert code == 1 and "no database" in out and not db.exists()
    assert main([], lambda _: None) == 2
