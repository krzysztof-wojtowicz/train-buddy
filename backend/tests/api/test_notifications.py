import threading
from collections import Counter
from collections.abc import Iterator
from datetime import date, datetime
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.domain.notifications import PushDevice
from app.integrations.web_push import WebPushClient
from app.main import create_app
from app.notify import Notifier
from app.sync.store import upsert_wellness
from tests.api.test_activities import NOW, _engine, _payload, _seed
from tests.contract.test_web_push_client import HOST, Phone

URL = "/api/notifications"
DAY, NEXT, BEFORE = "2026-12-20", "2026-12-21", "2026-12-19"
RUN = "Easy run, 45 min"


class World:
    """The clock and the push service."""

    def __init__(self) -> None:
        self.phones = {n: Phone(n) for n in ("a", "b")}
        self.answers: dict[str, int] = {}  # phone -> status, 201 when missing
        self.seen: list[tuple[str, str, str]] = []  # phone, title, body
        self.sent = threading.Event()
        self.at(DAY, "06:00")

    def at(self, day: str, clock: str) -> None:
        self.now = datetime.fromisoformat(f"{day}T{clock}:00+01:00")

    def answer(self, r: httpx.Request) -> httpx.Response:
        name = r.url.path.removeprefix("/SECRET-")
        text = self.phones[name].read(r)
        self.seen.append((name, text["title"], text["body"]))
        self.sent.set()
        return httpx.Response(self.answers.get(name, 201), text="SECRET")

    def app(self, settings: Settings) -> TestClient:
        push = WebPushClient(httpx.MockTransport(self.answer))
        return TestClient(create_app(settings, clock=lambda: self.now, push_client=push))


@pytest.fixture
def w() -> World:
    return World()


@pytest.fixture
def c(settings: Settings, w: World, monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    monkeypatch.setattr(Notifier, "_loop", lambda self: None)  # the tests make the ticks
    with w.app(settings) as client:
        yield client


def tick(c: TestClient, w: World, day: str, clock: str) -> list[tuple[str, str, str]]:
    """What is sent in that minute."""
    w.at(day, clock)
    w.seen.clear()
    state = c.app.state  # type: ignore[attr-defined]
    Notifier(state.engine, state.push, state.clock).tick()
    return list(w.seen)


def turn_on(c: TestClient, w: World, *names: str) -> None:
    for n in names:
        body = {"endpoint": w.phones[n].endpoint, "expirationTime": None, "keys": w.phones[n].keys}
        r = c.put(f"{URL}/device", json=body)
        assert r.status_code == 204, r.text


def set_time(c: TestClient, time: str) -> None:
    r = c.put(URL, json={"time": time})
    assert r.status_code == 200 and r.json()["time"] == time


def ref(w: World, name: str) -> dict[str, str]:
    return {"endpoint": w.phones[name].endpoint}


def plan(c: TestClient, *days: str, **kw: Any) -> None:
    step = {"kind": "step", "type": "warmup", "length": {"unit": "s", "value": 2700}}
    for day in days:
        body = {"date": day, "sport_key": "run", "name": "Easy run", "steps": [step], **kw}
        r = c.post("/api/plan/workouts", params={"today": BEFORE}, json=body)
        assert r.status_code == 201, r.text


def night(c: TestClient, day: str, **kw: Any) -> None:
    with Session(_engine(c)) as s, s.begin():
        upsert_wellness(s, {"id": day, **kw}, NOW)


def devices(c: TestClient) -> dict[str, date | None]:
    with Session(_engine(c)) as s:
        return {d.endpoint[-1]: d.last_sent for d in s.scalars(select(PushDevice))}


def test_daily_send(c: TestClient, w: World) -> None:
    """spec: notifications / Morning notification / Daily send"""
    turn_on(c, w, "a", "b")
    plan(c, DAY, NEXT)
    assert tick(c, w, DAY, "06:59") == []
    text = ("Today's training", RUN)
    assert tick(c, w, DAY, "07:00") == [("a", *text), ("b", *text)]
    assert tick(c, w, DAY, "07:01") == tick(c, w, NEXT, "06:59") == []
    assert len(tick(c, w, NEXT, "07:00")) == 2


def test_server_starts_late(settings: Settings, w: World) -> None:
    """spec: notifications / Morning notification / Server starts late (the app's own thread)"""
    with w.app(settings) as c:
        turn_on(c, w, "a")
        plan(c, DAY)
    assert w.seen == []
    w.at(DAY, "07:20")
    with w.app(settings) as c:
        assert w.sent.wait(5)
    # the app has stopped, and its thread with it
    assert not [t for t in threading.enumerate() if t.name == "notifier"]
    assert w.seen == [("a", "Today's training", RUN)]


def test_server_off_all_morning(c: TestClient, w: World) -> None:
    """spec: notifications / Morning notification / Server off all morning"""
    turn_on(c, w, "a")
    plan(c, DAY, NEXT)
    assert tick(c, w, DAY, "08:30") == []
    assert len(tick(c, w, NEXT, "07:00")) == 1


def test_push_service_fails_once(c: TestClient, w: World) -> None:
    """spec: notifications / Morning notification / Push service fails once"""
    turn_on(c, w, "a", "b")
    plan(c, DAY)
    w.answers["a"] = 500
    assert [n for n, *_ in tick(c, w, DAY, "07:00")] == ["a", "b"]
    w.answers.clear()
    assert [n for n, *_ in tick(c, w, DAY, "07:01")] == ["a"]
    assert tick(c, w, DAY, "07:02") == []


def test_a_crash_keeps_the_thread_alive(caplog: pytest.LogCaptureFixture) -> None:
    """spec: notifications / Morning notification (one bad minute does not end the service)"""
    crashed = threading.Event()

    class Broken(Notifier):
        def tick(self) -> None:
            crashed.set()
            raise RuntimeError("SECRET")

    n = Broken(None, None, None)  # type: ignore[arg-type]
    n.start()
    assert crashed.wait(5)
    n.stop()
    assert "notifications crashed: RuntimeError" in caplog.text and "SECRET" not in caplog.text


def test_readiness_of_this_morning(c: TestClient, w: World) -> None:
    """spec: notifications / Notification content / Both known (from stored data)"""
    turn_on(c, w, "a")
    plan(c, DAY)
    night(c, DAY, sleepSecs=25000, sleepScore=78)
    assert tick(c, w, DAY, "07:00") == [("a", "Readiness 78, Ready", RUN)]


def test_last_night_not_synced(c: TestClient, w: World) -> None:
    """spec: notifications / Notification content / Last night not synced"""
    turn_on(c, w, "a")
    plan(c, DAY)
    night(c, BEFORE, sleepSecs=25000, sleepScore=78)
    night(c, DAY, restingHR=50)  # a row without sleep and HRV
    assert c.get("/api/readiness", params={"today": DAY}).json()["score"] is not None
    assert tick(c, w, DAY, "07:00") == [("a", "Today's training", RUN)]


def test_workout_done_or_skipped(c: TestClient, w: World) -> None:
    """spec: notifications / Notification content / Workout done or skipped"""
    turn_on(c, w, "a")
    plan(c, BEFORE, DAY)  # yesterday's was skipped
    night(c, DAY, hrv=50, sleepSecs=25000, sleepScore=78)
    local = {"start_date": f"{DAY}T04:00:00Z", "start_date_local": f"{DAY}T05:00:00"}
    _seed(c, _payload("n1", "Run", 0, moving_time=2700, **local))
    ((_, title, body),) = tick(c, w, DAY, "07:00")
    assert title.startswith("Readiness ") and body == ""


def test_nothing_to_say(c: TestClient, w: World) -> None:
    """spec: notifications / Notification content / Nothing to say"""
    turn_on(c, w, "a")
    assert tick(c, w, DAY, "07:00") == []
    night(c, DAY, sleepSecs=25000, sleepScore=78)  # arrives within the hour
    assert tick(c, w, DAY, "07:40") == [("a", "Readiness 78, Ready", "")]
    assert tick(c, w, NEXT, "07:00") == tick(c, w, NEXT, "07:59") == []
    night(c, NEXT, sleepSecs=25000)  # too late
    assert tick(c, w, NEXT, "08:00") == []


def test_unknown_duration(c: TestClient, w: World) -> None:
    """spec: notifications / Notification content (what is missing is left out)"""
    turn_on(c, w, "a")
    meters = {"kind": "step", "type": "interval", "length": {"unit": "m", "value": 400}}
    plan(c, DAY, steps=[meters])
    assert tick(c, w, DAY, "07:00") == [("a", "Today's training", "Easy run")]


def test_turn_on_and_off(c: TestClient, w: World) -> None:
    """spec: notifications / Notifications card / Turn off (the backend)"""
    turn_on(c, w, "a", "b")
    plan(c, DAY)
    for _ in range(2):  # a second time changes nothing
        assert c.post(f"{URL}/device/remove", json=ref(w, "a")).status_code == 204
    assert [n for n, *_ in tick(c, w, DAY, "07:00")] == ["b"]


def test_turned_on_after_the_time(c: TestClient, w: World) -> None:
    """spec: notifications / Morning notification (a device added at 07:10 starts tomorrow)"""
    plan(c, DAY, NEXT)
    w.at(DAY, "07:10")
    turn_on(c, w, "a")
    assert tick(c, w, DAY, "07:11") == []
    assert len(tick(c, w, NEXT, "07:00")) == 1


def test_known_device_sent_again(c: TestClient, w: World) -> None:
    """spec: notifications / Morning notification (Settings opened during the retries)"""
    turn_on(c, w, "a", "b")
    plan(c, DAY)
    w.answers["a"] = 500
    tick(c, w, DAY, "07:00")
    w.answers.clear()
    turn_on(c, w, "a", "b")  # neither lost for "a" nor repeated for "b"
    assert Counter(n for n, *_ in tick(c, w, DAY, "07:01")) == {"a": 1}


def test_change_the_time(c: TestClient, w: World) -> None:
    """spec: notifications / Notifications card / Change the time"""
    first = c.get(URL).json()
    assert first["time"] == "07:00"
    turn_on(c, w, "a")
    plan(c, DAY, NEXT)
    w.at(DAY, "09:00")  # the server was off at 07:00, so today was not sent
    set_time(c, "06:30")
    assert tick(c, w, DAY, "09:01") == tick(c, w, NEXT, "06:29") == []
    assert len(tick(c, w, NEXT, "06:30")) == 1
    assert c.get(URL).json() == {"time": "06:30", "public_key": first["public_key"]}


def test_time_within_the_hour(c: TestClient, w: World) -> None:
    """spec: notifications / Notifications card / Change the time (the new hour still runs)"""
    turn_on(c, w, "a")
    plan(c, DAY)
    w.at(DAY, "09:00")
    set_time(c, "08:30")
    assert tick(c, w, DAY, "09:01") == []


def test_later_time(c: TestClient, w: World) -> None:
    """spec: notifications / Morning notification (a later time sends only what was not sent)"""
    turn_on(c, w, "a", "b")
    plan(c, DAY)
    w.answers["b"] = 500
    tick(c, w, DAY, "07:00")
    w.answers.clear()
    w.at(DAY, "09:00")
    set_time(c, "10:00")
    assert [n for n, *_ in tick(c, w, DAY, "10:00")] == ["b"]


def test_turned_off_and_on_after_a_later_time(c: TestClient, w: World) -> None:
    """spec: notifications / Morning notification (at most one a day, apart from tests)"""
    turn_on(c, w, "a")
    plan(c, DAY)
    assert len(tick(c, w, DAY, "07:00")) == 1
    w.at(DAY, "09:00")
    set_time(c, "10:00")
    assert c.post(f"{URL}/device/remove", json=ref(w, "a")).status_code == 204
    turn_on(c, w, "a")
    assert tick(c, w, DAY, "10:00") == []


def test_same_time_saved_again(c: TestClient, w: World) -> None:
    """spec: notifications / Morning notification (saving 07:00 at 07:05 stops no retry)"""
    turn_on(c, w, "a")
    plan(c, DAY)
    w.at(DAY, "07:05")
    set_time(c, "07:00")
    assert len(tick(c, w, DAY, "07:06")) == 1


def test_send_a_test(c: TestClient, w: World) -> None:
    """spec: notifications / Notifications card / Send a test"""
    turn_on(c, w, "a", "b")
    assert c.post(f"{URL}/device/test", json=ref(w, "a")).status_code == 204
    assert w.seen == [("a", "Test notification", "There is nothing for today.")]
    plan(c, DAY)
    w.seen.clear()
    assert c.post(f"{URL}/device/test", json=ref(w, "a")).status_code == 204
    assert w.seen == [("a", "Today's training", RUN)]
    assert len(tick(c, w, DAY, "07:00")) == 2  # a test does not count as today's


@pytest.mark.parametrize(("answer", "status", "left"), [(410, 404, 0), (500, 502, 1)])
def test_test_fails(c: TestClient, w: World, answer: int, status: int, left: int) -> None:
    """spec: notifications / Notifications card / Send a test (the push service refuses)"""
    assert c.post(f"{URL}/device/test", json=ref(w, "a")).status_code == 404  # not turned on
    turn_on(c, w, "a")
    w.answers["a"] = answer
    r = c.post(f"{URL}/device/test", json=ref(w, "a"))
    assert r.status_code == status and "SECRET" not in r.text
    assert len(devices(c)) == left


def test_app_deleted_from_the_phone(c: TestClient, w: World) -> None:
    """spec: notifications / Lost devices / App deleted from the phone"""
    turn_on(c, w, "a", "b")
    plan(c, DAY)
    w.answers["a"] = 410
    assert len(tick(c, w, DAY, "07:00")) == 2
    assert devices(c) == {"b": date(2026, 12, 20)}
    assert tick(c, w, DAY, "07:01") == []


def test_failed_send_in_the_log(c: TestClient, w: World, caplog: pytest.LogCaptureFixture) -> None:
    """spec: notifications / Private notifications / Failed send in the log"""
    turn_on(c, w, "a")
    plan(c, DAY)
    w.answers["a"] = 500
    caplog.clear()
    assert len(tick(c, w, DAY, "07:00")) == 1
    assert [r.getMessage() for r in caplog.records] == [f"notification not sent: {HOST}: 500"]


@pytest.mark.parametrize("time", ["7:00", "24:00", "07:60", "07:00:30", "", None])
def test_invalid_time(c: TestClient, time: str | None) -> None:
    """spec: notifications / Notifications card / Change the time (invalid)"""
    assert c.put(URL, json={"time": time}).status_code == 422
    assert c.get(URL).json()["time"] == "07:00"


@pytest.mark.parametrize(
    "bad",
    [
        {"endpoint": "http://push.example/x"},
        {"endpoint": "https://user@push.example/x"},
        {"endpoint": "https://"},
        {"keys": {"p256dh": "AAAA", "auth": "MDEyMzQ1Njc4OWFiY2RlZg"}},
        {"auth": "AAAA"},
        {"auth": "ż"},
    ],
)
def test_invalid_device(c: TestClient, w: World, bad: dict[str, Any]) -> None:
    """spec: notifications / Morning notification (a device that could never be sent to)"""
    phone = w.phones["a"]
    keys = phone.keys | ({"auth": bad["auth"]} if "auth" in bad else {})
    body = {"endpoint": phone.endpoint, "keys": keys, **bad}
    assert c.put(f"{URL}/device", json=body).status_code == 422
    assert devices(c) == {}
