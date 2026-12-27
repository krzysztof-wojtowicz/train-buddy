"""Single background sync thread (design D7): one run at a time, woken by trigger or interval."""

import logging
import threading
import time
from collections.abc import Callable
from functools import partial
from typing import Literal

from app.sync.garmin import GarminService
from app.sync.service import SyncService

log = logging.getLogger(__name__)


def _guard(name: str, run: Callable[[], None]) -> None:
    """The services record their own errors; if even that fails, the thread must live on."""
    try:
        run()
    except Exception as e:  # the type only, so no secret can slip out
        log.error("%s crashed: %s", name, type(e).__name__)


class SyncWorker:
    def __init__(
        self, service: SyncService, poll_seconds: float, garmin: GarminService | None = None
    ) -> None:
        self._service, self._poll_seconds, self._garmin = service, poll_seconds, garmin
        self._stop, self._trigger = threading.Event(), threading.Event()
        self._running = False
        self._thread = threading.Thread(target=self._loop, name="sync-worker", daemon=True)

    @property
    def running(self) -> bool:
        return self._running

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        self._trigger.set()
        self._thread.join()

    def trigger(self) -> Literal["started", "already_running"]:
        if self._running:
            return "already_running"
        self._trigger.set()
        return "started"

    def _loop(self) -> None:
        manual = True  # the first pass after a restart retries even after an auth failure
        while not self._stop.is_set():
            deadline = time.monotonic() + self._poll_seconds
            self._running = True

            def should_stop(d: float = deadline) -> bool:
                return self._stop.is_set() or time.monotonic() >= d

            try:  # details stop when the next poll is due, so a long backfill cannot starve polling
                _guard("sync", partial(self._service.run, should_stop, manual=manual))
            finally:
                self._running = False
            if self._garmin:  # separate: never touches the intervals.icu result
                _guard("garmin read", partial(self._garmin.run, self._stop.is_set, manual=manual))
            manual = self._trigger.wait(max(0.0, deadline - time.monotonic()))
            self._trigger.clear()
