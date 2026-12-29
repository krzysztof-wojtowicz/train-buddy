from datetime import date, datetime, time
from zoneinfo import ZoneInfo

import pytest

from app.domain.notifications import MAX_BODY, Message, due, message

DAY = date(2026, 12, 20)
SEVEN = time(7)


@pytest.mark.parametrize(
    ("clock", "at", "last_sent", "expected"),
    [
        ("06:59:59", SEVEN, None, False),
        ("07:00:00", SEVEN, None, True),
        ("07:00:00", SEVEN, date(2026, 12, 19), True),
        ("07:00:00", SEVEN, DAY, False),
        ("07:59:59", SEVEN, None, True),  # one hour
        ("08:00:00", SEVEN, None, False),
        ("23:59:00", time(23, 30), None, True),
        ("00:10:00", time(23, 30), None, False),  # midnight ends it: the text would be of a new day
        ("00:00:00", time(0), date(2026, 12, 19), True),
        ("10:00:00", time(10), DAY, False),  # moved to a later time after today's was sent
        ("10:00:00", time(10), None, True),  # moved, and today's was not sent
    ],
)
def test_due(clock: str, at: time, last_sent: date | None, expected: bool) -> None:
    """spec: notifications / Morning notification (set time, one hour, midnight, time changed)"""
    now = datetime.combine(DAY, time.fromisoformat(clock)).astimezone()
    assert due(now, at, last_sent) is expected


def test_due_in_the_skipped_hour() -> None:
    """spec: notifications / Morning notification (02:30 does not exist when clocks go forward)"""
    now = datetime(2027, 3, 28, 3, 0, tzinfo=ZoneInfo("Europe/Warsaw"))
    assert due(now, time(2, 30), date(2027, 3, 27))


def test_both_known() -> None:
    """spec: notifications / Notification content / Both known"""
    assert message(78, "Ready", [("Easy run", 2700)]) == Message(
        "Readiness 78, Ready", "Easy run, 45 min"
    )


def test_last_night_not_synced() -> None:
    """spec: notifications / Notification content / Last night not synced (the text)"""
    expected = Message("Today's training", "Easy run, 45 min\nCore")
    # an unknown duration is left out, without a placeholder
    assert message(None, None, [("Easy run", 2700), ("Core", None)]) == expected


def test_nothing_planned() -> None:
    """spec: notifications / Notification content / Nothing planned"""
    assert message(78, "Ready", []) == Message("Readiness 78, Ready", "")


def test_nothing_to_say() -> None:
    """spec: notifications / Notification content / Nothing to say (the text)"""
    assert message(None, None, []) is None


def test_long_names_fit_in_a_push() -> None:
    """spec: notifications / Notification content (a push holds 4 kB)"""
    m = message(78, "Ready", [("🐢" * 200, 60)] * 9)
    assert m and len(m.body) == MAX_BODY
