import threading
from collections.abc import Callable
from typing import cast

import pytest

from app.sync.garmin import GarminService
from app.sync.service import SyncService
from app.sync.worker import SyncWorker


class FakeService:
    def __init__(self) -> None:
        self.calls: list[bool] = []
        self.entered, self.release = threading.Event(), threading.Event()
        self.second = threading.Event()

    def run(self, should_stop: Callable[[], bool], manual: bool) -> None:
        self.calls.append(manual)
        self.entered.set()
        if len(self.calls) == 2:
            self.second.set()
        while not should_stop() and not self.release.is_set():
            self.release.wait(0.01)


def _worker(svc: FakeService, poll: float) -> SyncWorker:
    return SyncWorker(cast(SyncService, svc), poll)


def test_trigger_while_running_starts_no_second_sync() -> None:
    """spec: intervals-sync / Periodic polling / Trigger while a sync is running"""
    svc = FakeService()
    w = _worker(svc, 3600)
    w.start()
    assert svc.entered.wait(5)
    assert w.trigger() == "already_running"
    svc.release.set()
    w.stop()
    assert not w._thread.is_alive()
    assert svc.calls == [True]


def test_overdue_poll_interrupts_long_run_and_runs_again() -> None:
    """spec: intervals-sync / Periodic polling (backfill must not starve polls)"""
    svc = FakeService()
    w = _worker(svc, 0.05)
    w.start()
    assert svc.second.wait(5)
    svc.release.set()
    w.stop()
    assert not w._thread.is_alive()
    assert svc.calls[:2] == [True, False]


def test_trigger_wakes_idle_worker() -> None:
    """spec: intervals-sync / Periodic polling / Manual trigger"""
    svc = FakeService()
    svc.release.set()
    w = _worker(svc, 3600)
    w.start()
    assert svc.entered.wait(5)
    for _ in range(500):
        if not w.running:
            break
        svc.release.wait(0.01)
    assert not w.running
    assert w.trigger() == "started"
    assert svc.second.wait(5)
    w.stop()
    assert not w._thread.is_alive()
    assert svc.calls[:2] == [True, True]


def test_idle_worker_polls_on_interval() -> None:
    """spec: intervals-sync / Periodic polling"""
    svc = FakeService()
    svc.release.set()
    w = _worker(svc, 0.05)
    w.start()
    assert svc.second.wait(5)
    w.stop()
    assert not w._thread.is_alive()
    assert svc.calls[:2] == [True, False]


def test_a_crashing_run_keeps_the_thread_alive(caplog: pytest.LogCaptureFixture) -> None:
    """spec: garmin-sync / Garmin failures stay isolated / Garmin down (worker survives)"""
    seen: list[str] = []
    again = threading.Event()

    class Broken:
        def __init__(self, name: str) -> None:
            self.name = name

        def run(self, should_stop: Callable[[], bool], manual: bool) -> None:
            seen.append(self.name)
            if seen.count("garmin") == 2:
                again.set()
            raise RuntimeError("SECRET")

    w = SyncWorker(cast(SyncService, Broken("sync")), 0.01, cast(GarminService, Broken("garmin")))
    w.start()
    assert again.wait(5)
    w.stop()
    assert seen[:4] == ["sync", "garmin", "sync", "garmin"]
    assert "sync crashed: RuntimeError" in caplog.text
    assert "garmin read crashed: RuntimeError" in caplog.text
    assert "SECRET" not in caplog.text
