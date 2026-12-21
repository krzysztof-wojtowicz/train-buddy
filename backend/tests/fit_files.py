"""Builds small FIT files for tests (design D6); a recorded file would leak personal data."""

from datetime import UTC, datetime, timedelta

from fit_tool.fit_file_builder import FitFileBuilder
from fit_tool.profile.messages.file_id_message import FileIdMessage
from fit_tool.profile.messages.lap_message import LapMessage
from fit_tool.profile.profile_type import FileType, Manufacturer

START = datetime(2026, 12, 19, 8, 0, tzinfo=UTC)


def make_fit(laps: int = 3, lap_s: float = 300.0, start: datetime = START) -> bytes:
    """A FIT file with `laps` consecutive laps of `lap_s` seconds, 1 km each."""
    b = FitFileBuilder(auto_define=True)
    f = FileIdMessage()
    f.type, f.manufacturer = FileType.ACTIVITY, Manufacturer.GARMIN.value
    f.time_created = int(start.timestamp() * 1000)
    b.add(f)
    for i in range(laps):
        m = LapMessage()
        m.start_time = int((start + timedelta(seconds=i * lap_s)).timestamp() * 1000)
        m.total_elapsed_time = m.total_timer_time = lap_s
        m.total_distance = 1000.0
        m.enhanced_avg_speed = 1000.0 / (lap_s or 1)
        m.avg_heart_rate, m.max_heart_rate = 140 + i, 150 + i
        m.avg_power, m.avg_cadence, m.total_ascent = 200 + i, 80, 10
        b.add(m)
    return b.build().to_bytes()
