"""Import of a prepared training diary, with made-up days."""

import json
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.diary_import import DiaryError, main, read_diary, store_diary
from app.domain.plan import PlannedWorkout
from tests.api.test_activities import BASE, _engine, _seed
from tests.api.test_plan import step

NOW = datetime(2026, 12, 30, tzinfo=UTC)
DAY = "2020-05-12"
RUN = {"sport_key": "run", "name": "Easy run", "steps": [step(900, "hr", 1), step(2100, "hr", 2)]}


def act(
    c: TestClient, id_: str, minutes: int, hour: int = 8, type_: str = "Run", **kw: Any
) -> None:
    start = f"{DAY}T{hour:02}:00:00"
    times = {"start_date": f"{start}Z", "start_date_local": start, "moving_time": minutes * 60}
    _seed(c, {**BASE, "id": id_, "type": type_, "feel": None, "icu_rpe": None, **times, **kw})


def write(tmp_path: Path, *days: dict[str, Any]) -> Path:
    path = tmp_path / "diary.json"
    path.write_text(json.dumps({"days": [{"date": DAY, **d} for d in days]}))
    return path


def load(c: TestClient, tmp_path: Path, *days: dict[str, Any]) -> dict[str, int]:
    done = store_diary(_engine(c), read_diary(write(tmp_path, *days), NOW.date()), NOW)
    return dict(+done)  # without the zeros


def day(c: TestClient) -> dict[str, Any]:
    weeks = c.get("/api/plan/weeks/2020-05-11", params={"today": str(NOW.date())}).json()
    return next(d for d in weeks["days"] if d["date"] == DAY)


def feedback(c: TestClient, id_: str) -> tuple[str | None, int | None]:
    f = c.get(f"/api/activities/{id_}").json()["feedback"]
    return f["comment"], f["feel"]


def test_past_workout_imported(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Import a diary file / Past workout imported"""
    act(client, "a", 50)
    load(client, tmp_path, {"workouts": [RUN]})
    (w,) = day(client)["workouts"]
    assert (w["name"], w["status"], w["activity"]["id"]) == ("Easy run", "done", "a")
    assert w["duration_s"] == 3000


def test_workout_without_an_activity(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Import a diary file / Workout without an activity"""
    load(client, tmp_path, {"workouts": [RUN]})
    assert day(client)["workouts"][0]["status"] == "skipped"


BROKEN: list[dict[str, Any]] = [
    {"workouts": [{**RUN, "sport_key": "quidditch"}]},
    {"workouts": [{**RUN, "steps": [step(0, "hr", 1)]}]},
    {"workouts": [RUN, RUN]},
    {"workouts": [{**RUN, "name": ""}]},
    {"feel": 6},
    {"comment": "secret" * 400},
    {"coment": "secret"},
]


@pytest.mark.parametrize("broken", BROKEN)
def test_invalid_file(
    client: TestClient,
    settings: Settings,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    broken: dict[str, Any],
) -> None:
    """spec: diary-import / Import a diary file / Invalid file"""
    monkeypatch.setattr("app.diary_import.Settings", lambda: settings)
    path = write(tmp_path, {"date": "2020-05-11", "workouts": [RUN]}, broken)
    out: list[str] = []
    assert main([str(path)], lambda x: out.append(str(x))) == 1
    (message,) = out
    assert DAY in message and "Nothing was changed" in message and "secret" not in message
    with Session(_engine(client)) as s:
        assert s.scalars(select(PlannedWorkout)).all() == []


@pytest.mark.parametrize("text", ["", "[]", '{"days": [3]}', '{"days": [{}]}', "{"])
def test_not_a_diary(tmp_path: Path, text: str) -> None:
    """spec: diary-import / Import a diary file / Invalid file (not a diary)"""
    (tmp_path / "x.json").write_text(text)
    for name in ("x.json", "missing.json"):
        with pytest.raises(DiaryError, match="not a diary file"):
            read_diary(tmp_path / name, NOW.date())


def test_date_not_in_the_past(tmp_path: Path) -> None:
    """spec: diary-import / Import a diary file / Date not in the past"""
    path = write(tmp_path, {"workouts": [RUN]})
    with pytest.raises(DiaryError, match="not in the past"):
        read_diary(path, date.fromisoformat(DAY))
    assert read_diary(path, date(2020, 5, 13))


def test_comment_and_feel_of_a_day(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Comments and feel of the diary / Comment and feel of a day"""
    act(client, "run", 50)
    act(client, "yoga", 20, 18, "Yoga")
    load(client, tmp_path, {"comment": "Legs fresh", "feel": 4, "workouts": [RUN]})
    assert feedback(client, "run") == ("Legs fresh", 4)
    assert feedback(client, "yoga") == (None, None)


def test_planned_activity_before_a_longer_one(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Comments and feel of the diary (fulfilling activity first)"""
    act(client, "run", 50)
    act(client, "ride", 180, 14, "Ride")
    load(client, tmp_path, {"comment": "Legs fresh", "workouts": [RUN]})
    assert feedback(client, "run")[0] == "Legs fresh" and feedback(client, "ride")[0] is None


def test_gym_last(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Comments and feel of the diary (outside the gym family first)"""
    act(client, "gym", 90, type_="WeightTraining")
    act(client, "run", 30, 18)
    load(client, tmp_path, {"comment": "Legs fresh"})
    assert feedback(client, "run")[0] == "Legs fresh" and feedback(client, "gym")[0] is None


def test_comments_of_two_sessions(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Comments and feel of the diary / Comments of two sessions"""
    act(client, "am", 50)
    act(client, "pm", 20, 18)
    two = [{**RUN, "comment": "Cold"}, {**RUN, "name": "Strides", "steps": [], "comment": "Warm"}]
    got = load(client, tmp_path, {"workouts": two})
    assert (feedback(client, "am")[0], feedback(client, "pm")[0]) == ("Cold", "Warm")
    assert got == {"workouts": 2, "matched": 2, "comments": 2}


def test_existing_values_kept(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Comments and feel of the diary / Existing values kept"""
    act(client, "a", 50, feel=5)  # intervals.icu: 5 is weak, the app's 1
    client.put("/api/activities/a/feedback", json={"comment": "Mine"})
    before = feedback(client, "a")
    got = load(client, tmp_path, {"comment": "Theirs", "feel": 4, "workouts": [RUN]})
    assert feedback(client, "a") == before == ("Mine", 1)
    assert got == {"workouts": 1, "matched": 1}


def test_day_without_a_plan(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Comments and feel of the diary / Day without a plan"""
    act(client, "a", 50, type_="Ride")
    load(client, tmp_path, {"comment": "Windy"})
    assert feedback(client, "a")[0] == "Windy"


def test_reason_for_a_skipped_workout(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Comment without an activity / Reason for a skipped workout"""
    entry = {"comment": "Too tired after school", "workouts": [{**RUN, "note": "On grass"}]}
    assert load(client, tmp_path, entry) == {"workouts": 1, "notes": 1}
    assert day(client)["workouts"][0]["note"] == "On grass\n\nToo tired after school"


def test_note_stays_in_its_limit(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Comment without an activity (long note)"""
    entry = {"comment": "b" * 2000, "workouts": [{**RUN, "note": "a" * 3000}]}
    load(client, tmp_path, entry)
    assert len(day(client)["workouts"][0]["note"]) == 4000


def test_nothing_to_attach_to(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Comment without an activity / Nothing to attach to"""
    assert load(client, tmp_path, {"comment": "Lazy", "feel": 3}) == {"left_out": 1}
    assert day(client)["workouts"] == []


SPRINT, RELAY = ({"sport_key": "run", "name": n} for n in ("Sprint", "Relay"))


def test_two_races_on_a_day(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Sessions of a day in order / Two races on a day"""
    act(client, "am", 20, 10)
    act(client, "pm", 50, 18)
    act(client, "scrap", 2, 9)
    load(client, tmp_path, {"workouts": [SPRINT, RELAY]})
    got = {w["name"]: w["activity"]["id"] for w in day(client)["workouts"]}
    assert got == {"Sprint": "am", "Relay": "pm"}


def test_choice_of_the_user_kept(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Sessions of a day in order (a choice made before)"""
    act(client, "am", 20, 10)
    act(client, "pm", 50, 18)
    load(client, tmp_path, {"workouts": [SPRINT, RELAY]})
    sprint = day(client)["workouts"][0]["id"]
    client.put("/api/activities/pm/workout", json={"workout_id": sprint})
    load(client, tmp_path, {"workouts": [SPRINT, RELAY]})
    got = {w["name"]: w["activity"]["id"] for w in day(client)["workouts"]}
    assert got == {"Sprint": "pm", "Relay": "am"}


def test_different_counts(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Sessions of a day in order / Different counts"""
    for i, hour in enumerate((8, 12, 18)):
        act(client, f"r{i}", 20 + i, hour)
    load(client, tmp_path, {"workouts": [SPRINT, RELAY]})
    links = [client.get(f"/api/activities/r{i}").json()["workout_link"] for i in range(3)]
    assert links == [None] * 3


def test_sport_of_an_activity(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Sport of past activities / Forest run with a map"""
    act(client, "a", 50)
    act(client, "b", 30, hour=12, type_="Other")
    act(client, "c", 20, hour=16)
    client.put("/api/activities/c/sport", json={"sport_key": "trail_run"})
    sports = dict.fromkeys(("a", "b", "c", "gone"), "orienteering")
    days = read_diary(write(tmp_path, {"workouts": [RUN]}), NOW.date())
    assert store_diary(_engine(client), days, NOW, sports)["sports"] == 2
    got = [client.get(f"/api/activities/{i}").json()["sport_key"] for i in "abc"]
    assert got == ["orienteering", "orienteering", "trail_run"]
    assert store_diary(_engine(client), days, NOW, sports)["sports"] == 0


@pytest.mark.parametrize("sports", [{"a": "quidditch"}, {"a": 1}, ["a"]])
def test_unknown_sport(
    client: TestClient,
    settings: Settings,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    sports: Any,
) -> None:
    """spec: diary-import / Sport of past activities / Unknown sport"""
    monkeypatch.setattr("app.diary_import.Settings", lambda: settings)
    act(client, "a", 50)
    path = write(tmp_path, {"workouts": [RUN]})
    path.write_text(json.dumps({**json.loads(path.read_text()), "sports": sports}))
    assert main([str(path)], lambda _: None) == 1
    assert day(client)["workouts"] == []


LIVELOX = "https://www.livelox.com/Viewer/Cup-E1/M18?classId=1"


def test_livelox_links(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Livelox links of past activities / Link of a race"""
    act(client, "a", 50)
    act(client, "b", 50, hour=12)
    own = LIVELOX.replace("E1", "E2")
    client.put("/api/activities/b/livelox", json={"url": own})
    links = dict.fromkeys(("a", "b", "gone"), LIVELOX)
    days = read_diary(write(tmp_path, {"workouts": [RUN]}), NOW.date())
    assert store_diary(_engine(client), days, NOW, None, links)["livelox"] == 1
    got = [client.get(f"/api/activities/{i}").json()["livelox_url"] for i in "ab"]
    assert got == [LIVELOX, own]
    assert store_diary(_engine(client), days, NOW, None, links)["livelox"] == 0


def test_other_link(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Livelox links of past activities / Another address"""
    days = read_diary(write(tmp_path, {"workouts": [RUN]}), NOW.date())
    with pytest.raises(DiaryError):
        store_diary(_engine(client), days, NOW, None, {"a": "https://example.com/"})
    assert day(client)["workouts"] == []


def test_second_run(client: TestClient, tmp_path: Path) -> None:
    """spec: diary-import / Import can be repeated / Second run"""
    act(client, "am", 20, 10)
    act(client, "pm", 50, 18)
    days: list[dict[str, Any]] = [
        {"feel": 4, "workouts": [{**SPRINT, "comment": "Cold"}, RELAY]},
        {"date": "2020-05-13", "comment": "Ill", "workouts": [RUN]},
    ]
    first = load(client, tmp_path, *days)
    assert first == {"workouts": 3, "matched": 2, "comments": 1, "feel": 1, "notes": 1}
    before = day(client), feedback(client, "am"), feedback(client, "pm")
    assert load(client, tmp_path, *days) == {"matched": 2}
    assert (day(client), feedback(client, "am"), feedback(client, "pm")) == before


def test_summary(
    client: TestClient, settings: Settings, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """spec: diary-import / Diary import summary / Summary"""
    monkeypatch.setattr("app.diary_import.Settings", lambda: settings)
    act(client, "a", 50)
    path = write(tmp_path, {"comment": "Legs fresh", "feel": 4, "workouts": [RUN]})
    out: list[str] = []
    assert main([str(path)], lambda x: out.append(str(x))) == 0
    assert out[:4] == [
        "Workouts added: 1",
        "Workouts of the file with an activity: 1",
        "Comments stored: 1",
        "Feel values stored: 1",
    ]
    assert not any(t in "\n".join(out) for t in ("Legs fresh", "Easy run"))


def test_no_database_and_usage(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """spec: diary-import / Import a diary file (no database, wrong call)"""
    monkeypatch.setattr("app.diary_import.Settings", lambda: Settings(data_dir=tmp_path / "no"))
    out: list[str] = []
    assert main([], lambda x: out.append(str(x))) == 2
    assert main([str(write(tmp_path))], lambda x: out.append(str(x))) == 1
    assert "no database yet" in out[1]
