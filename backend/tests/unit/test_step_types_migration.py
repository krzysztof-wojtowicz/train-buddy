import json
from datetime import date
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, inspect, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.engine import make_engine
from app.db.migrate import MIGRATIONS_DIR, upgrade_to_head
from app.domain.plan import PlannedWorkout, WorkoutTemplate, week_push_state
from app.domain.segments import classify
from app.domain.workout_steps import NO_THRESHOLDS, ZONE_IF, estimate
from app.main import create_app


def _config(engine: Engine) -> Config:
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["engine"] = engine
    return cfg


def _at_0022(path: Path) -> Engine:
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = make_engine(path)
    command.upgrade(_config(engine), "0022")
    return engine


def _step(kind: str | None, low: float = 2, mode: str = "zone", type_: str = "steady") -> dict:
    target = None if kind is None else {"kind": kind, "mode": mode, "low": low, "high": None}
    return {"kind": "step", "type": type_, "length": {"unit": "s", "value": 2700}, "target": target}


def _workout(engine: Engine, steps: list[dict]) -> None:
    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO planned_workout (date, sport_key, name, steps, revision, event_id,"
                " pushed_revision, pushed_date, deleted, created_at, updated_at) VALUES"
                " ('2026-12-22', 'run', 'x', :s, 3, 'e1', 3, '2026-12-22', 0,"
                " '2026-12-01 00:00:00', '2026-12-01 00:00:00')"
            ),
            {"s": json.dumps(steps)},
        )
        c.execute(text("INSERT INTO plan_week_push VALUES ('2026-12-21', '2026-12-20')"))


def _activity(engine: Engine, segments: list[tuple[str, int, float | None, str]]) -> None:
    """Segments as (source, idx, intensity, type); detail pending, so startup leaves them."""
    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO activity (id, source, external_type, start_time, utc_offset_s,"
                " name, raw_json, detail_status, detail_attempts, fetched_at) VALUES"
                " ('a1', 'intervals.icu', 'Run', '2026-01-01 08:00:00', 0, 'Run', '{}',"
                " 'pending', 0, '2026-01-01 09:00:00')"
            )
        )
        for source, idx, intensity, type_ in segments:
            c.execute(
                text(
                    "INSERT INTO activity_segment (activity_id, source, idx, start_offset_s,"
                    " duration_s, intensity, type) VALUES ('a1', :s, :i, 0, 600, :x, :t)"
                ),
                {"s": source, "i": idx, "x": intensity, "t": type_},
            )


def _correction(engine: Engine, idx: int, type_: str) -> None:
    with engine.begin() as c:
        c.execute(
            text("INSERT INTO segment_correction VALUES ('a1', 'detected', :i, :t)"),
            {"i": idx, "t": type_},
        )


def _steps(engine: Engine) -> list:
    with Session(engine) as s:  # reads through StepsJSON, which validates
        return s.scalars(select(PlannedWorkout)).one().steps


def test_easy_run(tmp_path: Path) -> None:
    """spec: training-plan / Stored steady steps are converted / Easy run"""
    engine = _at_0022(tmp_path / "t.db")
    _workout(engine, [_step("hr")])
    upgrade_to_head(engine)
    [s] = _steps(engine)
    assert (s.type, s.length.value, s.target.kind, s.target.low) == ("warmup", 2700, "hr", 2)
    est = estimate([s], NO_THRESHOLDS)
    assert est and (est.duration_s, est.load) == (2700, 32)


def test_tempo_inside_a_repeat(tmp_path: Path) -> None:
    """spec: training-plan / Stored steady steps are converted / Tempo inside a repeat"""
    engine = _at_0022(tmp_path / "t.db")
    repeat = {"kind": "repeat", "count": 2, "steps": [_step("power", 3), _step("hr", 1)]}
    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO workout_template (sport_key, name, steps, created_at)"
                " VALUES ('ride', 't', :s, '2026-12-01 00:00:00')"
            ),
            {"s": json.dumps([repeat])},
        )
    upgrade_to_head(engine)
    with Session(engine) as s:
        [got] = s.scalars(select(WorkoutTemplate)).one().steps
    assert [x.type for x in got.steps] == ["interval", "warmup"]


@pytest.mark.parametrize(
    ("step", "expected"),
    [
        (_step(None), "other"),
        (_step("power", 180, "absolute"), "interval"),
        (_step("hr", 120, "absolute"), "interval"),
        (_step("pace", 1.5, "absolute"), "interval"),
        (_step("pace", 1), "warmup"),
        (_step("hr", 4, type_="cooldown"), "cooldown"),
    ],
)
def test_step_without_a_target(tmp_path: Path, step: dict, expected: str) -> None:
    """spec: training-plan / Stored steady steps are converted / Step without a target"""
    engine = _at_0022(tmp_path / "t.db")
    _workout(engine, [step])
    upgrade_to_head(engine)
    assert [s.type for s in _steps(engine)] == [expected]


def test_pushed_week(tmp_path: Path) -> None:
    """spec: training-plan / Stored steady steps are converted / Pushed week"""
    engine = _at_0022(tmp_path / "t.db")
    _workout(engine, [_step("hr")])
    upgrade_to_head(engine)
    with Session(engine) as s:
        rows = list(s.scalars(select(PlannedWorkout)))
        assert week_push_state(rows, date(2026, 12, 21), date(2026, 12, 21)) == "pushed"
    with engine.connect() as c:
        row = c.execute(text("SELECT revision, updated_at FROM planned_workout")).one()
    assert row == (3, "2026-12-01 00:00:00")


def test_old_activity(settings: Settings) -> None:
    """spec: activity-segments / Stored steady segments are converted / Old activity"""
    engine = _at_0022(settings.db_path)
    _activity(engine, [("detected", 0, 0.65, "steady"), ("detected", 1, 0.62, "steady")])
    with TestClient(create_app(settings)) as client:
        body = client.get("/api/activities/a1").json()
    assert [s["type"] for s in body["segments"]["detected"]] == ["warmup", "warmup"]


def test_corrected_to_steady(settings: Settings) -> None:
    """spec: activity-segments / Stored steady segments are converted / Corrected to steady"""
    engine = _at_0022(settings.db_path)
    _activity(
        engine,
        [("detected", 0, 0.95, "interval"), ("detected", 1, 0.95, "interval")]
        + [("device", 0, None, "steady")],
    )
    _correction(engine, 0, "steady")
    _correction(engine, 1, "rest")
    with TestClient(create_app(settings)) as client:
        segments = client.get("/api/activities/a1").json()["segments"]
    got = [(s["type"], s["corrected"]) for s in segments["detected"]]
    assert got == [("interval", False), ("rest", True)]
    with engine.connect() as c:
        assert c.execute(text("SELECT type FROM segment_correction")).scalars().all() == ["rest"]
        device = text("SELECT type FROM activity_segment WHERE source = 'device'")
        assert c.execute(device).scalar_one() == "other"


@pytest.mark.parametrize("intensity", [*ZONE_IF.values(), 0.72, 0.725, 0.73, None])
def test_converted_segment_equals_classification(tmp_path: Path, intensity: float | None) -> None:
    """spec: activity-segments / Stored steady segments are converted / Old activity"""
    engine = _at_0022(tmp_path / "t.db")
    _activity(engine, [("detected", 0, intensity, "steady")])
    upgrade_to_head(engine)
    with engine.connect() as c:
        got = c.execute(text("SELECT type FROM activity_segment")).scalar_one()
    assert [got] == classify([intensity])


def test_flag_with_a_note(tmp_path: Path) -> None:
    """spec: check-in / Former illness reports are kept in the note / Flag with a note"""
    engine = _at_0022(tmp_path / "t.db")
    notes = [("2026-12-01", 1, "Fever"), ("2026-12-02", 1, ""), ("2026-12-03", 0, "Fine")]
    notes.append(("2026-12-04", 1, "ż" * 500))
    with engine.begin() as c:
        for day, unwell, note in notes:
            c.execute(
                text(
                    "INSERT INTO check_in (date, unwell, note, updated_at)"
                    " VALUES (:d, :u, :n, '2026-12-05 00:00:00')"
                ),
                {"d": day, "u": unwell, "n": note},
            )
    upgrade_to_head(engine)
    query = text("SELECT note FROM check_in ORDER BY date")
    with engine.connect() as c:
        got = c.execute(query).scalars().all()
    assert got[:3] == ["Ill or injured. Fever", "Ill or injured", "Fine"]
    assert got[3] == ("Ill or injured. " + "ż" * 500)[:500]
    assert "unwell" not in {col["name"] for col in inspect(engine).get_columns("check_in")}
    command.downgrade(_config(engine), "0022")
    with engine.connect() as c:
        assert c.execute(text("SELECT unwell FROM check_in")).scalars().all() == [0, 0, 0, 0]
        assert c.execute(query).scalars().all() == got


def _dump(engine: Engine) -> dict[str, list[dict]]:
    """Every row of every table, in insertion order."""
    with engine.connect() as c:
        return {
            t: [dict(r) for r in c.execute(text(f'SELECT * FROM "{t}" ORDER BY rowid')).mappings()]
            for t in inspect(c).get_table_names()
            # the last five came later, in 0024 to 0027
            if t
            not in (
                "alembic_version",
                "athlete_profile",
                "push_settings",
                "push_device",
                "calendar_address",
                "garmin_export_day",
            )
        }


def _mixed_database(engine: Engine) -> None:
    lap = _step("power", 200, "absolute") | {"length": {"unit": "lap", "value": 600}}
    meters = _step("pace", 3.1, "absolute", "interval") | {"length": {"unit": "m", "value": 400}}
    lap["target"]["high"] = 250
    _workout(engine, [{"kind": "repeat", "count": 3, "steps": [lap, meters]}, _step("hr", 3)])
    untouched = '[ {"kind": "step", "type": "rest", "length": {"unit": "s", "value": 60}} ]'
    with engine.begin() as c:
        for name, steps in (("żółw 🐢", untouched), ("empty", "[]")):
            c.execute(
                text(
                    "INSERT INTO workout_template (sport_key, name, steps, created_at)"
                    " VALUES ('run', :n, :s, '2026-12-01 00:00:00')"
                ),
                {"n": name, "s": steps},
            )
        c.execute(
            text(
                "INSERT INTO check_in (date, energy, soreness, stress, mood, unwell, note,"
                " updated_at) VALUES ('2026-12-01', 1, 2, 3, 4, 1, '', '2026-12-01 07:00:00'),"
                " ('2026-12-02', NULL, 5, NULL, 1, 0, 'ok', '2026-12-02 07:00:00')"
            )
        )
    _activity(
        engine,
        [("detected", 0, 1.1, "interval"), ("detected", 1, None, "steady")]
        + [("device", 0, 0.5, "rest")],
    )
    _correction(engine, 0, "cooldown")
    _correction(engine, 1, "steady")


def test_upgrade_changes_nothing_else(tmp_path: Path) -> None:
    """spec: training-plan / Stored steady steps are converted / Pushed week"""
    engine = _at_0022(tmp_path / "t.db")
    _mixed_database(engine)
    want = _dump(engine)
    columns = inspect(engine).get_columns("check_in")

    [planned] = want["planned_workout"]
    entries = json.loads(planned["steps"])
    entries[0]["steps"][0]["type"] = entries[1]["type"] = "interval"
    planned["steps"] = json.dumps(entries)
    want["activity_segment"][1]["type"] = "other"
    del want["segment_correction"][1]
    for row in want["check_in"]:
        if row.pop("unwell"):
            row["note"] = "Ill or injured"
        row["alcohol"] = None  # a column of a later migration
    for row in want["activity_segment"]:  # columns of a later migration, still empty
        row |= {"hr_intensity": None, "pace_intensity": None}
    for row in want.get("activity_annotation", []):
        row |= {"workout_link": None, "livelox_url": None}

    upgrade_to_head(engine)
    assert _dump(engine) == want
    kept = [c for c in columns if c["name"] != "unwell"]
    now = [c for c in inspect(engine).get_columns("check_in") if c["name"] != "alcohol"]
    assert str(now) == str(kept)
    assert inspect(engine).get_pk_constraint("check_in")["constrained_columns"] == ["date"]
    with Session(engine) as s:  # every row passes validation
        assert len(s.scalars(select(WorkoutTemplate)).all()) == 2
    assert _steps(engine)

    # a second start, and a rollback followed by a new upgrade, change nothing more
    upgrade_to_head(engine)
    command.downgrade(_config(engine), "0022")
    upgrade_to_head(engine)
    assert _dump(engine) == want


def test_failed_upgrade_changes_nothing(tmp_path: Path) -> None:
    """spec: check-in / Former illness reports are kept in the note / Flag with a note"""
    engine = _at_0022(tmp_path / "t.db")
    _mixed_database(engine)
    with engine.begin() as c:  # fails late, after steps, segments and corrections are rewritten
        c.execute(
            text(
                "CREATE TRIGGER boom BEFORE UPDATE ON check_in"
                " BEGIN SELECT RAISE(ABORT, 'boom'); END"
            )
        )
    before = _dump(engine)
    with pytest.raises(IntegrityError, match="boom"):
        upgrade_to_head(engine)
    assert _dump(engine) == before
    with engine.connect() as c:
        assert c.execute(text("SELECT version_num FROM alembic_version")).scalar() == "0022"
