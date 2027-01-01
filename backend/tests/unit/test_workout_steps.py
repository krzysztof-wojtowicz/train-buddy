from typing import Any

import pytest
from pydantic import TypeAdapter, ValidationError

from app.domain.training import zones_from_payload
from app.domain.workout_steps import (
    Entry,
    Repeat,
    Step,
    Steps,
    Target,
    Thresholds,
    Zone,
    average_speed,
    estimate,
    flat_steps,
    pick_thresholds,
    target_text,
    workout_text,
    zones,
)

ENTRY = TypeAdapter(Entry)
LIST = TypeAdapter(Steps)


def step(
    type: str = "interval",
    length: tuple[str, int] = ("s", 600),
    target: tuple[Any, ...] | None = None,
) -> Step:
    t = None
    if target:
        kind, mode, low, *high = target
        t = Target(kind=kind, mode=mode, low=low, high=high[0] if high else None)
    unit = {"unit": length[0], "value": length[1]}
    return Step(type=type, length=unit, target=t)  # type: ignore[arg-type]


def rep(count: int, *steps: Step) -> Repeat:
    return Repeat(count=count, steps=list(steps))


def pace(m: int, s: int) -> float:
    return 1000 / (m * 60 + s)


# --- 1.1 model ---


def test_repeat_of_steps_round_trip() -> None:
    """spec: training-plan / Workout steps / Repeat of steps"""
    steps = [
        step("warmup", ("lap", 600)),
        rep(10, step(length=("m", 1000)), step("rest", ("s", 120))),
        step("cooldown"),
    ]
    again = LIST.validate_python(LIST.dump_python(steps))
    assert again == steps
    assert isinstance(again[1], Repeat) and again[1].count == 10
    assert again[0].length.unit == "lap"  # type: ignore[union-attr]


def test_nested_repeat_rejected() -> None:
    """spec: training-plan / Workout steps / Nested repeat rejected"""
    inner = {"kind": "repeat", "count": 2, "steps": [LIST.dump_python([step()])[0]]}
    with pytest.raises(ValidationError):
        ENTRY.validate_python({"kind": "repeat", "count": 2, "steps": [inner]})


@pytest.mark.parametrize(
    "bad",
    [
        {"kind": "step", "type": "interval", "length": {"unit": "s", "value": 0}},
        {"kind": "step", "type": "sprint", "length": {"unit": "s", "value": 60}},
        {
            "kind": "repeat",
            "count": 1,
            "steps": [{"kind": "step", "type": "rest", "length": {"unit": "s", "value": 60}}],
        },
    ],
)
def test_invalid_step_rejected(bad: dict[str, Any]) -> None:
    """spec: training-plan / Workout steps / Invalid step rejected"""
    with pytest.raises(ValidationError):
        ENTRY.validate_python(bad)


def test_pace_range_stored_as_speeds() -> None:
    """spec: training-plan / Step targets / Pace range"""
    t = step(target=("pace", "absolute", 4.651, 4.878)).target
    assert t is not None and (t.low, t.high) == (4.651, 4.878)


@pytest.mark.parametrize(
    "target",
    [
        ("power", "percent", 95),
        ("power", "zone", 8),
        ("power", "zone", 2.5),
        ("hr", "zone", 2, 3),
        ("power", "absolute", 300, 200),
        ("pace", "absolute", 4.8, 4.6),
        ("power", "absolute", float("nan")),
        ("power", "absolute", 200, float("inf")),
    ],
)
def test_invalid_target_rejected(target: tuple[Any, ...]) -> None:
    """spec: training-plan / Step targets / Invalid target rejected (percent, zone 8, zone range)"""
    with pytest.raises(ValidationError):
        step(target=target)


def test_entry_limits() -> None:
    """spec: training-plan / Workout steps (50 entries, 20 steps per repeat)"""
    s = LIST.dump_python([step()])[0]
    LIST.validate_python([s] * 50)
    with pytest.raises(ValidationError):
        LIST.validate_python([s] * 51)
    with pytest.raises(ValidationError):
        ENTRY.validate_python({"kind": "repeat", "count": 2, "steps": [s] * 21})


# --- 1.2 estimate ---

TH = Thresholds(ftp=200, lthr=187, threshold_pace=pace(4, 0), average_speed=2.5)
RUN = [
    step("warmup", ("s", 900), ("hr", "zone", 1)),
    rep(
        10,
        step(length=("m", 1000), target=("pace", "absolute", pace(3, 30))),
        step("rest", ("s", 120), ("hr", "zone", 1)),
    ),
    step("cooldown", ("s", 900), ("hr", "zone", 1)),
]


def test_estimate_steps_with_repeats() -> None:
    """spec: training-plan / Estimate from steps / Steps with repeats"""
    steps = [
        step("warmup", ("s", 600), ("power", "zone", 2)),
        rep(
            3,
            step(length=("s", 240), target=("power", "zone", 4)),
            step("rest", ("s", 120), ("power", "zone", 1)),
        ),
        step("cooldown", ("s", 600), ("power", "zone", 1)),
    ]
    e = estimate(steps, Thresholds())
    assert e is not None and (e.duration_s, e.load, e.complete) == (2280, 32, True)


def test_estimate_distance_at_absolute_pace() -> None:
    """spec: training-plan / Estimate from steps / Distance at an absolute pace"""
    e = estimate(RUN, TH)
    assert e is not None and (e.duration_s, e.load, e.complete, e.missing) == (5100, 97, True, ())


def test_estimate_distance_at_heart_rate_target() -> None:
    """spec: training-plan / Estimate from steps / Distance at a heart-rate target"""
    e = estimate([step(length=("m", 5000), target=("hr", "zone", 2))], TH)
    assert e is not None and (e.duration_s, e.complete) == (2000, True)


def test_estimate_distance_of_an_interval_without_a_pace() -> None:
    """spec: training-plan / Estimate from steps / Short repetitions without a pace"""
    e = estimate([step("interval", length=("m", 300))], TH)
    assert e is not None and e.segments[0].duration_s == pytest.approx(72)


def test_estimate_distance_at_a_pace_zone() -> None:
    """spec: training-plan / Estimate from steps (distance step at a pace zone)"""
    th = Thresholds(threshold_pace=4.0, pace_zones=(80, 100, 999))
    e = estimate([step(length=("m", 3600), target=("pace", "zone", 2))], th)  # 3.2-4.0 m/s
    assert e is not None and e.duration_s == 1000 and e.complete
    e = estimate([step(length=("m", 3600), target=("pace", "zone", 3))], th)  # open: 4.0 m/s
    assert e is not None and e.duration_s == 900
    e = estimate([step(length=("m", 3600), target=("pace", "zone", 2))], Thresholds())
    assert e is not None and e.duration_s == 0 and e.missing == ("threshold_pace",)


def test_estimate_heart_rate_in_bpm() -> None:
    """spec: training-plan / Step intensity / Heart rate in bpm"""
    e = estimate([step(target=("hr", "absolute", 150, 160))], TH)
    assert e is not None and e.segments[0].intensity == pytest.approx(0.83, abs=0.005)
    e = estimate([step(target=("hr", "absolute", 150))], Thresholds())
    assert e is not None and e.missing == ("lthr",)


def test_estimate_watts_with_ftp() -> None:
    """spec: training-plan / Step intensity / Watts with FTP"""
    e = estimate([step(target=("power", "absolute", 220))], Thresholds(ftp=200))
    assert e is not None and e.segments[0].intensity == pytest.approx(1.10)


def test_estimate_pace_without_threshold() -> None:
    """spec: training-plan / Incomplete estimates / Pace without threshold"""
    e = estimate(RUN, Thresholds())
    assert e is not None
    assert (e.duration_s, e.load, e.complete, e.missing) == (5100, 21, False, ("threshold_pace",))


def test_estimate_distance_without_speed() -> None:
    """spec: training-plan / Incomplete estimates / Distance without speed"""
    steps = [
        step(length=("s", 600), target=("power", "zone", 1)),
        step(length=("m", 5000), target=("hr", "zone", 3)),
    ]
    e = estimate(steps, Thresholds())
    assert e is not None
    assert (e.duration_s, e.load, e.complete, e.missing) == (600, 4, False, ("average_speed",))


def test_estimate_lap_step() -> None:
    """spec: training-plan / Incomplete estimates / Lap step"""
    steps = [
        step("warmup", ("lap", 600), ("hr", "zone", 1)),
        step(length=("s", 1800), target=("power", "zone", 2)),
    ]
    e = estimate(steps, Thresholds())
    assert e is not None and (e.duration_s, e.load, e.complete) == (2400, 25, True)
    assert e.segments[0].duration_s == 600 and e.segments[0].intensity == 0.5


def test_estimate_step_without_target() -> None:
    """spec: training-plan / Incomplete estimates / Step without target"""
    e = estimate([step(length=("s", 1200))], Thresholds())
    assert e is not None and (e.duration_s, e.load, e.complete) == (1200, 0, False)


def test_estimate_no_steps() -> None:
    """spec: training-plan / Incomplete estimates / No steps"""
    assert estimate([], TH) is None


def test_estimate_segments_of_a_repeat() -> None:
    """spec: training-plan / Profile segments / Segments of a repeat"""
    steps = [step("warmup"), rep(3, step(), step("rest")), step("cooldown")]
    e = estimate(steps, Thresholds())
    assert e is not None
    assert [s.type for s in e.segments] == ["warmup"] + ["interval", "rest"] * 3 + ["cooldown"]


def test_estimate_missing_deduplicated() -> None:
    """spec: training-plan / Incomplete estimates (each threshold once)"""
    s = [
        step(target=("power", "absolute", 200)),
        step(target=("power", "absolute", 250)),
        step(target=("pace", "absolute", 4)),
        step(target=("hr", "absolute", 150)),
        step(length=("m", 500)),
        step(length=("m", 500)),
    ]
    e = estimate(s, Thresholds())
    assert e is not None
    assert e.missing == ("ftp", "threshold_pace", "lthr", "average_speed")


# --- 1.3 thresholds ---


def test_pick_newest_value_wins() -> None:
    """spec: training-plan / Thresholds from athlete settings / Newest value wins"""
    got = pick_thresholds([{"threshold_pace": 4.17}, {"threshold_pace": 4.0}])
    assert got.threshold_pace == 4.17


def test_pick_values_from_different_activities() -> None:
    """spec: training-plan / Thresholds from athlete settings / Newest value wins"""
    got = pick_thresholds([{"icu_ftp": None, "threshold_pace": 4.0}, {"icu_ftp": 250}])
    assert got == Thresholds(ftp=250, threshold_pace=4.0)


def test_pick_all_null_is_unknown() -> None:
    """spec: training-plan / Thresholds from athlete settings (all null is unknown)"""
    assert pick_thresholds([{"icu_ftp": None}, {}]) == Thresholds()
    assert pick_thresholds([]) == Thresholds()


def test_threshold_pace_is_a_speed_like_zones() -> None:
    """spec: training-plan / Thresholds from athlete settings (m/s)"""
    payload = {"threshold_pace": 4.0, "pace_zones": [80, 100, 120], "pace_zone_times": [1, 1, 1]}
    zs = zones_from_payload(payload)["pace"]
    assert zs[0]["high"] == pick_thresholds([payload]).threshold_pace * 80 / 100


def test_pick_zones_and_lthr() -> None:
    """spec: training-plan / Thresholds from athlete settings / Newest value wins"""
    got = pick_thresholds([{"lthr": 170, "icu_hr_zones": [157]}, {"lthr": 160, "pace_zones": [90]}])
    assert (got.lthr, got.hr_zones, got.pace_zones) == (170, (157,), (90,))


def test_average_speed_of_the_family() -> None:
    """spec: training-plan / Thresholds from athlete settings / Average speed of the family"""
    assert average_speed([(10_000, 3600), (20_000, 7200)]) == pytest.approx(2.78, abs=0.005)
    assert average_speed([(None, 3600), (5000, 0), (0, 10)]) is None
    assert average_speed([]) is None


def test_ride_zones_in_watts() -> None:
    """spec: training-plan / Zones for the builder / Ride zones in watts"""
    th = Thresholds(ftp=200, power_zones=(55, 75, 90, 105, 120, 150, 999))
    z = zones(th)["power"]
    assert (z[1].low, z[1].high) == (111, 150)
    assert z[6] == Zone(7, 301, None)  # open top zone


def test_hr_zone_bounds() -> None:
    """spec: training-plan / Zones for the builder (heart-rate zones in bpm)"""
    z = zones(Thresholds(hr_zones=(157, 167, 176)))["hr"]
    assert z == [Zone(1, 0, 157), Zone(2, 158, 167), Zone(3, 168, 176)]


def test_no_pace_zones() -> None:
    """spec: training-plan / Zones for the builder / No pace zones"""
    assert zones(Thresholds(pace_zones=(80, 100)))["pace"] == []
    got = zones(Thresholds(threshold_pace=4.0, pace_zones=(80, 100)))["pace"]
    assert got == [Zone(1, 0, 3.2), Zone(2, 3.2, 4.0)]


# --- 1.4 text ---


def test_text_intervals_run() -> None:
    """spec: plan-push / Workout text from steps / Intervals run"""
    assert workout_text("", RUN, "run") == "\n".join(
        [
            "- Warm up 15m Z1 HR intensity=warmup",
            "",
            "10x",
            "- Interval 1km 3:30/km Pace intensity=interval",
            "- Rest 2m Z1 HR intensity=rest",
            "",
            "- Cool down 15m Z1 HR intensity=cooldown",
        ]
    )


def test_text_targets_written() -> None:
    """spec: plan-push / Workout text from steps / Targets written"""
    targets = [
        ("power", "zone", 3),
        ("power", "absolute", 200, 240),
        ("hr", "absolute", 150, 160),
        ("pace", "zone", 2),
        ("pace", "absolute", pace(3, 35), pace(3, 25)),
        ("hr", "zone", 1),
        ("hr", "absolute", 150),
    ]
    got = [workout_text("", [step(target=t)], "run").split()[3:-1] for t in targets]
    assert [" ".join(g) for g in got] == [
        "Z3",
        "200-240w",
        "150-160bpm HR",
        "Z2 Pace",
        "3:35-3:25/km Pace",
        "Z1 HR",
        "150bpm HR",
    ]


def test_text_lap_step() -> None:
    """spec: plan-push / Workout text from steps / Lap step"""
    s = step("warmup", ("lap", 600), ("hr", "zone", 1))
    assert workout_text("", [s], "run") == "- Warm up 10m press lap Z1 HR intensity=warmup"


def test_text_other_step_untyped() -> None:
    """spec: plan-push / Workout text from steps / Other step"""
    s = step("other", ("s", 300), ("hr", "zone", 2))
    assert workout_text("", [s], "run") == "- Other 5m Z2 HR"


def test_steady_step_text() -> None:
    """spec: plan-push / Workout text from steps / Steady step"""
    s = step("warmup", ("s", 2700), ("hr", "zone", 2))
    assert workout_text("", [s], "run") == "- Warm up 45m Z2 HR intensity=warmup"


def test_text_distance_in_meters() -> None:
    """spec: plan-push / Workout text from steps (distance in mtr when not whole km)"""
    assert workout_text("", [step("warmup", ("m", 1500))], "run") == (
        "- Warm up 1500mtr intensity=warmup"
    )


def test_text_swim_pace() -> None:
    """spec: plan-push / Workout text from steps / Swim pace"""
    s = step(length=("m", 100), target=("pace", "absolute", 100 / 105))
    assert workout_text("", [s], "swim") == "- Interval 100mtr 1:45/100m Pace intensity=interval"


def test_text_note_with_a_dash_line() -> None:
    """spec: plan-push / Note never read as steps / Note with a dash line"""
    out = workout_text("Plan:\n- easy first half\nMain 3x", [step()], "run")
    assert out.startswith("Plan:\n• easy first half\nMain 3x.\n\n- Interval")


def test_text_steps_without_note() -> None:
    """spec: plan-push / Note never read as steps / Steps without note"""
    assert workout_text("", [step()], "run") == "- Interval 10m intensity=interval"
    assert workout_text("Just a note", [], "run") == "Just a note"


@pytest.mark.parametrize(
    ("seconds", "text"),
    [(3930, "1h5m30s"), (45, "45s"), (120, "2m"), (5400, "1h30m"), (90, "1m30s")],
)
def test_text_time_formatting(seconds: int, text: str) -> None:
    """spec: plan-push / Workout text from steps (time as h/m/s)"""
    assert workout_text("", [step(length=("s", seconds))], "run").split()[2] == text


def test_text_consecutive_repeats_collapse_blank_lines() -> None:
    """spec: plan-push / Workout text from steps (repeat = blank line, count, steps, blank)"""
    out = workout_text("", [rep(2, step()), rep(3, step("rest"))], "run")
    assert "\n\n\n" not in out and not out.startswith("\n") and not out.endswith("\n")
    assert out.split("\n") == [
        "2x",
        "- Interval 10m intensity=interval",
        "",
        "3x",
        "- Rest 10m intensity=rest",
    ]


def test_text_note_with_crlf_lines() -> None:
    """spec: plan-push / Note never read as steps (CRLF line endings)"""
    out = workout_text("- a\r\nMain 3x\r\n", [], "run")
    assert out == "• a\nMain 3x."


def test_stored_lap_without_value_reads_as_ten_minutes() -> None:
    """spec: training-plan / Workout steps (a stored lap step has 600 s planned)"""
    e = ENTRY.validate_python({"kind": "step", "type": "warmup", "length": {"unit": "lap"}})
    assert e.length.value == 600  # type: ignore[union-attr]


def test_pace_zone_one_uses_its_high_bound() -> None:
    """spec: training-plan / Estimate from steps (pace zone 1 starts at 0)"""
    th = Thresholds(threshold_pace=4.0, pace_zones=(80, 100, 999))
    e = estimate([step(length=("m", 3200), target=("pace", "zone", 1))], th)  # 3.2 m/s
    assert e is not None and e.duration_s == 1000


def test_unknown_pace_zone_is_unknown() -> None:
    """spec: training-plan / Estimate from steps (a zone not reported is unknown)"""
    th = Thresholds(threshold_pace=4.0, pace_zones=(80, 100))
    e = estimate([step(length=("m", 3200), target=("pace", "zone", 5))], th)
    assert e is not None and e.duration_s == 0 and e.missing == ("threshold_pace",)


TH_RIDE = Thresholds(ftp=200, power_zones=(55, 75, 90, 105, 120, 150, 999))


def test_text_power_zone_7_as_lower_bound() -> None:
    """spec: plan-push / Open top zone sent as its lower bound / Power zone 7"""
    s = step(target=("power", "zone", 7))
    assert workout_text("", [s], "ride", TH_RIDE).split()[3] == "301w"
    closed = step(target=("power", "zone", 6))
    assert workout_text("", [closed], "ride", TH_RIDE).split()[3] == "Z6"


def test_text_zone_7_unknown_zones() -> None:
    """spec: plan-push / Open top zone sent as its lower bound / Zones unknown"""
    s = step(target=("power", "zone", 7))
    assert workout_text("", [s], "ride", Thresholds()).split()[3] == "Z7"


def test_flat_steps_align_with_estimate_segments() -> None:
    """spec: activity-analysis / Plan comparison API / Paired comparison (steps match segments)"""
    steps = [step("warmup"), rep(3, step(), step("rest")), step("cooldown")]
    e = estimate(steps, Thresholds())
    assert e is not None
    assert [s.type for s in flat_steps(steps)] == [s.type for s in e.segments]


def test_target_text_forms() -> None:
    """spec: activity-analysis / Plan comparison API / Paired comparison (target text)"""
    assert target_text(Target(kind="hr", mode="zone", low=4), False) == "Z4 HR"
    assert (
        target_text(Target(kind="power", mode="absolute", low=250, high=265), False) == "250-265w"
    )
    t = Target(kind="pace", mode="absolute", low=pace(4, 10), high=pace(4, 0))
    assert target_text(t, False) == "4:10-4:00/km Pace"
    assert target_text(Target(kind="pace", mode="zone", low=2), True) == "Z2 Pace"


def test_easy_run_in_bpm() -> None:
    """spec: training-plan / Heart-rate targets in the profile / Easy run in bpm"""
    target = Target(kind="hr", mode="absolute", low=140, high=150)
    steps: list[Step | Repeat] = [
        Step(type="warmup", length={"unit": "s", "value": 3600}, target=target)
    ]
    plain = estimate(steps, Thresholds(lthr=187))
    zoned = estimate(steps, Thresholds(lthr=187, hr_zones=(157, 167, 176, 186, 191, 197, 206)))
    assert plain and zoned and plain.load == zoned.load == 60
    (segment,) = zoned.segments
    assert segment.intensity and segment.intensity < 0.575  # below zone 2
    assert plain.segments[0].intensity == pytest.approx(145 / 187)
