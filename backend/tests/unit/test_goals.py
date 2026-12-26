from datetime import UTC, date, datetime

import pytest

from app.domain.goals import Goal, order, progress


@pytest.mark.parametrize(
    ("start", "target", "current", "expected"),
    [
        pytest.param(255, 280, 265, 40, id="Part of the way"),
        pytest.param(255, 280, 250, 0, id="Below the start"),
        pytest.param(255, 280, 284, 100, id="Target reached"),
        pytest.param(255, 280, 279.9, 99, id="not 100 before the target"),
        pytest.param(280, 280, 280, 100, id="start equal to target, reached"),
        pytest.param(280, 280, 279, 0, id="start equal to target, not reached"),
        pytest.param(36000, 28800, 32400, 50, id="target below start"),
        pytest.param(36000, 28800, 39600, 0, id="target below start, moved away"),
        pytest.param(36000, 28800, 25200, 100, id="target below start, passed"),
        pytest.param(0, 100, 29, 29, id="float noise does not round down"),
        pytest.param(0, 3, 2, 66, id="rounds down"),
        pytest.param(100, 0.5, 100, 0, id="target below start, at start"),
        pytest.param(0, 36000, 0, 0, id="zero is a value, not missing"),
        pytest.param(36000, 18000, 0, 100, id="current of zero"),
        pytest.param(None, 280, 265, None, id="no start"),
        pytest.param(255, 280, None, None, id="no current"),
        pytest.param(255, None, 265, None, id="no target"),
    ],
)
def test_progress(
    start: float | None, target: float | None, current: float | None, expected: int | None
) -> None:
    """spec: goals / Goal progress / Part of the way, Below the start, Target reached"""
    assert progress(start, target, current) == expected


def _goal(name: str, deadline: date | None = None, status: str = "active", day: int = 1) -> Goal:
    return Goal(
        name=name, deadline=deadline, status=status, updated_at=datetime(2026, 1, day, tzinfo=UTC)
    )


def test_order() -> None:
    """spec: goals / Goal list / Order"""
    goals = [
        _goal("old finished", date(2027, 1, 1), "dropped", 1),
        _goal("undated"),
        _goal("June", date(2027, 6, 1)),
        _goal("achieved", status="achieved", day=5),
        _goal("March", date(2027, 3, 1)),
    ]
    assert [g.name for g in order(goals)] == [
        "March",
        "June",
        "undated",
        "achieved",
        "old finished",
    ]
