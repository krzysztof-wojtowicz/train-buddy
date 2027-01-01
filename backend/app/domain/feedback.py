"""User-entered activity data: sport override and feedback (design D1, D2, D4)."""

from dataclasses import dataclass
from datetime import datetime
from typing import Literal
from urllib.parse import urlsplit

from sqlalchemy.orm import Session

from app.domain.sports import Sport
from app.domain.training import Activity, ActivityAnnotation


def annotation_for(session: Session, activity: Activity) -> ActivityAnnotation:
    if activity.annotation is None:
        activity.annotation = ActivityAnnotation(activity_id=activity.id)
    return activity.annotation


def set_sport_override(session: Session, activity: Activity, sport_key: str | None) -> None:
    """Set or clear (None) the override. Raises KeyError for an unknown sport.

    Clearing keeps the row, since feedback may live there.
    """
    if sport_key is not None and session.get(Sport, sport_key) is None:
        raise KeyError(sport_key)
    annotation_for(session, activity).sport_key = sport_key
    session.flush()


def set_name(session: Session, activity: Activity, name: str | None) -> None:
    """Set the name override; blank or None clears it (design D16)."""
    annotation_for(session, activity).name = (name or "").strip() or None
    session.flush()


def livelox_url(text: str) -> str:
    """A link the page may open. Raises ValueError for anything but an address on livelox.com."""
    text = text.strip()
    url = urlsplit(text)
    if url.scheme != "https" or url.netloc not in ("livelox.com", "www.livelox.com"):
        raise ValueError("Not a Livelox link")
    return text


Origin = Literal["user", "source"] | None


@dataclass(frozen=True)
class Feedback:
    rpe: int | None
    rpe_origin: Origin
    feel: int | None
    feel_origin: Origin
    comment: str | None


def _pick(user: int | None, source: int | None) -> tuple[int | None, Origin]:
    if user is not None:
        return user, "user"
    if source is not None:
        return source, "source"
    return None, None


def effective_feedback(
    annotation: ActivityAnnotation | None, source_rpe: int | None, source_feel: int | None
) -> Feedback:
    """A user value wins; a missing one falls back to the source value (design D4)."""
    a = annotation
    rpe, rpe_origin = _pick(a.rpe if a else None, source_rpe)
    feel, feel_origin = _pick(a.feel if a else None, source_feel)
    return Feedback(
        rpe=rpe,
        rpe_origin=rpe_origin,
        feel=feel,
        feel_origin=feel_origin,
        comment=a.comment if a else None,
    )


def save_feedback(
    session: Session,
    activity: Activity,
    rpe: int | None,
    feel: int | None,
    comment: str | None,
    now: datetime,
) -> None:
    """Replace all three fields; an empty comment is stored as None."""
    a = annotation_for(session, activity)
    a.rpe, a.feel, a.comment = rpe, feel, comment or None
    a.feedback_saved_at = now
    session.flush()
