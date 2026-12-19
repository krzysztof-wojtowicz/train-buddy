from sqlalchemy import Boolean, ForeignKey
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

FALLBACK = "other"


class Base(DeclarativeBase):
    pass


class Sport(Base):
    __tablename__ = "sport"
    key: Mapped[str] = mapped_column(primary_key=True)
    name: Mapped[str]
    family: Mapped[str]
    has_gps: Mapped[bool]
    indoor: Mapped[bool]


class SportMapping(Base):
    __tablename__ = "sport_mapping"
    source: Mapped[str] = mapped_column(primary_key=True)
    external_type: Mapped[str] = mapped_column(primary_key=True)
    sport_key: Mapped[str] = mapped_column(ForeignKey("sport.key"))
    auto: Mapped[bool] = mapped_column(Boolean, default=False)


def resolve_sport(session: Session, source: str, external_type: str) -> str:
    """Return the sport key for an external type; unknown types are recorded as auto `other`."""
    key = (source, external_type)
    if (row := session.get(SportMapping, key)) is not None:
        return row.sport_key
    session.execute(
        insert(SportMapping)
        .values(source=source, external_type=external_type, sport_key=FALLBACK, auto=True)
        .on_conflict_do_nothing()
    )
    row = session.get(SportMapping, key, populate_existing=True)  # may be another writer's row
    assert row is not None
    return row.sport_key


def set_mapping(session: Session, source: str, external_type: str, sport_key: str) -> SportMapping:
    """Create or override a mapping. Raises KeyError for an unknown sport."""
    if session.get(Sport, sport_key) is None:
        raise KeyError(sport_key)
    row = session.get(SportMapping, (source, external_type))
    if row is None:
        row = SportMapping(source=source, external_type=external_type)
        session.add(row)
    row.sport_key, row.auto = sport_key, False
    session.flush()
    return row
