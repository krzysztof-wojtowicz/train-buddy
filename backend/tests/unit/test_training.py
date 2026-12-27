import json
import math
from pathlib import Path
from typing import Any

import pytest

from app.domain.training import (
    activity_from_payload,
    decode_channel,
    device_from_payload,
    encode_channel,
    streams_from_payload,
    wellness_from_payload,
)

FIXTURES = Path(__file__).parents[1] / "fixtures" / "intervals"


def _load(name: str) -> Any:
    return json.loads((FIXTURES / name).read_text())


def _activity(type_: str) -> dict[str, Any]:
    return next(a for a in _load("activities.json") if a["type"] == type_)


def test_codec_round_trip() -> None:
    """spec: training-data / Activity streams / Ride with power (codec)"""
    assert decode_channel("watts", encode_channel("watts", [98, 125.5, 0])) == [98, 125.5, 0]


def test_codec_empty_channel() -> None:
    """spec: training-data / Activity streams / Indoor workout without GPS (codec)"""
    assert decode_channel("time", encode_channel("time", [])) == []


def test_codec_keeps_subimetre_position() -> None:
    """spec: training-data / Activity streams / Ride with power (codec)"""
    lat = 52.000027000001
    # 1e-7 degrees is about 1 cm; float32 would be off by metres
    assert abs(decode_channel("lat", encode_channel("lat", [lat]))[0] - lat) < 1e-7
    assert abs(decode_channel("altitude", encode_channel("altitude", [77.6]))[0] - 77.6) < 1e-4


def test_activity_stored_with_summary_values() -> None:
    """spec: training-data / Activity records / Activity stored with summary values"""
    payload = {
        "id": "i1",
        "type": "Ride",
        "name": "x",
        "start_date": "2026-12-03T06:00:00Z",
        "start_date_local": "2026-12-03T07:00:00",
        "distance": 42200,
        "moving_time": 12600,
    }
    a = activity_from_payload(payload)
    assert (a["distance_m"], a["moving_time_s"], a["utc_offset_s"]) == (42200, 12600, 3600)
    assert a["start_time"].isoformat() == "2026-12-03T06:00:00+00:00"


def test_activity_from_recorded_fixture_handles_missing_values() -> None:
    """spec: training-data / Activity records / Activity stored with summary values"""
    a = activity_from_payload(_activity("IceSkate"))
    assert a["distance_m"] is None and a["avg_power_w"] is None and a["moving_time_s"] == 2893


def test_ride_with_power_streams() -> None:
    """spec: training-data / Activity streams / Ride with power"""
    s = streams_from_payload(_load("streams_outdoor.json"))
    assert set(s) == {
        "time",
        "lat",
        "lng",
        "altitude",
        "distance",
        "heartrate",
        "watts",
        "cadence",
        "velocity",
    }
    assert {len(v) for v in s.values()} == {120}


def test_indoor_workout_without_gps_streams() -> None:
    """spec: training-data / Activity streams / Indoor workout without GPS"""
    assert set(streams_from_payload(_load("streams_indoor.json"))) == {"time", "heartrate"}


def test_null_samples_become_nan() -> None:
    """spec: training-data / Activity streams / Ride with power"""
    s = streams_from_payload([{"type": "watts", "data": [1, None]}])
    assert s["watts"][0] == 1 and math.isnan(s["watts"][1])


@pytest.mark.parametrize("sleep", [25200, None])
def test_wellness_day_stored(sleep: int | None) -> None:
    """spec: training-data / Daily wellness / Wellness day stored"""
    w = wellness_from_payload({"id": "2026-12-03", "restingHR": 48, "sleepSecs": sleep})
    assert (w["date"].isoformat(), w["resting_hr"], w["sleep_s"]) == ("2026-12-03", 48, sleep)


def test_source_rpe_and_feel_stored() -> None:
    """spec: training-data / Source subjective values / Source RPE and feel stored"""
    # intervals.icu "Good" is stored as feel 2 (confirmed on a real activity); ours is 4
    v = activity_from_payload({**_activity("VirtualRide"), "icu_rpe": 6, "feel": 2})
    assert (v["source_rpe"], v["source_feel"]) == (6, 4)


def test_source_values_absent() -> None:
    """spec: training-data / Source subjective values / Source values absent"""
    payload = {k: v for k, v in _activity("VirtualRide").items() if k not in ("icu_rpe", "feel")}
    v = activity_from_payload(payload)
    assert (v["source_rpe"], v["source_feel"]) == (None, None)


@pytest.mark.parametrize(
    ("rpe", "feel", "expected"),
    [
        (1, 1, (1, 5)),
        (10, 5, (10, 1)),
        (0, 0, (None, None)),
        (11, 6, (None, None)),
        (2.5, 3.5, (None, None)),
        (None, None, (None, None)),
        ("7", "3", (None, None)),
        (True, True, (None, None)),
    ],
)
def test_source_values_out_of_range_become_none(rpe: Any, feel: Any, expected: Any) -> None:
    """spec: training-data / Source subjective values / Source values absent (edge: range)"""
    v = activity_from_payload({**_activity("VirtualRide"), "icu_rpe": rpe, "feel": feel})
    assert (v["source_rpe"], v["source_feel"]) == expected


def _load_of(**kw: Any) -> tuple[Any, Any]:
    a = activity_from_payload({**_activity("Run"), **kw})
    return a["source_load"], a["source_load_method"]


def test_source_load_stored() -> None:
    """spec: training-data / Source training load / Source load stored"""
    assert _load_of(icu_training_load=22, power_load=22, hr_load=23) == (22, "power")


def test_source_load_absent() -> None:
    """spec: training-data / Source training load / Source load absent"""
    assert _load_of(icu_training_load=None) == (None, None)


@pytest.mark.parametrize(
    ("kw", "expected"),
    [
        ({"icu_training_load": 30, "power_load": 30, "hr_load": 28}, (30, "power")),
        ({"icu_training_load": 30, "power_load": 30, "hr_load": 30}, (30, "power")),
        ({"icu_training_load": 30, "power_load": None, "hr_load": 30}, (30, "hr")),
        ({"icu_training_load": 30, "pace_load": 30, "hr_load": 28}, (30, "pace")),
        ({"icu_training_load": 30, "power_load": 1, "hr_load": 2}, (30, "source")),
        ({"icu_training_load": 0, "hr_load": 0}, (0, "hr")),
        ({"icu_training_load": "30"}, (None, None)),
        ({"icu_training_load": True}, (None, None)),
    ],
)
def test_source_load_method_table(kw: dict[str, Any], expected: tuple[Any, Any]) -> None:
    """spec: training-data / Source training load / Source load stored"""
    base = {"power_load": None, "pace_load": None, "hr_load": None}
    assert _load_of(**{**base, **kw}) == expected


def test_source_load_recorded_fixtures() -> None:
    """spec: training-data / Source training load / Source load stored"""
    a = activity_from_payload(_activity("VirtualRide"))
    assert (a["source_load"], a["source_load_method"]) == (22, "power")
    a = activity_from_payload(_activity("Run"))
    assert (a["source_load"], a["source_load_method"]) == (42, "hr")


@pytest.mark.parametrize(
    ("payload", "expected"),
    [
        (
            {"device_name": "Garmin Forerunner 965", "source": "GARMIN_CONNECT"},
            ("Garmin Forerunner 965", "watch"),
        ),
        ({"device_name": "Garmin Edge 840"}, ("Garmin Edge 840", "bike_computer")),
        ({"source": "ZWIFT"}, (None, "zwift")),
        ({"source": "STRAVA"}, (None, "other")),
        ({"device_name": "", "source": "STRAVA"}, (None, "other")),
        (
            {"device_name": "garmin edge 540", "source": "garmin_connect"},
            ("garmin edge 540", "bike_computer"),
        ),
        ({"device_name": "Zwift", "source": "GARMIN_CONNECT"}, ("Zwift", "zwift")),
        ({"device_name": "Garmin Fenix 7", "source": "STRAVA"}, ("Garmin Fenix 7", "watch")),
        ({"device_name": "Wahoo ELEMNT"}, ("Wahoo ELEMNT", "other")),
    ],
)
def test_device_kind(payload: dict[str, str], expected: tuple[str | None, str]) -> None:
    """spec: training-data / Recording device (Watch, Bike computer, Zwift, Unknown device)"""
    assert device_from_payload(payload) == expected
    a = activity_from_payload({**_activity("Run"), "device_name": None, "source": None, **payload})
    assert (a["device_name"], a["device_kind"]) == expected


def test_run_with_running_dynamics_streams() -> None:
    """spec: training-data / Activity streams / Run with running dynamics"""
    s = streams_from_payload(_load("streams_run_dynamics.json"))
    assert {
        "grade",
        "stance_time",
        "stance_balance",
        "vertical_oscillation",
        "vertical_ratio",
        "step_length",
    } <= s.keys()
    assert {len(v) for v in s.values()} == {300}
    ranges = {  # a swapped mapping lands outside its own range
        "stance_time": (244, 765),
        "stance_balance": (41, 51),
        "vertical_oscillation": (25, 126),
        "vertical_ratio": (3, 32),
        "step_length": (390, 1623),
        "grade": (-4, 2),
    }
    for ch, (lo, hi) in ranges.items():
        vals = [v for v in s[ch] if v is not None]
        assert lo <= min(vals) and max(vals) <= hi, ch
        assert max(vals) - min(vals) > (hi - lo) / 2, ch


def test_channels_the_source_lacks() -> None:
    """spec: intervals-sync / Extended stream channels / Channels the source lacks"""
    s = streams_from_payload(_load("streams_indoor.json"))
    assert set(s) == {"time", "heartrate"}
