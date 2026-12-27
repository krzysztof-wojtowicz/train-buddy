import json
import logging
from collections.abc import Callable, Iterator
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import httpx
import pytest
from pydantic import SecretStr
from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from app.db.engine import make_engine
from app.db.migrate import upgrade_to_head
from app.domain.training import GarminDay
from app.integrations.garmin import GarminClient
from app.sync.garmin import GarminService, GarminStatus, garmin_status

KEY, TOKEN = "key-SECRET", "token-SECRET-0123456789"
NOW = datetime(2026, 12, 27, 12, tzinfo=UTC)
TODAY = date(2026, 12, 27)


class Garmin:
    """A fake Personal API; `met` and `hrv` answer the data requests."""

    def __init__(self) -> None:
        self.seen: list[str] = []
        self.status = 200
        self.run_vo2 = 51.0
        self.empty = False

    def __call__(self, r: httpx.Request) -> httpx.Response:
        if r.method == "POST":
            return httpx.Response(200, text=TOKEN)
        self.seen.append(r.url.path)
        if self.status != 200:
            return httpx.Response(self.status, text=KEY)
        start, end = (date.fromisoformat(p) for p in r.url.path.split("/")[-2:])
        if self.empty or not start <= TODAY <= end:
            return httpx.Response(204)
        if "maxmet" in r.url.path:
            day = {"calendarDate": str(TODAY), "vo2MaxValue": 51.0, "userId": 7}
            return httpx.Response(
                200,
                json=[
                    {
                        "userId": 7,
                        "generic": {**day, "vo2MaxPreciseValue": self.run_vo2},
                        "cycling": None,
                    },
                    {"generic": None, "cycling": {**day, "vo2MaxPreciseValue": None}},
                ],
            )
        summary = {
            "calendarDate": str(TODAY),
            "weeklyAvg": None,
            "status": "NONE",
            "baseline": {"balancedLow": 41, "balancedUpper": 61},
        }
        return httpx.Response(200, json={"userProfilePk": 7, "hrvSummaries": [summary]})


@pytest.fixture
def engine(tmp_path: Path) -> Iterator[Engine]:
    e = make_engine(tmp_path / "t.db")
    upgrade_to_head(e)
    yield e
    e.dispose()


def service(engine: Engine, garmin: Garmin, clock: Callable[[], datetime]) -> GarminService:
    client = GarminClient(
        SecretStr(KEY), httpx.MockTransport(garmin), monotonic=lambda: 0.0, sleep=lambda s: None
    )
    return GarminService(engine, client, clock)


def days(engine: Engine) -> list[GarminDay]:
    with Session(engine) as s:
        return list(s.scalars(select(GarminDay)))


def status(engine: Engine) -> GarminStatus:
    with Session(engine) as s:
        return garmin_status(s, configured=True)


def test_first_run(engine: Engine) -> None:
    """spec: garmin-sync / Daily Garmin metrics / First run"""
    garmin = Garmin()
    service(engine, garmin, lambda: NOW).run()
    assert garmin.seen[0].endswith(f"/{TODAY}")  # newest window first
    assert garmin.seen[-1].split("/")[-2] == str(TODAY - timedelta(days=364))
    assert len(garmin.seen) == 2 * 14  # 28-day windows
    (d,) = days(engine)
    assert (d.date, d.vo2max_run, d.vo2max_ride, d.hrv_low, d.hrv_high) == (TODAY, 51, 51, 41, 61)
    raw = json.loads(d.raw_json)
    assert set(raw) == {"generic", "cycling", "hrv"} and raw["hrv"]["status"] == "NONE"
    assert "userId" not in d.raw_json and "userProfilePk" not in d.raw_json
    assert status(engine).last_success_at == NOW


def test_updated_day(engine: Engine) -> None:
    """spec: garmin-sync / Daily Garmin metrics / Updated day"""
    garmin, now = Garmin(), [NOW]
    s = service(engine, garmin, lambda: now[0])
    s.run()
    garmin.seen.clear()
    now[0] += timedelta(hours=2)
    s.run()
    assert garmin.seen == []  # at most every 3 hours, also when asked by hand
    garmin.run_vo2 = 52.0
    now[0] += timedelta(hours=1)
    s.run(manual=False)
    assert garmin.seen[0].split("/")[-2] == str(TODAY - timedelta(days=7))
    assert len(garmin.seen) == 2
    assert [d.vo2max_run for d in days(engine)] == [52.0]


@pytest.mark.parametrize(("ago", "back"), [(20, 27), (800, 364)])
def test_gap_after_an_outage(engine: Engine, ago: int, back: int) -> None:
    """spec: garmin-sync / Daily Garmin metrics / Gap after an outage"""
    garmin, now = Garmin(), [NOW - timedelta(days=ago)]
    s = service(engine, garmin, lambda: now[0])
    s.run()
    garmin.seen.clear()
    now[0] = NOW
    s.run()
    assert min(p.split("/")[-2] for p in garmin.seen) == str(TODAY - timedelta(days=back))
    assert garmin.seen[0].endswith(f"/{TODAY}")


def test_no_data(engine: Engine) -> None:
    """spec: garmin-sync / Daily Garmin metrics / No data"""
    garmin = Garmin()
    garmin.empty = True
    service(engine, garmin, lambda: NOW).run()
    assert days(engine) == []
    assert status(engine).last_error is None and status(engine).last_success_at == NOW


def test_rate_limited(engine: Engine) -> None:
    """spec: garmin-sync / Garmin failures stay isolated / Rate limited"""
    garmin, now = Garmin(), [NOW]
    garmin.status = 429
    s = service(engine, garmin, lambda: now[0])
    s.run()
    assert len(garmin.seen) == 1  # the run stops
    assert status(engine).last_error == "Garmin answered 429"
    now[0] += timedelta(hours=2)
    s.run()
    assert len(garmin.seen) == 1
    now[0] += timedelta(hours=1)
    garmin.status = 200
    s.run(manual=False)
    assert status(engine).last_error is None and days(engine)


def test_rejected_key_is_retried_after_a_restart(engine: Engine) -> None:
    """spec: garmin-sync / Garmin access tokens / Key rejected"""
    garmin = Garmin()
    garmin.status = 401
    s = service(engine, garmin, lambda: NOW)
    s.run()
    assert status(engine).last_error == "Garmin key rejected or expired"
    assert status(engine).auth_failed
    before = len(garmin.seen)
    s.run(manual=False)
    assert len(garmin.seen) == before
    garmin.status = 200
    s.run(manual=True)
    assert not status(engine).auth_failed and days(engine)


def test_key_stays_secret(engine: Engine, caplog: pytest.LogCaptureFixture) -> None:
    """spec: garmin-sync / Garmin key from local configuration / Key stays secret"""
    garmin = Garmin()
    garmin.status = 500
    with caplog.at_level(logging.DEBUG):
        service(engine, garmin, lambda: NOW).run()
    assert "Garmin answered 500" in caplog.text
    assert "SECRET" not in caplog.text + status(engine).model_dump_json()


def test_stored_values_survive_a_failure(engine: Engine) -> None:
    """spec: garmin-sync / Garmin failures stay isolated / Garmin down (values stay)"""
    garmin, now = Garmin(), [NOW]
    s = service(engine, garmin, lambda: now[0])
    s.run()
    garmin.status = 503
    now[0] += timedelta(hours=3)
    s.run()
    assert [d.vo2max_run for d in days(engine)] == [51.0]
    assert status(engine).last_success_at == NOW


def test_interrupted_first_run_survives_a_restart(engine: Engine, tmp_path: Path) -> None:
    """spec: garmin-sync / Daily Garmin metrics / First run (failed midway, then restarts)"""
    garmin, now = Garmin(), [NOW]

    def flaky(r: httpx.Request) -> httpx.Response:
        if len(garmin.seen) == 5 and garmin.status == 200 and now[0] == NOW:
            return httpx.Response(429)
        return garmin(r)

    def restarted() -> GarminService:  # a new process: no token, only the stored state
        client = GarminClient(
            SecretStr(KEY), httpx.MockTransport(flaky), monotonic=lambda: 0.0, sleep=lambda s: None
        )
        return GarminService(engine, client, lambda: now[0])

    restarted().run()
    assert days(engine)  # the windows read before the 429 are kept
    garmin.seen.clear()
    restarted().run()  # the first pass after a restart is manual: still waits after a 429
    assert garmin.seen == []
    now[0] += timedelta(hours=3)
    restarted().run()
    assert len(garmin.seen) == 2 * 14  # the whole year again
    garmin.seen.clear()
    restarted().run()
    assert garmin.seen == []
    stored = b"".join(p.read_bytes() for p in tmp_path.glob("t.db*"))
    assert b"SECRET" not in stored


def test_stop_records_nothing(engine: Engine) -> None:
    """spec: garmin-sync / Daily Garmin metrics / First run (shutdown midway)"""
    garmin = Garmin()
    service(engine, garmin, lambda: NOW).run(should_stop=lambda: bool(garmin.seen))
    assert len(garmin.seen) == 2
    assert status(engine).last_success_at is None and status(engine).last_error is None


def test_days_without_values(engine: Engine) -> None:
    """spec: garmin-sync / Daily Garmin metrics / No data (null values, status NONE)"""
    day = {"calendarDate": str(TODAY), "vo2MaxPreciseValue": None, "vo2MaxValue": None}
    summary = {
        "calendarDate": str(TODAY - timedelta(days=1)),
        "weeklyAvg": None,
        "lastNightAvg": None,
        "baseline": None,
        "status": "NONE",
    }

    def answer(r: httpx.Request) -> httpx.Response:
        if r.method == "POST":
            return httpx.Response(200, text=TOKEN)
        if "maxmet" in r.url.path:
            return httpx.Response(200, json=[{"generic": day, "cycling": None}])
        return httpx.Response(200, json={"hrvSummaries": [summary]})

    client = GarminClient(SecretStr(KEY), httpx.MockTransport(answer), sleep=lambda s: None)
    GarminService(engine, client, lambda: NOW).run()
    assert status(engine).last_error is None
    stored = days(engine)
    assert {d.date for d in stored} == {TODAY, TODAY - timedelta(days=1)}
    assert all((d.vo2max_run, d.vo2max_ride, d.hrv_low, d.hrv_high) == (None,) * 4 for d in stored)
