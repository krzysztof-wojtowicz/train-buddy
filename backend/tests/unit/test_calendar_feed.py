from datetime import UTC, date, datetime, timedelta, timezone

import pytest

from app.domain.calendar_feed import FeedWorkout, calendar
from app.domain.workout_steps import LapLength, Repeat, Step, Target, TimedLength


def _workout(**kw: object) -> FeedWorkout:
    base: dict[str, object] = {
        "id": 1,
        "date": date(2027, 1, 4),
        "sport": "Run",
        "family": "run",
        "name": "Tempo",
        "note": "",
        "steps": [],
        "duration_s": 3600,
        "load": 60,
        "updated_at": datetime(2026, 12, 20, 8, 30, tzinfo=UTC),
    }
    return FeedWorkout(**{**base, **kw})  # type: ignore[arg-type]


def test_long_lines_fold_at_75_octets_without_splitting_letters() -> None:
    """spec: calendar-feed / Calendar feed / Special characters (folding, CRLF)"""
    text = calendar([_workout(note="zażółć gęślą jaźń " * 20)])
    assert text.endswith("END:VCALENDAR\r\n")
    assert "\n" not in text.replace("\r\n", "")
    assert all(len(line.encode()) <= 75 for line in text.split("\r\n"))
    assert "zażółć gęślą jaźń " * 20 in text.replace("\r\n ", "")


def test_one_line_per_step_in_plain_words() -> None:
    """spec: calendar-feed / Calendar feed / Planned run (step lines)"""
    steps = [
        Step(type="warmup", length=TimedLength(unit="s", value=600)),
        Repeat(
            count=4,
            steps=[
                Step(
                    type="interval",
                    length=TimedLength(unit="m", value=400),
                    target=Target(kind="hr", mode="zone", low=4),
                ),
                Step(type="rest", length=LapLength(unit="lap", value=90)),
            ],
        ),
        Step(type="cooldown", length=TimedLength(unit="m", value=2000)),
    ]
    text = calendar([_workout(steps=steps)]).replace("\r\n ", "")
    assert (
        "DESCRIPTION:60 min\\, load 60\\nWarm up 10 min\\n4x\\nInterval 400 m Z4 HR"
        "\\nRest 1 min 30 s\\, press lap\\nCool down 2 km\r\n"
    ) in text


def test_a_workout_without_steps_has_no_duration() -> None:
    """spec: calendar-feed / Calendar feed / Planned run (edge: nothing planned yet)"""
    text = calendar([_workout(duration_s=None, load=None)])
    assert "SUMMARY:Run: Tempo\r\n" in text
    assert "DESCRIPTION" not in text


@pytest.mark.parametrize("char", ["a", "ż", "€", "🏃"])  # 1 to 4 octets
def test_folding_fills_lines_up_to_75_octets(char: str) -> None:
    """spec: calendar-feed / Calendar feed / Special characters (folding boundaries)"""
    size = len(char.encode())
    for n in range(1, 200 // size):
        name = char * n
        text = calendar([_workout(name=name, duration_s=None)])
        assert f"SUMMARY:Run: {name}\r\n" in text.replace("\r\n ", "")
        lines = text.split("\r\n")
        assert all(len(line.encode()) <= 75 for line in lines)
        # a line is continued only when the next character would not fit
        for line, following in zip(lines, lines[1:], strict=False):
            if following.startswith(" "):
                assert len(line.encode()) + size > 75


@pytest.mark.parametrize(
    ("name", "escaped"),
    [
        ("a,b;c", "a\\,b\\;c"),
        ("a\\nb", "a\\\\nb"),
        ("a\r\nEND:VEVENT\rb\nc", "a\\nEND:VEVENT\\nb\\nc"),
        ('colon: "quoted"', 'colon: "quoted"'),
    ],
)
def test_text_values_are_escaped(name: str, escaped: str) -> None:
    """spec: calendar-feed / Calendar feed / Special characters (name, no injected lines)"""
    text = calendar([_workout(name=name, duration_s=None)])
    assert f"\r\nSUMMARY:Run: {escaped}\r\n" in text


def test_control_characters_are_left_out() -> None:
    """spec: calendar-feed / Calendar feed (valid document: RFC 5545 TEXT has no controls)"""
    text = calendar([_workout(name="a\x00b", note="soft\x0bbreak\x0cpage\x1b\x7f")])
    assert not [c for c in text.replace("\r\n", "") if (c < " " and c != "\t") or c == "\x7f"]


@pytest.mark.parametrize(
    ("day", "end"),
    [
        (date(2026, 12, 31), "20270101"),
        (date(2028, 2, 28), "20280229"),
        (date(2027, 3, 28), "20270329"),  # the spring DST change
    ],
)
def test_the_event_ends_the_next_day_and_is_stamped_in_utc(day: date, end: str) -> None:
    """spec: calendar-feed / Calendar feed / Planned run (all-day end, UTC stamp)"""
    stamp = datetime(2027, 1, 1, 0, 30, tzinfo=timezone(timedelta(hours=1)))
    text = calendar([_workout(date=day, updated_at=stamp)])
    assert f"DTSTART;VALUE=DATE:{day:%Y%m%d}\r\nDTEND;VALUE=DATE:{end}\r\n" in text
    assert "DTSTAMP:20261231T233000Z\r\nLAST-MODIFIED:20261231T233000Z\r\n" in text


def test_short_and_unknown_durations() -> None:
    """spec: calendar-feed / Calendar feed / Planned run (edge: under a minute, unknown)"""
    assert "SUMMARY:Run: Tempo (20 s)\r\n" in calendar([_workout(duration_s=20, load=0)])
    text = calendar([_workout(duration_s=None, load=12)])
    assert "SUMMARY:Run: Tempo\r\n" in text
    assert "DESCRIPTION:load 12\r\n" in text
    assert "0 min" not in calendar([_workout(duration_s=0, load=0)])
