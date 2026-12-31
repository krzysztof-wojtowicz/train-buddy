"""Import of a Garmin data export: python -m app.garmin_export <zip> (garmin-export-history)."""

import json
import re
import sys
import zlib
from collections import Counter, defaultdict
from collections.abc import Callable
from datetime import UTC, date, datetime
from pathlib import Path
from zipfile import BadZipFile, ZipFile

from pydantic import BaseModel, TypeAdapter, ValidationError
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.engine import make_engine
from app.db.migrate import upgrade_to_head
from app.domain.training import GarminDay, GarminExportDay, WellnessDay
from app.sync.store import EXPORT_COLUMNS, set_wellness

FLOOR_M = 3.048
MAX_MEMBER_BYTES = 50_000_000  # the largest needed one is below 1 MB
GARMIN_COLUMNS = ("vo2max_run", "vo2max_ride", "hrv_low", "hrv_high")
LABELS = {
    "resting_hr": "Resting heart rate",
    "hrv": "Overnight HRV",
    "sleep_score": "Sleep score",
    "steps": "Steps",
    "floors": "Floors",
    "vo2max_run": "VO2 max, running",
    "vo2max_ride": "VO2 max, cycling",
    "hrv_low": "HRV range",
}

Days = dict[date, dict[str, float]]


class ExportError(Exception):
    """Its text is shown to the user: no health value and no account number."""


class _Summary(BaseModel):
    calendarDate: date
    currentDayRestingHeartRate: float | None = None
    totalSteps: int | None = None
    floorsAscendedInMeters: float | None = None


class _Scores(BaseModel):
    overallScore: float | None = None


class _Night(BaseModel):
    calendarDate: date | None = None  # none for naps alone and empty records
    sleepScores: _Scores | None = None


class _Metric(BaseModel):
    type: str
    value: float | None = None
    baselineLowerLimit: float | None = None
    baselineUpperLimit: float | None = None


class _Status(BaseModel):
    calendarDate: date
    metrics: list[_Metric] = []


class _MaxMet(BaseModel):
    calendarDate: date
    updateTimestamp: str = ""
    maxMetCategory: str | None = None
    vo2MaxValue: float | None = None


class _ActivityVo2max(BaseModel):
    calendarDate: date
    timestampGmt: str = ""
    sport: str | None = None
    vo2MaxValue: float | None = None


def _records[T: BaseModel](archive: ZipFile, kind: str, model: type[T]) -> list[T]:
    """All records of the files of one kind. `kind` stands for the file in an error, because its
    full name holds the account number."""
    found: list[T] = []
    pattern = re.compile(rf"(^|[/_]){kind}(_[^/]*)?\.json$")
    for info in archive.infolist():
        if not pattern.search(info.filename):
            continue
        try:
            if info.file_size > MAX_MEMBER_BYTES:
                raise ValueError("too large")
            found += TypeAdapter(list[model]).validate_json(archive.read(info))  # type: ignore[valid-type]
        except (ValidationError, ValueError, BadZipFile, zlib.error, EOFError, RuntimeError):
            raise ExportError(f"A {kind} file in the export cannot be read") from None
    return found


def read_export(path: Path) -> Days:
    """The reported values per day, by column name."""
    days: defaultdict[date, dict[str, float]] = defaultdict(dict)

    def put(day: date, column: str, value: float | None) -> None:
        if value:  # 0 stands for "not reported"
            days[day][column] = value

    try:
        with ZipFile(path) as archive:
            summaries = _records(archive, "UDSFile", _Summary)
            nights = _records(archive, "sleepData", _Night)
            statuses = _records(archive, "healthStatusData", _Status)
            max_met = _records(archive, "MetricsMaxMetData", _MaxMet)
            activities = _records(archive, "ActivityVo2Max", _ActivityVo2max)
    except (OSError, BadZipFile):
        raise ExportError("The file cannot be read as a ZIP") from None
    if not (summaries or nights or statuses or max_met or activities):
        raise ExportError("The file is not a Garmin data export")

    for d in summaries:
        put(d.calendarDate, "resting_hr", d.currentDayRestingHeartRate)
        put(d.calendarDate, "steps", d.totalSteps)
        put(d.calendarDate, "floors", round((d.floorsAscendedInMeters or 0) / FLOOR_M))
    for n in nights:
        if n.calendarDate and n.sleepScores:
            put(n.calendarDate, "sleep_score", n.sleepScores.overallScore)
    for status in statuses:
        for m in status.metrics:
            if m.type == "HRV":
                put(status.calendarDate, "hrv", m.value)
                put(status.calendarDate, "hrv_low", m.baselineLowerLimit)
                put(status.calendarDate, "hrv_high", m.baselineUpperLimit)
    # Later ones replace earlier ones: activities before daily estimates, each oldest first.
    for a in sorted(activities, key=lambda a: a.timestampGmt):
        if column := {"RUNNING": "vo2max_run", "CYCLING": "vo2max_ride"}.get(a.sport or ""):
            put(a.calendarDate, column, a.vo2MaxValue)
    for v in sorted(max_met, key=lambda v: v.updateTimestamp):
        if column := {"GENERIC": "vo2max_run", "CYCLING": "vo2max_ride"}.get(
            v.maxMetCategory or ""
        ):
            put(v.calendarDate, column, v.vo2MaxValue)
    return dict(days)


def store_export(engine: Engine, days: Days, now: datetime) -> Counter[str]:
    """Fill the gaps in one transaction; returns the filled days per column (design D1, D3, D4)."""
    filled: Counter[str] = Counter()
    with Session(engine) as s, s.begin():
        for day, values in sorted(days.items()):
            if any(k in values for k in EXPORT_COLUMNS):
                kept = s.get(GarminExportDay, day) or GarminExportDay(date=day)
                s.add(kept)
                for k in EXPORT_COLUMNS:
                    if k in values:
                        setattr(kept, k, values[k])
                w = s.get(WellnessDay, day) or WellnessDay(
                    date=day, raw_json=json.dumps({"id": str(day)}), fetched_at=now
                )
                empty = [k for k in EXPORT_COLUMNS if getattr(w, k) is None]
                set_wellness(s, w, json.loads(w.raw_json))
                s.add(w)
                filled.update(k for k in empty if getattr(w, k) is not None)
            if any(k in values for k in GARMIN_COLUMNS):
                g = s.get(GarminDay, day) or GarminDay(
                    date=day, raw_json=json.dumps({"source": "export"}), fetched_at=now
                )
                s.add(g)
                for k in GARMIN_COLUMNS:
                    if k in values and getattr(g, k) is None:
                        setattr(g, k, values[k])
                        filled[k] += 1
    return filled


def main(argv: list[str], out: Callable[[str], object] = print) -> int:
    if len(argv) != 1:
        out("Usage: python -m app.garmin_export <export.zip>")
        return 2
    db = Settings().db_path
    try:
        if not db.exists():
            raise ExportError("There is no database yet: start the service first")
        days = read_export(Path(argv[0]))
    except ExportError as e:
        out(f"{e}. Nothing was changed.")
        return 1
    engine = make_engine(db)
    try:
        upgrade_to_head(engine)
        filled = store_export(engine, days, datetime.now(UTC))
    finally:
        engine.dispose()
    for column, label in LABELS.items():
        total = sum(column in values for values in days.values())
        out(f"{label}: {total} days in the export, {filled[column]} filled")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
