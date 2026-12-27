"""The weather place, chosen by the user (design D9), and the wording of WMO weather codes."""

from sqlalchemy.orm import Mapped, mapped_column

from app.domain.sports import Base


class Place(Base):
    __tablename__ = "place"
    id: Mapped[int] = mapped_column(primary_key=True, default=1)  # single row
    name: Mapped[str]
    lat: Mapped[float]
    lon: Mapped[float]


# The highest WMO code of each group, in order.
_CONDITIONS = (
    (0, "Clear"),
    (2, "Partly cloudy"),
    (3, "Overcast"),
    (48, "Fog"),
    (57, "Drizzle"),
    (67, "Rain"),
    (77, "Snow"),
    (82, "Rain showers"),
    (86, "Snow showers"),
    (99, "Thunderstorm"),
)


def condition(code: int | None) -> str | None:
    if code is None or code < 0:
        return None
    return next((text for top, text in _CONDITIONS if code <= top), None)
