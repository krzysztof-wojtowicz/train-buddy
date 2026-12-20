import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings


def test_deep_link_to_frontend_route(client: TestClient) -> None:
    """spec: service-operations / Single-process serving / Deep link to a frontend route"""
    r = client.get("/activities")
    assert r.status_code == 200
    assert "index" in r.text


def test_deep_link_to_detail(client: TestClient) -> None:
    """spec: activity-log / Activity detail screen / Deep link to detail (serving)"""
    r = client.get("/activities/i225367243")
    assert r.status_code == 200
    assert "index" in r.text


def test_static_file_served(client: TestClient) -> None:
    """spec: service-operations / Single-process serving / Deep link to a frontend route"""
    assert client.get("/robots.txt").text == "static-file"


def test_unknown_api_route(client: TestClient) -> None:
    """spec: service-operations / Single-process serving / Unknown API route"""
    r = client.get("/api/nope")
    assert r.status_code == 404
    assert r.json() == {"detail": "Not found"}


@pytest.mark.parametrize("method", ["get", "post", "delete"])
@pytest.mark.parametrize("path", ["/api/nope/deeper", "/api/"])
def test_unknown_api_route_edges(client: TestClient, method: str, path: str) -> None:
    """spec: service-operations / Single-process serving / Unknown API route"""
    r = getattr(client, method)(path)
    assert r.status_code == 404
    assert r.headers["content-type"].startswith("application/json")


def test_path_traversal_not_served(client: TestClient, settings: Settings) -> None:
    """spec: service-operations / Single-process serving / Deep link to a frontend route"""
    (settings.static_dir.parent / "secret.txt").write_text("secret")
    r = client.get("/%2e%2e/secret.txt")
    assert "secret" not in r.text


def test_reload_on_planner_route(client: TestClient) -> None:
    """spec: app-shell / Top-level navigation / Reload keeps location"""
    r = client.get("/planner")
    assert r.status_code == 200
    assert "index" in r.text
