"""Activity segments: intensity signal, detection, classification, plan typing, match score
(activity-segments design D2-D5, D8). Pure."""

import math
import statistics
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, replace
from typing import Literal

from app.domain.workout_steps import (
    ZONE_IF,
    Segment,
    StepType,
    TargetKind,
    Thresholds,
    hr_intensity,
)

SMOOTH_S = 30
MIN_S = 60
MIN_HR_S = 120  # heart rate follows slowly: shorter changes are drift
QUICK_IF = 0.85  # a lap below this pace is never quick
ABOVE_ALL, ABOVE_ONE = 1.05, 1.25  # pace of a quick lap against both and one of its neighbours
SLOW = 1.15  # a slow lap is this much below both neighbours
SCRAP_LAP_S = 8  # shorter laps are button slips
REPEAT_S, REPEATS = 60, 6  # a run of this many laps up to this long is repeats with rests
MERGE_IF = 0.05
PAUSE_S = 10
DETECT_VERSION = 4
MIN_GAP_SPEED = 1.2  # m/s; slower samples are standing, as in the frontend's pace
MAX_GRADE = 0.45  # the Minetti polynomial is only fitted up to here
PARTS = 100
IF_TOLERANCE = 0.05

Channels = Mapping[str, Sequence[float]]  # missing samples are NaN


def _minetti(i: float) -> float:
    """Energy cost of running per metre at grade i (Minetti 2002); port of streams.ts."""
    return 155.4 * i**5 - 30.4 * i**4 - 43.3 * i**3 + 46.3 * i**2 + 19.5 * i + 3.6


def _ok(v: float) -> bool:
    return not math.isnan(v)


def _has(ch: Sequence[float] | None) -> bool:
    return ch is not None and any(_ok(v) for v in ch)


def zone_of(intensity: float) -> int:
    return min(ZONE_IF, key=lambda z: abs(ZONE_IF[z] - intensity))


Measure = Literal["hr", "pace", "power"]
Signal = list[float | None]


def hr_signal(channels: Channels, th: Thresholds) -> Signal | None:
    hr = channels.get("heartrate")
    if hr is None or not _has(hr) or not (th.hr_zones or th.lthr):
        return None
    return [hr_intensity(h, th) if _ok(h) else None for h in hr]


def pace_signal(
    family: str, channels: Channels, th: Thresholds, standing: float | None = None
) -> Signal | None:
    """Grade-adjusted speed / threshold speed; runs only, `standing` below walking speed."""
    speed, grade = channels.get("velocity"), channels.get("grade")
    if family != "run" or not th.threshold_pace or speed is None or grade is None:
        return None
    out: Signal = []
    for v, g in zip(speed, grade, strict=False):
        if not (_ok(v) and _ok(g)) or v < MIN_GAP_SPEED:
            out.append(standing if _ok(v) else None)
            continue
        i = max(-MAX_GRADE, min(MAX_GRADE, g / 100))
        out.append(v * _minetti(i) / _minetti(0) / th.threshold_pace)
    return out if any(v is not None for v in out) else None


def signal(
    family: str, channels: Channels, th: Thresholds, n: int
) -> tuple[Measure | None, Signal]:
    """The main intensity per sample: power (rides), else heart rate, else a run's pace."""
    watts = channels.get("watts")
    if family == "ride" and th.ftp and watts is not None and _has(watts):
        return "power", [w / th.ftp if _ok(w) else None for w in watts]
    if hr := hr_signal(channels, th):
        return "hr", hr
    if pace := pace_signal(family, channels, th):
        return "pace", pace
    return None, [None] * n


@dataclass(frozen=True)
class Span:
    start_s: float
    duration_s: float
    intensity: float | None
    distance_m: float | None
    avg_speed: float | None
    avg_hr: float | None
    avg_power: float | None
    pace_intensity: float | None = None


def _mean(vals: Sequence[float | None]) -> float | None:
    got = [v for v in vals if v is not None]
    return sum(got) / len(got) if got else None


def _seconds(time: Sequence[float]) -> list[int]:
    """Sample index of every second, a sample holding until the next one; pauses add nothing."""
    # shortcut: assumes about 1 Hz samples; upgrade to interpolation for sparse recordings
    out: list[int] = []
    for i, t in enumerate(time):
        hold = time[i + 1] - t if i + 1 < len(time) else 1
        out += [i] * (round(hold) if 1 <= hold <= PAUSE_S else 1)
    return out


def _zone_cuts(smooth: Sequence[float]) -> list[int]:
    """Second indexes where a new zone has held for SMOOTH_S (it starts at its first second)."""
    cuts: list[int] = []
    cur = zone_of(smooth[0])
    cand, since = cur, 0
    for i, v in enumerate(smooth):
        z = zone_of(v)
        if z == cur:
            cand, since = cur, i
        elif z != cand:
            cand, since = z, i
        elif i - since + 1 >= SMOOTH_S:
            cuts.append(since)
            cur = z
    return cuts


def detect(
    channels: Channels,
    sig: Sequence[float | None],
    measure: Measure | None = None,
    pace: Sequence[float | None] | None = None,
) -> list[Span]:
    """Detected spans (design D4); empty without a time channel. Slow heart rate gets longer ones,
    with easy parts joined (better-segments-and-matching design D5)."""
    shortest = MIN_HR_S if measure == "hr" else MIN_S
    time = channels.get("time")
    if not time:
        return []
    idx = _seconds(time)
    n = len(idx)
    raw: list[float | None] = [sig[i] for i in idx]
    if all(v is None for v in raw):
        cuts: list[int] = []
    else:
        first = next(v for v in raw if v is not None)
        filled: list[float] = []
        for v in raw:
            first = first if v is None else v
            filled.append(first)
        half = SMOOTH_S // 2
        smooth = [statistics.median(filled[max(0, i - half) : i + half + 1]) for i in range(n)]
        cuts = _zone_cuts(smooth)
    bounds = [0, *cuts, n]
    spans = [(a, b) for a, b in zip(bounds, bounds[1:], strict=False)]

    def mean_of(s: tuple[int, int]) -> float | None:
        return _mean(raw[s[0] : s[1]])

    def merge(k: int) -> None:  # joins spans k and k + 1
        spans[k : k + 2] = [(spans[k][0], spans[k + 1][1])]

    def gap(k: int) -> float:
        a, b = mean_of(spans[k]), mean_of(spans[k + 1])
        return math.inf if a is None or b is None else abs(a - b)

    while len(spans) > 1:
        k = min(range(len(spans)), key=lambda j: spans[j][1] - spans[j][0])
        if spans[k][1] - spans[k][0] >= shortest:
            break
        sides = [j for j in (k - 1, k) if 0 <= j < len(spans) - 1]
        merge(min(sides, key=gap))
    while len(spans) > 1:
        k = min(range(len(spans) - 1), key=gap)
        if gap(k) >= MERGE_IF:
            break
        merge(k)

    def easy(k: int) -> bool:
        m = mean_of(spans[k])
        return m is not None and zone_of(m) <= 2

    if measure == "hr":
        for k in range(len(spans) - 2, -1, -1):
            if easy(k) and easy(k + 1):
                merge(k)

    def column(name: str, a: int, b: int) -> list[float | None]:
        ch = channels.get(name)
        return [] if ch is None else [ch[i] if _ok(ch[i]) else None for i in idx[a:b]]

    out: list[Span] = []
    for a, b in spans:
        # shortcut: distance across span boundaries (about 1 s) is lost; upgrade if sums must match
        dist = [d for d in column("distance", a, b) if d is not None]
        out.append(
            Span(
                start_s=time[idx[a]],
                duration_s=b - a,
                intensity=mean_of((a, b)),
                distance_m=dist[-1] - dist[0] if dist else None,
                avg_speed=_mean(column("velocity", a, b)),
                avg_hr=_mean(column("heartrate", a, b)),
                avg_power=_mean(column("watts", a, b)),
                pace_intensity=_mean([pace[i] for i in idx[a:b]]) if pace else None,
            )
        )
    return out


@dataclass(frozen=True)
class LapPace:
    duration_s: float
    pace: float | None  # pace intensity over the whole lap, standing included


def _contrast(laps: Sequence[LapPace], k: int) -> bool | None:
    """True for a lap clearly faster than its neighbours, False for a clearly slower one."""
    near = [
        next((lap.pace for lap in side if lap.duration_s >= SCRAP_LAP_S), 0.0)
        for side in (laps[:k][::-1], laps[k + 1 :])
        if any(lap.duration_s >= SCRAP_LAP_S for lap in side)
    ]
    own, known = laps[k].pace, [p for p in near if p is not None]
    if own is None or not near or len(known) < len(near):
        return None
    if own >= QUICK_IF and own >= max(known) * ABOVE_ALL and own >= min(known) * ABOVE_ONE:
        return True
    return False if own * SLOW <= min(known) else None


def _repeats(laps: Sequence[LapPace]) -> dict[int, bool]:
    """Every other lap of a row of short laps is work, also uphill where it is not the faster:
    the faster half, or the first one when they are alike."""
    out: dict[int, bool] = {}
    start = 0
    for end in range(len(laps) + 1):
        if end < len(laps) and laps[end].duration_s <= REPEAT_S and laps[end].pace is not None:
            continue
        if end - start >= REPEATS:
            halves = range(start, end, 2), range(start + 1, end, 2)
            first, second = (statistics.median(laps[k].pace or 0 for k in h) for h in halves)
            work, usual = (halves[0], first) if first * 1.1 >= second else (halves[1], second)
            for k in range(start, end):
                lap = laps[k]
                real = lap.duration_s >= SCRAP_LAP_S and (lap.pace or 0) >= 0.6 * usual
                out[k] = k in work and real
        start = end + 1
    return out


def _lap_work(laps: Sequence[LapPace], by_zone: Sequence[bool]) -> list[bool]:
    """Work laps of a run: repeats, then contrast of pace, then the zone, as heart rate lags
    (better-segments-and-matching design D4)."""
    repeats = _repeats(laps)
    works = []
    for k, lap in enumerate(laps):
        if lap.duration_s < SCRAP_LAP_S:
            works.append(False)
        elif k in repeats:
            works.append(repeats[k])
        else:
            quick = _contrast(laps, k)
            works.append(by_zone[k] if quick is None else quick)
    for k in {0, len(laps) - 1}:  # a warm-up or cool-down next to a rest only looks quick
        others = [lap.pace for j, lap in enumerate(laps) if works[j] and j != k and lap.pace]
        own = laps[k].pace
        if others and own is not None and own < 0.93 * statistics.median(others):
            works[k] = False
    return works


def classify(intensities: Sequence[float | None], laps: Sequence[LapPace] = ()) -> list[StepType]:
    """Types of consecutive segments: zone 3 and up is work; `laps` of a run also by pace."""
    works = [i is not None and zone_of(i) >= 3 for i in intensities]
    if len(laps) > 1:
        known = [i is not None for i in intensities]
        works = [w and k for w, k in zip(_lap_work(laps, works), known, strict=True)]
    work = [k for k, w in enumerate(works) if w]
    first, last = (work[0], work[-1]) if work else (len(works), len(works))

    def of(k: int) -> StepType:
        if intensities[k] is None:
            return "other"
        if works[k]:
            return "interval"
        if k < first:
            return "warmup"
        return "cooldown" if k > last else "rest"

    return [of(k) for k in range(len(works))]


def plan_types(planned: Sequence[Segment], n: int) -> list[StepType] | None:
    """The planned step types when the workout has exactly n steps, else None."""
    return [s.type for s in planned] if len(planned) == n else None


@dataclass(frozen=True)
class DoneSegment(Segment):
    """A recorded segment with its intensity in other measures, None when unknown."""

    hr: float | None = None
    pace: float | None = None

    def measured(self, kind: TargetKind | None) -> float | None:
        other = {"hr": self.hr, "pace": self.pace}.get(kind or "")
        return self.intensity if other is None else other


@dataclass(frozen=True)
class Match:
    score: int
    approximate: bool
    source: Literal["device", "detected"] | None = None  # when paired
    steps: tuple[int | None, ...] | None = None  # score per planned step, when paired
    planned_s: tuple[float | None, ...] = ()  # time per planned step, when paired
    groups: tuple[range, ...] = ()  # the done segments of each planned step, when paired


def _align(planned: Sequence[Segment], done: Sequence[DoneSegment]) -> list[range] | None:
    """Consecutive laps for each step. Extra laps join the step they fit best; each interval
    holds one work lap. Laps before, after or between two intervals are left over when the plan
    has no step for them."""
    n, m = len(planned), len(done)
    if m <= n:
        return [range(k, k + 1) for k in range(n)] if m == n else None
    work = [d.type == "interval" for d in done]
    # best[j]: cost and ranges of the steps so far, ending before lap j
    best: dict[int, tuple[float, list[range]]] = {0: (0.0, [])}
    if planned[0].type != "warmup":
        best |= {j: (0.0, []) for j in range(1, m) if not any(work[:j])}
    for n_step, p in enumerate(planned):
        following: dict[int, tuple[float, list[range]]] = {}
        for start, (cost, ranges) in best.items():
            works = long = 0
            meters = seconds = 0.0
            for k in range(start, m):
                works += work[k]
                long += not work[k] and (done[k].duration_s or 0) >= SCRAP_LAP_S
                if p.type == "interval" and (works > 1 or long):
                    break
                if p.type not in ("interval", "other") and works:
                    break
                meters += done[k].distance_m or 0
                seconds += done[k].duration_s or 0
                if p.type == "interval" and not works:
                    continue
                want, got = (p.distance_m, meters) if p.distance_m else (p.duration_s, seconds)
                total = cost + (abs(got - want) / want if want else 0)
                if k + 1 not in following or total < following[k + 1][0]:
                    following[k + 1] = total, [*ranges, range(start, k + 1)]
        if p.type == "interval" and [s.type for s in planned[n_step + 1 :][:1]] == ["interval"]:
            for j in sorted(following):  # rests the plan does not list
                while j < m and not work[j]:
                    following.setdefault(j + 1, following[j])
                    j += 1
        best = following
    ends = [m] if planned[-1].type == "cooldown" else [j for j in best if not any(work[j:])]
    found = min((best[j] for j in ends if j in best), key=lambda b: b[0], default=None)
    return found[1] if found else None


def _joined(done: Sequence[DoneSegment]) -> DoneSegment:
    if len(done) == 1:
        return done[0]

    def mean(values: Sequence[float | None]) -> float | None:
        got = [(v, d.duration_s or 0) for v, d in zip(values, done, strict=True) if v is not None]
        total = sum(w for _, w in got)
        return sum(v * w for v, w in got) / total if total else None

    return DoneSegment(
        done[0].type,
        sum(d.duration_s or 0 for d in done),
        mean([d.intensity for d in done]),
        distance_m=sum(d.distance_m or 0 for d in done) or None,
        hr=mean([d.hr for d in done]),
        pace=mean([d.pace for d in done]),
    )


def _parts[S: Segment](segs: Sequence[S]) -> list[S]:
    total = sum(s.duration_s or 0 for s in segs)
    out: list[S] = []
    for p in range(PARTS):
        at, upto = (p + 0.5) * total / PARTS, 0.0
        for s in segs:
            upto += s.duration_s or 0
            if at < upto:
                out.append(replace(s, duration_s=total / PARTS))
                break
    return out


def _intensity_score(p: Segment, d: DoneSegment) -> float:
    if not p.intensity or (done_if := d.measured(p.kind)) is None:
        return 1
    return 1 - min(1, max(0, abs(done_if - p.intensity) - IF_TOLERANCE) / p.intensity)


def _paired(
    planned: Sequence[Segment], done: Sequence[DoneSegment]
) -> tuple[list[float | None], list[float | None]]:
    """Score and planned time per step: a distance step is judged by its distance, and without
    a pace of its own it takes the time at the speed that was run."""
    scores: list[float | None] = []
    times: list[float | None] = []
    for p, d in zip(planned, done, strict=True):
        by_distance = p.distance_m and d.distance_m
        want, got = (p.distance_m, d.distance_m) if by_distance else (p.duration_s, d.duration_s)
        time = p.duration_s
        if by_distance and p.kind != "pace":
            time = (d.duration_s or 0) * (want or 0) / (got or 1)
        times.append(time)
        if not want or (p.distance_m and not by_distance and p.kind != "pace"):
            scores.append(None)  # nothing known to compare with
            continue
        length = 1 - min(1, abs((got or 0) - want) / want)
        scores.append(length * _intensity_score(p, d))
    return scores, times


def match(
    planned: Sequence[Segment],
    done_device: Sequence[DoneSegment] | None,
    done_detected: Sequence[DoneSegment],
) -> Match | None:
    """Plan match score 0-100 (design D8); None when nothing planned has a length, or when the
    parts cannot be compared because the planned total is unknown."""
    if not any(s.duration_s or s.distance_m for s in planned):
        return None
    source: Literal["device", "detected"] = "device"
    groups = _align(planned, done_device) if done_device else None
    done = done_device or done_detected
    if groups is None and len(done_detected) == len(planned):
        source, done = "detected", done_detected
        groups = [range(k, k + 1) for k in range(len(planned))]
    if groups is not None:
        scores, times = _paired(planned, [_joined(done[g.start : g.stop]) for g in groups])
        known = [(s, t) for s, t in zip(scores, times, strict=True) if s is not None and t]
        if total := sum(t for _, t in known):
            return Match(
                round(100 * sum(s * t for s, t in known) / total),
                False,
                source,
                tuple(None if s is None else round(100 * s) for s in scores),
                tuple(times),
                tuple(groups),
            )
        return None
    if not all(s.duration_s for s in planned):
        return None
    plan, parts = _parts(planned), _parts(done)
    if len(parts) != len(plan):
        return None
    total_p = sum(s.duration_s or 0 for s in plan)
    gross = 1 - min(1, abs(sum(s.duration_s or 0 for s in parts) - total_p) / total_p)
    each = [gross * _intensity_score(p, d) for p, d in zip(plan, parts, strict=True)]
    return Match(round(100 * statistics.fmean(each)), True)


def lap_mean(
    time: Sequence[float], sig: Sequence[float | None] | None, start: float, end: float
) -> float | None:
    """A lap's intensity: the signal averaged over its stream time range."""
    return _mean([v for t, v in zip(time, sig or (), strict=False) if start <= t < end])
