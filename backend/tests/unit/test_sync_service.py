import json
from collections.abc import Callable, Iterator
from copy import deepcopy
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx
import pytest
from pydantic import SecretStr
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

from app.db.engine import make_engine
from app.db.migrate import upgrade_to_head
from app.domain.check_in import CheckIn
from app.domain.training import (
    Activity,
    ActivityAnnotation,
    ActivityStream,
    AthleteSettings,
    GarminExportDay,
    SyncState,
    WellnessDay,
)
from app.integrations.intervals import IntervalsClient
from app.sync.service import SyncService, sync_status
from app.sync.store import STREAM_CHANNELS_VERSION, delete_activity

FIXTURES = Path(__file__).parents[1] / "fixtures" / "intervals"
NOW = datetime(2026, 12, 19, 12, tzinfo=UTC)


def _load(name: str) -> Any:
    return json.loads((FIXTURES / name).read_text())


def activity(activity_id: str, day: str, **over: Any) -> dict[str, Any]:
    base = deepcopy(next(a for a in _load("activities.json") if a["type"] == "Run"))
    base.update(id=activity_id, start_date=f"{day}T08:00:00Z", start_date_local=f"{day}T09:00:00")
    return base | over


class FakeIntervals:
    """In-memory intervals.icu: serves activities, wellness, files and streams."""

    def __init__(self) -> None:
        self.activities = {a["id"]: a for a in _load("activities.json")}
        self.wellness = _load("wellness.json")
        self.fail: set[str] = set()
        self.missing: set[str] = set()
        self.unauthorized = False
        self.files: list[str] = []
        self.streams_requests: list[str] = []
        self.fail_wellness = False
        self.fail_athlete = False
        self.athlete = _load("athlete.json")
        self.on_file: Callable[[str], None] = lambda activity_id: None

    def add(self, *items: dict[str, Any]) -> None:
        self.activities.update({a["id"]: a for a in items})

    def __call__(self, req: httpx.Request) -> httpx.Response:
        path, q = req.url.path.removeprefix("/api/v1"), req.url.params
        if self.unauthorized:
            return httpx.Response(401)
        if path == "/athlete/i1":
            return httpx.Response(500 if self.fail_athlete else 200, json=self.athlete)
        if path.endswith("/activities"):
            return httpx.Response(
                200,
                json=[
                    a
                    for a in self.activities.values()
                    if q["oldest"] <= a["start_date_local"][:10] <= q["newest"]
                ],
            )
        if path.endswith("/wellness"):
            if self.fail_wellness and q["oldest"] < "2026-12-01":
                return httpx.Response(500)
            return httpx.Response(
                200, json=[w for w in self.wellness if q["oldest"] <= w["id"] <= q["newest"]]
            )
        activity_id = path.split("/")[2]
        if activity_id in self.missing:
            return httpx.Response(404)
        if activity_id in self.fail:
            return httpx.Response(500)
        if path.endswith("/file"):
            self.files.append(activity_id)
            self.on_file(activity_id)
            return httpx.Response(200, content=b"\x00\x00\x00\x00.FIT-blob")
        self.streams_requests.append(activity_id)
        return httpx.Response(200, json=_load("streams_outdoor.json"))


@pytest.fixture
def engine(tmp_path: Path) -> Iterator[Engine]:
    e = make_engine(tmp_path / "t.db")
    upgrade_to_head(e)
    yield e
    e.dispose()


@pytest.fixture
def server() -> FakeIntervals:
    s = FakeIntervals()
    s.add(
        activity("i-old-1", "2026-01-10"),
        activity("i-old-2", "2025-06-01"),
        activity("i-old-3", "2024-03-03"),
    )
    return s


@pytest.fixture
def make_service(
    engine: Engine, tmp_path: Path, server: FakeIntervals
) -> Callable[[], SyncService]:
    def make() -> SyncService:
        client = IntervalsClient(
            "i1", SecretStr("k"), transport=httpx.MockTransport(server), sleep=lambda s: None
        )
        return SyncService(engine, tmp_path, client, clock=lambda: NOW)

    return make


def rows(engine: Engine) -> dict[str, Activity]:
    with Session(engine) as s:
        found = {a.id: a for a in s.scalars(select(Activity))}
        s.expunge_all()
        return found


def test_first_sync_imports_last_90_days(
    engine: Engine, make_service: Callable[[], SyncService]
) -> None:
    """spec: intervals-sync / Initial sync of recent data / First sync imports the last 90 days"""
    make_service().initial()
    found = rows(engine)
    assert len(found) == 9
    assert {a.detail_status for a in found.values()} == {"done"}
    assert not any(i.startswith("i-old") for i in found)
    with Session(engine) as s:
        assert s.scalar(select(func.count()).select_from(WellnessDay)) == 3


def test_initial_sync_completion_recorded(
    engine: Engine, make_service: Callable[[], SyncService]
) -> None:
    """spec: intervals-sync / Initial sync of recent data / Initial sync completion is recorded"""
    make_service().initial()
    with Session(engine) as s:
        status = sync_status(s, configured=True, running=False)
    assert status.initial_complete
    assert status.initial_completed_at == NOW


def test_backfill_newest_to_oldest_and_completes(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Full history backfill / Backfill proceeds newest to oldest
    spec: intervals-sync / Full history backfill / Backfill completes"""
    make_service().run()
    assert server.files[-3:] == ["i-old-1", "i-old-2", "i-old-3"]
    with Session(engine) as s:
        status = sync_status(s, configured=True, running=False)
    assert status.backfill_complete
    assert status.pending_count == 0
    assert status.last_error is None


def test_backfill_resumes_after_restart(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Full history backfill / Backfill resumes after restart"""
    make_service().run(should_stop=lambda: len(server.files) >= 10)
    first = list(server.files)
    assert first[-1] == "i-old-1"
    make_service().run()  # a new instance: only the rows still pending are fetched
    assert server.files[len(first) :] == ["i-old-2", "i-old-3"]


def test_one_activity_fails(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Polite and resilient requests / One activity fails"""
    server.fail = {"i-old-2"}  # 500 on every try: RetriesExhausted, counted as an attempt
    make_service().run()
    found = rows(engine)
    assert found["i-old-2"].detail_status == "failed"
    assert found["i-old-2"].detail_attempts == 3
    assert found["i-old-1"].detail_status == found["i-old-3"].detail_status == "done"


def test_poll_new_edited_and_deleted(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Periodic polling / New activity appears after a poll
    spec: intervals-sync / Changes and deletions at the source / Activity edited at the source
    spec: intervals-sync / Changes and deletions at the source / Activity deleted at the source"""
    service = make_service()
    service.run()
    before = rows(engine)
    assert "i-new" not in before
    victim = "i224864882"
    raw_files = list(tmp_files(engine, victim))
    assert raw_files
    server.add(activity("i-new", "2026-12-19"))
    server.activities["i224864856"]["name"] = "Renamed"
    server.activities["i224864856"]["type"] = "Ride"
    del server.activities[victim]
    service.run()
    after = rows(engine)
    assert after["i-new"].detail_status == "done"
    assert after["i224864856"].name == "Renamed"
    assert after["i224864856"].external_type == "Ride"
    assert victim not in after
    assert not any(f.exists() for f in raw_files)
    assert after["i224864231"].detail_status == "done"  # untouched neighbours stay
    assert "i-old-3" in after  # older than the poll window: never deleted by a poll


def tmp_files(engine: Engine, activity_id: str) -> Iterator[Path]:
    data_dir = Path(str(engine.url.database)).parent
    yield from data_dir.glob(f"raw/*/*/*/{activity_id}.*")


def test_invalid_credentials_stop_sync_without_changes(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Polite and resilient requests / Invalid credentials"""
    service = make_service()
    service.initial()
    before = {i: a.raw_json for i, a in rows(engine).items()}
    server.unauthorized = True
    server.activities["i224864856"]["name"] = "Changed"
    service.run()
    assert {i: a.raw_json for i, a in rows(engine).items()} == before
    with Session(engine) as s:
        status = sync_status(s, configured=True, running=False)
        assert s.get(SyncState, 1) is not None
    assert status.auth_failed
    assert status.last_error and "401" in status.last_error


def test_status_during_backfill(engine: Engine, make_service: Callable[[], SyncService]) -> None:
    """spec: intervals-sync / Sync status / Status during backfill"""
    make_service().run(should_stop=lambda: True)  # initial done, history listed, details pending
    with Session(engine) as s:
        status = sync_status(s, configured=True, running=False)
    assert status.initial_complete
    assert not status.backfill_complete
    assert status.pending_count == 3
    assert status.oldest_imported == datetime(2024, 3, 3, 8, tzinfo=UTC)
    assert status.activity_count == 12
    assert status.wellness_count == 3


def test_auth_failure_clears_after_successful_run(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    server.unauthorized = True
    service = make_service()
    service.run()
    assert rows(engine) == {}
    server.unauthorized = False
    service.run()
    with Session(engine) as s:
        status = sync_status(s, configured=True, running=False)
    assert not status.auth_failed
    assert status.initial_complete
    assert status.last_success_at == NOW


def test_activity_without_recording_is_none_not_failed(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    server.missing = {"i-old-1"}
    make_service().run()
    found = rows(engine)["i-old-1"]
    assert found.detail_status == "none"
    assert found.detail_attempts == 0


def test_empty_account_completes_initial_and_history(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    server.activities.clear()
    server.wellness = []
    make_service().run()
    with Session(engine) as s:
        status = sync_status(s, configured=True, running=False)
    assert status.initial_complete
    assert status.backfill_complete
    assert (status.activity_count, status.wellness_count, status.oldest_imported) == (0, 0, None)


def test_poll_keeps_activity_whose_local_date_is_tomorrow(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Changes and deletions at the source / Activity deleted at the source
    (edge: an activity whose local date is after the UTC today)"""
    service = make_service()
    service.run()
    late = activity("i-late", "2026-12-19", start_date="2026-12-19T23:30:00Z")
    late["start_date_local"] = "2026-12-20T00:30:00"
    server.add(late)  # the poll lists up to tomorrow, so it is imported, not judged missing
    service.run()
    service.run()
    assert "i-late" in rows(engine)


def test_poll_deletes_activity_from_today(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Changes and deletions at the source / Activity deleted at the source
    (edge: the activity started on the poll's own UTC day)"""
    server.add(activity("i-today", "2026-12-19"))
    service = make_service()
    service.run()
    assert "i-today" in rows(engine)
    del server.activities["i-today"]
    service.run()
    assert "i-today" not in rows(engine)


def test_unexpected_error_is_recorded_not_raised(
    engine: Engine, make_service: Callable[[], SyncService], monkeypatch: pytest.MonkeyPatch
) -> None:
    """spec: intervals-sync / Polite and resilient requests / Rate limited
    (worker survives); unexpected errors are recorded
    """
    service = make_service()
    monkeypatch.setattr(service, "initial", lambda: (_ for _ in ()).throw(OSError("disk")))
    service.run()
    with Session(engine) as s:
        status = sync_status(s, configured=True, running=False)
    assert status.last_error == "OSError: disk"
    assert status.last_error_at == NOW
    assert status.last_success_at is None


def test_scheduled_run_skipped_after_auth_failure(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Polite and resilient requests / Invalid credentials
    (no sync until manual trigger or restart)
    """
    server.unauthorized = True
    make_service().run()
    server.unauthorized = False
    make_service().run(manual=False)
    with Session(engine) as s:
        assert sync_status(s, configured=True, running=False).auth_failed
    make_service().run(manual=True)
    with Session(engine) as s:
        assert not sync_status(s, configured=True, running=False).auth_failed


def test_late_wellness_upload_is_picked_up(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Daily wellness history refresh / Late wellness upload is picked up"""
    make_service().run()
    server.wellness.append({"id": "2025-06-01", "hrv": 61.0, "sleepSecs": 27000})
    with Session(engine) as s, s.begin():
        s.get(SyncState, 1).wellness_refreshed_at = NOW - timedelta(hours=25)  # type: ignore[union-attr]
    make_service().run()
    with Session(engine) as s:
        day = s.get(WellnessDay, date(2025, 6, 1))
        assert day is not None
        assert (day.hrv, day.sleep_s) == (61.0, 27000)


def test_wellness_refresh_at_most_once_a_day(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Daily wellness history refresh / At most once a day"""
    make_service().run()
    server.wellness.append({"id": "2025-06-01", "hrv": 61.0})
    make_service().run()
    with Session(engine) as s:
        assert s.get(WellnessDay, date(2025, 6, 1)) is None


def test_no_wellness_refresh_before_backfill(
    engine: Engine, make_service: Callable[[], SyncService]
) -> None:
    """spec: intervals-sync / Daily wellness history refresh / Not before backfill"""
    make_service().refresh_wellness()
    with Session(engine) as s:
        assert s.get(SyncState, 1) is None or s.get(SyncState, 1).wellness_refreshed_at is None  # type: ignore[union-attr]


def test_failed_wellness_refresh_is_retried(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Daily wellness history refresh / Failed refresh is retried"""
    make_service().run()
    with Session(engine) as s, s.begin():
        s.get(SyncState, 1).wellness_refreshed_at = NOW - timedelta(hours=25)  # type: ignore[union-attr]
    server.wellness.append({"id": "2025-06-01", "hrv": 61.0})
    server.fail_wellness = True
    make_service().run()
    with Session(engine) as s:
        assert s.get(SyncState, 1).wellness_refreshed_at == NOW - timedelta(hours=25)  # type: ignore[union-attr]
    server.fail_wellness = False
    make_service().run()
    with Session(engine) as s:
        assert s.get(SyncState, 1).wellness_refreshed_at == NOW  # type: ignore[union-attr]
        assert s.get(WellnessDay, date(2025, 6, 1)) is not None


def test_wellness_refresh_replaces_changed_day_as_a_whole(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Daily wellness history refresh (changed days replaced whole)"""
    server.wellness.append({"id": "2025-06-01", "hrv": 61.0, "sleepSecs": 27000})
    make_service().run()
    server.wellness[-1] = {"id": "2025-06-01", "hrv": 70.0}
    with Session(engine) as s, s.begin():
        s.get(SyncState, 1).wellness_refreshed_at = NOW - timedelta(hours=25)  # type: ignore[union-attr]
    make_service().run()
    with Session(engine) as s:
        day = s.get(WellnessDay, date(2025, 6, 1))
        assert day is not None
        assert (day.hrv, day.sleep_s) == (70.0, None)


def test_wellness_refresh_keeps_imported_value(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Daily wellness history refresh / Imported value kept"""
    server.wellness.append({"id": "2025-06-01", "hrv": 61.0})
    make_service().run()
    with Session(engine) as s, s.begin():
        s.add(GarminExportDay(date=date(2025, 6, 1), hrv=50, steps=9812))
        s.get(SyncState, 1).wellness_refreshed_at = NOW - timedelta(hours=25)  # type: ignore[union-attr]
    make_service().run()
    with Session(engine) as s:
        day = s.get_one(WellnessDay, date(2025, 6, 1))
        assert (day.hrv, day.steps) == (61.0, 9812)


def _old_streams(engine: Engine, ids: list[str]) -> None:
    with Session(engine) as s, s.begin():
        for a in s.scalars(select(Activity).where(Activity.id.in_(ids))):
            a.streams_version = 0


def test_streams_history_refreshed_once(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Streams refreshed when channels are added / History refreshed once"""
    make_service().run()
    ids = list(rows(engine))
    _old_streams(engine, ids)
    server.streams_requests.clear()
    server.files.clear()
    make_service().refresh_streams()
    make_service().refresh_streams()
    newest_first = sorted(ids, key=lambda i: rows(engine)[i].start_time, reverse=True)
    assert server.streams_requests == newest_first
    assert server.files == []
    assert {a.streams_version for a in rows(engine).values()} == {STREAM_CHANNELS_VERSION}


def test_streams_refresh_resumes_after_restart(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Streams refreshed when channels are added / Refresh resumes after restart"""  # noqa: E501
    make_service().run()
    ids = list(rows(engine))
    _old_streams(engine, ids)
    server.streams_requests.clear()
    calls = iter([False, False, True])  # stop after two activities
    make_service().refresh_streams(should_stop=lambda: next(calls))
    first = list(server.streams_requests)
    assert len(first) == 2
    make_service().refresh_streams()  # a new service, as after a restart
    assert len(server.streams_requests) == len(ids)
    assert server.streams_requests[:2] == first and len(set(server.streams_requests)) == len(ids)


def test_streams_refresh_keeps_user_data(
    engine: Engine, make_service: Callable[[], SyncService]
) -> None:
    """spec: intervals-sync / Streams refreshed when channels are added / Refresh keeps user data"""
    make_service().run()
    target = next(iter(rows(engine)))
    with Session(engine) as s, s.begin():
        s.add(
            ActivityAnnotation(
                activity_id=target, rpe=7, feel=2, comment="ok", sport_key="ride", hidden=True
            )
        )
    _old_streams(engine, [target])
    make_service().refresh_streams()
    with Session(engine) as s:
        n = s.get_one(ActivityAnnotation, target)
        assert (n.rpe, n.feel, n.comment, n.sport_key, n.hidden) == (7, 2, "ok", "ride", True)


def test_streams_refresh_error_does_not_block_wellness_or_loop(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Streams refreshed when channels are added / History refreshed once (error)"""  # noqa: E501
    make_service().run()
    ids = list(rows(engine))
    _old_streams(engine, ids)
    server.wellness.append({"id": "2025-06-01", "hrv": 61.0, "sleepSecs": 27000})
    with Session(engine) as s, s.begin():
        s.get(SyncState, 1).wellness_refreshed_at = NOW - timedelta(hours=25)  # type: ignore[union-attr]
    server.fail.add(ids[0])
    make_service().run()  # does not raise, every activity is passed over once
    assert {a.streams_version for a in rows(engine).values()} == {STREAM_CHANNELS_VERSION}
    with Session(engine) as s:
        assert s.get(WellnessDay, date(2025, 6, 1)) is not None
        assert s.get(ActivityStream, ids[0]) is not None  # the old row survives the failure


def _settings(engine: Engine) -> list[dict[str, Any]]:
    with Session(engine) as s:
        row = s.get(AthleteSettings, 1)
        return json.loads(row.raw_json) if row else []


def test_settings_stored(engine: Engine, make_service: Callable[[], SyncService]) -> None:
    """spec: intervals-sync / Athlete sport settings / Settings stored"""
    make_service().run()
    run = next(e for e in _settings(engine) if "Run" in e["types"])
    fixture = next(e for e in _load("athlete.json")["sportSettings"] if "Run" in e["types"])
    assert run["threshold_pace"] == fixture["threshold_pace"]


def test_settings_read_fails(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: intervals-sync / Athlete sport settings / Settings read fails"""
    make_service().run()
    before = _settings(engine)
    server.fail_athlete = True
    server.athlete = {"sportSettings": []}
    make_service().run()
    assert _settings(engine) == before
    with Session(engine) as s:
        assert sync_status(s, configured=True, running=False).last_error is None


def test_check_in_saved_during_a_slow_download(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals
) -> None:
    """spec: data-store / Concurrent writes wait / Slow download"""

    def save(_: str) -> None:
        with Session(engine) as s, s.begin():
            s.merge(CheckIn(date=NOW.date(), note="saved", updated_at=NOW))

    server.on_file = save
    make_service().run()
    with Session(engine) as s:
        assert s.get_one(CheckIn, NOW.date()).note == "saved"
        assert sync_status(s, configured=True, running=False).last_error is None
        assert s.get_one(Activity, "i-old-1").detail_status == "done"


def test_activity_deleted_during_its_download(
    engine: Engine, make_service: Callable[[], SyncService], server: FakeIntervals, tmp_path: Path
) -> None:
    """spec: data-store / Concurrent writes wait / Slow download (nothing is stored for it)"""

    def delete(activity_id: str) -> None:
        if activity_id == "i-old-1":
            with Session(engine) as s:
                delete_activity(s, tmp_path, activity_id)

    server.on_file = delete
    make_service().run()
    with Session(engine) as s:
        assert s.get(Activity, "i-old-1") is None
        assert sync_status(s, configured=True, running=False).last_error is None
    assert not list(tmp_path.rglob("i-old-1.*"))
