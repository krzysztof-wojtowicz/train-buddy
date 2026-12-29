"""Sends the morning notification from its own thread (design D7), independent of sync."""

import json
import logging
import threading
import time as clocktime
from collections.abc import Callable
from datetime import date, datetime, time, timedelta

from sqlalchemy import Engine, delete, select, update
from sqlalchemy.orm import Session

from app.api.plan import known_duration, weeks
from app.api.readiness import get_readiness
from app.db.engine import read_session
from app.domain.notifications import Message, PushDevice, PushSettings, due, message
from app.domain.training import WellnessDay
from app.integrations.web_push import PushError, PushGone, WebPushClient

log = logging.getLogger(__name__)


def todays_message(session: Session, today: date) -> Message | None:
    night = session.get(WellnessDay, today)
    score = level = None
    # get_readiness falls back to the day before, which is not this morning's (design D8)
    if night and (night.hrv is not None or night.sleep_s is not None):
        r = get_readiness(session, today)
        score, level = r.score, r.level
    [week] = weeks(session, today - timedelta(days=today.weekday()), 1, today)
    workouts = week.days[today.weekday()].workouts
    return message(
        score, level, [(w.name, known_duration(w)) for w in workouts if w.status == "planned"]
    )


def deliver(
    engine: Engine, client: WebPushClient, key: str, device: PushDevice, text: Message
) -> None:
    """Call it outside a transaction. Raises PushError; a device that is gone is removed."""
    content = json.dumps(text._asdict(), ensure_ascii=False).encode()
    try:
        client.send(key, device.endpoint, device.p256dh, device.auth, content)
    except PushError as e:
        log.warning("notification not sent: %s", e)
        if isinstance(e, PushGone):
            with Session(engine) as s, s.begin():
                s.execute(delete(PushDevice).where(PushDevice.endpoint == device.endpoint))
        raise


class Notifier:
    def __init__(
        self, engine: Engine, client: WebPushClient, clock: Callable[[], datetime]
    ) -> None:
        self._engine, self._client, self._clock = engine, client, clock
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._loop, name="notifier", daemon=True)

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        self._thread.join()

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                self.tick()
            except Exception as e:  # the type only, so no secret can slip out
                log.error("notifications crashed: %s", type(e).__name__)
            self._stop.wait(60 - clocktime.time() % 60)  # at the start of the next minute

    def tick(self) -> None:
        with read_session(self._engine) as s:
            settings = s.get(PushSettings, 1)
            if settings is None:  # never used
                return
            now = self._clock()
            today = now.date()
            at = time.fromisoformat(settings.time)
            waiting = [d for d in s.scalars(select(PushDevice)) if due(now, at, d.last_sent)]
            text = todays_message(s, today) if waiting else None
        if text is None:  # not marked: data may still arrive within the hour
            return
        for device in waiting:
            if self._stop.is_set():
                return
            try:
                deliver(self._engine, self._client, settings.vapid_key, device, text)
            except PushError:
                continue  # logged; tried again next minute
            with Session(self._engine) as s, s.begin():
                served = update(PushDevice).where(PushDevice.endpoint == device.endpoint)
                s.execute(served.values(last_sent=today))
                s.execute(update(PushSettings).values(last_sent=today))
