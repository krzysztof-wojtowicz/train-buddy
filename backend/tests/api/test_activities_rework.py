import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.domain.training import Activity, zones_from_payload
from app.sync.store import store_details, upsert_activity
from tests.api.test_activities import FIXTURES, NOW, _engine, _payload, _seed
from tests.fit_files import make_fit

RUN = next(a for a in json.loads((FIXTURES / "activities.json").read_text()) if a["type"] == "Run")


def _hide(c: TestClient, id_: str, hidden: bool = True) -> int:
    return c.put(f"/api/activities/{id_}/hidden", json={"hidden": hidden}).status_code


def _ids(c: TestClient, query: str = "") -> list[str]:
    r = c.get(f"/api/activities?{query}")
    assert r.status_code == 200, r.text
    return [i["id"] for i in r.json()["items"]]


# --- hidden ---------------------------------------------------------------------------


def test_hide_through_the_api(client: TestClient) -> None:
    """spec: activity-log / Hide an activity / Hide through the API"""
    _seed(client, _payload("a", "Run", 5), _payload("b", "Run", 6))
    assert _hide(client, "a") == 200
    assert _ids(client) == ["b"]
    assert client.get("/api/activities/a").status_code == 404


def test_unhide_through_the_api(client: TestClient) -> None:
    """spec: activity-log / Hide an activity / Unhide through the API"""
    _seed(client, _payload("a", "Run", 5, icu_rpe=6))
    client.put("/api/activities/a/feedback", json={"rpe": 7})
    client.put("/api/activities/a/sport", json={"sport_key": "orienteering"})
    _hide(client, "a")
    assert _hide(client, "a", False) == 200
    body = client.get("/api/activities/a").json()
    assert _ids(client) == ["a"]
    assert body["feedback"]["rpe"] == 7 and body["sport_key"] == "orienteering"


def test_hidden_survives_sync(client: TestClient) -> None:
    """spec: activity-log / Hide an activity / Hidden survives sync"""
    _seed(client, _payload("a", "Run", 5))
    _hide(client, "a")
    _seed(client, _payload("a", "Run", 5, name="Renamed"))
    assert _ids(client) == []
    _hide(client, "a", False)
    assert client.get("/api/activities/a").json()["name"] == "Renamed"


def test_hidden_activity_not_listed(client: TestClient) -> None:
    """spec: activity-log / Activity list API / Hidden activity not listed"""
    _seed(client, _payload("a", "Run", 5), _payload("b", "Run", 6), _payload("c", "Run", 7))
    _hide(client, "b")
    assert _ids(client) == ["a", "c"]


def test_hidden_activity_not_found(client: TestClient) -> None:
    """spec: activity-log / Activity detail API / Hidden activity not found"""
    _seed(client, _payload("a", "Run", 5))
    _hide(client, "a")
    r = client.get("/api/activities/a")
    assert r.status_code == 404 and r.json() == {"detail": "Activity not found"}


def test_hide_unknown_activity(client: TestClient) -> None:
    assert _hide(client, "nope") == 404


def test_hidden_activity_not_counted(client: TestClient) -> None:
    """spec: training-load / Daily load / Hidden activity not counted"""
    _seed(
        client,
        _payload("a", "Run", 24, icu_training_load=42),
        _payload("b", "Ride", 23, icu_training_load=60),
    )
    _hide(client, "b")
    (day,) = client.get(
        "/api/load/daily", params={"start": "2026-12-18", "end": "2026-12-18"}
    ).json()
    assert day["load"] == 42


def test_hidden_activity_not_in_totals(client: TestClient) -> None:
    """spec: training-load / Weekly totals API / Hidden activity not in totals"""
    _seed(
        client,
        _payload("a", "Run", 24, moving_time=3600),
        _payload("b", "Ride", 23, moving_time=7200),
    )
    _hide(client, "b")
    (w,) = client.get("/api/load/weeks", params={"until": "2026-12-19", "count": 1}).json()
    assert w["moving_time_s"] == 3600 and [s["sport_key"] for s in w["sports"]] == ["run"]


# --- filters --------------------------------------------------------------------------


@pytest.fixture
def mixed(client: TestClient) -> TestClient:
    _seed(
        client,
        _payload("road", "Ride", 10, name="Road"),
        _payload("grav", "GravelRide", 20, name="Gravel"),
        _payload("run", "Run", 30, name="Tempo Run"),
    )
    return client


def test_filter_by_family(mixed: TestClient) -> None:
    """spec: activity-log / Filter activities by sport / Filter by family"""
    assert _ids(mixed, "family=ride") == ["road", "grav"]


def test_unknown_family_in_filter(mixed: TestClient) -> None:
    """spec: activity-log / Filter activities by sport / Unknown family in filter"""
    assert mixed.get("/api/activities?family=curling").status_code == 422


def test_sport_and_family_together(mixed: TestClient) -> None:
    """spec: activity-log / Filter activities by sport / Sport and family together"""
    assert mixed.get("/api/activities?family=ride&sport=ride").status_code == 422


def test_name_search_ignores_case(client: TestClient) -> None:
    """spec: activity-log / Filter activities by name and date / Name search ignores case"""
    _seed(
        client,
        _payload("a", "Run", 5, name="Tempo Run"),
        _payload("b", "Run", 6, name="Easy Run"),
        _payload("c", "Run", 7, name="Żółty bieg"),
    )
    assert _ids(client, "q=tEMPO") == ["a"]
    assert _ids(client, "q=ŻÓŁTY") == ["c"] and _ids(client, "q=żółty") == ["c"]


def test_name_search_matches_wildcards_literally(client: TestClient) -> None:
    """edge: % and _ in the text are not LIKE wildcards"""
    _seed(
        client,
        _payload("a", "Run", 5, name="100% effort"),
        _payload("b", "Run", 6, name="Easy"),
        _payload("c", "Run", 7, name="a_b"),
        _payload("d", "Run", 8, name="axb"),
    )
    assert _ids(client, "q=%25") == ["a"]
    assert _ids(client, "q=a_b") == ["c"]


def _at(id_: str, local: str, offset_s: int, **kw: Any) -> dict[str, Any]:
    utc = datetime.fromisoformat(local).replace(tzinfo=UTC).timestamp() - offset_s
    start = datetime.fromtimestamp(utc, UTC)
    return {
        **_payload(id_, "Run", 0),
        "start_date": start.isoformat(),
        "start_date_local": local,
        **kw,
    }


def test_date_range_includes_both_ends(client: TestClient) -> None:
    """spec: activity-log / Filter activities by name and date / Date range includes both ends"""
    _seed(
        client,
        _at("d30", "2026-11-30T23:59:00", 3600),  # 22:59 UTC the day before, still local 11-30
        _at("d1", "2026-12-01T00:30:00", 3600),  # 23:30 UTC on 11-30, but local 12-01
        _at("d7", "2026-12-07T23:30:00", 3600),  # 22:30 UTC
        _at("d8", "2026-12-08T00:10:00", 3600),
    )
    assert sorted(_ids(client, "from=2026-12-01&to=2026-12-07")) == ["d1", "d7"]
    assert sorted(_ids(client, "from=2026-12-08")) == ["d8"]


def test_filters_combine(client: TestClient) -> None:
    """spec: activity-log / Filter activities by name and date / Filters combine"""
    _seed(
        client,
        _at("ok", "2026-12-10T08:00:00", 0, name="Tempo run"),
        _at("old", "2026-11-10T08:00:00", 0, name="Tempo run"),
        _at("easy", "2026-12-11T08:00:00", 0, name="Easy"),
        {**_at("ride", "2026-12-12T08:00:00", 0, name="Tempo ride"), "type": "Ride"},
    )
    assert _ids(client, "family=run&q=tempo&from=2026-12-01&to=2026-12-31") == ["ok"]


def test_reversed_range(client: TestClient) -> None:
    """spec: activity-log / Filter activities by name and date / Reversed range"""
    assert client.get("/api/activities?from=2026-12-07&to=2026-12-01").status_code == 422


# --- thumbnail ------------------------------------------------------------------------


def test_thumbnail_of_a_gps_run(client: TestClient, tmp_path: Path) -> None:
    """spec: activity-log / Track thumbnail in the list / Thumbnail of a GPS run"""
    n = 3600
    streams = [
        {"type": "time", "data": list(range(n))},
        {
            "type": "latlng",
            "data": [50 + i * 1e-5 for i in range(n)],
            "data2": [19 + (i % 90) * 1e-5 for i in range(n)],
        },
    ]
    _seed(client, _payload("a", "Run", 5))
    with Session(_engine(client)) as s, s.begin():
        store_details(s, tmp_path, s.get_one(Activity, "a"), None, streams)
    track = client.get("/api/activities").json()["items"][0]["track"]
    assert 2 <= len(track) <= 64 and all(0 <= x <= 96 and 0 <= y <= 64 for x, y in track)


def test_no_thumbnail_indoors(client: TestClient) -> None:
    """spec: activity-log / Track thumbnail in the list / No thumbnail indoors"""
    _seed(client, _payload("a", "VirtualRide", 5))
    assert client.get("/api/activities").json()["items"][0]["track"] is None


# --- detail: zones and laps -----------------------------------------------------------


def _detail(c: TestClient, p: dict[str, Any], tmp_path: Path, original: bytes | None = None) -> Any:
    with Session(_engine(c)) as s, s.begin():
        a = upsert_activity(s, p, NOW)
        store_details(s, tmp_path, a, original, None)
    return c.get(f"/api/activities/{p['id']}").json()


def test_heart_rate_zones_of_a_run(client: TestClient, tmp_path: Path) -> None:
    """spec: activity-analysis / Zones API / Heart-rate zones of a run"""
    body = _detail(client, RUN, tmp_path)
    hr = body["zones"]["hr"]
    assert len(hr) == 7
    assert hr[0] == {"zone": 1, "low": 0, "high": 157, "secs": 1242}
    assert hr[1] == {"zone": 2, "low": 157, "high": 167, "secs": 803}
    assert hr[6]["high"] is None


def test_detail_carries_the_source_gap_average(client: TestClient, tmp_path: Path) -> None:
    """spec: activity-analysis / Per-metric charts / Run with running dynamics (GAP headline)"""
    assert _detail(client, {**RUN, "gap": 3.09}, tmp_path)["avg_gap_speed"] == 3.09


def test_no_power_zones_without_power(client: TestClient, tmp_path: Path) -> None:
    """spec: activity-analysis / Zones API / No power zones without power"""
    assert "power" not in _detail(client, RUN, tmp_path)["zones"]


def test_power_zone_watts_from_ftp_without_sweet_spot() -> None:
    """spec: activity-analysis / Zones API (power watts from icu_ftp, Sweet Spot excluded)"""
    ride = next(
        a for a in json.loads((FIXTURES / "activities.json").read_text()) if a["id"] == "i224864215"
    )
    power = zones_from_payload(ride)["power"]
    assert len(power) == 7
    assert power[1] == {"zone": 2, "low": 110, "high": 150, "secs": 726}
    assert power[6]["high"] is None
    assert [z["secs"] for z in power] == [2433, 726, 22, 3, 0, 0, 0]


def test_pace_zones_and_empty_times() -> None:
    """edge: pace zones scale the threshold; all-zero or missing times drop the kind"""
    p = {"threshold_pace": 4.0, "pace_zones": [50, 100, 200], "pace_zone_times": [10, 20, 30]}
    assert zones_from_payload(p) == {
        "pace": [
            {"zone": 1, "low": 0, "high": 2.0, "secs": 10},
            {"zone": 2, "low": 2.0, "high": 4.0, "secs": 20},
            {"zone": 3, "low": 4.0, "high": None, "secs": 30},
        ]
    }
    assert zones_from_payload({**p, "pace_zone_times": [0, 0, 0]}) == {}
    assert zones_from_payload({}) == {}


def test_run_with_three_laps(client: TestClient, tmp_path: Path) -> None:
    """spec: activity-analysis / Laps API / Run with three laps"""
    p = {**RUN, "start_date": "2026-12-19T08:00:00Z"}
    laps = _detail(client, p, tmp_path, make_fit(3))["segments"]["device"]
    assert [lap["idx"] for lap in laps] == [0, 1, 2]
    assert laps[0]["distance_m"] == 1000 and laps[0]["duration_s"] == 300
    assert laps[1]["avg_hr"] == 141 and laps[0]["type"] and laps[0]["corrected"] is False


def test_no_fit_file(client: TestClient, tmp_path: Path) -> None:
    """spec: activity-analysis / Laps API / No FIT file"""
    segments = _detail(client, RUN, tmp_path, b"<gpx/>")["segments"]
    assert segments["device"] is None and len(segments["detected"]) >= 1


def test_hidden_activity_streams_not_found(client: TestClient, tmp_path: Path) -> None:
    """spec: activity-log / Activity detail API / Hidden activity not found"""
    _seed(client, _payload("a", "Run", 5))
    with Session(_engine(client)) as s, s.begin():
        store_details(s, tmp_path, s.get_one(Activity, "a"), None, [{"type": "time", "data": [0]}])
    _hide(client, "a")
    assert client.get("/api/activities/a/streams").status_code == 404


# --- name override --------------------------------------------------------------------


def _rename(c: TestClient, id_: str, name: str | None) -> Any:
    return c.put(f"/api/activities/{id_}/name", json={"name": name})


def test_rename_through_the_api(client: TestClient) -> None:
    """spec: activity-log / Rename an activity / Rename through the API"""
    _seed(client, _payload("a", "Run", 5, name="Run"))
    r = _rename(client, "a", "  Long run  ")
    assert r.json()["name"] == "Long run"
    assert client.get("/api/activities").json()["items"][0]["name"] == "Long run"


def test_clear_the_name_override(client: TestClient) -> None:
    """spec: activity-log / Rename an activity / Clear the name override"""
    _seed(client, _payload("a", "Run", 5, name="Run"))
    _rename(client, "a", "Long run")
    assert _rename(client, "a", "  ").json()["name"] == "Run"
    _rename(client, "a", "Long run")
    assert _rename(client, "a", None).json()["name"] == "Run"
    assert client.get("/api/activities").json()["items"][0]["name"] == "Run"
    assert _ids(client, "q=long") == []


def test_name_filter_uses_the_new_name(client: TestClient) -> None:
    """spec: activity-log / Rename an activity / Name filter uses the new name"""
    _seed(client, _payload("a", "Run", 5, name="Run"))
    _rename(client, "a", "Parkrun")
    assert _ids(client, "q=park") == ["a"] and _ids(client, "q=run") == ["a"]
    _rename(client, "a", "Tempo")
    assert _ids(client, "q=park") == []


def test_renamed_at_the_source_keeps_the_override(client: TestClient) -> None:
    """spec: training-data / Name override is user data /
    Renamed at the source keeps the override
    """
    _seed(client, _payload("a", "Run", 5, name="Run"))
    _rename(client, "a", "Mine")
    _seed(client, _payload("a", "Run", 5, name="Source"))
    assert client.get("/api/activities/a").json()["name"] == "Mine"


def test_name_of_201_characters_rejected(client: TestClient) -> None:
    """spec: activity-log / Rename an activity (name too long)"""
    _seed(client, _payload("a", "Run", 5, name="Run"))
    assert _rename(client, "a", "x" * 201).status_code == 422
    assert _rename(client, "a", "x" * 200).status_code == 200
