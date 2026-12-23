"""Activity segments: intensity signal, detection, classification, plan typing, match score
(activity-segments design D2-D5, D8). Pure."""

import math
import statistics
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Literal

from app.domain.workout_steps import ZONE_IF, Segment, StepType, Thresholds

SMOOTH_S = 30
MIN_S = 60
MERGE_IF = 0.05
PAUSE_S = 10
EDGE_MAX_S = 1800
DETECT_VERSION = 1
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


def signal(family: str, channels: Channels, th: Thresholds, n: int) -> list[float | None]:
    """Intensity factor per sample: power / FTP (ride), GAP / threshold speed (run), else HR."""
    watts, speed, grade, hr = (channels.get(k) for k in ("watts", "velocity", "grade", "heartrate"))
    if family == "ride" and th.ftp and _has(watts):
        assert watts is not None
        return [w / th.ftp if _ok(w) else None for w in watts]
    if family == "run" and th.threshold_pace and speed is not None and grade is not None:
        out: list[float | None] = []
        for v, g in zip(speed, grade, strict=False):
            if not (_ok(v) and _ok(g)) or v < MIN_GAP_SPEED:
                out.append(None)
                continue
            i = max(-MAX_GRADE, min(MAX_GRADE, g / 100))
            out.append(v * _minetti(i) / _minetti(0) / th.threshold_pace)
        if any(v is not None for v in out):
            return out
    if th.lthr and hr is not None:
        return [h / th.lthr if _ok(h) else None for h in hr]
    return [None] * n


@dataclass(frozen=True)
class Span:
    start_s: float
    duration_s: float
    intensity: float | None
    distance_m: float | None
    avg_speed: float | None
    avg_hr: float | None
    avg_power: float | None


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


def detect(channels: Channels, sig: Sequence[float | None]) -> list[Span]:
    """Detected spans (design D4); empty without a time channel."""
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
        if spans[k][1] - spans[k][0] >= MIN_S:
            break
        sides = [j for j in (k - 1, k) if 0 <= j < len(spans) - 1]
        merge(min(sides, key=gap))
    while len(spans) > 1:
        k = min(range(len(spans) - 1), key=gap)
        if gap(k) >= MERGE_IF:
            break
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
            )
        )
    return out


def classify(segments: Sequence[tuple[float | None, float | None]]) -> list[StepType]:
    """Types from (duration_s, intensity) pairs (design D2)."""
    zones: list[int | None] = [None if i is None else zone_of(i) for _, i in segments]
    work = [k for k, z in enumerate(zones) if z is not None and z >= 3]
    types: list[StepType] = ["other" if z is None else "steady" for z in zones]
    if not work:
        return types
    first, last = work[0], work[-1]
    edges: list[tuple[int, int, StepType]] = [
        (0, first, "warmup"),
        (last + 1, len(zones), "cooldown"),
    ]
    for lo, hi, name in edges:
        run = [k for k in range(lo, hi) if zones[k] is not None]
        if sum(segments[k][0] or 0 for k in run) <= EDGE_MAX_S:
            for k in run:
                types[k] = name
    rests = [k for k, z in enumerate(zones) if first < k < last and z is not None and z < 3]
    for k in rests:
        types[k] = "rest"
    for k in work:
        if rests or (zones[k] or 0) >= 4:
            types[k] = "interval"
    return types


def plan_types(planned: Sequence[Segment], n: int) -> list[StepType] | None:
    """The planned step types when the workout has exactly n steps, else None."""
    return [s.type for s in planned] if len(planned) == n else None


@dataclass(frozen=True)
class Match:
    score: int
    approximate: bool
    source: Literal["device", "detected"] | None = None  # when paired
    steps: tuple[int, ...] | None = None  # per-pair score, in `kept` order, when paired
    kept: tuple[int, ...] = ()  # indexes into the planned list of the steps with a duration


def _parts(segs: Sequence[Segment]) -> list[Segment]:
    total = sum(s.duration_s or 0 for s in segs)
    out: list[Segment] = []
    for p in range(PARTS):
        at, upto = (p + 0.5) * total / PARTS, 0.0
        for s in segs:
            upto += s.duration_s or 0
            if at < upto:
                out.append(Segment(s.type, total / PARTS, s.intensity))
                break
    return out


def match(
    planned: Sequence[Segment],
    done_device: Sequence[Segment] | None,
    done_detected: Sequence[Segment],
) -> Match | None:
    """Plan match score 0-100 (design D8); None when nothing planned has a duration."""
    kept = tuple(i for i, s in enumerate(planned) if s.duration_s)
    plan = [planned[i] for i in kept]
    if not plan:
        return None
    done = done_device if done_device else done_detected
    options: list[tuple[Literal["device", "detected"], Sequence[Segment] | None]] = [
        ("device", done_device),
        ("detected", done_detected),
    ]
    source, pairs = next(
        ((n, d) for n, d in options if d and len(d) == len(plan)),
        (None, None),
    )
    approximate = pairs is None
    if pairs is None:
        plan, pairs = _parts(plan), _parts(done)
        if len(pairs) != len(plan):
            return None
    total_p = sum(s.duration_s or 0 for s in plan)
    total_d = sum(s.duration_s or 0 for s in pairs)
    gross = 1 - min(1, abs(total_d - total_p) / total_p)
    num = den = 0.0
    scores: list[int] = []
    for p, d in zip(plan, pairs, strict=True):
        pd = p.duration_s or 0
        time = gross if approximate else 1 - min(1, abs((d.duration_s or 0) - pd) / pd)
        score = time
        if p.intensity and d.intensity is not None:
            diff = max(0, abs(d.intensity - p.intensity) - IF_TOLERANCE)
            score *= 1 - min(1, diff / p.intensity)
        num += pd * score
        den += pd
        scores.append(round(100 * score))
    return Match(
        round(100 * num / den),
        approximate,
        source,
        None if approximate else tuple(scores),
        kept,
    )


def lap_intensity(
    family: str,
    th: Thresholds,
    channels: Channels,
    sig: Sequence[float | None],
    start: float,
    end: float,
    lap: Channels,
) -> float | None:
    """A lap's intensity: the signal over its stream time range, else from the lap averages."""
    inside = [v for t, v in zip(channels.get("time", ()), sig, strict=False) if start <= t < end]
    got = [v for v in inside if v is not None]
    return sum(got) / len(got) if got else signal(family, lap, th, 1)[0]
