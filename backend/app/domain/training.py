"""Training record: ORM models, stream codec and pure payload normalizers (no I/O)."""

import sys
import zlib
from array import array
from collections.abc import Mapping, Sequence
from datetime import UTC, date, datetime
from typing import Any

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
    raw_json: Mapped[str]
    detail_status: Mapped[str] = mapped_column(default="pending")
    detail_attempts: Mapped[int] = mapped_column(default=0)
    fetched_at: Mapped[datetime] = mapped_column(UTCDateTime)
    mapping: Mapped[SportMapping] = relationship(viewonly=True)

    @property
    def sport_key(self) -> str:
        """Read through the mapping, so a mapping change applies with no update step."""
        return self.mapping.sport_key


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


class WellnessDay(Base):
    __tablename__ = "wellness_daily"
    date: Mapped[date] = mapped_column(Date, primary_key=True)
    resting_hr: Mapped[float | None]
    hrv: Mapped[float | None]
    sleep_s: Mapped[int | None]
    sleep_score: Mapped[float | None]
    weight_kg: Mapped[float | None]
    ctl: Mapped[float | None]
    atl: Mapped[float | None]
    raw_json: Mapped[str]
    fetched_at: Mapped[datetime] = mapped_column(UTCDateTime)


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


def activity_from_payload(payload: Mapping[str, Any]) -> dict[str, Any]:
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
    }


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


def wellness_from_payload(payload: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "date": date.fromisoformat(payload["id"]),
        "resting_hr": payload.get("restingHR"),
        "hrv": payload.get("hrv"),
        "sleep_s": payload.get("sleepSecs"),
        "sleep_score": payload.get("sleepScore"),
        "weight_kg": payload.get("weight"),
        "ctl": payload.get("ctl"),
        "atl": payload.get("atl"),
    }
