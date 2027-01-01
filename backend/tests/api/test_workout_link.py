"""The planned workout an activity fulfils, chosen by the user."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.api.test_activities import _payload, _seed
from tests.api.test_plan import WEEK, add, day, step
from tests.api.test_segments_api import put_segments

DAY = "2026-12-22"


def run(c: TestClient, name: str, seconds: int) -> int:
    got = add(c, sport_key="run", name=name, steps=[step(seconds, "hr", 2)])
    return int(got["id"])


def choose(c: TestClient, aid: str, workout_id: int | None) -> Any:
    return c.put(f"/api/activities/{aid}/workout", json={"workout_id": workout_id})


def fulfilled(c: TestClient) -> dict[str, str | None]:
    return {w["name"]: (w["activity"] or {}).get("id") for w in day(c, DAY)["workouts"]}


@pytest.fixture
def two(client: TestClient) -> tuple[int, int]:
    """Two planned runs; activity `a` is matched to the first one."""
    ids = run(client, "Long", 3600), run(client, "Short", 1200)
    _seed(client, _payload("a", "Run", -84, moving_time=3600))
    assert fulfilled(client) == {"Long": "a", "Short": None}
    return ids


def test_choose_a_workout(client: TestClient, two: tuple[int, int]) -> None:
    """spec: training-plan / Workout chosen for an activity / Choose a workout"""
    put_segments(client, "a", "device", [(1200, 0.65, "warmup")])
    body = choose(client, "a", two[1]).json()
    assert body["workout_link"] == two[1]
    assert body["day_workouts"] == [{"id": two[0], "name": "Long"}, {"id": two[1], "name": "Short"}]
    assert body["plan_match"]["workout_name"] == "Short"
    assert body["workout_name"] == "Short"
    assert fulfilled(client) == {"Long": None, "Short": "a"}


def test_another_sport(client: TestClient, two: tuple[int, int]) -> None:
    """spec: training-plan / Workout chosen for an activity / Another sport"""
    _seed(client, _payload("o", "Ride", -83, moving_time=1200))
    assert fulfilled(client)["Short"] is None
    choose(client, "o", two[1])
    assert fulfilled(client) == {"Long": "a", "Short": "o"}


def test_no_workout_and_back(client: TestClient, two: tuple[int, int]) -> None:
    """spec: training-plan / Workout chosen for an activity / No workout
    spec: training-plan / Workout chosen for an activity / Back to automatic"""
    body = choose(client, "a", 0).json()
    assert (body["workout_link"], body["plan_match"], body["workout_name"]) == (0, None, None)
    assert fulfilled(client) == {"Long": None, "Short": None}
    assert [a["id"] for a in day(client, DAY)["unplanned"]] == ["a"]
    assert choose(client, "a", None).json()["workout_link"] is None
    assert fulfilled(client)["Long"] == "a"


def test_chosen_twice(client: TestClient, two: tuple[int, int]) -> None:
    """spec: training-plan / Workout chosen for an activity / Chosen twice"""
    _seed(client, _payload("b", "Run", -83, moving_time=900))
    choose(client, "a", two[1])
    choose(client, "b", two[1])
    assert client.get("/api/activities/a").json()["workout_link"] is None
    assert fulfilled(client) == {"Long": "a", "Short": "b"}


def test_chosen_workout_deleted(client: TestClient, two: tuple[int, int]) -> None:
    """spec: training-plan / Workout chosen for an activity / Chosen workout deleted"""
    choose(client, "a", two[1])
    client.delete(f"/api/plan/workouts/{two[1]}")
    again = run(client, "New", 900)  # SQLite may reuse the ID
    assert again and client.get("/api/activities/a").json()["workout_link"] is None
    assert fulfilled(client) == {"Long": "a", "New": None}


@pytest.mark.parametrize("workout_id", [999, -1, "other day"])
def test_workout_of_another_day_rejected(
    client: TestClient, two: tuple[int, int], workout_id: int | str
) -> None:
    """spec: training-plan / Workout chosen for an activity / Workout of another day rejected"""
    other = add(client, sport_key="run", date=WEEK, name="Monday")["id"]
    chosen = other if isinstance(workout_id, str) else workout_id
    assert choose(client, "a", chosen).status_code == 422
    assert client.get("/api/activities/a").json()["workout_link"] is None


LIVELOX = "https://www.livelox.com/Viewer/Cup-E1/M18?classId=1&tab=player"


def test_livelox_link(client: TestClient) -> None:
    """spec: activity-log / Livelox link of an activity / Store and clear"""
    _seed(client, _payload("a", "Run", -84))
    url = "/api/activities/a/livelox"
    assert client.get("/api/activities/a").json()["livelox_url"] is None
    assert client.put(url, json={"url": f" {LIVELOX} "}).json()["livelox_url"] == LIVELOX
    assert client.get("/api/activities/a").json()["livelox_url"] == LIVELOX
    assert client.put(url, json={"url": ""}).json()["livelox_url"] is None


@pytest.mark.parametrize(
    "bad",
    [
        "javascript:alert(1)//www.livelox.com",
        "http://www.livelox.com/Viewer",
        "https://www.livelox.com.example.org/",
        "https://example.org/?www.livelox.com",
        "https://[www.livelox.com",
        "https://www.livelox.com/" + "x" * 500,
    ],
)
def test_not_a_livelox_link(client: TestClient, bad: str) -> None:
    """spec: activity-log / Livelox link of an activity / Another address"""
    _seed(client, _payload("a", "Run", -84))
    client.put("/api/activities/a/livelox", json={"url": LIVELOX})
    assert client.put("/api/activities/a/livelox", json={"url": bad}).status_code == 422
    assert client.get("/api/activities/a").json()["livelox_url"] == LIVELOX
