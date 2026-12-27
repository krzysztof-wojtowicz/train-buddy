import datetime as dt
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect

from app.db.engine import make_engine
from app.db.migrate import MIGRATIONS_DIR, upgrade_to_head
from app.domain.season import (
    SeasonEvent,
    completion,
    next_a_race,
    next_race,
    upcoming,
)

D = dt.date
NOW = dt.datetime(2027, 1, 1)


def ev(id: int, start: dt.date, end: dt.date | None = None, type: str = "race", pri: str = "C"):
    return SeasonEvent(
        id=id, type=type, name=f"e{id}", start_date=start, end_date=end or start,
        priority=pri if type == "race" else None, note="", created_at=NOW, updated_at=NOW,
    )  # fmt: skip


def test_season_tables_exist_then_dropped_on_downgrade(tmp_path: Path) -> None:
    """spec: season-plan / Season events, Week plans (task 1.1)"""
    engine = make_engine(tmp_path / "t.db")
    upgrade_to_head(engine)
    assert {"season_event", "week_plan"} <= set(inspect(engine).get_table_names())
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = engine
    command.downgrade(cfg, "0016")
    assert not {"season_event", "week_plan"} & set(inspect(engine).get_table_names())


def test_next_races() -> None:
    """spec: season-plan / Season summary / Next races"""
    c, a = ev(1, D(2027, 6, 12)), ev(2, D(2027, 6, 25), pri="A")
    today = D(2027, 6, 7)
    assert next_race([a, c], today) is c
    assert next_a_race([a, c], today) is a
    assert next_a_race([a], today) is None


def test_race_today_and_ending_today_still_next() -> None:
    """spec: season-plan / Season summary / Race today
    (an event ending today is still the next race)
    """
    today = D(2027, 6, 7)
    assert next_race([ev(1, today)], today).id == 1  # type: ignore[union-attr]
    assert next_race([ev(2, D(2027, 6, 5), today)], today).id == 2  # type: ignore[union-attr]


def test_no_races_ahead() -> None:
    """spec: season-plan / Season summary / No races ahead"""
    today = D(2027, 6, 7)
    assert next_race([ev(1, D(2027, 6, 1)), ev(2, D(2027, 7, 1), type="trip")], today) is None


def test_upcoming_includes_ongoing_and_28_day_edge() -> None:
    """spec: season-plan / Season summary (upcoming events)"""
    today = D(2027, 6, 7)
    ongoing = ev(1, D(2027, 6, 1), D(2027, 6, 8), "trip")
    edge, late = ev(2, D(2027, 7, 4)), ev(3, D(2027, 7, 5))
    past = ev(4, D(2027, 6, 1), D(2027, 6, 6))
    assert upcoming([late, edge, past, ongoing], today) == [ongoing, edge]


def test_completion_of_four_weeks() -> None:
    """spec: season-plan / Plan completion / Completion of four weeks"""
    assert completion([(400, 360), (0, 150), (380, 390), (420, 330)]) == 90


def test_completion_nothing_planned() -> None:
    """spec: season-plan / Plan completion / Nothing planned"""
    assert completion([(0, 100), (0, 0)]) is None


def test_two_races_same_day_lower_id_wins() -> None:
    """Edge: two races on the same day, the lower id is the next race."""
    d = D(2027, 6, 12)
    assert next_race([ev(2, d), ev(1, d)], D(2027, 6, 7)).id == 1  # type: ignore[union-attr]
