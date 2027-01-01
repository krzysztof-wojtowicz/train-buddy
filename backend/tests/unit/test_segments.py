import math

import pytest

from app.domain.segments import (
    DoneSegment,
    LapPace,
    classify,
    detect,
    lap_mean,
    match,
    pace_signal,
    plan_types,
    signal,
    zone_of,
)
from app.domain.workout_steps import Segment, StepType, Thresholds, hr_intensity

NAN = math.nan
Z = {1: 0.5, 2: 0.65, 3: 0.8, 4: 0.95, 5: 1.1}


def streams(
    blocks: list[tuple[int, float]], **extra: float
) -> tuple[dict[str, list[float]], list[float | None]]:
    """1 Hz streams from (seconds, intensity) blocks; the signal is the intensity itself."""
    sig = [i for n, i in blocks for _ in range(n)]
    ch = {"time": [float(t) for t in range(len(sig))]}
    return ch, list(sig)


def test_ride_with_power():
    """spec: activity-segments / Segment intensity / Ride with power"""
    ch = {"watts": [250.0, 250.0], "heartrate": [140.0, 140.0]}
    measure, sig = signal("ride", ch, Thresholds(ftp=250, lthr=170), 2)
    assert (measure, sig) == ("power", [1.0, 1.0]) and zone_of(1.0) == 4


RUN_HR = (157.0, 167.0, 176.0, 186.0, 191.0, 197.0, 206.0)
RIDE_HR = (150.0, 167.0, 174.0, 186.0, 191.0, 197.0, 206.0)


def hr_zone(bpm: float, th: Thresholds) -> int:
    got = hr_intensity(bpm, th)
    assert got is not None
    return zone_of(got)


def test_ride_without_power_meter():
    """spec: activity-segments / Segment intensity / Ride without power meter"""
    th = Thresholds(ftp=250, lthr=187, hr_zones=RIDE_HR)
    measure, (got,) = signal("ride", {"heartrate": [153.0]}, th, 1)
    assert measure == "hr" and got is not None and zone_of(got) == 2


def test_run_in_heart_rate_zones():
    """spec: activity-segments / Heart rate on the zone scale / Run in heart-rate zones"""
    th = Thresholds(lthr=187, threshold_pace=3.0, hr_zones=RUN_HR)
    ch = {"heartrate": [146.0], "velocity": [4.0], "grade": [0.0]}
    measure, (got,) = signal("run", ch, th, 1)
    assert measure == "hr" and got is not None and zone_of(got) == 1


def test_no_heart_rate_zones():
    """spec: activity-segments / Heart rate on the zone scale / No heart-rate zones"""
    assert hr_intensity(153, Thresholds(lthr=170)) == pytest.approx(0.9)
    assert hr_intensity(153, Thresholds()) is None


def test_every_heart_rate_lands_in_its_zone():
    """spec: activity-segments / Heart rate on the zone scale (all zones, rising)"""
    th = Thresholds(hr_zones=RUN_HR)
    low = 0.0
    for n, top in enumerate(RUN_HR, 1):
        assert {hr_zone(b, th) for b in (max(low + 1, 60), top)} == {n}
        low = top
    values = [hr_intensity(b, th) or 0 for b in range(40, 230)]
    assert values == sorted(values) and values[-1] == 1.5
    assert hr_zone(150, Thresholds(hr_zones=(140.0, 160.0, 999.0))) == 2  # an open top zone


def test_no_thresholds():
    """spec: activity-segments / Segment intensity / No thresholds"""
    ch = {"watts": [200.0], "heartrate": [140.0], "velocity": [3.0], "grade": [0.0]}
    assert signal("ride", ch, Thresholds(), 1) == (None, [None])
    assert signal("run", ch, Thresholds(), 1) == (None, [None])


def test_run_gap_matches_frontend():
    """spec: activity-segments / Segment intensity (GAP parity with streams.ts)"""
    th = Thresholds(threshold_pace=4.0)
    ch = {"velocity": [4.0, 4.0, 4.0, 1.0], "grade": [0.0, 10.0, -10.0, 40.0]}
    got = pace_signal("run", ch, th)
    assert got is not None
    flat, up, down, standing = got
    assert flat == pytest.approx(1.0)
    assert up and up > 1.0  # uphill costs more, so the flat equivalent is faster
    assert down and down < 1.0
    assert standing is None  # dropped, as in the frontend
    # Minetti cost at 10 % is 5.968214 against 3.6 on flat ground
    assert up == pytest.approx(5.968214 / 3.6, abs=1e-3)
    assert pace_signal("ride", ch, th) is None


def test_run_without_heart_rate():
    """spec: activity-segments / Segment intensity / Run without heart rate"""
    ch = {"velocity": [4.0], "grade": [0.0], "heartrate": [NAN]}
    assert signal("run", ch, Thresholds(threshold_pace=4.0, lthr=170), 1) == ("pace", [1.0])


def test_easy_run_is_one_segment():
    """spec: activity-segments / Detected segments / Easy run is one segment"""
    ch, sig = streams([(1200, 0.65), (40, 0.8), (1700, 0.65)])  # 40 s drift to zone 3
    spans = detect(ch, sig)
    assert len(spans) == 1 and spans[0].duration_s == 2940


def test_interval_ride():
    """spec: activity-segments / Detected segments / Interval ride"""
    blocks = [(600, 0.5)]
    for _ in range(5):
        blocks += [(180, 1.1), (180, 0.5)]
    blocks[-1] = (180 + 600, 0.5)  # easy again for the last 3 + 10 min: one zone 1 stretch
    ch, sig = streams(blocks)
    spans = detect(ch, sig)
    assert len(spans) == 11
    got = [s.duration_s for s in spans]
    want = [600] + [180, 180] * 4 + [180, 780]
    assert all(abs(g - w) <= 30 for g, w in zip(got, want, strict=True))


def test_steady_zones_of_a_ride():
    """spec: activity-segments / Detected segments / Steady zones of a ride"""
    ch, sig = streams([(600, 0.5), (2400, 0.65)])
    assert len(detect(ch, sig, "power")) == 2


def test_easy_run_in_heart_rate_zones():
    """spec: activity-segments / Detection from heart rate / Easy run in heart-rate zones"""
    ch, sig = streams([(900, 0.5), (110, 0.8), (900, 0.65), (100, 0.8), (990, 0.5)])
    spans = detect(ch, sig, "hr")
    assert [s.duration_s for s in spans] == [3000]


def test_tempo_block_in_heart_rate_zones():
    """spec: activity-segments / Detection from heart rate / Tempo block in heart-rate zones"""
    ch, sig = streams([(900, 0.5), (1800, 0.8), (900, 0.5)])
    assert len(detect(ch, sig, "hr")) == 3


def test_detected_segment_keeps_its_pace():
    """spec: activity-segments / Measure of the plan match (pace beside heart rate)"""
    ch, sig = streams([(600, 0.5)])
    (s,) = detect(ch, sig, "hr", [0.9] * 600)
    assert (s.intensity, s.pace_intensity) == (pytest.approx(0.5), pytest.approx(0.9))


def test_short_spike_merged():
    """spec: activity-segments / Detected segments / Short spike merged"""
    ch, sig = streams([(900, 0.65), (20, 1.4), (900, 0.65)])
    assert len(detect(ch, sig)) == 1


def test_pause_left_out():
    """spec: activity-segments / Detected segments / Pause left out"""
    sig = [0.65] * 600 + [0.65] * 600
    time = [float(t) for t in range(600)] + [float(t + 120) for t in range(600, 1200)]
    spans = detect({"time": time}, sig)
    assert len(spans) == 1 and spans[0].duration_s == 1200


def test_averages_come_from_samples():
    """spec: activity-segments / Detected segments (averages of the span's samples)"""
    n = 300
    ch = {
        "time": [float(t) for t in range(n)],
        "distance": [2.0 * t for t in range(n)],
        "velocity": [2.0] * n,
        "heartrate": [140.0] * n,
        "watts": [NAN] * n,
    }
    (s,) = detect(ch, [0.65] * n)
    assert (s.avg_speed, s.avg_hr, s.avg_power, s.distance_m) == (2.0, 140.0, None, 2.0 * 299)


def test_no_signal_is_one_segment_without_intensity():
    """spec: activity-segments / Segment sources / Nothing to detect from"""
    (s,) = detect({"time": [0.0, 1.0, 2.0]}, [None] * 3)
    assert s.intensity is None and s.duration_s == 3
    assert detect({}, []) == []


def _types(zones: list[tuple[int, int | None]]) -> list[str]:
    return classify([None if z is None else Z[z] for _, z in zones])


def test_steady_run():
    """spec: activity-segments / Segment classification / Steady run"""
    assert _types([(1800, 2), (600, 2)]) == ["warmup", "warmup"]


def test_intervals():
    """spec: activity-segments / Segment classification / Intervals"""
    segs = [(600, 1)] + [(180, 5), (180, 1)] * 4 + [(180, 5), (780, 1)]
    assert _types(segs) == ["warmup", *["interval", "rest"] * 4, "interval", "cooldown"]


def test_single_tempo_block():
    """spec: activity-segments / Segment classification / Single tempo block"""
    assert _types([(600, 1), (1200, 3), (600, 1)]) == ["warmup", "interval", "cooldown"]


def test_long_easy_start():
    """spec: activity-segments / Segment classification / Long easy start"""
    assert _types([(2700, 2), (300, 5), (600, 2)]) == ["warmup", "interval", "cooldown"]


def test_unknown_intensity():
    """spec: activity-segments / Segment classification / Unknown intensity"""
    assert _types([(3000, None)]) == ["other"]


@pytest.mark.parametrize(
    ("segments", "types"),
    [
        ([], []),
        ([(600, 0.72), (600, 0.73), (600, 0.72)], ["warmup", "interval", "cooldown"]),
        ([(600, 0.5), (600, None)], ["warmup", "other"]),
        (
            [(600, None), (600, 0.5), (600, 0.8), (60, None), (600, 0.5), (600, 0.8), (3600, 0.5)],
            ["other", "warmup", "interval", "other", "rest", "interval", "cooldown"],
        ),
    ],
    ids=["empty", "zone-2-3-boundary", "no-work-with-unknown", "unknown-and-long-edges"],
)
def test_classification_edges(segments: list[tuple[float, float | None]], types: list[str]):
    """spec: activity-segments / Segment classification (edges)"""
    assert classify([i for _, i in segments]) == types


TWO_WORK_LAPS = ["warmup", "interval", "interval", "cooldown"]


def laps(paces: list[float | None], seconds: float) -> list[LapPace]:
    return [LapPace(seconds, p) for p in paces]


def test_short_intervals_of_a_run():
    """spec: activity-segments / Run laps typed by contrast / Short intervals of a run"""
    pace = [0.72, *[1.15, 0.6] * 9, 1.15, 0.7]
    hr = [0.5, 0.55, *[0.95] * 18, 0.65]  # the first fast lap is still in zone 1
    assert len(hr) == len(pace) == 21
    want = ["warmup", *["interval", "rest"] * 9, "interval", "cooldown"]
    assert classify(hr, laps(pace, 120)) == want


def test_kilometre_laps():
    """spec: activity-segments / Run laps typed by contrast / Kilometre laps"""
    assert classify([0.5] * 5, laps([0.86, 0.95, 0.88, 0.97, 0.9], 300)) == ["warmup"] * 5


@pytest.mark.parametrize(
    ("hr", "pace", "types"),
    [
        ([0.8], [0.6], ["interval"]),
        ([0.5, 0.5, 0.5], [0.5, 0.7, 0.5], ["warmup"] * 3),
        ([0.5, 0.95, 0.5], [0.7, None, 0.7], ["warmup", "interval", "cooldown"]),
        (
            [0.5, 0.8, 0.8, 0.5],
            [0.7, 1.0, 1.05, 0.7],
            ["warmup", "interval", "interval", "cooldown"],
        ),
        ([None, 0.5], [1.2, 0.6], ["other", "warmup"]),
    ],
    ids=["one-lap-by-zone", "fast-walk-is-not-quick", "unknown-pace", "two-work-laps", "no-hr"],
)
def test_contrast_edges(hr: list[float | None], pace: list[float | None], types: list[str]):
    """spec: activity-segments / Run laps typed by contrast (edges)"""
    assert classify(hr, laps(pace, 120)) == types


def test_standing_rests():
    """spec: activity-segments / Run laps typed by contrast / Walking and standing in the rests"""
    th = Thresholds(threshold_pace=4.0)
    ch = {"velocity": [5.0, 0.3, 1.3, 0.2], "grade": [0.0] * 4}
    assert pace_signal("run", ch, th) == [1.25, None, pytest.approx(0.325), None]
    assert pace_signal("run", ch, th, 0.0) == [1.25, 0.0, pytest.approx(0.325), 0.0]
    gps_lost = {"velocity": [NAN, 4.0], "grade": [0.0, 0.0]}
    assert pace_signal("run", gps_lost, th, 0.0) == [None, 1.0]


def test_hill_repeats():
    """spec: activity-segments / Repeats and ends of a run / Hill repeats"""
    up_down = [LapPace(20, 0.56), LapPace(28, 0.57)] * 8
    got = classify([0.5] * 18, [LapPace(1200, 0.8), *up_down, LapPace(300, 0.75)])
    assert got == ["warmup", *["interval", "rest"] * 7, "interval", "cooldown", "cooldown"]
    five = [LapPace(1200, 0.8), *up_down[:5]]
    assert "interval" not in classify([0.5] * 6, five)  # too few to be sure
    starts_with_rest = [LapPace(20, 0.3), LapPace(20, 1.1)] * 3
    assert classify([0.5] * 6, starts_with_rest)[:2] == ["warmup", "interval"]


def test_button_slips():
    """spec: activity-segments / Run laps typed by contrast / Button slips"""
    paces = [(900, 0.8), (80, 1.2), (90, 0.2), (80, 1.2), (3, 1.2), (48, 0.1), (600, 0.8)]
    got = classify([0.5, 0.7, 0.5, 0.7, 0.95, 0.5, 0.5], [LapPace(*p) for p in paces])
    assert got == ["warmup", "interval", "rest", "interval", *["cooldown"] * 3]


def test_cool_down_after_a_rest():
    """spec: activity-segments / Repeats and ends of a run / Cool-down after a rest"""
    paces = [(720, 0.9), (600, 1.1), (60, 0.1), (600, 1.1), (60, 0.1), (330, 0.92)]
    got = classify([0.5, 0.8, 0.5, 0.8, 0.5, 0.75], [LapPace(*p) for p in paces])
    assert got == ["warmup", "interval", "rest", "interval", "cooldown", "cooldown"]


PLAN = (
    [Segment("warmup", 600, 0.5)]
    + [Segment("interval", 180, 1.1), Segment("rest", 180, 0.5)] * 4
    + [Segment("cooldown", 600, 0.5)]
)


def test_structured_workout_recorded():
    """spec: activity-segments / Device laps typed from the plan / Structured workout recorded"""
    assert plan_types(PLAN, 10) == [s.type for s in PLAN]


def test_lap_count_differs():
    """spec: activity-segments / Device laps typed from the plan / Lap count differs"""
    assert plan_types(PLAN, 3) is None


def seg(d: float, i: float | None = 1.0) -> DoneSegment:
    return DoneSegment("interval", d, i)


def test_paired_match():
    """spec: activity-segments / Plan match score / Paired match"""
    plan = [seg(600), seg(300), seg(300)]
    m = match(plan, plan, [])
    assert m is not None and (m.score, m.approximate) == (100, False)


def test_paired_match_uses_detected_when_laps_differ():
    """spec: activity-segments / Plan match score / Paired match"""
    plan = [seg(600), seg(300)]
    m = match(plan, [seg(900)], plan)
    assert m is not None and not m.approximate


def test_approximate_match():
    """spec: activity-segments / Plan match score / Approximate match"""
    plan = [seg(100)] * 8
    m = match(plan, [seg(300), seg(300), seg(200)], [seg(160)] * 5)
    assert m is not None and m.approximate and m.score == 100  # equal totals, same intensity


def test_no_score_without_plan():
    """spec: activity-segments / Plan match score / No score without plan"""
    assert match([], [seg(600)], []) is None
    assert match([Segment("interval", None, 1.0)], [seg(600)], []) is None


def test_perfect_execution():
    """spec: activity-segments / Plan match formula / Perfect execution"""
    m = match([seg(600, 1.0)], [seg(600, 1.04)], [])
    assert m is not None and m.score == 100


def test_short_interval():
    """spec: activity-segments / Plan match formula / Short interval"""
    m = match([seg(600)], [seg(480)], [])
    assert m is not None and m.score == 80


def test_too_easy():
    """spec: activity-segments / Plan match formula / Too easy"""
    m = match([seg(600, 1.0)], [seg(600, 0.85)], [])
    assert m is not None and m.score == 90


def test_planned_step_without_target():
    """spec: activity-segments / Plan match formula / Planned step without target"""
    m = match([seg(600, None)], [seg(600, 0.3)], [])
    assert m is not None and m.score == 100


def test_steps_without_duration_keep_their_place():
    """spec: activity-segments / Plan match score / Distance steps without a target"""
    plan = [seg(600), Segment("interval", None, None), seg(90), Segment("interval", None, None)]
    done = [seg(600), seg(84), seg(90), seg(82)]
    m = match(plan, done, [])
    assert m is not None and (m.score, m.steps) == (100, (100, None, 100, None))


def test_unknown_planned_total():
    """spec: activity-segments / Approximate plan match / Planned total unknown"""
    plan = [seg(600), Segment("interval", None, None), seg(90)]
    assert match(plan, [seg(2000)], [seg(1000)] * 5) is None


def lap(type_: StepType, seconds: float, meters: float | None = None) -> DoneSegment:
    return DoneSegment(type_, seconds, None, distance_m=meters)


def planned_laps(*steps: tuple[StepType, float | None, float | None]) -> list[Segment]:
    return [Segment(t, s, None, distance_m=m) for t, s, m in steps]


def test_distance_steps_are_judged_by_distance():
    """spec: activity-segments / Distance steps of a plan / Short fast repetitions"""
    plan = planned_laps(("warmup", 900, None), ("interval", 168, 300), ("rest", 90, None))
    m = match(plan, [lap("warmup", 900), lap("interval", 57, 300), lap("rest", 90)], [])
    assert m is not None and (m.score, m.steps) == (100, (100, 100, 100))
    assert m.planned_s == (900, 57, 90)
    half = match(plan, [lap("warmup", 900), lap("interval", 30, 150), lap("rest", 90)], [])
    assert half is not None and half.steps == (100, 50, 100)
    assert half.planned_s == (900, 60, 90)


def test_distance_step_keeps_the_time_of_its_pace():
    """spec: activity-segments / Distance steps of a plan / Pace target"""
    plan = [Segment("interval", 200, 1.0, "pace", 1000)]
    m = match(plan, [DoneSegment("interval", 250, 0.6, distance_m=1000, pace=0.8)], [])
    assert m is not None and (m.score, m.planned_s) == (85, (200,))


def test_distance_step_without_recorded_distance():
    """spec: activity-segments / Distance steps of a plan (no recorded distance)"""
    plan = planned_laps(("interval", 168, 300), ("rest", 90, None))
    m = match(plan, [lap("interval", 57), lap("rest", 90)], [])
    assert m is not None and (m.score, m.steps) == (100, (None, 100))


REPS = planned_laps(
    ("warmup", 900, None),
    ("interval", 80, 400),
    ("rest", 90, None),
    ("interval", 80, 400),
    ("rest", 90, None),
    ("cooldown", 600, None),
)


def test_extra_laps_join_their_step():
    """spec: activity-segments / Extra laps of a plan / Short laps after the last interval"""
    done = [
        *(lap("warmup", 900), lap("interval", 84, 400), lap("rest", 90), lap("interval", 82, 400)),
        *(lap("cooldown", s) for s in (3, 10, 2, 75, 600)),
    ]
    m = match(REPS, done, [])
    assert m is not None and not m.approximate
    assert [(g.start, g.stop) for g in m.groups] == [(0, 1), (1, 2), (2, 3), (3, 4), (4, 8), (8, 9)]
    assert m.score == 100


def test_laps_outside_the_plan():
    """spec: activity-segments / Extra laps of a plan / Warm-up that is not planned"""
    done = [
        lap("warmup", 1200),
        *(lap("interval", 180), lap("rest", 120)) * 2,
        lap("cooldown", 800),
    ]
    m = match(planned_laps(*[("interval", 180, None), ("rest", 120, None)] * 2), done, [])
    assert m is not None and (m.score, [g.start for g in m.groups]) == (100, [1, 2, 3, 4])
    with_ends = match(REPS, done[1:], [])
    assert with_ends is None or with_ends.approximate  # the plan has steps that were not recorded


def test_rests_that_are_not_planned():
    """spec: activity-segments / Extra laps of a plan / Rests that are not planned"""
    done = [lap("warmup", 1000), *(lap("interval", 240, 1000), lap("rest", 90)) * 3]
    m = match(planned_laps(*[("interval", 260, 1000)] * 3), done, [])
    assert m is not None and (m.score, [g.start for g in m.groups]) == (100, [1, 3, 5])


def test_another_number_of_intervals():
    """spec: activity-segments / Extra laps of a plan / Another number of intervals"""
    done = [
        lap("warmup", 900),
        *(lap("interval", 82, 400), lap("rest", 90)) * 4,
        lap("cooldown", 600),
    ]
    m = match(REPS, done, [])
    assert m is not None and m.approximate


def test_match_overshoot_and_zero_done_clamp_to_zero():
    """spec: activity-segments / Plan match formula (min(1, ..) clamps)"""
    m = match([seg(600)], [seg(1800)], [])
    assert m is not None and m.score == 0


def test_pace_target_of_a_run():
    """spec: activity-segments / Measure of the plan match / Pace target of a run"""
    plan = [Segment("interval", 60, 1.0, "pace")]
    m = match(plan, [DoneSegment("interval", 60, 0.55, hr=0.55, pace=1.0)], [])
    assert m is not None and m.score == 100


def test_heart_rate_zone_target_of_a_run():
    """spec: activity-segments / Measure of the plan match / Heart-rate zone target of a run"""
    plan = [Segment("warmup", 2700, 0.65, "hr")]
    done = hr_intensity(162.5, Thresholds(hr_zones=RUN_HR))
    m = match(plan, [DoneSegment("warmup", 2700, done, hr=done, pace=0.95)], [])
    assert m is not None and m.score == 100


def test_unknown_measure_uses_the_own_intensity():
    """spec: activity-segments / Measure of the plan match (measure unknown, no target)"""
    d = DoneSegment("interval", 60, 0.9, hr=0.7)
    assert [d.measured(k) for k in ("hr", "pace", "power", None)] == [0.7, 0.9, 0.9, 0.9]


def test_parts_keep_their_measures():
    """spec: activity-segments / Measure of the plan match (approximate match)"""
    plan = [Segment("interval", 60, 1.0, "pace")] * 2
    m = match(plan, [DoneSegment("interval", 120, 0.5, pace=1.0)], [])
    assert m is not None and m.approximate and m.score == 100


def test_lap_mean_over_its_range():
    """spec: activity-segments / Segment intensity (device lap averaged over its stream range)"""
    sig = [0.5, 0.6, 1.0, None]
    assert lap_mean([0.0, 1.0, 2.0, 3.0], sig, 1, 4) == pytest.approx(0.8)
    assert lap_mean([0.0], None, 0, 4) is None


def test_scores_per_pair():
    """spec: activity-segments / Per-step plan scores / Scores per pair"""
    m = match([seg(600), seg(600)], [seg(480), seg(600, 0.85)], [])
    assert m is not None and (m.steps, m.score, m.source) == ((80, 90), 85, "device")


def test_kept_indexes_skip_steps_without_duration():
    """spec: activity-segments / Per-step plan scores (planned order, steps without duration)"""
    m = match([Segment("rest", None, None), seg(600)], [seg(50), seg(600)], [])
    assert m is not None and m.steps == (None, 100)


def test_no_step_scores_when_approximate():
    """spec: activity-segments / Per-step plan scores / No step scores when approximate"""
    m = match([seg(100)] * 8, [seg(300)], [seg(160)] * 5)
    assert m is not None and m.steps is None and m.source is None
