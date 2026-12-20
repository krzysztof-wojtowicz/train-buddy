"""Duration and load estimate from intervals.icu workout text (design D2). Pure, no I/O."""

import re
from dataclasses import dataclass

ZONE_IF = {1: 0.50, 2: 0.65, 3: 0.80, 4: 0.95, 5: 1.10, 6: 1.30, 7: 1.50}

_REPEAT = re.compile(r"(?:.*\s)?(\d+)x$")
_DURATION = re.compile(r"(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?")
_PERCENT = re.compile(r"(\d+)(?:-(\d+))?%")
_ZONE = re.compile(r"Z([1-7])", re.IGNORECASE)


@dataclass(frozen=True)
class Estimate:
    duration_s: int
    load: int
    complete: bool
    ignored_repeats: tuple[str, ...] = ()


def _duration(token: str) -> int | None:
    m = _DURATION.fullmatch(token)
    if not token or m is None:
        return None
    h, mi, s = (int(g or 0) for g in m.groups())
    return h * 3600 + mi * 60 + s


def _intensity(token: str) -> float | None:
    if m := _PERCENT.fullmatch(token):
        low, high = int(m[1]), int(m[2] or m[1])
        return (low + high) / 2 / 100
    if m := _ZONE.fullmatch(token):
        return ZONE_IF[int(m[1])]
    return None


def estimate(description: str) -> Estimate | None:
    """None when the text has no step line. Load only counts steps with duration and target."""
    seconds, load, complete, steps, repeat = 0, 0.0, True, 0, 1
    ignored: list[str] = []
    block_start = True  # intervals.icu applies a repeat header only at the start of a block
    for line in description.splitlines():
        starts_block, block_start = block_start, not line.strip()
        line = line.strip()
        if m := _REPEAT.fullmatch(line):
            if starts_block:
                repeat = int(m[1])
            else:
                ignored.append(line)
            continue
        if not line.startswith("-"):
            repeat = 1  # a blank or free-text line ends the repeat block
            continue
        steps += 1
        tokens = line[1:].split()
        duration = next((d for t in tokens if (d := _duration(t)) is not None), None)
        intensity = next((i for t in tokens if (i := _intensity(t)) is not None), None)
        if duration is None or intensity is None:
            complete = False
        if duration is None:
            continue
        seconds += duration * repeat
        if intensity is not None:
            load += duration / 3600 * intensity**2 * 100 * repeat
    return Estimate(seconds, round(load), complete, tuple(ignored)) if steps else None
