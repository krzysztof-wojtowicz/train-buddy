from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.domain.training import Activity, ActivitySegment
from tests.api.test_activities import _engine, _payload, _seed
from tests.api.test_activities_rework import RUN, _detail
from tests.api.test_plan import HOUR_Z2, add, step, week
from tests.fit_files import make_fit

# (duration_s, intensity, type)
Row = tuple[float, float | None, str]


def put_segments(c: TestClient, aid: str, source: str, rows: list[Row]) -> None:
    with Session(_engine(c)) as s, s.begin():
        s.add_all(
            ActivitySegment(
                activity_id=aid,
                source=source,
                idx=i,
                start_offset_s=0,
                duration_s=d,
                intensity=x,
                type=t,
            )
            for i, (d, x, t) in enumerate(rows)
        )


def listed(c: TestClient) -> dict[str, Any]:
    return {i["id"]: i for i in c.get("/api/activities").json()["items"]}


def test_profile_from_laps(client: TestClient) -> None:
    """spec: activity-segments / Activity profile / Profile from laps"""
    _seed(client, _payload("a", "Run", 5))
    put_segments(client, "a", "device", [(60, 0.7, "warmup")] * 6)
    put_segments(client, "a", "detected", [(90, 0.7, "warmup")] * 4)
    assert len(listed(client)["a"]["profile"]) == 6


def test_profile_from_detection(client: TestClient) -> None:
    """spec: activity-segments / Activity profile / Profile from detection"""
    _seed(client, _payload("a", "Run", 5))
    put_segments(
        client,
        "a",
        "detected",
        [(60, 0.5, "warmup"), (60, 0.9, "interval")] + [(60, None, "other")],
    )
    assert listed(client)["a"]["profile"] == [
        {"type": "warmup", "duration_s": 60, "intensity": 0.5},
        {"type": "interval", "duration_s": 60, "intensity": 0.9},
        {"type": "other", "duration_s": 60, "intensity": None},
    ]


def test_plan_match_in_the_detail(client: TestClient) -> None:
    """spec: activity-analysis / Laps API / Plan match in the detail"""
    add(client, steps=[step(3600, "power", 2, "warmup"), step(600, "power", 4)])
    _seed(client, _payload("r1", "Ride", -84, moving_time=4200))
    put_segments(client, "r1", "device", [(3600, 0.65, "other"), (480, 0.95, "warmup")])
    body = client.get("/api/activities/r1").json()
    assert body["plan_match"] == {"score": 97, "approximate": False, "workout_name": "Sweet spot"}
    assert body["segments"]["device"][0]["type"] == "warmup"  # plan layer over classified
    assert body["segments"]["device"][0]["zone"] == 2
    assert body["segments"]["detected"] == []


def test_no_plan_match_without_workout(client: TestClient) -> None:
    """spec: activity-segments / Plan match score / No score without plan"""
    _seed(client, _payload("r1", "Ride", -84, moving_time=4200))
    assert client.get("/api/activities/r1").json()["plan_match"] is None


def test_profile_and_match_in_the_week_view(client: TestClient) -> None:
    """spec: training-plan / Activity references in the week view / Profile and match in the week view"""  # noqa: E501
    add(client, steps=[*HOUR_Z2, step(600, "power", 4)])
    _seed(client, _payload("r1", "Ride", -84, moving_time=4200))
    put_segments(client, "r1", "device", [(3600, 0.65, "warmup"), (480, 0.95, "warmup")])
    ref = week(client)["days"][1]["workouts"][0]["activity"]
    assert len(ref["profile"]) == 2
    assert ref["plan_match"] == {"score": 97, "approximate": False, "workout_name": "Sweet spot"}


def test_unplanned_activity_has_no_match(client: TestClient) -> None:
    """spec: training-plan / Activity references in the week view / Unplanned activity has no match"""  # noqa: E501
    _seed(client, _payload("n1", "Run", -108, moving_time=1800))
    put_segments(client, "n1", "detected", [(1800, 0.7, "warmup")])
    ref = week(client)["days"][2]["unplanned"][0]
    assert len(ref["profile"]) == 1 and ref["plan_match"] is None


def _put(c: TestClient, aid: str, source: str, idx: int, type_: str | None) -> Any:
    return c.put(f"/api/activities/{aid}/segments/{source}/{idx}", json={"type": type_})


def test_correct_a_lap(client: TestClient, tmp_path: Path) -> None:
    """spec: activity-segments / Segment type correction / Correct a lap"""
    _detail(client, RUN, tmp_path, make_fit(5))
    r = _put(client, RUN["id"], "device", 3, "interval")
    assert r.status_code == 200
    seg = r.json()["segments"]["device"][3]
    assert (seg["type"], seg["corrected"]) == ("interval", True)
    assert listed(client)[RUN["id"]]["profile"][3]["type"] == "interval"


def test_clear_a_correction(client: TestClient, tmp_path: Path) -> None:
    """spec: activity-segments / Segment type correction / Clear a correction"""
    body = _detail(client, RUN, tmp_path, make_fit(5))
    computed = body["segments"]["device"][3]["type"]
    _put(client, RUN["id"], "device", 3, "interval" if computed != "interval" else "rest")
    seg = _put(client, RUN["id"], "device", 3, None).json()["segments"]["device"][3]
    assert (seg["type"], seg["corrected"]) == (computed, False)


def test_unknown_segment(client: TestClient, tmp_path: Path) -> None:
    """spec: activity-segments / Segment type correction / Unknown segment"""
    _detail(client, RUN, tmp_path, make_fit(5))
    assert _put(client, RUN["id"], "device", 9, "interval").status_code == 404
    assert _put(client, "nope", "device", 0, "interval").status_code == 404
    assert _put(client, RUN["id"], "gps", 0, "interval").status_code == 422


@pytest.mark.parametrize("type_", ["sprint", "steady"])
def test_unknown_segment_type(client: TestClient, tmp_path: Path, type_: str) -> None:
    """spec: activity-segments / Segment type correction (unknown type is a validation error)"""
    _detail(client, RUN, tmp_path, make_fit(5))
    assert _put(client, RUN["id"], "device", 0, type_).status_code == 422


def test_sport_family_change_recomputes_segments(client: TestClient, tmp_path: Path) -> None:
    """edge: the segments key holds the family, so an override into another family recomputes"""
    _detail(client, RUN, tmp_path, make_fit(2))
    with Session(_engine(client)) as s:
        before = s.get_one(Activity, RUN["id"]).segments_key
    client.put(f"/api/activities/{RUN['id']}/sport", json={"sport_key": "indoor_ride"})
    with Session(_engine(client)) as s:
        assert s.get_one(Activity, RUN["id"]).segments_key != before


def test_profile_in_the_list(client: TestClient) -> None:
    """spec: activity-log / Activity list API / Profile in the list"""
    _seed(client, _payload("a", "Run", 5))
    put_segments(
        client,
        "a",
        "detected",
        [(60, 0.5, "warmup"), (60, 0.9, "interval")] * 1 + [(60, 0.5, "cooldown")],
    )
    assert [p["type"] for p in listed(client)["a"]["profile"]] == ["warmup", "interval", "cooldown"]


def test_approximate_plan_match_in_the_detail(client: TestClient) -> None:
    """spec: activity-segments / Plan match score / Approximate match"""
    add(client, steps=[step(3600, "power", 2, "warmup"), step(600, "power", 4)])
    _seed(client, _payload("r1", "Ride", -84, moving_time=4200))
    put_segments(
        client,
        "r1",
        "device",
        [(1800, 0.65, "warmup"), (1800, 0.65, "warmup"), (480, 0.95, "warmup")],
    )
    match = client.get("/api/activities/r1").json()["plan_match"]
    assert match["approximate"] is True and 0 <= match["score"] <= 100


def test_plan_types_layer_into_every_profile(client: TestClient) -> None:
    """edge: correction > plan > classified in the list, the week view and the detail"""
    add(client, steps=[step(3600, "power", 2, "warmup"), step(600, "power", 4, "cooldown")])
    _seed(client, _payload("r1", "Ride", -84, moving_time=4200))
    put_segments(client, "r1", "device", [(3600, 0.65, "warmup"), (600, 0.95, "warmup")])

    def types() -> list[list[str]]:
        ref = week(client)["days"][1]["workouts"][0]["activity"]["profile"]
        det = client.get("/api/activities/r1").json()["segments"]["device"]
        return [[p["type"] for p in x] for x in (listed(client)["r1"]["profile"], ref, det)]

    assert types() == [["warmup", "cooldown"]] * 3
    _put(client, "r1", "device", 1, "rest")
    assert types() == [["warmup", "rest"]] * 3


def watts(seconds: int, low: int, high: int, type_: str = "interval") -> dict[str, Any]:
    target = {"kind": "power", "mode": "absolute", "low": low, "high": high}
    return {
        "kind": "step",
        "type": type_,
        "length": {"unit": "s", "value": seconds},
        "target": target,
    }


def test_paired_comparison(client: TestClient) -> None:
    """spec: activity-analysis / Plan comparison API / Paired comparison"""
    rep = {
        "kind": "repeat",
        "count": 3,
        "steps": [watts(300, 250, 265), step(120, "power", 1, "rest")],
    }
    add(client, steps=[step(600, "power", 2, "warmup"), rep, step(300, "power", 1, "cooldown")])
    _seed(client, _payload("r1", "Ride", -84, moving_time=2400))
    put_segments(client, "r1", "device", [(600, 0.65, "warmup")] * 8)
    plan = client.get("/api/activities/r1").json()["plan"]
    assert plan["workout_name"] == "Sweet spot" and plan["source"] == "device"
    assert [s["type"] for s in plan["steps"]] == ["warmup"] + ["interval", "rest"] * 3 + [
        "cooldown"
    ]
    assert plan["steps"][1]["target"] == "250-265w" and plan["steps"][2]["target"] == "Z1"
    assert len(plan["step_scores"]) == 8 and plan["planned_duration_s"] == 600 + 3 * 420 + 300
    assert plan["planned_load"] > 0


def test_approximate_comparison(client: TestClient) -> None:
    """spec: activity-analysis / Plan comparison API / Approximate comparison"""
    add(client, steps=[step(300, "power", 2)] * 8)
    _seed(client, _payload("r1", "Ride", -84, moving_time=2400))
    put_segments(client, "r1", "device", [(800, 0.65, "warmup")] * 3)
    put_segments(client, "r1", "detected", [(480, 0.65, "warmup")] * 5)
    plan = client.get("/api/activities/r1").json()["plan"]
    assert len(plan["steps"]) == 8 and plan["planned_duration_s"] == 2400
    assert plan["source"] is None and plan["step_scores"] is None


def test_no_comparison_without_a_match(client: TestClient) -> None:
    """spec: activity-analysis / Plan comparison API / No comparison without a match"""
    _seed(client, _payload("r1", "Ride", -84, moving_time=4200))
    assert client.get("/api/activities/r1").json()["plan"] is None
    add(client, steps=[])
    assert client.get("/api/activities/r1").json()["plan"] is None


def test_step_without_duration_has_no_score(client: TestClient) -> None:
    """spec: activity-analysis / Plan comparison API (a step without duration has no score)"""
    dist = {**watts(0, 200, 210), "length": {"unit": "m", "value": 1000}}
    dist["target"] = {"kind": "pace", "mode": "zone", "low": 2}  # no pace zones for a ride
    add(client, steps=[step(600, "power", 2), dist])
    _seed(client, _payload("r1", "Ride", -84, moving_time=600))
    put_segments(client, "r1", "device", [(600, 0.65, "warmup"), (120, 0.9, "interval")])
    plan = client.get("/api/activities/r1").json()["plan"]
    assert plan["step_scores"] is not None
    assert plan["step_scores"][1] is None and plan["step_scores"][0] is not None
