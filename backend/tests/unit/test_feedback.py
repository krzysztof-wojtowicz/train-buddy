from datetime import UTC, datetime

import pytest

from app.domain.feedback import Feedback, effective_feedback
from app.domain.training import ActivityAnnotation

SAVED = datetime(2026, 12, 20, tzinfo=UTC)


def _saved(**kw: object) -> ActivityAnnotation:
    return ActivityAnnotation(activity_id="a", feedback_saved_at=SAVED, **kw)


@pytest.mark.parametrize(
    ("annotation", "source_rpe", "expected"),
    [
        # spec: activity-feedback / Source values as starting values / Only the source has a value
        (None, 6, (6, "source")),
        # spec: activity-feedback / Source values as starting values / User value wins
        (_saved(rpe=8), 6, (8, "user")),
        # spec: activity-feedback / Source values as starting values /
        #   Clearing falls back to the source
        (_saved(rpe=None), 6, (6, "source")),
        # spec: activity-feedback / Source values as starting values / No value anywhere
        (None, None, (None, None)),
        (_saved(rpe=None), None, (None, None)),
    ],
)
def test_source_values_as_starting_values(
    annotation: ActivityAnnotation | None, source_rpe: int | None, expected: tuple[object, object]
) -> None:
    """spec: activity-feedback / Source values as starting values (all scenarios)"""
    f = effective_feedback(annotation, source_rpe, None)
    assert (f.rpe, f.rpe_origin) == expected


def test_feel_follows_the_same_rule() -> None:
    """spec: activity-feedback / Source values as starting values / User value wins (feel)"""
    assert effective_feedback(None, None, 3).feel_origin == "source"
    f = effective_feedback(_saved(feel=5), None, 3)
    assert (f.feel, f.feel_origin) == (5, "user")


def test_source_values_only_is_not_feedback() -> None:
    """spec: activity-feedback / Feedback marks the activity as reviewed / Source values only"""
    assert effective_feedback(None, 6, 3).has_feedback is False


def test_override_only_is_not_feedback() -> None:
    """spec: activity-feedback / Feedback marks the activity as reviewed (edge: override)"""
    a = ActivityAnnotation(activity_id="a", sport_key="orienteering")
    assert effective_feedback(a, None, None).has_feedback is False


def test_empty_feedback_saved() -> None:
    """spec: activity-feedback / Feedback marks the activity as reviewed / Empty feedback saved"""
    assert effective_feedback(_saved(), None, None) == Feedback(
        rpe=None, rpe_origin=None, feel=None, feel_origin=None, comment=None, has_feedback=True
    )
