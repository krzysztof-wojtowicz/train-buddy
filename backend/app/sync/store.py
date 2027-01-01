"""Raw-first storage of imported data, rebuild from raw, local deletion (design D5)."""

import gzip
import json
import logging
import math
from collections.abc import Mapping, Sequence
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db.raw import raw_dir, store_raw
from app.db.thresholds import thresholds
from app.domain.segments import (
    DETECT_VERSION,
    LapPace,
    classify,
    detect,
    lap_mean,
    pace_signal,
    signal,
)
from app.domain.sports import Sport, resolve_sport
from app.domain.training import (
    CHANNELS,
    SOURCE,
    Activity,
    ActivityLap,
    ActivitySegment,
    ActivityStream,
    ActivityTrackThumb,
    GarminExportDay,
    SegmentCorrection,
    WellnessDay,
    activity_from_payload,
    decode_channel,
    encode_channel,
    laps_from_fit,
    streams_from_payload,
    track_thumb,
    wellness_from_payload,
)
from app.domain.workout_steps import Thresholds, hr_intensity

EXPORT_COLUMNS = ("resting_hr", "hrv", "sleep_score", "steps", "floors")
STREAM_CHANNELS_VERSION = 2  # raise when the requested stream channels change (design D5)

log = logging.getLogger(__name__)


def upsert_activity(session: Session, payload: Mapping[str, Any], fetched_at: datetime) -> Activity:
    """Store the summary; a re-import keeps the detail state of the existing row."""
    values = activity_from_payload(payload)
    resolve_sport(session, SOURCE, values["external_type"])  # guarantees the mapping row (FK)
    row = session.get(Activity, values["id"])
    if row is None:
        row = Activity(id=values["id"], detail_status="pending", detail_attempts=0)
        session.add(row)
    for k, v in values.items():
        setattr(row, k, v)
    row.raw_json, row.fetched_at = json.dumps(payload), fetched_at
    session.flush()
    return row


def set_wellness(session: Session, row: WellnessDay, payload: Mapping[str, Any]) -> None:
    """The source's values, and an imported one where it has none (garmin-export-history D1)."""
    for k, v in wellness_from_payload(payload).items():
        setattr(row, k, v)
    imported = session.get(GarminExportDay, row.date)
    for k in EXPORT_COLUMNS:
        if imported and getattr(row, k) is None:
            setattr(row, k, getattr(imported, k))


def upsert_wellness(
    session: Session, payload: Mapping[str, Any], fetched_at: datetime
) -> WellnessDay:
    day = date.fromisoformat(payload["id"])
    row = session.get(WellnessDay, day) or WellnessDay(date=day)
    set_wellness(session, row, payload)
    row.raw_json, row.fetched_at = json.dumps(payload), fetched_at
    session.add(row)
    session.flush()
    return row


def _original_ext(content: bytes) -> str:
    head = content[:2000]
    if b"<gpx" in head:
        return "gpx"
    if b"<TrainingCenterDatabase" in head:
        return "tcx"
    return "fit"


def store_details(
    session: Session,
    data_dir: Path,
    activity: Activity,
    original: bytes | None,
    streams: Sequence[Mapping[str, Any]] | None,
) -> None:
    """Raw files first, then the normalized stream row. `None` means the source has no recording."""
    day = activity.start_time.date()
    if original is not None:
        if original[:2] == b"\x1f\x8b":
            original = gzip.decompress(original)
        store_raw(data_dir, "fit", day, activity.id, _original_ext(original), original)
    _save_laps(session, data_dir, activity)
    store_streams(session, data_dir, activity, streams)  # computes the segments from both
    activity.detail_status = "done" if original is not None or streams is not None else "none"
    session.flush()


def store_streams(
    session: Session,
    data_dir: Path,
    activity: Activity,
    streams: Sequence[Mapping[str, Any]] | None,
) -> None:
    """Raw streams, normalized row and thumbnail; marks the channel version as current."""
    if streams is not None:
        raw = json.dumps(streams).encode()
        day = activity.start_time.date()
        store_raw(data_dir, "streams", day, activity.id, "json.gz", gzip.compress(raw, mtime=0))
        _save_streams(session, activity.id, streams)
    activity.streams_version = STREAM_CHANNELS_VERSION
    save_segments(session, activity)


def _save_streams(session: Session, activity_id: str, streams: Sequence[Mapping[str, Any]]) -> None:
    channels = streams_from_payload(streams)
    row = session.get(ActivityStream, activity_id)
    if row is None:
        row = ActivityStream(activity_id=activity_id)
        session.add(row)
    row.sample_count = max((len(v) for v in channels.values()), default=0)
    for c in CHANNELS:
        setattr(row, c, encode_channel(c, channels[c]) if c in channels else None)
    _save_thumb(session, activity_id, channels.get("lat", []), channels.get("lng", []))


def _save_thumb(
    session: Session, activity_id: str, lat: Sequence[float], lng: Sequence[float]
) -> None:
    points = track_thumb(lat, lng)
    row = session.get(ActivityTrackThumb, activity_id)
    if points is None:
        if row is not None:
            session.delete(row)
    elif row is None:
        session.add(ActivityTrackThumb(activity_id=activity_id, points=json.dumps(points)))
    else:
        row.points = json.dumps(points)


def _save_laps(session: Session, data_dir: Path, activity: Activity) -> None:
    """Replace the laps from the stored original; anything but a readable FIT file means none."""
    session.query(ActivityLap).filter_by(activity_id=activity.id).delete()
    files = list(raw_dir(data_dir, "fit", activity.start_time.date()).glob(f"{activity.id}.*"))
    laps: list[dict[str, Any]] = []
    if files and files[0].suffix == ".fit":
        try:
            laps = laps_from_fit(files[0].read_bytes(), activity.start_time)
        except Exception as e:  # any decoder failure means no laps, never a stuck import
            log.warning("laps of %s unreadable: %s", activity.id, e)
    session.add_all(ActivityLap(activity_id=activity.id, **lap) for lap in laps)
    activity.laps_status = "done" if laps else "none"


SEGMENT_TOLERANCE_S = 1  # detected boundaries moving by more than this drop their corrections


def _segments_key(family: str, th: Thresholds) -> str:
    return f"{DETECT_VERSION}:{family}:{th.ftp}:{th.lthr}:{th.threshold_pace}:{th.hr_zones}"


def _family_thresholds(session: Session, family: str, cache: dict[str, Thresholds]) -> Thresholds:
    if family not in cache:
        cache[family] = thresholds(session, family, datetime.now(UTC).date())
    return cache[family]


# start, duration, distance, speed, hr, power, intensity, hr intensity, pace intensity
_SegmentRow = tuple[
    float,
    float,
    float | None,
    float | None,
    float | None,
    float | None,
    float | None,
    float | None,
    float | None,
]


def save_segments(
    session: Session, activity: Activity, cache: dict[str, Thresholds] | None = None
) -> None:
    """Recompute both segment sources from laps, streams and current thresholds (design D1, D6)."""
    session.flush()
    family = session.get_one(Sport, activity.sport_key).family
    th = _family_thresholds(session, family, {} if cache is None else cache)
    st = session.get(ActivityStream, activity.id)
    channels = {c: decode_channel(c, b) for c in CHANNELS if st and (b := getattr(st, c))}
    measure, sig = signal(family, channels, th, st.sample_count if st else 0)
    pace = pace_signal(family, channels, th)
    time = channels.get("time", ())
    laps = list(
        session.scalars(
            select(ActivityLap)
            .where(ActivityLap.activity_id == activity.id)
            .order_by(ActivityLap.idx)
        )
    )

    def by_hr(bpm: float | None) -> float | None:
        return None if bpm is None else hr_intensity(bpm, th)

    def lap_row(lap: ActivityLap) -> _SegmentRow:
        end = lap.start_offset_s + lap.elapsed_s
        flat = {  # the lap average of a run is read as flat ground
            "watts": [math.nan if lap.avg_power is None else lap.avg_power],
            "velocity": [math.nan if lap.avg_speed is None else lap.avg_speed],
            "grade": [0.0],
            "heartrate": [math.nan if lap.avg_hr is None else lap.avg_hr],
        }
        own, of_lap = signal(family, flat, th, 1)
        hr = by_hr(lap.avg_hr)
        main = lap_mean(time, sig, lap.start_offset_s, end)
        if main is None or (measure == "hr" and hr is not None):
            main = of_lap[0]
        by_pace = lap_mean(time, pace, lap.start_offset_s, end)
        if by_pace is None and (p := pace_signal(family, flat, th)):
            by_pace = p[0]
        return (
            lap.start_offset_s,
            lap.elapsed_s,
            lap.distance_m,
            lap.avg_speed,
            lap.avg_hr,
            lap.avg_power,
            main,
            hr,
            by_pace,
        )

    device = [lap_row(lap) for lap in laps]
    whole = pace_signal(family, channels, th, standing=0.0)
    lap_paces = [
        LapPace(r[1], r[8] if (p := lap_mean(time, whole, r[0], r[0] + r[1])) is None else p)
        for r in device
    ]
    if all(lap.pace is None for lap in lap_paces):  # not a run
        lap_paces = []
    detected: list[_SegmentRow] = []
    for s in detect(channels, sig, measure, pace):
        hr = by_hr(s.avg_hr)
        detected.append(
            (
                s.start_s,
                s.duration_s,
                s.distance_m,
                s.avg_speed,
                s.avg_hr,
                s.avg_power,
                hr if measure == "hr" else s.intensity,
                hr,
                s.pace_intensity,
            )
        )
    if not detected and (total := activity.moving_time_s or activity.elapsed_time_s):
        detected = [(0.0, float(total), None, None, None, None, None, None, None)]

    old = list(
        session.execute(
            select(ActivitySegment.start_offset_s, ActivitySegment.duration_s)
            .where(ActivitySegment.activity_id == activity.id, ActivitySegment.source == "detected")
            .order_by(ActivitySegment.idx)
        )
    )
    # no stored rows means nothing moved: corrections survive a deleted-and-recomputed table
    moved = bool(old) and (
        len(old) != len(detected)
        or any(
            abs(a - b[0]) > SEGMENT_TOLERANCE_S or abs(d - b[1]) > SEGMENT_TOLERANCE_S
            for (a, d), b in zip(old, detected, strict=False)
        )
    )
    session.execute(delete(ActivitySegment).where(ActivitySegment.activity_id == activity.id))
    corrections = delete(SegmentCorrection).where(SegmentCorrection.activity_id == activity.id)
    if moved:
        session.execute(corrections.where(SegmentCorrection.source == "detected"))
    for source, count in (("device", len(laps)), ("detected", len(detected))):
        session.execute(
            corrections.where(SegmentCorrection.source == source, SegmentCorrection.idx >= count)
        )
    for source, rows in (("device", device), ("detected", detected)):
        # only laps: a detected part is cut by heart rate, so its pace says nothing about its type
        types = classify([r[6] for r in rows], lap_paces if source == "device" else ())
        session.add_all(
            ActivitySegment(
                activity_id=activity.id,
                source=source,
                idx=i,
                start_offset_s=r[0],
                duration_s=r[1],
                distance_m=r[2],
                avg_speed=r[3],
                avg_hr=r[4],
                avg_power=r[5],
                intensity=r[6],
                hr_intensity=r[7],
                pace_intensity=r[8],
                type=t,
            )
            for i, (r, t) in enumerate(zip(rows, types, strict=True))
        )
    activity.segments_key = _segments_key(family, th)


def fill_segments(session: Session) -> None:
    """Compute the segments of activities whose key is not the current one (design D1)."""
    cache: dict[str, Thresholds] = {}
    for a in session.scalars(select(Activity).where(Activity.detail_status != "pending")):
        family = session.get_one(Sport, a.sport_key).family
        if a.segments_key != _segments_key(family, _family_thresholds(session, family, cache)):
            save_segments(session, a, cache)


def rebuild_normalized(session: Session, data_dir: Path) -> None:
    """Rerun the normalizers over the stored raw payloads and files."""
    cache: dict[str, Thresholds] = {}
    for a in session.scalars(select(Activity)):
        for k, v in activity_from_payload(json.loads(a.raw_json)).items():
            setattr(a, k, v)
        path = raw_dir(data_dir, "streams", a.start_time.date()) / f"{a.id}.json.gz"
        if path.exists():
            _save_streams(session, a.id, json.loads(gzip.decompress(path.read_bytes())))
        _save_laps(session, data_dir, a)
        save_segments(session, a, cache)
    for w in session.scalars(select(WellnessDay)):
        set_wellness(session, w, json.loads(w.raw_json))
    session.flush()


def delete_activity(session: Session, data_dir: Path, activity_id: str) -> None:
    """Delete locally with its stream row (cascade) and raw files. Commits, then unlinks files."""
    a = session.get(Activity, activity_id)
    if a is None:
        return
    files = [
        f
        for kind in ("fit", "streams")
        for f in raw_dir(data_dir, kind, a.start_time.date()).glob(f"{a.id}.*")
    ]
    session.delete(a)
    session.commit()  # files go only after the row is really gone
    for f in files:
        f.unlink()


def fill_missing(session: Session, data_dir: Path) -> None:
    """Startup catch-up for rows stored before laps and thumbnails existed; no network."""
    for a in session.scalars(
        select(Activity).where(Activity.laps_status.is_(None), Activity.detail_status != "pending")
    ):
        _save_laps(session, data_dir, a)
    missing = select(ActivityStream).where(
        ActivityStream.lat.is_not(None),
        ~select(ActivityTrackThumb.activity_id)
        .where(ActivityTrackThumb.activity_id == ActivityStream.activity_id)
        .exists(),
    )
    for st in session.scalars(missing):
        _save_thumb(
            session,
            st.activity_id,
            decode_channel("lat", st.lat or b""),
            decode_channel("lng", st.lng or b""),
        )
    session.flush()
    fill_segments(session)
