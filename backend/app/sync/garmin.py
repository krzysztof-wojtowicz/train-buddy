"""Daily Garmin metrics, run by the sync worker in its own error scope (design D5)."""

import json
import logging
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from typing import Any

from pydantic import BaseModel
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.db.engine import read_session
from app.domain.training import GarminDay, GarminState
from app.integrations.garmin import (
    GarminAuthError,
    GarminClient,
    GarminError,
    HrvDay,
    MaxMet,
)

MAX_DAYS = 365
OVERLAP_DAYS = 7  # read again before the last success
WINDOW_DAYS = 28
INTERVAL = timedelta(hours=3)
IDENTIFIERS = {"userProfilePk", "userId", "profileId", "deviceId"}

log = logging.getLogger(__name__)


class GarminStatus(BaseModel):
    configured: bool
    last_success_at: datetime | None
    last_error: str | None
    last_error_at: datetime | None
    auth_failed: bool


def garmin_status(session: Session, configured: bool) -> GarminStatus:
    s = session.get(GarminState, 1) or GarminState(auth_failed=False)
    return GarminStatus(
        configured=configured,
        last_success_at=s.last_success_at,
        last_error=s.last_error,
        last_error_at=s.last_error_at,
        auth_failed=s.auth_failed,
    )


def _raw(model: BaseModel) -> dict[str, Any]:
    return {k: v for k, v in model.model_dump(mode="json").items() if k not in IDENTIFIERS}


class GarminService:
    def __init__(
        self,
        engine: Engine,
        client: GarminClient,
        clock: Callable[[], datetime] = lambda: datetime.now(UTC),
    ) -> None:
        self._engine, self._client, self._clock = engine, client, clock

    def run(self, should_stop: Callable[[], bool] = lambda: False, manual: bool = True) -> None:
        """One read, at most every 3 h. Records any error, never raises.

        After a rejected key a manual pass (also the first after a restart) does not wait.
        """
        try:
            now = self._clock()
            with read_session(self._engine) as s:
                state = s.get(GarminState, 1)
                success = state.last_success_at if state else None
                if state and not (manual and state.auth_failed):
                    tried = [t for t in (state.last_success_at, state.last_error_at) if t]
                    if tried and now - max(tried) < INTERVAL:
                        return
            today = now.astimezone().date()
            first = today - timedelta(days=MAX_DAYS - 1)
            if success:
                first = max(first, success.astimezone().date() - timedelta(days=OVERLAP_DAYS))
            end = today
            while end >= first:  # newest first, so a failure midway still leaves the latest days
                if should_stop():
                    return  # not recorded, so the next start reads the whole range again
                start = max(end - timedelta(days=WINDOW_DAYS - 1), first)
                self._store(self._client.max_met(start, end), self._client.hrv(start, end), now)
                end = start - timedelta(days=1)
            self._record(None)
        except GarminError as e:
            log.error("garmin read failed: %s", e)
            self._record(str(e), auth_failed=isinstance(e, GarminAuthError))
        except Exception as e:  # never stop the worker; the type only, so no secret can slip out
            log.error("garmin read crashed: %s", type(e).__name__)
            self._record(f"Garmin read failed ({type(e).__name__})")

    def _store(self, met: list[MaxMet], hrv: list[HrvDay], now: datetime) -> None:
        values: dict[date, dict[str, float | None]] = {}
        raw: dict[date, dict[str, Any]] = {}
        for entry in met:
            for column, key, v in (
                ("vo2max_run", "generic", entry.generic),
                ("vo2max_ride", "cycling", entry.cycling),
            ):
                if v:
                    precise = v.vo2MaxPreciseValue
                    values.setdefault(v.calendarDate, {})[column] = (
                        v.vo2MaxValue if precise is None else precise
                    )
                    raw.setdefault(v.calendarDate, {})[key] = _raw(v)
        for h in hrv:
            day = values.setdefault(h.calendarDate, {})
            if h.baseline:
                day["hrv_low"] = h.baseline.balancedLow
                day["hrv_high"] = h.baseline.balancedUpper
            raw.setdefault(h.calendarDate, {})["hrv"] = _raw(h)
        with Session(self._engine) as s, s.begin():
            for d, got in values.items():
                s.merge(  # every column is given, so reading a day again replaces it
                    GarminDay(
                        date=d,
                        vo2max_run=got.get("vo2max_run"),
                        vo2max_ride=got.get("vo2max_ride"),
                        hrv_low=got.get("hrv_low"),
                        hrv_high=got.get("hrv_high"),
                        raw_json=json.dumps(raw[d]),
                        fetched_at=now,
                    )
                )

    def _record(self, error: str | None, auth_failed: bool = False) -> None:
        with Session(self._engine) as s, s.begin():
            state = s.get(GarminState, 1) or GarminState(id=1)
            s.add(state)
            state.auth_failed, state.last_error = auth_failed, error
            if error is None:
                state.last_success_at, state.last_error_at = self._clock(), None
            else:
                state.last_error_at = self._clock()
