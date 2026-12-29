"""Sync steps: initial, history listing, detail backfill, poll, status (design D6, D8)."""

import json
import logging
from collections.abc import Callable
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path
from typing import Any

from pydantic import BaseModel
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

from app.db.engine import read_session
from app.domain.training import Activity, AthleteSettings, SyncState, WellnessDay
from app.integrations.intervals import (
    IntervalsAuthError,
    IntervalsClient,
    IntervalsError,
    NoRecording,
)
from app.sync.garmin import GarminStatus, garmin_status
from app.sync.store import (
    STREAM_CHANNELS_VERSION,
    delete_activity,
    fill_segments,
    store_details,
    store_streams,
    upsert_activity,
    upsert_wellness,
)

INITIAL_DAYS = 90
POLL_ACTIVITY_DAYS = 30
POLL_WELLNESS_DAYS = 7
HISTORY_START = date(2000, 1, 1)
MAX_ATTEMPTS = 3

log = logging.getLogger(__name__)


class SyncStatus(BaseModel):
    configured: bool
    running: bool
    initial_complete: bool
    initial_completed_at: datetime | None
    backfill_complete: bool
    oldest_imported: datetime | None
    pending_count: int
    last_success_at: datetime | None
    last_error: str | None
    last_error_at: datetime | None
    auth_failed: bool
    activity_count: int
    wellness_count: int
    garmin: GarminStatus


def _midnight(d: date) -> datetime:
    return datetime.combine(d, time.min, tzinfo=UTC)


def _read_state(session: Session) -> SyncState:
    """A missing row means the defaults; it is not added, so a read session can use this."""
    return session.get(SyncState, 1) or SyncState(id=1, history_complete=False, auth_failed=False)


def _state(session: Session) -> SyncState:
    state = _read_state(session)
    session.add(state)
    return state


def sync_status(
    session: Session, configured: bool, running: bool, garmin_configured: bool = False
) -> SyncStatus:
    state = _read_state(session)
    pending = select(func.count()).select_from(Activity).where(Activity.detail_status == "pending")
    pending_count = session.scalar(pending) or 0
    return SyncStatus(
        configured=configured,
        running=running,
        initial_complete=state.initial_completed_at is not None,
        initial_completed_at=state.initial_completed_at,
        backfill_complete=state.history_complete and pending_count == 0,
        oldest_imported=session.scalar(select(func.min(Activity.start_time))),
        pending_count=pending_count,
        last_success_at=state.last_success_at,
        last_error=state.last_error,
        last_error_at=state.last_error_at,
        auth_failed=state.auth_failed,
        activity_count=session.scalar(select(func.count()).select_from(Activity)) or 0,
        wellness_count=session.scalar(select(func.count()).select_from(WellnessDay)) or 0,
        garmin=garmin_status(session, garmin_configured),
    )


class SyncService:
    def __init__(
        self,
        engine: Engine,
        data_dir: Path,
        client: IntervalsClient,
        clock: Callable[[], datetime] = lambda: datetime.now(UTC),
    ) -> None:
        self._engine, self._data_dir, self._client, self._clock = engine, data_dir, client, clock

    def run(self, should_stop: Callable[[], bool] = lambda: False, manual: bool = True) -> None:
        """One pass: initial or poll, history, backfill. Records any error, never raises.

        After an auth failure only a manual pass retries (design D8).
        """
        try:
            with read_session(self._engine) as s:
                state = _read_state(s)
                if not manual and state.auth_failed:
                    return
                initial_done = state.initial_completed_at is not None
            self.refresh_settings()
            self.poll() if initial_done else self.initial()
            self.list_history()
            self.fetch_pending(should_stop=should_stop)
            self.refresh_wellness()
            self.refresh_streams(should_stop=should_stop)
            self._record(None)
        except IntervalsAuthError as e:
            log.error("intervals.icu rejected the credentials")
            self._record(str(e), auth_failed=True)
        except IntervalsError as e:
            log.error("sync failed: %s", e)
            self._record(str(e))
        except Exception as e:  # keep the worker thread alive on anything unexpected
            log.exception("sync crashed")
            self._record(f"{type(e).__name__}: {e}")

    def refresh_settings(self) -> None:
        """Replace the stored sport settings; a failed read keeps the old copy (design D3)."""
        try:
            settings = self._optional(self._client.athlete)
        except IntervalsAuthError:
            raise
        except IntervalsError as e:
            log.warning("athlete settings failed: %s", e)
            return
        if settings is None:
            return
        with Session(self._engine) as s, s.begin():
            s.merge(AthleteSettings(id=1, raw_json=json.dumps(settings), fetched_at=self._clock()))
            fill_segments(s)  # new thresholds change intensities, zones and types

    def _record(self, error: str | None, auth_failed: bool = False) -> None:
        with Session(self._engine) as s, s.begin():
            state = _state(s)
            state.auth_failed = auth_failed
            if error is None:
                state.last_success_at = self._clock()
            else:
                state.last_error, state.last_error_at = error, self._clock()

    def _import_window(
        self, oldest: date, newest: date, wellness_oldest: date | None = None
    ) -> list[str]:
        """Store summaries of one window and return the activity IDs the source listed."""
        now = self._clock()
        activities = self._client.activities(oldest, newest)
        wellness = self._client.wellness(wellness_oldest or oldest, newest)
        with Session(self._engine) as s, s.begin():
            for a in activities:
                upsert_activity(s, a.model_dump(), now)
            for w in wellness:
                upsert_wellness(s, w.model_dump(), now)
        return [a.id for a in activities]

    def initial(self) -> None:
        start = self._clock().date() - timedelta(days=INITIAL_DAYS)
        self._import_window(start, self._clock().date())
        self.fetch_pending(since=_midnight(start))
        with Session(self._engine) as s, s.begin():
            state = _state(s)
            state.history_listed_before = start
            state.initial_completed_at = self._clock()

    def list_history(self) -> None:
        """Yearly windows backwards from the initial window; the cursor makes it resumable."""
        while True:
            with read_session(self._engine) as s:
                state = _read_state(s)
                if state.history_complete or state.history_listed_before is None:
                    return
                cursor = state.history_listed_before
            newest = cursor - timedelta(days=1)
            oldest = max(newest - timedelta(days=364), HISTORY_START)
            if newest >= HISTORY_START:
                self._import_window(oldest, newest)
            with Session(self._engine) as s, s.begin():
                state = _state(s)
                state.history_listed_before = oldest
                state.history_complete = oldest <= HISTORY_START

    def poll(self) -> None:
        today = self._clock().date()
        window_start = today - timedelta(days=POLL_ACTIVITY_DAYS)
        wellness_start = today - timedelta(days=POLL_WELLNESS_DAYS)
        tomorrow = today + timedelta(days=1)  # local date of a UTC-today activity can be tomorrow
        listed = set(self._import_window(window_start, tomorrow, wellness_start))
        # The source filters by local date: skip both window edges (lower +1 day, upper tomorrow).
        cutoff = _midnight(window_start + timedelta(days=1))
        upper = _midnight(tomorrow)
        with read_session(self._engine) as s:
            gone = [
                i
                for i in s.scalars(
                    select(Activity.id).where(
                        Activity.start_time >= cutoff, Activity.start_time < upper
                    )
                )
                if i not in listed
            ]
        for activity_id in gone:
            # own session: delete_activity commits and expires everything loaded in it
            with Session(self._engine) as s:
                delete_activity(s, self._data_dir, activity_id)
        self.fetch_pending(since=_midnight(window_start))

    def refresh_wellness(self) -> None:
        """Re-read all wellness once a day after the backfill: late uploads can be any age."""
        now = self._clock()
        with read_session(self._engine) as s:
            state = _read_state(s)
            done, refreshed = state.history_complete, state.wellness_refreshed_at
            oldest = [
                s.scalar(select(func.min(WellnessDay.date))),
                s.scalar(select(func.min(Activity.start_time))),
            ]
        if not done or (refreshed is not None and now - refreshed < timedelta(hours=24)):
            return
        starts = [o.date() if isinstance(o, datetime) else o for o in oldest if o is not None]
        newest, floor = now.date(), min(starts, default=now.date())
        while newest >= floor:
            oldest_day = max(newest - timedelta(days=364), floor)
            wellness = self._client.wellness(oldest_day, newest)
            with Session(self._engine) as s, s.begin():
                for w in wellness:
                    upsert_wellness(s, w.model_dump(), now)
            newest = oldest_day - timedelta(days=1)
        with Session(self._engine) as s, s.begin():
            _state(s).wellness_refreshed_at = now

    def fetch_pending(
        self, since: datetime | None = None, should_stop: Callable[[], bool] = lambda: False
    ) -> None:
        """Details of pending activities, newest first; a failing one is retried until `failed`."""
        while not should_stop():
            query = select(Activity.id).where(Activity.detail_status == "pending")
            if since is not None:
                query = query.where(Activity.start_time >= since)
            with read_session(self._engine) as s:
                activity_id = s.scalar(query.order_by(Activity.start_time.desc()).limit(1))
            if activity_id is None:
                return
            self._fetch_details(activity_id)

    def refresh_streams(self, should_stop: Callable[[], bool] = lambda: False) -> None:
        """Streams only, newest first, for activities fetched with an older channel set (D5)."""
        while not should_stop():
            with read_session(self._engine) as s:
                activity_id = s.scalar(
                    select(Activity.id)
                    .where(
                        Activity.detail_status == "done",
                        Activity.streams_version < STREAM_CHANNELS_VERSION,
                    )
                    .order_by(Activity.start_time.desc())
                    .limit(1)
                )
            if activity_id is None:
                return
            try:
                streams = self._fetch_streams(activity_id)
            except IntervalsAuthError:
                raise
            except (
                IntervalsError
            ) as e:  # skip it for good so one bad activity cannot block the rest
                log.warning("streams refresh of %s failed: %s", activity_id, e)
                streams = None
            with Session(self._engine) as s, s.begin():
                activity = s.get(Activity, activity_id)
                assert activity is not None
                store_streams(s, self._data_dir, activity, streams)

    def _fetch_streams(self, activity_id: str) -> list[dict[str, Any]] | None:
        return self._optional(lambda: [p.model_dump() for p in self._client.streams(activity_id)])

    def _fetch_details(self, activity_id: str) -> None:
        failed = False
        original = streams = None
        try:  # no transaction is open while the source answers (design D2)
            original = self._optional(lambda: self._client.original_file(activity_id))
            streams = self._fetch_streams(activity_id)
        except IntervalsAuthError:
            raise
        except IntervalsError as e:
            log.warning("details of %s failed: %s", activity_id, e)
            failed = True
        with Session(self._engine) as s, s.begin():
            activity = s.get(Activity, activity_id)
            if activity is None:  # deleted during the download
                return
            if failed:
                activity.detail_attempts += 1
                if activity.detail_attempts >= MAX_ATTEMPTS:
                    activity.detail_status = "failed"
                return
            store_details(s, self._data_dir, activity, original, streams)

    @staticmethod
    def _optional[T](fetch: Callable[[], T]) -> T | None:
        try:
            return fetch()
        except NoRecording:
            return None
