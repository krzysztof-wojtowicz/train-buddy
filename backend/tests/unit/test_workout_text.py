import pytest

from app.domain.workout_text import ZONE_IF, Estimate, estimate

REPEATS = "- 10m Z2\n\n3x\n- 4m 95%\n- 2m 55%\n\n- 10m 50%"


def test_steps_with_repeats() -> None:
    """spec: training-plan / Estimate from workout text / Steps with repeats"""
    assert estimate(REPEATS) == Estimate(2280, 32, True)


def test_repeat_header_inside_a_block() -> None:
    """spec: training-plan / Repeat headers start a block / Repeat header inside a block"""
    assert estimate(REPEATS.replace("\n\n3x", "\n3x")) == Estimate(1560, 18, True, ("3x",))


def test_header_after_a_blank_line() -> None:
    """spec: training-plan / Repeat headers start a block / Header after a blank line"""
    e = estimate(REPEATS)
    assert e is not None
    assert (e.duration_s, e.ignored_repeats) == (2280, ())


def test_header_after_free_text() -> None:
    """spec: training-plan / Repeat headers start a block / Header after free text"""
    assert estimate("Warm up well\n2x\n- 5m Z3") == Estimate(300, 5, True, ("2x",))


def test_percentage_range() -> None:
    """spec: training-plan / Estimate from workout text / Percentage range"""
    assert estimate("- 1h 55-65%") == Estimate(3600, 36, True)


@pytest.mark.parametrize(
    ("zone", "intensity"), [(1, 0.5), (2, 0.65), (3, 0.8), (4, 0.95), (5, 1.1), (6, 1.3), (7, 1.5)]
)
def test_zone_intensities(zone: int, intensity: float) -> None:
    """spec: training-plan / Estimate from workout text / Zone intensities"""
    assert ZONE_IF[zone] == intensity
    e = estimate(f"- 1h Z{zone}")
    assert e is not None
    assert e.load == round(intensity**2 * 100)


def test_labelled_repeat_block() -> None:
    """spec: training-plan / Estimate from workout text / Labelled repeat block"""
    e = estimate("Main set 4x\n- 5m 100%\n- 1m 50%")
    assert e is not None
    assert e.duration_s == 1440


def test_distance_step() -> None:
    """spec: training-plan / Partial and missing estimates / Distance step"""
    assert estimate("- 10m Z1\n- 5km Z3") == Estimate(600, 4, False)


def test_step_without_target() -> None:
    """spec: training-plan / Partial and missing estimates / Step without target"""
    assert estimate("- 20m easy spin") == Estimate(1200, 0, False)


def test_free_text_only() -> None:
    """spec: training-plan / Partial and missing estimates / Free text only"""
    assert estimate("Padel with the club, play relaxed") is None


@pytest.mark.parametrize(
    ("text", "seconds"),
    [("- 1h30m Z2", 5400), ("- 5m30s Z2", 330), ("- 90s Z2", 90), ("- 10m z2", 600)],
)
def test_durations_and_lowercase_zone(text: str, seconds: int) -> None:
    e = estimate(text)
    assert e is not None
    assert e.duration_s == seconds
    assert e.complete
    assert e.load > 0


def test_blank_line_ends_repeat() -> None:
    e = estimate("2x\n- 5m 100%\n\n- 5m 100%")
    assert e is not None
    assert e.duration_s == 900


def test_free_text_line_between_steps_ends_repeat() -> None:
    e = estimate("2x\n- 5m 100%\nCool down\n- 5m 100%")
    assert e is not None
    assert e.duration_s == 900


def test_cadence_range_is_not_a_target() -> None:
    assert estimate("- 10m 90-100rpm") == Estimate(600, 0, False)


@pytest.mark.parametrize("text", ["", "   \n"])
def test_empty_description(text: str) -> None:
    assert estimate(text) is None
