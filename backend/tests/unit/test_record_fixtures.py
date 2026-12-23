import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "record", Path(__file__).parents[2] / "scripts" / "record_intervals_fixtures.py"
)
assert spec and spec.loader
rec = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rec)


def test_anonymize_activity() -> None:
    """Task 1.2 check."""
    a = {"id": "i7", "name": "Home loop", "gear": {"id": "g1"}, "strava_id": "9", "distance": 5}
    out = rec.anonymize_activity(a, 3)
    assert out["id"] == "i7" and out["distance"] == 5
    assert out["name"] == "name 3"
    assert out["gear"] is None and out["strava_id"] is None
    assert a["name"] == "Home loop"


def test_anonymize_streams() -> None:
    """Task 1.2 check."""
    n = 200
    streams = [
        {"type": "watts", "data": list(range(n))},
        {
            "type": "latlng",
            "data": [50.0 + i * 1e-4 for i in range(n)],
            "data2": [19.0 + i * 1e-4 for i in range(n)],
        },
    ]
    out = rec.anonymize_streams(streams)
    assert all(len(s["data"]) == 120 for s in out)
    lat = out[1]
    assert (lat["data"][0], lat["data2"][0]) == (52.0, 21.0)
    assert abs((lat["data"][5] - lat["data"][0]) - 5e-4) < 1e-9
    assert len(streams[0]["data"]) == n


def test_anonymize_edges() -> None:
    """Task 1.2 check."""
    a = rec.anonymize_activity({"id": "i1", "name": None, "description": ""}, 0)
    assert a == {"id": "i1", "name": None, "description": ""}  # nothing invented
    short = [{"type": "watts", "data": [1, 2]}, {"type": "latlng", "data": [], "data2": []}]
    assert rec.anonymize_streams(short) == short  # short and empty streams untouched


def test_anonymize_athlete_keeps_only_settings_fields() -> None:
    """spec: intervals-sync / Athlete sport settings (fixture holds no personal data)"""
    raw = {"id": "i1", "name": "Me", "sportSettings": [{"types": ["Run"], "ftp": 1, "email": "x"}]}
    out = rec.anonymize_athlete(raw)
    assert list(out) == ["sportSettings"]
    assert set(out["sportSettings"][0]) == set(rec.ATHLETE_KEYS)
    assert out["sportSettings"][0]["ftp"] == 1
