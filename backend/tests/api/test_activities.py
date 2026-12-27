import json
import time
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.domain.training import Activity, ActivityAnnotation
from app.integrations.intervals import IntervalsClient
from app.main import create_app
from app.sync.store import delete_activity, rebuild_normalized, store_details, upsert_activity
from tests.unit.test_sync_service import FakeIntervals

FIXTURES = Path(__file__).parents[1] / "fixtures" / "intervals"
NOW = datetime(2026, 12, 19, tzinfo=UTC)
BASE = next(
    a for a in json.loads((FIXTURES / "activities.json").read_text()) if a["type"] == "VirtualRide"
)


def _payload(id_: str, type_: str, hours_ago: int, **kw: Any) -> dict[str, Any]:
    start = NOW - timedelta(hours=hours_ago)
    return {
        **BASE,
        "id": id_,
        "type": type_,
        "start_date": start.isoformat(),
        "start_date_local": start.replace(tzinfo=None).isoformat(),
        **kw,
    }


def _engine(c: TestClient) -> Engine:
    return c.app.state.engine  # type: ignore[attr-defined,no-any-return]


def _seed(c: TestClient, *payloads: dict[str, Any]) -> None:
    with Session(_engine(c)) as s, s.begin():
        for p in payloads:
            upsert_activity(s, p, NOW)


@pytest.fixture
def three(client: TestClient) -> TestClient:
    _seed(
        client,
        _payload("r1", "Ride", 30),
        _payload("n1", "Run", 20, icu_rpe=6, feel=3),
        _payload("r2", "Ride", 10),
    )
    return client


# --- detail ---------------------------------------------------------------------------


def test_activity_found(three: TestClient) -> None:
    """spec: activity-log / Activity detail API / Activity found (device included)"""
    body = three.get("/api/activities/n1").json()
    assert body["id"] == "n1" and body["sport_key"] == "run"
    assert body["mapped_sport_key"] == "run" and body["sport_overridden"] is False
    assert body["detail_status"] == "pending" and body["has_streams"] is False
    assert body["feedback"] == {
        "rpe": 6,
        "rpe_origin": "source",
        "feel": 3,
        "feel_origin": "source",
        "comment": None,
    }
    assert body["device"] == {"name": "device_name 0", "kind": "zwift"}


def test_activity_not_found(client: TestClient) -> None:
    """spec: activity-log / Activity detail API / Activity not found"""
    r = client.get("/api/activities/nope")
    assert r.status_code == 404 and r.json() == {"detail": "Activity not found"}


# --- feedback -------------------------------------------------------------------------


def _put_feedback(c: TestClient, id_: str, **body: Any) -> httpx.Response:
    return c.put(f"/api/activities/{id_}/feedback", json=body)


def test_save_full_feedback(three: TestClient) -> None:
    """spec: activity-feedback / Feedback values / Save full feedback"""
    _put_feedback(three, "n1", rpe=7, feel=4, comment="Legs heavy after yesterday")
    fb = three.get("/api/activities/n1").json()["feedback"]
    assert (fb["rpe"], fb["feel"], fb["comment"]) == (7, 4, "Legs heavy after yesterday")
    assert (fb["rpe_origin"], fb["feel_origin"]) == ("user", "user")


def test_save_again_replaces(three: TestClient) -> None:
    """spec: activity-feedback / Feedback values / Save again replaces"""
    _put_feedback(three, "n1", rpe=7, feel=4, comment="first")
    _put_feedback(three, "n1", rpe=5)
    fb = three.get("/api/activities/n1").json()["feedback"]
    assert (fb["rpe"], fb["feel"], fb["comment"]) == (5, 3, None)  # feel falls back to source
    with Session(_engine(three)) as s:
        assert s.query(ActivityAnnotation).count() == 1


@pytest.mark.parametrize(
    "body", [{"rpe": 11}, {"rpe": 0}, {"feel": 0}, {"feel": 6}, {"comment": "x" * 2001}]
)
def test_out_of_range_value_rejected(three: TestClient, body: dict[str, Any]) -> None:
    """spec: activity-feedback / Feedback values / Out-of-range value rejected"""
    _put_feedback(three, "n1", rpe=7)
    assert _put_feedback(three, "n1", **body).status_code == 422
    assert three.get("/api/activities/n1").json()["feedback"]["rpe"] == 7


def test_feedback_for_unknown_activity(client: TestClient) -> None:
    """spec: activity-feedback / Feedback values / Feedback for unknown activity"""
    r = _put_feedback(client, "nope", rpe=5)
    assert r.status_code == 404 and "detail" in r.json()


def test_empty_comment_stored_as_null(three: TestClient) -> None:
    """edge: an empty comment is stored as null"""
    body = _put_feedback(three, "r1", comment="").json()
    assert body["feedback"]["comment"] is None


def test_activity_edited_at_the_source_keeps_feedback(three: TestClient) -> None:
    """spec: activity-feedback / Feedback survives source updates / Activity edited at the source"""
    _put_feedback(three, "n1", rpe=7, comment="kept")
    _seed(three, _payload("n1", "Run", 20, name="Renamed", icu_rpe=2))
    body = three.get("/api/activities/n1").json()
    assert body["name"] == "Renamed"
    assert (body["feedback"]["rpe"], body["feedback"]["comment"]) == (7, "kept")


def test_rebuild_from_raw_keeps_feedback(three: TestClient, tmp_path: Path) -> None:
    """spec: activity-feedback / Feedback survives source updates / Rebuild from raw"""
    _put_feedback(three, "n1", rpe=7, feel=2, comment="kept")
    before = three.get("/api/activities/n1").json()["feedback"]
    with Session(_engine(three)) as s, s.begin():
        rebuild_normalized(s, tmp_path)
    assert three.get("/api/activities/n1").json()["feedback"] == before


def test_activity_deleted_at_the_source_removes_feedback(three: TestClient, tmp_path: Path) -> None:
    """spec: activity-feedback / Feedback survives source updates /
    Activity deleted at the source"""
    _put_feedback(three, "n1", rpe=7)
    with Session(_engine(three)) as s:
        delete_activity(s, tmp_path, "n1")
    with Session(_engine(three)) as s:
        assert s.get(ActivityAnnotation, "n1") is None


@pytest.fixture
def synced(settings: Settings) -> Iterator[tuple[TestClient, list[httpx.Request]]]:
    seen: list[httpx.Request] = []
    server = FakeIntervals()

    def handler(req: httpx.Request) -> httpx.Response:
        seen.append(req)
        return server(req)

    configured = settings.model_copy(
        update={"intervals_athlete_id": "i1", "intervals_api_key": SecretStr("k")}
    )
    api = IntervalsClient(
        "i1", SecretStr("k"), transport=httpx.MockTransport(handler), sleep=lambda s: None
    )
    with TestClient(create_app(configured, api)) as c:
        yield c, seen


def test_save_makes_no_source_request(synced: tuple[TestClient, list[httpx.Request]]) -> None:
    """spec: activity-feedback / Feedback is never written to the source /
    Save makes no source request"""
    c, seen = synced
    for _ in range(200):
        s = c.get("/api/sync/status").json()
        if s["initial_complete"] and not s["running"]:
            break
        time.sleep(0.05)
    id_ = c.get("/api/activities?limit=1").json()["items"][0]["id"]
    count = len(seen)
    assert _put_feedback(c, id_, rpe=5, feel=4, comment="x").status_code == 200
    assert c.put(f"/api/activities/{id_}/sport", json={"sport_key": "ride"}).status_code == 200
    assert len(seen) == count


# --- sport override -------------------------------------------------------------------


def test_set_override_through_the_api(three: TestClient) -> None:
    """spec: activity-log / Change the sport of one activity / Set override through the API"""
    body = three.put("/api/activities/n1/sport", json={"sport_key": "orienteering"}).json()
    assert (body["sport_key"], body["sport_overridden"]) == ("orienteering", True)
    assert body["mapped_sport_key"] == "run"


def test_clear_override_through_the_api(three: TestClient) -> None:
    """spec: activity-log / Change the sport of one activity / Clear override through the API"""
    three.put("/api/activities/n1/sport", json={"sport_key": "orienteering"})
    body = three.put("/api/activities/n1/sport", json={"sport_key": None}).json()
    assert (body["sport_key"], body["sport_overridden"]) == ("run", False)


def test_unknown_sport_rejected(three: TestClient) -> None:
    """spec: activity-log / Change the sport of one activity / Unknown sport rejected"""
    r = three.put("/api/activities/n1/sport", json={"sport_key": "curling"})
    assert r.status_code == 422
    assert three.get("/api/activities/n1").json()["sport_key"] == "run"


def test_sport_for_unknown_activity(client: TestClient) -> None:
    """spec: activity-log / Change the sport of one activity / Unknown sport rejected (edge: 404)"""
    assert client.put("/api/activities/x/sport", json={"sport_key": "run"}).status_code == 404


# --- list -----------------------------------------------------------------------------


def _ids(r: httpx.Response) -> list[str]:
    return [i["id"] for i in r.json()["items"]]


def test_newest_first_in_pages(three: TestClient) -> None:
    """spec: activity-log / Activity list API / Newest first in pages"""
    r = three.get("/api/activities?limit=2")
    assert _ids(r) == ["r2", "n1"] and r.json()["has_more"] is True
    item = r.json()["items"][1]
    assert item["sport_key"] == "run" and "has_feedback" not in item
    assert {"name", "start_time", "utc_offset_s", "distance_m", "moving_time_s"} <= item.keys()
    assert {"elevation_gain_m", "avg_hr"} <= item.keys()


def test_next_page(three: TestClient) -> None:
    """spec: activity-log / Activity list API / Next page"""
    r = three.get("/api/activities?limit=2&offset=2")
    assert _ids(r) == ["r1"] and r.json()["has_more"] is False


@pytest.mark.parametrize("q", ["limit=201", "limit=0", "offset=-1"])
def test_page_size_too_large(client: TestClient, q: str) -> None:
    """spec: activity-log / Activity list API / Page size too large"""
    assert client.get(f"/api/activities?{q}").status_code == 422


def test_filter_by_sport(three: TestClient) -> None:
    """spec: activity-log / Filter activities by sport / Filter by sport"""
    assert _ids(three.get("/api/activities?sport=ride")) == ["r2", "r1"]


def test_filter_respects_overrides(three: TestClient) -> None:
    """spec: activity-log / Filter activities by sport / Filter respects overrides"""
    three.put("/api/activities/n1/sport", json={"sport_key": "orienteering"})
    assert _ids(three.get("/api/activities?sport=orienteering")) == ["n1"]
    assert _ids(three.get("/api/activities?sport=run")) == []


def test_unknown_sport_in_filter(client: TestClient) -> None:
    """spec: activity-log / Filter activities by sport / Unknown sport in filter"""
    assert client.get("/api/activities?sport=curling").status_code == 422


# --- streams --------------------------------------------------------------------------


def _with_streams(c: TestClient, tmp_path: Path, fixture: str | None) -> None:
    _seed(c, _payload("s1", "Ride", 5))
    streams = json.loads((FIXTURES / fixture).read_text()) if fixture else None
    with Session(_engine(c)) as s, s.begin():
        store_details(s, tmp_path, s.get_one(Activity, "s1"), None, streams)


def test_streams_of_a_gps_ride(client: TestClient, tmp_path: Path) -> None:
    """spec: activity-log / Activity streams API / Streams of a GPS ride"""
    _with_streams(client, tmp_path, "streams_outdoor.json")
    body = client.get("/api/activities/s1/streams").json()
    ch = body["channels"]
    expected = {"time", "lat", "lng", "altitude", "distance", "heartrate", "watts", "velocity"}
    assert expected <= ch.keys()
    assert {len(v) for v in ch.values()} == {body["sample_count"]}
    assert client.get("/api/activities/s1").json()["has_streams"] is True


def test_missing_samples(client: TestClient, tmp_path: Path) -> None:
    """spec: activity-log / Activity streams API / Missing samples"""
    _seed(client, _payload("s1", "Ride", 5))
    streams = [
        {"type": "time", "data": [0, 1, 2]},
        {"type": "heartrate", "data": [120, None, 122]},
    ]
    with Session(_engine(client)) as s, s.begin():
        store_details(s, tmp_path, s.get_one(Activity, "s1"), None, streams)
    ch = client.get("/api/activities/s1/streams").json()["channels"]
    assert ch == {"time": [0, 1, 2], "heartrate": [120, None, 122]}


@pytest.mark.parametrize("recorded", [False, True])
def test_activity_without_streams(client: TestClient, tmp_path: Path, recorded: bool) -> None:
    """spec: activity-log / Activity streams API / Activity without streams"""
    _seed(client, _payload("s1", "Ride", 5))
    if recorded:  # details done, but the source had no recording
        with Session(_engine(client)) as s, s.begin():
            store_details(s, tmp_path, s.get_one(Activity, "s1"), None, None)
    r = client.get("/api/activities/s1/streams")
    assert r.status_code == 404 and "detail" in r.json()


def test_streams_are_gzipped(client: TestClient, tmp_path: Path) -> None:
    """design D5: stream responses are gzip-encoded when the client accepts it"""
    _with_streams(client, tmp_path, "streams_outdoor.json")
    r = client.get("/api/activities/s1/streams", headers={"Accept-Encoding": "gzip"})
    assert r.headers["content-encoding"] == "gzip"
    assert r.json()["sample_count"] == 120


def test_feedback_in_the_list(client: TestClient) -> None:
    """spec: activity-log / Activity list API / Feedback in the list"""
    _seed(client, _payload("n1", "Run", 20, icu_rpe=5))
    _put_feedback(client, "n1", rpe=7)
    (item,) = client.get("/api/activities").json()["items"]
    assert (item["rpe"], item["feel"]) == (7, None)


def test_feedback_in_the_list_from_the_source(client: TestClient) -> None:
    """spec: activity-log / Activity list API / Feedback in the list"""
    _seed(client, _payload("n1", "Run", 20, icu_rpe=5, feel=2), _payload("n2", "Run", 30))
    _put_feedback(client, "n1", comment="Windy")  # no user values: the source ones stay
    n1, n2 = client.get("/api/activities").json()["items"]
    assert (n1["rpe"], n1["feel"]) == (5, 4)  # intervals.icu counts feel the other way round
    assert (n2["rpe"], n2["feel"]) == (None, None)
