from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.domain.sports import resolve_sport

REQUIRED = {
    "run", "trail_run", "ride", "indoor_ride", "swim", "padel",
    "disc_golf", "strength", "mobility", "orienteering", "other",
}  # fmt: skip


def _sports(client: TestClient) -> dict[str, dict]:  # type: ignore[type-arg]
    return {s["key"]: s for s in client.get("/api/sports").json()}


def test_catalog_available_after_first_start(client: TestClient) -> None:
    """spec: sport-catalog / Built-in sport catalog / Catalog available after first start"""
    sports = _sports(client)
    assert REQUIRED <= sports.keys()
    assert all(s["name"] and s["family"] for s in sports.values())


def test_indoor_ride_attributes(client: TestClient) -> None:
    """spec: sport-catalog / Sport attributes / Indoor ride attributes"""
    s = _sports(client)["indoor_ride"]
    assert s["indoor"] is True and s["has_gps"] is False


def test_orienteering_attributes(client: TestClient) -> None:
    """spec: sport-catalog / Sport attributes / Orienteering attributes"""
    s = _sports(client)["orienteering"]
    assert s["indoor"] is False and s["has_gps"] is True


def test_catalog_stable_across_upgrades(client: TestClient) -> None:
    """spec: sport-catalog / Built-in sport catalog / Catalog is stable across upgrades"""
    # Restarting runs migrations again; records referencing sport keys stay valid.
    client.put("/api/sport-mappings/intervals.icu/Run", json={"sport_key": "trail_run"})
    with Session(client.app.state.engine) as s, s.begin():  # type: ignore[attr-defined]
        resolve_sport(s, "intervals.icu", "Kitesurf")
    before = client.get("/api/sport-mappings").json()
    with TestClient(client.app):
        pass
    after = client.get("/api/sport-mappings").json()
    assert after == before
    keys = _sports(client).keys()
    by_type = {m["external_type"]: m for m in after}
    assert by_type["Run"]["sport_key"] == "trail_run" and by_type["Kitesurf"]["auto"] is True
    assert {m["sport_key"] for m in after} <= keys


def test_known_external_type(client: TestClient) -> None:
    """spec: sport-catalog / External type mapping / Known external type"""
    with Session(client.app.state.engine) as s, s.begin():  # type: ignore[attr-defined]
        assert resolve_sport(s, "intervals.icu", "VirtualRide") == "indoor_ride"


def test_unknown_external_type_recorded(client: TestClient) -> None:
    """spec: sport-catalog / External type mapping / Unknown external type"""
    with Session(client.app.state.engine) as s, s.begin():  # type: ignore[attr-defined]
        assert resolve_sport(s, "intervals.icu", "Kitesurf") == "other"
    row = next(
        m for m in client.get("/api/sport-mappings").json() if m["external_type"] == "Kitesurf"
    )
    assert row["sport_key"] == "other" and row["auto"] is True


def test_user_overrides_mapping(client: TestClient) -> None:
    """spec: sport-catalog / External type mapping / User overrides a mapping"""
    r = client.put("/api/sport-mappings/intervals.icu/Kitesurf", json={"sport_key": "swim"})
    assert r.status_code == 200 and r.json()["auto"] is False
    client.put("/api/sport-mappings/intervals.icu/Run", json={"sport_key": "trail_run"})
    with Session(client.app.state.engine) as s, s.begin():  # type: ignore[attr-defined]
        assert resolve_sport(s, "intervals.icu", "Run") == "trail_run"
        assert resolve_sport(s, "intervals.icu", "Kitesurf") == "swim"


def test_override_with_unknown_sport_rejected(client: TestClient) -> None:
    """spec: sport-catalog / External type mapping / User overrides a mapping"""
    r = client.put("/api/sport-mappings/intervals.icu/Run", json={"sport_key": "nope"})
    assert r.status_code == 422


def test_resolve_unknown_is_idempotent_and_keeps_override(client: TestClient) -> None:
    """spec: sport-catalog / External type mapping / Unknown external type"""
    with Session(client.app.state.engine) as s, s.begin():  # type: ignore[attr-defined]
        assert resolve_sport(s, "intervals.icu", "Żeglarstwo") == "other"
        assert resolve_sport(s, "intervals.icu", "Żeglarstwo") == "other"
    rows = [
        m for m in client.get("/api/sport-mappings").json() if m["external_type"] == "Żeglarstwo"
    ]
    assert len(rows) == 1
    client.put("/api/sport-mappings/intervals.icu/Żeglarstwo", json={"sport_key": "swim"})
    with Session(client.app.state.engine) as s, s.begin():  # type: ignore[attr-defined]
        assert resolve_sport(s, "intervals.icu", "Żeglarstwo") == "swim"


def test_put_mapping_validation(client: TestClient) -> None:
    """spec: sport-catalog / External type mapping / User overrides a mapping (edge: bad body)"""
    assert client.put("/api/sport-mappings/x/y", json={}).status_code == 422
    assert client.get("/api/sport-mappings").status_code == 200


def test_ride_kinds(client: TestClient) -> None:
    """spec: sport-catalog / Built-in sport catalog / Ride kinds"""
    s = _sports(client)
    assert (s["ride"]["name"], s["mtb_ride"]["name"], s["gravel_ride"]["name"]) == (
        "Road ride",
        "MTB ride",
        "Gravel ride",
    )
    assert all(
        s[k]["family"] == "ride" and s[k]["has_gps"] for k in ("ride", "mtb_ride", "gravel_ride")
    )
    y = s["yoga"]
    assert (y["name"], y["family"], y["indoor"], y["has_gps"]) == ("Yoga", "gym", True, False)


def test_winter_sports(client: TestClient) -> None:
    """spec: sport-catalog / Winter sports / Read the catalog"""
    s = _sports(client)
    for k in ("ice_skating", "nordic_ski"):
        assert s[k]["family"] == "winter" and s[k]["has_gps"] and not s[k]["indoor"]
    assert (s["ice_skating"]["name"], s["nordic_ski"]["name"]) == ("Ice skating", "Nordic ski")
