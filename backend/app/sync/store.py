"""Raw-first storage of imported data, rebuild from raw, local deletion (design D5)."""

import gzip
import json
from collections.abc import Mapping, Sequence
from datetime import datetime
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.raw import raw_dir, store_raw
from app.domain.sports import resolve_sport
from app.domain.training import (
    CHANNELS,
    SOURCE,
    Activity,
    ActivityStream,
    WellnessDay,
    activity_from_payload,
    encode_channel,
    streams_from_payload,
    wellness_from_payload,
)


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


def upsert_wellness(
    session: Session, payload: Mapping[str, Any], fetched_at: datetime
) -> WellnessDay:
    values = wellness_from_payload(payload)
    row = session.get(WellnessDay, values["date"])
    if row is None:
        row = WellnessDay(date=values["date"])
        session.add(row)
    for k, v in values.items():
        setattr(row, k, v)
    row.raw_json, row.fetched_at = json.dumps(payload), fetched_at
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
    if streams is not None:
        raw = json.dumps(streams).encode()
        store_raw(data_dir, "streams", day, activity.id, "json.gz", gzip.compress(raw, mtime=0))
        _save_streams(session, activity.id, streams)
    activity.detail_status = "done" if original is not None or streams is not None else "none"
    session.flush()


def _save_streams(session: Session, activity_id: str, streams: Sequence[Mapping[str, Any]]) -> None:
    channels = streams_from_payload(streams)
    row = session.get(ActivityStream, activity_id)
    if row is None:
        row = ActivityStream(activity_id=activity_id)
        session.add(row)
    row.sample_count = max((len(v) for v in channels.values()), default=0)
    for c in CHANNELS:
        setattr(row, c, encode_channel(c, channels[c]) if c in channels else None)


def rebuild_normalized(session: Session, data_dir: Path) -> None:
    """Rerun the normalizers over the stored raw payloads and files."""
    for a in session.scalars(select(Activity)):
        for k, v in activity_from_payload(json.loads(a.raw_json)).items():
            setattr(a, k, v)
        path = raw_dir(data_dir, "streams", a.start_time.date()) / f"{a.id}.json.gz"
        if path.exists():
            _save_streams(session, a.id, json.loads(gzip.decompress(path.read_bytes())))
    for w in session.scalars(select(WellnessDay)):
        for k, v in wellness_from_payload(json.loads(w.raw_json)).items():
            setattr(w, k, v)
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
