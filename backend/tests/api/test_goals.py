import json
from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.domain.goals import Goal
from app.domain.training import AthleteSettings
from tests.api.test_activities import _engine, _payload, _seed
from tests.api.test_plan import SETTINGS

URL = "/api/goals"
TODAY = {"today": "2026-12-29"}  # a Tuesday
FTP = {"type": "ftp", "name": "FTP 280", "target_value": 280}


def settings(c: TestClient, ftp: int = 200) -> None:
    ride = SETTINGS[0] | {"ftp": ftp}
    with Session(_engine(c)) as s, s.begin():
        s.merge(
            AthleteSettings(
                id=1, raw_json=json.dumps([ride, *SETTINGS[1:]]), fetched_at=datetime.now(UTC)
            )
        )


def create(c: TestClient, **body: Any) -> dict[str, Any]:
    r = c.post(URL, params=TODAY, json=body)
    assert r.status_code == 201, r.text
    return r.json()  # type: ignore[no-any-return]


def listed(c: TestClient) -> dict[str, Any]:
    r = c.get(URL, params=TODAY)
    assert r.status_code == 200, r.text
    return r.json()  # type: ignore[no-any-return]


def ride(c: TestClient, id_: str, day: str, seconds: int) -> None:
    at = {"start_date": f"{day}T08:00:00+00:00", "start_date_local": f"{day}T09:00:00"}
    _seed(c, _payload(id_, "Ride", 0, moving_time=seconds, icu_training_load=50) | at)


def test_create_an_ftp_goal(client: TestClient) -> None:
    """spec: goals / Goal records / Create an FTP goal"""
    settings(client, 255)
    g = create(client, **FTP, deadline="2027-06-01")
    assert g["id"] and (g["type"], g["name"], g["target_value"]) == ("ftp", "FTP 280", 280)
    assert (g["deadline"], g["status"]) == ("2027-06-01", "active")
    assert (g["start_value"], g["current"], g["progress"]) == (255, 255, 0)
    settings(client, 265)  # the start stays
    (g,) = listed(client)["goals"]
    assert (g["start_value"], g["current"], g["progress"]) == (255, 265, 40)


def test_goal_without_a_number(client: TestClient) -> None:
    """spec: goals / Goal records / Goal without a number"""
    g = create(client, type="other", name="Mobility twice a week")
    assert (g["target_value"], g["start_value"], g["progress"]) == (None, None, None)
    assert [x["name"] for x in listed(client)["goals"]] == ["Mobility twice a week"]


@pytest.mark.parametrize(
    "body",
    [
        {"type": "ftp", "name": "x"},
        {"type": "other", "name": "x", "target_value": 1},
        {"type": "threshold_pace", "family": "swim", "name": "x", "target_value": 1},
        {**FTP, "family": "run"},
        {**FTP, "target_value": 0},
        {**FTP, "name": ""},
        {**FTP, "name": "x" * 121},
        {"type": "race", "name": "City Half", "target_value": 0},
    ],
)
def test_invalid_goal_rejected(client: TestClient, body: dict[str, Any]) -> None:
    """spec: goals / Goal records / Invalid goal rejected"""
    assert client.post(URL, params=TODAY, json=body).status_code == 422
    assert listed(client)["goals"] == []


def test_mark_as_achieved(client: TestClient) -> None:
    """spec: goals / Edit and delete goals / Mark as achieved"""
    g = create(client, **FTP)
    r = client.put(f"{URL}/{g['id']}", params=TODAY, json={**FTP, "status": "achieved"})
    assert r.status_code == 200
    assert [x["status"] for x in listed(client)["goals"]] == ["achieved"]


@pytest.mark.parametrize(
    "change", [{"type": "fitness"}, {"type": "threshold_pace", "family": "run"}]
)
def test_type_is_fixed(client: TestClient, change: dict[str, Any]) -> None:
    """spec: goals / Edit and delete goals / Type is fixed"""
    g = create(client, **FTP)
    r = client.put(f"{URL}/{g['id']}", params=TODAY, json={**FTP, **change})
    assert r.status_code == 422
    assert listed(client)["goals"][0]["type"] == "ftp"


def test_linked_event_deleted(client: TestClient) -> None:
    """spec: goals / Edit and delete goals / Linked event deleted"""
    race = {"type": "race", "name": "Cup", "priority": "A"}
    race |= {"start_date": "2027-05-01", "end_date": "2027-05-01"}
    event_id = client.post("/api/season/events", json=race).json()["id"]
    assert create(client, **FTP, event_id=event_id)["event_id"] == event_id
    assert client.delete(f"/api/season/events/{event_id}").status_code == 204
    assert listed(client)["goals"][0]["event_id"] is None


def test_unknown_goal(client: TestClient) -> None:
    """spec: goals / Edit and delete goals / Unknown goal"""
    for r in (client.put(f"{URL}/9", params=TODAY, json=FTP), client.delete(f"{URL}/9")):
        assert r.status_code == 404 and r.json()["detail"] == "Goal not found"


def test_delete(client: TestClient) -> None:
    """spec: goals / Edit and delete goals (a client can delete a goal)"""
    g = create(client, **FTP)
    assert client.delete(f"{URL}/{g['id']}").status_code == 204
    assert listed(client)["goals"] == []


def test_unknown_event(client: TestClient) -> None:
    """spec: goals / Edit and delete goals / Unknown goal (unknown event IDs are refused)"""
    r = client.post(URL, params=TODAY, json={**FTP, "event_id": 7})
    assert r.status_code == 422 and r.json()["detail"] == "Event not found"
    g = create(client, **FTP)
    r = client.put(f"{URL}/{g['id']}", params=TODAY, json={**FTP, "event_id": 7, "name": "y"})
    assert r.status_code == 422
    assert listed(client)["goals"][0]["name"] == "FTP 280"


def test_weekly_time(client: TestClient) -> None:
    """spec: goals / Current values / Weekly time"""
    for i, (day, hours) in enumerate(
        [("2026-11-30", 6), ("2026-12-13", 8), ("2026-12-27", 6), ("2026-11-29", 9)]
    ):
        ride(client, f"r{i}", day, hours * 3600)
    ride(client, "now", "2026-12-28", 3600)  # the running week does not count
    assert listed(client)["current"]["weekly_time_s"] == 5 * 3600


def test_current_values(client: TestClient) -> None:
    """spec: goals / Current values (FTP, threshold pace, today's CTL)"""
    settings(client, 264)
    ride(client, "r1", "2026-12-28", 3600)
    current = listed(client)["current"]
    assert current["ftp"] == 264 and current["run_pace"] == 3.8610039
    assert current["swim_pace"] == 0.8333333 and current["fitness"] > 0


def test_unknown_ftp(client: TestClient) -> None:
    """spec: goals / Current values / Unknown FTP"""
    g = create(client, **FTP)
    assert listed(client)["current"] == {
        "ftp": None,
        "run_pace": None,
        "swim_pace": None,
        "fitness": None,
        "weekly_time_s": None,
    }
    assert (g["current"], g["start_value"], g["progress"]) == (None, None, None)


WEEKLY = {"type": "weekly_time", "name": "8 h", "target_value": 28800}


@pytest.mark.parametrize("today", ["2026-12-28", "2027-01-03"], ids=["Monday", "Sunday"])
def test_weekly_time_counts_completed_weeks_only(client: TestClient, today: str) -> None:
    """spec: goals / Current values / Weekly time (week boundaries, across the new year)"""
    ride(client, "in", "2026-12-27", 4 * 3600)
    ride(client, "running", "2026-12-28", 3600)
    current = client.get(URL, params={"today": today}).json()["current"]
    assert current["weekly_time_s"] == 3600


def test_weekly_time_of_zero_is_not_missing(client: TestClient) -> None:
    """spec: goals / Current values (only an unknown value is missing), Goal progress"""
    ride(client, "old", "2026-06-01", 3600)
    g = create(client, **WEEKLY)
    assert (g["current"], g["start_value"], g["progress"]) == (0, 0, 0)
    ride(client, "new", "2026-12-21", 16 * 3600)
    assert listed(client)["goals"][0]["progress"] == 50


def test_new_target_keeps_the_start(client: TestClient) -> None:
    """spec: goals / Goal progress (the start is the value at creation, also below the target)"""
    settings(client, 255)
    g = create(client, **FTP)
    settings(client, 250)
    r = client.put(f"{URL}/{g['id']}", params=TODAY, json={**FTP, "target_value": 245})
    assert (r.json()["start_value"], r.json()["progress"]) == (255, 50)


def test_finished_goals_newest_change_first(client: TestClient) -> None:
    """spec: goals / Goal list / Order (finished ones by their last change)"""
    for name in ("first", "second"):
        create(client, type="other", name=name, status="dropped")
    assert [g["name"] for g in listed(client)["goals"]] == ["second", "first"]
    body = {"type": "other", "name": "first", "status": "achieved"}
    assert client.put(f"{URL}/1", params=TODAY, json=body).status_code == 200
    assert [g["name"] for g in listed(client)["goals"]] == ["first", "second"]


RACE = {"type": "race", "name": "City Half", "deadline": "2027-05-16"}


def test_race_with_a_finish_time(client: TestClient) -> None:
    """spec: goals / Race goals / Race with a finish time"""
    g = create(client, **RACE, target_value=6300)
    assert g["target_value"] == 6300
    assert (g["start_value"], g["current"], g["progress"]) == (None, None, None)
    assert listed(client)["goals"] == [g]


def test_race_without_a_finish_time(client: TestClient) -> None:
    """spec: goals / Race goals / Race without a finish time"""
    g = create(client, **RACE)
    assert (g["type"], g["target_value"]) == ("race", None)
    assert [x["name"] for x in listed(client)["goals"]] == ["City Half"]


def test_race_with_a_family(client: TestClient) -> None:
    """spec: goals / Race goals / Race with a family"""
    assert client.post(URL, params=TODAY, json={**RACE, "family": "run"}).status_code == 422
    assert listed(client)["goals"] == []


@pytest.mark.parametrize("target", [0, -1])
def test_race_target_must_be_above_zero(client: TestClient, target: int) -> None:
    """spec: goals / Goal records (optional for a race, but above zero when given)"""
    r = client.post(URL, params=TODAY, json={**RACE, "target_value": target})
    assert r.status_code == 422
    assert listed(client)["goals"] == []


def test_race_finish_time_can_be_cleared(client: TestClient) -> None:
    """spec: goals / Race goals / Race without a finish time"""
    g = create(client, **RACE, target_value=6300)
    r = client.put(f"{URL}/{g['id']}", params=TODAY, json=RACE)
    assert r.status_code == 200
    assert (r.json()["target_value"], r.json()["progress"]) == (None, None)


def test_pace_goal_without_a_family(client: TestClient) -> None:
    """spec: goals / Pace goals are for running / Pace goal without a family"""
    g = create(client, type="threshold_pace", name="Sub 20", target_value=4.0)
    assert g["family"] == "run"
    assert listed(client)["goals"][0]["family"] == "run"


def test_stored_swim_goal(client: TestClient) -> None:
    """spec: goals / Pace goals are for running / Stored swim goal"""
    now = datetime.now(UTC)
    with Session(_engine(client)) as s, s.begin():
        s.add(
            Goal(
                type="threshold_pace",
                name="Swim",
                family="swim",
                target_value=1.0,
                status="active",
                created_at=now,
                updated_at=now,
            )
        )
    (g,) = listed(client)["goals"]
    assert (g["family"], g["target_value"]) == ("swim", 1.0)
    for family in ({"family": "swim"}, {}):
        body = {"type": "threshold_pace", "name": "Swim", "target_value": 1.0, **family}
        r = client.put(f"{URL}/{g['id']}", params=TODAY, json=body | {"status": "achieved"})
        assert r.status_code == 200, r.text
        assert (r.json()["family"], r.json()["status"]) == ("swim", "achieved")
    r = client.put(f"{URL}/{g['id']}", params=TODAY, json=body | {"family": "run"})
    assert r.status_code == 422  # it does not turn into a run goal
