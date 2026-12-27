import math

import pytest

from app.domain.segments import (
    classify,
    detect,
    lap_intensity,
    match,
    plan_types,
    signal,
    zone_of,
)
from app.domain.workout_steps import Segment, Thresholds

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
    sig = signal("ride", {"watts": [250.0, 250.0]}, Thresholds(ftp=250), 2)
    assert sig == [1.0, 1.0] and zone_of(1.0) == 4


def test_ride_without_power_meter():
    """spec: activity-segments / Segment intensity / Ride without power meter"""
    sig = signal("ride", {"heartrate": [153.0]}, Thresholds(ftp=250, lthr=170), 1)
    assert sig == [pytest.approx(0.9)]


def test_no_thresholds():
    """spec: activity-segments / Segment intensity / No thresholds"""
    ch = {"watts": [200.0], "heartrate": [140.0], "velocity": [3.0], "grade": [0.0]}
    assert signal("ride", ch, Thresholds(), 1) == [None]
    assert signal("run", ch, Thresholds(), 1) == [None]


def test_run_gap_matches_frontend():
    """spec: activity-segments / Segment intensity (GAP parity with streams.ts)"""
    th = Thresholds(threshold_pace=4.0)
    ch = {"velocity": [4.0, 4.0, 4.0, 1.0], "grade": [0.0, 10.0, -10.0, 40.0]}
    flat, up, down, standing = signal("run", ch, th, 4)
    assert flat == pytest.approx(1.0)
    assert up and up > 1.0  # uphill costs more, so the flat equivalent is faster
    assert down and down < 1.0
    assert standing is None  # dropped, as in the frontend
    # Minetti cost at 10 % is 5.968214 against 3.6 on flat ground
    assert up == pytest.approx(5.968214 / 3.6, abs=1e-3)


def test_run_without_gap_falls_back_to_heart_rate():
    """spec: activity-segments / Segment intensity (fallback)"""
    th = Thresholds(threshold_pace=4.0, lthr=170)
    assert signal("run", {"heartrate": [170.0]}, th, 1) == [1.0]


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


def seg(d: float, i: float | None = 1.0) -> Segment:
    return Segment("interval", d, i)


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


def test_planned_segments_without_duration_dropped():
    """spec: activity-segments / Plan match score (planned segments without duration left out)"""
    m = match([seg(600), Segment("rest", None, None)], [seg(600)], [])
    assert m is not None and (m.score, m.approximate) == (100, False)


def test_match_overshoot_and_zero_done_clamp_to_zero():
    """spec: activity-segments / Plan match formula (min(1, ..) clamps)"""
    m = match([seg(600)], [seg(1800)], [])
    assert m is not None and m.score == 0


def test_device_intensity_from_streams_over_the_lap_range():
    """spec: activity-segments / Segment intensity (device lap averaged over its stream range)"""
    ch = {"time": [0.0, 1.0, 2.0, 3.0]}
    sig = [0.5, 0.6, 1.0, 1.2]
    assert lap_intensity("ride", Thresholds(ftp=250), ch, sig, 1, 3, {}) == pytest.approx(0.8)


def test_device_intensity_falls_back_to_lap_averages():
    """spec: activity-segments / Segment intensity (no streams)"""
    th = Thresholds(ftp=250, lthr=170)
    assert lap_intensity("ride", th, {}, [], 0, 60, {"watts": [250.0]}) == 1.0
    assert lap_intensity("ride", th, {}, [], 0, 60, {"heartrate": [153.0]}) == pytest.approx(0.9)
    assert lap_intensity("ride", Thresholds(), {}, [], 0, 60, {"watts": [250.0]}) is None


def test_scores_per_pair():
    """spec: activity-segments / Per-step plan scores / Scores per pair"""
    m = match([seg(600), seg(600)], [seg(480), seg(600, 0.85)], [])
    assert m is not None and (m.steps, m.score, m.source) == ((80, 90), 85, "device")


def test_kept_indexes_skip_steps_without_duration():
    """spec: activity-segments / Per-step plan scores (planned order, steps without duration)"""
    m = match([Segment("rest", None, None), seg(600)], [seg(600)], [])
    assert m is not None and (m.kept, m.steps) == ((1,), (100,))


def test_no_step_scores_when_approximate():
    """spec: activity-segments / Per-step plan scores / No step scores when approximate"""
    m = match([seg(100)] * 8, [seg(300)], [seg(160)] * 5)
    assert m is not None and m.steps is None and m.source is None
