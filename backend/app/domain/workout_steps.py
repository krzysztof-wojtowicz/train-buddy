"""Workout steps: model, estimate, thresholds, intervals.icu text (design D1-D5). Pure."""

import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Annotated, Any, Literal, Self

from pydantic import BaseModel, Field, model_validator

ZONE_IF = {1: 0.50, 2: 0.65, 3: 0.80, 4: 0.95, 5: 1.10, 6: 1.30, 7: 1.50}


class TimedLength(BaseModel):
    unit: Literal["s", "m"]
    value: int = Field(gt=0, description="Seconds for unit s, meters for unit m")


class LapLength(BaseModel):
    unit: Literal["lap"]
    value: int = Field(
        default=600,
        gt=0,
        description="Planned time in seconds (default 600); the step ends on the lap button",
    )


Length = Annotated[TimedLength | LapLength, Field(discriminator="unit")]


TargetKind = Literal["hr", "pace", "power"]


class Target(BaseModel):
    kind: TargetKind
    mode: Literal["zone", "absolute"]
    low: float = Field(
        allow_inf_nan=False,
        description="Mode zone: the zone number 1-7. Mode absolute: bpm (hr), watts (power) or "
        "speed in m/s (pace); the slower end of a range",
    )
    high: float | None = Field(
        default=None,
        allow_inf_nan=False,
        description="Upper end of an absolute range, in the unit of low; null for one value "
        "and for zones",
    )

    @model_validator(mode="after")
    def _check(self) -> Self:
        if self.mode == "zone":
            if self.high is not None or not (self.low.is_integer() and 1 <= self.low <= 7):
                raise ValueError("a zone is a single integer 1-7")
        elif self.low <= 0:
            raise ValueError("absolute value must be above zero")
        elif self.high is not None and self.high < self.low:
            raise ValueError("high must be at least low")
        return self


StepType = Literal["warmup", "interval", "rest", "cooldown", "other"]


class Step(BaseModel):
    kind: Literal["step"] = "step"
    type: StepType
    length: Length
    target: Target | None = None


class Repeat(BaseModel):
    kind: Literal["repeat"] = "repeat"
    count: int = Field(ge=2, le=99)
    steps: list[Step] = Field(min_length=1, max_length=20)


Entry = Annotated[Step | Repeat, Field(discriminator="kind")]
Steps = Annotated[list[Entry], Field(max_length=50)]


@dataclass(frozen=True)
class Zone:
    zone: int
    low: float
    high: float | None  # None: open top zone


@dataclass(frozen=True)
class Thresholds:
    """Zone bounds are as the payload reports them: bpm, % of FTP, % of threshold pace."""

    ftp: float | None = None
    lthr: float | None = None
    threshold_pace: float | None = None  # speed in m/s, as zones_from_payload reads it
    hr_zones: tuple[float, ...] = ()
    power_zones: tuple[float, ...] = ()
    pace_zones: tuple[float, ...] = ()
    average_speed: float | None = None


NO_THRESHOLDS = Thresholds()

_KEYS = ("icu_ftp", "lthr", "threshold_pace", "icu_hr_zones", "icu_power_zones", "pace_zones")


def pick_thresholds(payloads: Iterable[Mapping[str, Any]]) -> Thresholds:
    """Payloads newest first; each value comes from the first activity that reports it."""
    got: dict[str, Any] = {}
    for p in payloads:
        for key in _KEYS:
            if key not in got and p.get(key):
                got[key] = p[key]
        if len(got) == len(_KEYS):
            break
    return Thresholds(
        ftp=got.get("icu_ftp"),
        lthr=got.get("lthr"),
        threshold_pace=got.get("threshold_pace"),
        hr_zones=tuple(got.get("icu_hr_zones", ())),
        power_zones=tuple(got.get("icu_power_zones", ())),
        pace_zones=tuple(got.get("pace_zones", ())),
    )


def average_speed(rows: Iterable[tuple[float | None, float | None]]) -> float | None:
    """Total distance over total moving time (m, s), counting rows that have both."""
    pairs = [(d, t) for d, t in rows if d and t and d > 0 and t > 0]
    total = sum(t for _, t in pairs)
    return sum(d for d, _ in pairs) / total if total else None


def _zones(bounds: tuple[float, ...], scale: float, step: float, whole: bool) -> list[Zone]:
    out: list[Zone] = []
    prev: float | None = None
    for n, b in enumerate(bounds, 1):
        low = 0 if prev is None else prev + step
        if b > 300:  # 999: open top zone
            out.append(Zone(n, low, None))
            break
        prev = round(b * scale) if whole else b * scale
        out.append(Zone(n, low, prev))
    return out


def zones(th: Thresholds) -> dict[str, list[Zone]]:
    """Zone ranges for the builder (design D3): bpm, watts and speeds in m/s."""
    pace = th.threshold_pace
    return {
        "hr": _zones(th.hr_zones, 1, 1, True),
        "power": _zones(th.power_zones, th.ftp / 100, 1, True) if th.ftp else [],
        "pace": _zones(th.pace_zones, pace / 100, 0, False) if pace else [],
    }


@dataclass(frozen=True)
class Segment:
    type: StepType
    duration_s: float | None
    intensity: float | None
    # of the planned target; only the match reads it, so it stays out of the API
    kind: Annotated[TargetKind | None, Field(exclude=True)] = None
    distance_m: Annotated[float | None, Field(exclude=True)] = None  # of a distance step, or done


@dataclass(frozen=True)
class Estimate:
    duration_s: int
    load: int
    complete: bool
    missing: tuple[str, ...]
    segments: tuple[Segment, ...]


def _mean(t: Target) -> float:
    return (t.low + (t.high if t.high is not None else t.low)) / 2


def _need(missing: list[str], name: str) -> None:
    if name not in missing:
        missing.append(name)


def _speed(s: Step, th: Thresholds, missing: list[str]) -> float | None:
    """Speed of a distance step: its own pace, the middle of its pace zone, else threshold pace
    for an interval without a target and the average for the rest."""
    t = s.target
    if t is not None and t.kind == "pace":
        if t.mode == "absolute":
            return _mean(t)
        z = zones(th)["pace"]
        if not z:
            _need(missing, "threshold_pace")
            return None
        if int(t.low) > len(z):
            _need(missing, "threshold_pace")
            return None
        zone = z[int(t.low) - 1]
        if zone.high is None:
            return zone.low
        return zone.high if zone.low == 0 else (zone.low + zone.high) / 2  # Z1 starts at 0
    if t is None and s.type == "interval" and th.threshold_pace:
        return th.threshold_pace
    if th.average_speed is None:
        _need(missing, "average_speed")
    return th.average_speed


def _intensity(t: Target | None, th: Thresholds, missing: list[str]) -> float | None:
    if t is None:
        return None
    if t.mode == "zone":
        return ZONE_IF[int(t.low)]
    name, base = {
        "hr": ("lthr", th.lthr),
        "power": ("ftp", th.ftp),
        "pace": ("threshold_pace", th.threshold_pace),
    }[t.kind]
    if not base:
        _need(missing, name)
        return None
    return _mean(t) / base


def hr_intensity(bpm: float, th: Thresholds) -> float | None:
    """Heart rate on the scale of ZONE_IF: the top of a zone lies halfway to the next zone's
    value, so the nearest zone is the athlete's own one. Without zones it is bpm / LTHR."""
    tops = [z for z in th.hr_zones if z < 300][: len(ZONE_IF)]
    if not tops:
        return bpm / th.lthr if th.lthr else None
    x0 = y0 = 0.0
    for n, top in enumerate(tops, 1):
        x1, y1 = top + 0.5, (ZONE_IF[n] + ZONE_IF[min(n + 1, 7)]) / 2
        if bpm < x1 or n == len(tops):
            break
        x0, y0 = x1, y1
    return min(y0 + (bpm - x0) / (x1 - x0) * (y1 - y0), ZONE_IF[7])


def flat_steps(steps: Iterable[Step | Repeat]) -> Iterable[Step]:
    for e in steps:
        yield from (e.steps * e.count) if isinstance(e, Repeat) else (e,)


def estimate(steps: list[Step | Repeat], th: Thresholds) -> Estimate | None:
    """None without steps. Load only counts steps with both duration and intensity."""
    if not steps:
        return None
    missing: list[str] = []
    segments: list[Segment] = []
    seconds = load = 0.0
    complete = True
    for s in flat_steps(steps):
        dur: float | None = float(s.length.value)
        distance = None
        if s.length.unit == "m":
            distance = float(s.length.value)
            speed = _speed(s, th, missing)
            dur = s.length.value / speed if speed else None
        inten = _intensity(s.target, th, missing)
        kind = s.target.kind if s.target else None
        shown = inten  # bpm are drawn and compared by heart-rate zone, the load stays by LTHR
        if s.target and kind == "hr" and s.target.mode == "absolute":
            shown = hr_intensity(_mean(s.target), th)
        segments.append(Segment(s.type, dur, shown, kind, distance))
        if dur is not None:
            seconds += dur
            if inten is not None:
                load += dur / 3600 * inten**2 * 100
        if dur is None or inten is None:
            complete = False
    return Estimate(round(seconds), round(load), complete, tuple(missing), tuple(segments))


CUE = {
    "warmup": "Warm up",
    "interval": "Interval",
    "rest": "Rest",
    "cooldown": "Cool down",
    "other": "Other",
}


def _num(v: float) -> str:
    return f"{v:g}"


def _length(length: TimedLength | LapLength) -> str:
    v = length.value
    if length.unit == "m":
        return f"{v // 1000}km" if v % 1000 == 0 else f"{v}mtr"
    h, m, s = v // 3600, v % 3600 // 60, v % 60
    text = f"{h}h" * bool(h) + f"{m}m" * bool(m) + f"{s}s" * bool(s)
    return f"{text} press lap" if length.unit == "lap" else text


def min_s(speed: float, swim: bool) -> str:
    """A speed as min:s per km, or per 100 m for swimming."""
    secs = round((100 if swim else 1000) / speed)
    return f"{secs // 60}:{secs % 60:02d}"


def target_text(t: Target, swim: bool) -> str:
    rng = _num(t.low) if t.high is None else f"{_num(t.low)}-{_num(t.high)}"
    if t.mode == "zone":
        return {"hr": f"Z{rng} HR", "pace": f"Z{rng} Pace", "power": f"Z{rng}"}[t.kind]
    if t.kind == "pace":
        slow = min_s(t.low, swim)
        rng = slow if t.high is None else f"{slow}-{min_s(t.high, swim)}"
        return f"{rng}/{'100m' if swim else 'km'} Pace"
    return f"{rng}bpm HR" if t.kind == "hr" else f"{rng}w"


def _open_zone(t: Target, th: Thresholds) -> Target:
    """A zone without an upper bound becomes its lower bound, so devices do not aim mid-range."""
    z = zones(th)[t.kind]
    if t.mode == "zone" and int(t.low) <= len(z) and z[int(t.low) - 1].high is None:
        return Target(kind=t.kind, mode="absolute", low=z[int(t.low) - 1].low)
    return t


def _line(s: Step, swim: bool, th: Thresholds) -> str:
    parts = [f"- {CUE[s.type]} {_length(s.length)}"]
    if s.target:
        parts.append(target_text(_open_zone(s.target, th), swim))
    # "other" has no intervals.icu intensity, so it is sent untyped.
    if s.type != "other":
        parts.append(f"intensity={s.type}")
    return " ".join(parts)


def workout_text(
    note: str, steps: list[Step | Repeat], family: str, th: Thresholds = NO_THRESHOLDS
) -> str:
    """The description sent to intervals.icu: the note made inert, then the steps."""
    note = re.sub(r"^-", "•", note.strip().replace("\r\n", "\n"), flags=re.MULTILINE)
    note = re.sub(r"(\d+x)[ \t]*$", r"\1.", note, flags=re.MULTILINE)
    lines: list[str] = []
    for e in steps:
        if isinstance(e, Repeat):
            lines += ["", f"{e.count}x", *(_line(s, family == "swim", th) for s in e.steps), ""]
        else:
            lines.append(_line(e, family == "swim", th))
    text = re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()
    return "\n\n".join(p for p in (note, text) if p)
