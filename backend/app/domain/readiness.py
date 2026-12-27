"""One daily 0-100 score from recovery, load and the check-in (design D6). Pure."""

from dataclasses import asdict, dataclass
from typing import Literal

Level = Literal["Ready", "Moderate", "Low", "Very low"]

WEIGHTS = {"hrv": 30, "sleep": 30, "load": 20, "rhr": 10, "check_in": 10}
UNWELL_MAX = 24


@dataclass(frozen=True)
class Parts:
    hrv: float | None = None
    sleep: float | None = None
    load: float | None = None
    rhr: float | None = None
    check_in: float | None = None


def _linear(x: float, points: tuple[tuple[float, float], ...]) -> float:
    """Linear between the points (x ascending), flat outside them."""
    x0, y0 = points[0]
    if x <= x0:
        return y0
    for x1, y1 in points[1:]:
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
        x0, y0 = x1, y1
    return y0


def hrv_part(avg: float, low: float, high: float) -> float:
    half = max((high - low) / 2, 1.0)  # a baseline without spread must not divide by zero
    if avg < low:
        return max(0.0, 90 - 45 * (low - avg) / half)
    if avg > high:
        return max(50.0, 90 - 20 * (avg - high) / half)
    return 90.0


def sleep_part(score: float | None, seconds: int) -> float:
    return score if score is not None else min(100.0, seconds / (8 * 3600) * 100)


def load_part(form: float) -> float:
    return _linear(form, ((-50, 0), (-30, 30), (-10, 70), (5, 100)))


def rhr_part(diff: float) -> float:
    return _linear(diff, ((0, 100), (3, 60), (8, 0)))


def check_in_part(
    energy: int | None, soreness: int | None, stress: int | None, mood: int | None
) -> float | None:
    # 5 is best for energy and mood, 1 for soreness and stress.
    scores = [(v - 1) * 25 for v in (energy, mood) if v is not None]
    scores += [(5 - v) * 25 for v in (soreness, stress) if v is not None]
    return sum(scores) / len(scores) if scores else None


def total(parts: Parts, unwell: bool) -> int | None:
    if parts.hrv is None and parts.sleep is None:
        return None
    have = {k: v for k, v in asdict(parts).items() if v is not None}
    score = round(sum(WEIGHTS[k] * v for k, v in have.items()) / sum(WEIGHTS[k] for k in have))
    return min(score, UNWELL_MAX) if unwell else score


def provisional(parts: Parts) -> bool:
    """A missing check-in does not count, or every morning would start provisional."""
    return None in (parts.hrv, parts.sleep, parts.load, parts.rhr)


def level(score: int | None) -> Level | None:
    if score is None:
        return None
    if score >= 75:
        return "Ready"
    if score >= 50:
        return "Moderate"
    return "Low" if score >= 25 else "Very low"
