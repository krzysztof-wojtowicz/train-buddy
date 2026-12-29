from datetime import date, datetime, time
from typing import Annotated, Self

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.api.deps import SessionDep
from app.db.engine import read_session
from app.domain.notifications import Message, PushDevice, PushSettings
from app.integrations.web_push import PushError, PushGone, device_keys, new_key, public_key
from app.notify import deliver, todays_message

router = APIRouter()

LocalTime = Annotated[str, Field(pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")]


class NotificationsIn(BaseModel):
    time: LocalTime


class NotificationsOut(NotificationsIn):
    public_key: str


class Keys(BaseModel):
    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)

    @model_validator(mode="after")
    def usable(self) -> Self:
        device_keys(self.p256dh, self.auth)
        return self


class DeviceIn(BaseModel):
    """A browser's `PushSubscription` as it serializes itself."""

    endpoint: str = Field(pattern=r"^https://[A-Za-z0-9.-]+/\S+$", max_length=2000)
    keys: Keys


class DeviceRef(BaseModel):
    endpoint: str


def _settings(session: Session) -> PushSettings:
    row = session.get(PushSettings, 1)
    if row is None:
        row = PushSettings(id=1, time="07:00", vapid_key=new_key())
        session.add(row)
    return row


def _out(row: PushSettings) -> NotificationsOut:
    return NotificationsOut(time=row.time, public_key=public_key(row.vapid_key))


def _served(now: datetime, at: str) -> date | None:
    """Today when its time has passed, so that a change now sends nothing today."""
    return now.date() if now.replace(tzinfo=None).time() >= time.fromisoformat(at) else None


@router.get("/notifications", response_model=NotificationsOut)
def get_notifications(request: Request) -> NotificationsOut:
    engine = request.app.state.engine
    with read_session(engine) as s:
        if row := s.get(PushSettings, 1):
            return _out(row)
    with Session(engine) as s, s.begin():  # the first use makes the key
        return _out(_settings(s))


@router.put("/notifications", response_model=NotificationsOut)
def put_notifications(
    body: NotificationsIn, request: Request, session: SessionDep
) -> NotificationsOut:
    row = _settings(session)
    if body.time != row.time:
        row.time = body.time
        if today := _served(request.app.state.clock(), body.time):
            session.execute(update(PushDevice).values(last_sent=today))
    return _out(row)


@router.put("/notifications/device", status_code=204)
def put_device(body: DeviceIn, request: Request, session: SessionDep) -> None:
    device = session.get(PushDevice, body.endpoint)
    if device is None:
        settings = _settings(session)
        # It may be a device turned off and on again, which must not get a second one today. So
        # any device added after today's send waits until tomorrow, even if the time moves later.
        served = _served(request.app.state.clock(), settings.time) or settings.last_sent
        device = PushDevice(endpoint=body.endpoint, last_sent=served)
        session.add(device)
    # A known device keeps its day: the app sends the same one again at every visit.
    device.p256dh, device.auth = body.keys.p256dh, body.keys.auth


# The endpoint is a secret, so it is in the body and not in a logged URL.
@router.post("/notifications/device/remove", status_code=204)
def remove_device(body: DeviceRef, session: SessionDep) -> None:
    if device := session.get(PushDevice, body.endpoint):
        session.delete(device)


@router.post("/notifications/device/test", status_code=204)
def send_test(body: DeviceRef, request: Request) -> None:
    state = request.app.state
    with read_session(state.engine) as s:
        settings, device = s.get(PushSettings, 1), s.get(PushDevice, body.endpoint)
        if settings is None or device is None:
            raise HTTPException(status_code=404, detail="Notifications are off on this device")
        text = todays_message(s, state.clock().date())
    try:  # no transaction is open while the push service answers
        deliver(
            state.engine,
            state.push,
            settings.vapid_key,
            device,
            text or Message("Test notification", "There is nothing for today."),
        )
    except PushGone as e:
        raise HTTPException(status_code=404, detail="Turn notifications on again") from e
    except PushError as e:
        raise HTTPException(
            status_code=502, detail="The push service did not accept the notification"
        ) from e
