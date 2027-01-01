"""Training record: ORM models, stream codec and pure payload normalizers (no I/O)."""

import io
import math
import sys
import zlib
from array import array
from collections.abc import Mapping, Sequence
from datetime import UTC, date, datetime
from typing import Any

import fitdecode
from sqlalchemy import Date, DateTime, ForeignKey, ForeignKeyConstraint, LargeBinary, TypeDecorator
from sqlalchemy.engine import Dialect
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.domain.sports import Base, SportMapping

SOURCE = "intervals.icu"
CHANNELS = (
    "time",
    "lat",
    "lng",
    "altitude",
    "distance",
    "heartrate",
    "watts",
    "cadence",
    "velocity",
    "grade",
    "stance_time",
    "stance_balance",
    "vertical_oscillation",
    "vertical_ratio",
    "step_length",
)
# intervals.icu stream type -> our channel (latlng is split into lat and lng)
_STREAM_TYPES = {
    "time": "time",
    "altitude": "altitude",
    "distance": "distance",
    "heartrate": "heartrate",
    "watts": "watts",
    "cadence": "cadence",
    "velocity_smooth": "velocity",
    "grade_smooth": "grade",
    "stance_time": "stance_time",
    "stance_time_balance": "stance_balance",
    "vertical_oscillation": "vertical_oscillation",
    "vertical_ratio": "vertical_ratio",
    "step_length": "step_length",
}


class UTCDateTime(TypeDecorator[datetime]):
    """SQLite drops tzinfo; store naive UTC and return aware UTC."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: Dialect) -> datetime | None:
        return None if value is None else value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value: datetime | None, dialect: Dialect) -> datetime | None:
        return None if value is None else value.replace(tzinfo=UTC)


class Activity(Base):
    __tablename__ = "activity"
    __table_args__ = (
        ForeignKeyConstraint(
            ["source", "external_type"], ["sport_mapping.source", "sport_mapping.external_type"]
        ),
    )
    id: Mapped[str] = mapped_column(primary_key=True)
    source: Mapped[str]
    external_type: Mapped[str]
    start_time: Mapped[datetime] = mapped_column(UTCDateTime)
    utc_offset_s: Mapped[int]
    name: Mapped[str]
    distance_m: Mapped[float | None]
    moving_time_s: Mapped[int | None]
    elapsed_time_s: Mapped[int | None]
    elevation_gain_m: Mapped[float | None]
    avg_hr: Mapped[float | None]
    max_hr: Mapped[float | None]
    avg_power_w: Mapped[float | None]
    source_rpe: Mapped[int | None]
    source_feel: Mapped[int | None]
    source_load: Mapped[float | None]
    source_load_method: Mapped[str | None]
    device_name: Mapped[str | None]
    device_kind: Mapped[str] = mapped_column(default="other", server_default="other")
    streams_version: Mapped[int] = mapped_column(default=0, server_default="0")
    laps_status: Mapped[str | None]  # NULL = not parsed yet, 'done' or 'none'
    segments_key: Mapped[str | None]  # what the segments were computed with; NULL = pending
    raw_json: Mapped[str]
    detail_status: Mapped[str] = mapped_column(default="pending")
    detail_attempts: Mapped[int] = mapped_column(default=0)
    fetched_at: Mapped[datetime] = mapped_column(UTCDateTime)
    mapping: Mapped[SportMapping] = relationship(viewonly=True)
    annotation: Mapped["ActivityAnnotation | None"] = relationship(passive_deletes=True)

    @property
    def mapped_sport_key(self) -> str:
        """Read through the mapping, so a mapping change applies with no update step."""
        return self.mapping.sport_key

    @property
    def sport_key(self) -> str:
        """The per-activity override wins over the mapping (design D2)."""
        if self.annotation is not None and self.annotation.sport_key is not None:
            return self.annotation.sport_key
        return self.mapped_sport_key


class ActivityAnnotation(Base):
    """User-entered data (design D1). Import, poll and rebuild never write this table."""

    __tablename__ = "activity_annotation"
    activity_id: Mapped[str] = mapped_column(
        ForeignKey("activity.id", ondelete="CASCADE"), primary_key=True
    )
    rpe: Mapped[int | None]
    feel: Mapped[int | None]
    comment: Mapped[str | None]
    feedback_saved_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    sport_key: Mapped[str | None] = mapped_column(ForeignKey("sport.key"))
    hidden: Mapped[bool] = mapped_column(default=False, server_default="0")
    name: Mapped[str | None]
    workout_link: Mapped[int | None]  # planned workout it fulfils; 0 none, NULL automatic
    livelox_url: Mapped[str | None]


class ActivityStream(Base):
    __tablename__ = "activity_stream"
    activity_id: Mapped[str] = mapped_column(
        ForeignKey("activity.id", ondelete="CASCADE"), primary_key=True
    )
    sample_count: Mapped[int]
    time: Mapped[bytes | None] = mapped_column(LargeBinary)
    lat: Mapped[bytes | None] = mapped_column(LargeBinary)
    lng: Mapped[bytes | None] = mapped_column(LargeBinary)
    altitude: Mapped[bytes | None] = mapped_column(LargeBinary)
    distance: Mapped[bytes | None] = mapped_column(LargeBinary)
    heartrate: Mapped[bytes | None] = mapped_column(LargeBinary)
    watts: Mapped[bytes | None] = mapped_column(LargeBinary)
    cadence: Mapped[bytes | None] = mapped_column(LargeBinary)
    velocity: Mapped[bytes | None] = mapped_column(LargeBinary)
    grade: Mapped[bytes | None] = mapped_column(LargeBinary)
    stance_time: Mapped[bytes | None] = mapped_column(LargeBinary)
    stance_balance: Mapped[bytes | None] = mapped_column(LargeBinary)
    vertical_oscillation: Mapped[bytes | None] = mapped_column(LargeBinary)
    vertical_ratio: Mapped[bytes | None] = mapped_column(LargeBinary)
    step_length: Mapped[bytes | None] = mapped_column(LargeBinary)


class ActivityLap(Base):
    __tablename__ = "activity_lap"
    activity_id: Mapped[str] = mapped_column(
        ForeignKey("activity.id", ondelete="CASCADE"), primary_key=True
    )
    idx: Mapped[int] = mapped_column(primary_key=True)
    start_offset_s: Mapped[float]
    elapsed_s: Mapped[float]
    moving_s: Mapped[float | None]
    distance_m: Mapped[float | None]
    avg_speed: Mapped[float | None]
    avg_hr: Mapped[float | None]
    max_hr: Mapped[float | None]
    avg_power: Mapped[float | None]
    avg_cadence: Mapped[float | None]
    ascent_m: Mapped[float | None]


class ActivitySegment(Base):
    """Derived from laps, streams and thresholds (design D1); `type` is the classified one."""

    __tablename__ = "activity_segment"
    activity_id: Mapped[str] = mapped_column(
        ForeignKey("activity.id", ondelete="CASCADE"), primary_key=True
    )
    source: Mapped[str] = mapped_column(primary_key=True)  # 'device' | 'detected'
    idx: Mapped[int] = mapped_column(primary_key=True)
    start_offset_s: Mapped[float]
    duration_s: Mapped[float]
    distance_m: Mapped[float | None]
    avg_speed: Mapped[float | None]
    avg_hr: Mapped[float | None]
    avg_power: Mapped[float | None]
    intensity: Mapped[float | None]
    hr_intensity: Mapped[float | None]
    pace_intensity: Mapped[float | None]
    type: Mapped[str]


class SegmentCorrection(Base):
    """User-entered data (activity-segments D6). Sync, rebuild and recomputation keep it."""

    __tablename__ = "segment_correction"
    activity_id: Mapped[str] = mapped_column(
        ForeignKey("activity.id", ondelete="CASCADE"), primary_key=True
    )
    source: Mapped[str] = mapped_column(primary_key=True)
    idx: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[str]


class ActivityTrackThumb(Base):
    """Derived from the streams (design D7)."""

    __tablename__ = "activity_track_thumb"
    activity_id: Mapped[str] = mapped_column(
        ForeignKey("activity.id", ondelete="CASCADE"), primary_key=True
    )
    points: Mapped[str]  # JSON [[x, y], ...]


class AthleteSettings(Base):
    """The `sportSettings` list of the athlete, verbatim (single row)."""

    __tablename__ = "athlete_settings"
    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    raw_json: Mapped[str]
    fetched_at: Mapped[datetime] = mapped_column(UTCDateTime)


class AthleteProfile(Base):
    """Entered by the user (single row), never written by sync."""

    __tablename__ = "athlete_profile"
    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    birth_date: Mapped[date | None] = mapped_column(Date)
    sex: Mapped[str | None]


class WellnessDay(Base):
    __tablename__ = "wellness_daily"
    date: Mapped[date] = mapped_column(Date, primary_key=True)
    resting_hr: Mapped[float | None]
    hrv: Mapped[float | None]
    sleep_s: Mapped[int | None]
    sleep_score: Mapped[float | None]
    weight_kg: Mapped[float | None]
    steps: Mapped[int | None]
    floors: Mapped[int | None]
    ctl: Mapped[float | None]
    atl: Mapped[float | None]
    raw_json: Mapped[str]
    fetched_at: Mapped[datetime] = mapped_column(UTCDateTime)


class GarminExportDay(Base):
    """From a Garmin data export; fills what `WellnessDay` lacks (garmin-export-history D1)."""

    __tablename__ = "garmin_export_day"
    date: Mapped[date] = mapped_column(Date, primary_key=True)
    resting_hr: Mapped[float | None]
    hrv: Mapped[float | None]
    sleep_score: Mapped[float | None]
    steps: Mapped[int | None]
    floors: Mapped[int | None]


class SyncState(Base):
    __tablename__ = "sync_state"
    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    initial_completed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    history_listed_before: Mapped[date | None] = mapped_column(Date)
    history_complete: Mapped[bool] = mapped_column(default=False)
    last_success_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    last_error: Mapped[str | None]
    last_error_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    auth_failed: Mapped[bool] = mapped_column(default=False)
    wellness_refreshed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class GarminDay(Base):
    __tablename__ = "garmin_day"
    date: Mapped[date] = mapped_column(Date, primary_key=True)
    vo2max_run: Mapped[float | None]
    vo2max_ride: Mapped[float | None]
    hrv_low: Mapped[float | None]
    hrv_high: Mapped[float | None]
    raw_json: Mapped[str]
    fetched_at: Mapped[datetime] = mapped_column(UTCDateTime)


class GarminState(Base):
    __tablename__ = "garmin_state"
    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    last_success_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    last_error: Mapped[str | None]
    last_error_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    auth_failed: Mapped[bool] = mapped_column(default=False)


# Stream codec (design D4): little-endian arrays, float64 for position, float32 otherwise, zlib.
def _typecode(channel: str) -> str:
    return "d" if channel in ("lat", "lng") else "f"


def encode_channel(channel: str, values: Sequence[float]) -> bytes:
    arr = array(_typecode(channel), values)
    if sys.byteorder == "big":
        arr.byteswap()
    return zlib.compress(arr.tobytes())


def decode_channel(channel: str, blob: bytes) -> Sequence[float]:
    arr = array(_typecode(channel))
    arr.frombytes(zlib.decompress(blob))
    if sys.byteorder == "big":
        arr.byteswap()
    return arr.tolist()


# Normalizers: payload in, plain values out.


def _source_load(payload: Mapping[str, Any]) -> tuple[float | None, str | None]:
    """intervals.icu load as delivered (0 included) and the sub-load it equals (design D1)."""
    load = payload.get("icu_training_load")
    if type(load) not in (int, float):
        return None, None
    for method in ("power", "pace", "hr"):
        if payload.get(f"{method}_load") == load:
            return load, method
    return load, "source"


def device_from_payload(payload: Mapping[str, Any]) -> tuple[str | None, str]:
    """Recording device name and kind, from the payload only (design D3)."""
    name = payload.get("device_name") or None
    low = (name or "").lower()
    source = str(payload.get("source") or "").lower()
    if source == "zwift" or "zwift" in low:
        return name, "zwift"
    if "edge" in low:
        return name, "bike_computer"
    if source == "garmin_connect" or "garmin" in low:
        return name, "watch"
    return name, "other"


def _zone_list(
    uppers: Sequence[float] | None,
    secs: Sequence[int | None] | None,
    scale: float = 1,
) -> list[dict[str, Any]]:
    """Zones from upper bounds; the last zone is open. Empty when nothing was spent in them."""
    if not uppers or not secs or not any(secs):
        return []
    low = 0.0
    out = []
    for i, up in enumerate(uppers):
        high = round(up * scale, 2) if i < len(uppers) - 1 else None
        out.append(
            {
                "zone": i + 1,
                "low": low,
                "high": high,
                "secs": int(secs[i] or 0) if i < len(secs) else 0,
            }
        )
        low = round(up * scale, 2)
    return out


def zones_from_payload(payload: Mapping[str, Any]) -> dict[str, list[dict[str, Any]]]:
    """Time in heart-rate, power and pace zones as the source reports them (design D9)."""
    ftp, threshold = payload.get("icu_ftp"), payload.get("threshold_pace")
    power_secs = {z["id"]: z["secs"] for z in payload.get("icu_zone_times") or []}
    pace_pct = payload.get("pace_zones")
    zones = {
        "hr": _zone_list(payload.get("icu_hr_zones"), payload.get("icu_hr_zone_times")),
        # Sweet Spot overlaps the other zones, so only Z1..Zn are read
        "power": _zone_list(
            payload.get("icu_power_zones") if ftp else None,
            [power_secs.get(f"Z{i + 1}") for i in range(len(payload.get("icu_power_zones") or []))],
            (ftp or 0) / 100,
        ),
        "pace": _zone_list(
            pace_pct if threshold else None, payload.get("pace_zone_times"), (threshold or 0) / 100
        ),
    }
    return {k: v for k, v in zones.items() if v}


def activity_from_payload(payload: Mapping[str, Any]) -> dict[str, Any]:
    source_load, source_load_method = _source_load(payload)
    device_name, device_kind = device_from_payload(payload)
    start = datetime.fromisoformat(payload["start_date"]).astimezone(UTC)
    local = datetime.fromisoformat(payload["start_date_local"]).replace(tzinfo=UTC)
    return {
        "id": payload["id"],
        "source": SOURCE,
        "external_type": payload["type"],
        "start_time": start,
        "utc_offset_s": int((local - start).total_seconds()),
        "name": payload.get("name") or "",
        "distance_m": payload.get("distance"),
        "moving_time_s": payload.get("moving_time"),
        "elapsed_time_s": payload.get("elapsed_time"),
        "elevation_gain_m": payload.get("total_elevation_gain"),
        "avg_hr": payload.get("average_heartrate"),
        "max_hr": payload.get("max_heartrate"),
        "avg_power_w": payload.get("icu_average_watts"),
        "source_rpe": _scale_value(payload.get("icu_rpe"), 10),
        "source_feel": _feel_from_icu(payload.get("feel")),
        "source_load": source_load,
        "source_load_method": source_load_method,
        "device_name": device_name,
        "device_kind": device_kind,
    }


def _feel_from_icu(v: Any) -> int | None:
    """intervals.icu feel runs 1 = strong ... 5 = weak, ours 1 = very poor ... 5 = very good."""
    feel = _scale_value(v, 5)
    return None if feel is None else 6 - feel


def _scale_value(v: Any, top: int) -> int | None:
    """A whole number 1..top, anything else (bad source data) becomes None."""
    if type(v) is not int or not 1 <= v <= top:
        return None
    return v


def streams_from_payload(payload: Sequence[Mapping[str, Any]]) -> dict[str, list[float]]:
    """Only the channels present; missing samples (null) become NaN."""

    def clean(data: Sequence[float | None]) -> list[float]:
        return [float("nan") if v is None else v for v in data]

    out: dict[str, list[float]] = {}
    for s in payload:
        if s["type"] == "latlng" and s.get("data2"):
            out["lat"], out["lng"] = clean(s["data"]), clean(s["data2"])
        elif s["type"] in _STREAM_TYPES:
            out[_STREAM_TYPES[s["type"]]] = clean(s["data"])
    return out


def laps_from_fit(content: bytes, start: datetime) -> list[dict[str, Any]]:
    """`ActivityLap` values in recorded order, zero-duration laps dropped; raises on bad input."""
    laps: list[dict[str, Any]] = []
    with fitdecode.FitReader(io.BytesIO(content)) as reader:
        for frame in reader:
            if not (isinstance(frame, fitdecode.FitDataMessage) and frame.name == "lap"):
                continue

            def get(name: str, frame: fitdecode.FitDataMessage = frame) -> Any:
                return frame.get_value(name, fallback=None)

            elapsed, began = get("total_elapsed_time"), get("start_time")
            if not elapsed or not isinstance(began, datetime):
                continue
            speed = get("enhanced_avg_speed")
            laps.append(
                {
                    "idx": len(laps),
                    "start_offset_s": (began - start).total_seconds(),
                    "elapsed_s": elapsed,
                    "moving_s": get("total_timer_time"),
                    "distance_m": get("total_distance"),
                    "avg_speed": speed if speed is not None else get("avg_speed"),
                    "avg_hr": get("avg_heart_rate"),
                    "max_hr": get("max_heart_rate"),
                    "avg_power": get("avg_power"),
                    "avg_cadence": get("avg_cadence"),
                    "ascent_m": get("total_ascent"),
                }
            )
    return laps


THUMB_W, THUMB_H, THUMB_POINTS = 96, 64, 64


def track_thumb(lat: Sequence[float], lng: Sequence[float]) -> list[list[float]] | None:
    """At most 64 points fitted into 96 x 64, aspect ratio kept; NaN samples skipped."""
    pts = [(b, a) for a, b in zip(lat, lng, strict=False) if not (math.isnan(a) or math.isnan(b))]
    if len(pts) < 2:
        return None
    k = math.cos(math.radians(sum(a for _, a in pts) / len(pts)))
    step = math.ceil(len(pts) / THUMB_POINTS)
    sampled = pts[::step]
    if sampled[-1] != pts[-1]:
        sampled = [*sampled[: THUMB_POINTS - 1], pts[-1]]  # the last point always stays
    xy = [(lo * k, -la) for lo, la in sampled]
    x0, x1 = min(x for x, _ in xy), max(x for x, _ in xy)
    y0, y1 = min(y for _, y in xy), max(y for _, y in xy)
    if x1 == x0 and y1 == y0:
        return None
    scale = min(
        THUMB_W / (x1 - x0) if x1 > x0 else math.inf, THUMB_H / (y1 - y0) if y1 > y0 else math.inf
    )
    ox, oy = (THUMB_W - (x1 - x0) * scale) / 2, (THUMB_H - (y1 - y0) * scale) / 2
    return [[round(ox + (x - x0) * scale, 1), round(oy + (y - y0) * scale, 1)] for x, y in xy]


def wellness_from_payload(payload: Mapping[str, Any]) -> dict[str, Any]:
    # A temporary value is the source's placeholder, not a measurement.
    return {
        "date": date.fromisoformat(payload["id"]),
        "resting_hr": None if payload.get("tempRestingHR") else payload.get("restingHR"),
        "hrv": payload.get("hrv"),
        "sleep_s": payload.get("sleepSecs"),
        "sleep_score": payload.get("sleepScore"),
        "weight_kg": None if payload.get("tempWeight") else payload.get("weight"),
        "steps": payload.get("steps"),
        "floors": payload.get("floorsClimbed"),
        "ctl": payload.get("ctl"),
        "atl": payload.get("atl"),
    }
