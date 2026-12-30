import json
import logging
import time
from collections.abc import Iterator
from typing import Any

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from jwt.algorithms import RSAAlgorithm

from app.core.config import Settings
from app.main import create_app

HOST = "runtime.example.com"
ISSUER = "https://team.cloudflareaccess.com"
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
FORBIDDEN = {"detail": "Access denied"}
MCP_HEADERS = {"Accept": "application/json, text/event-stream"}
LIST_TOOLS = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}


def token(key: rsa.RSAPrivateKey = KEY, kid: str = "k1", **claims: Any) -> dict[str, str]:
    body = {"iss": ISSUER, "aud": ["ui"], "exp": int(time.time()) + 600, **claims}
    body = {k: v for k, v in body.items() if v is not None}
    encoded = jwt.encode(body, key, algorithm="RS256", headers={"kid": kid})
    return {"Cf-Access-Jwt-Assertion": encoded}


@pytest.fixture
def fetched(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    """The addresses keys were asked for; Cloudflare's answer is one key."""
    urls: list[str] = []

    def fetch(self: jwt.PyJWKClient) -> dict[str, Any]:
        urls.append(self.uri)
        jwk = json.loads(RSAAlgorithm.to_jwk(KEY.public_key()))
        return {"keys": [jwk | {"kid": "k1", "use": "sig"}]}

    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", fetch)
    return urls


@pytest.fixture
def prod(settings: Settings) -> Settings:
    return settings.model_copy(
        update={
            "env": "prod",
            "public_host": HOST,
            "access_team": "team",
            "access_aud": "ui, mcp",
        }
    )


@pytest.fixture
def remote(prod: Settings, fetched: list[str]) -> Iterator[TestClient]:
    with TestClient(create_app(prod), base_url=f"https://{HOST}") as c:
        yield c


@pytest.mark.parametrize("aud", ["ui", "mcp"])
def test_signed_in_user(remote: TestClient, fetched: list[str], aud: str) -> None:
    """spec: remote-access / Login before the service / Signed-in user"""
    headers = token(aud=[aud])
    assert remote.get("/api/health", headers=headers).status_code == 200
    assert "index" in remote.get("/planner", headers=headers).text
    assert fetched == [f"{ISSUER}/cdn-cgi/access/certs"]  # then from the cache


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/"),
        ("GET", "/robots.txt"),
        ("GET", "/api/health"),
        ("GET", "/api/activities"),
        ("POST", "/api/sync"),
        ("POST", "/mcp"),
        ("GET", "/openapi.json"),
        ("GET", "/api/calendar-address"),
        ("POST", "/api/calendar-address"),
        ("POST", "/api/calendar/x.ics"),
        ("GET", "/api/calendar"),
        ("GET", "//api/calendar/x.ics"),
    ],
)
def test_no_token(remote: TestClient, method: str, path: str) -> None:
    """spec: remote-access / Login before the service / No token
    spec: calendar-feed / Secret feed address / Read-only"""
    r = remote.request(method, f"https://{HOST}{path}")
    assert (r.status_code, r.json()) == (403, FORBIDDEN)


@pytest.mark.parametrize(
    "headers",
    [
        pytest.param(token(exp=int(time.time()) - 60), id="expired"),
        pytest.param(token(exp=None), id="no expiry"),
        pytest.param(token(OTHER_KEY), id="another key"),
        pytest.param(token(kid="k2"), id="unknown key id"),
        pytest.param(token(iss="https://other.cloudflareaccess.com"), id="another team"),
        pytest.param(token(aud=["other"]), id="another application"),
        pytest.param({"Cf-Access-Jwt-Assertion": "nonsense"}, id="not a token"),
        pytest.param(
            {
                "Cf-Access-Jwt-Assertion": jwt.encode(
                    {"iss": ISSUER, "aud": "ui", "exp": 9999999999},
                    "x" * 32,
                    headers={"kid": "k1"},
                )
            },
            id="another algorithm",
        ),
    ],
)
def test_wrong_token(remote: TestClient, headers: dict[str, str]) -> None:
    """spec: remote-access / Login before the service / Wrong token"""
    r = remote.get("/api/health", headers=headers)
    assert (r.status_code, r.json()) == (403, FORBIDDEN)


@pytest.mark.parametrize("host", ["localhost:8421", "127.0.0.1:8420", "[::1]:8420"])
def test_local_request(remote: TestClient, host: str) -> None:
    """spec: remote-access / Login before the service / Local request
    spec: service-operations / Health endpoint / Container health check"""
    assert remote.get("/api/health", headers={"Host": host}).status_code == 200


def test_signing_keys_unavailable(prod: Settings, monkeypatch: pytest.MonkeyPatch) -> None:
    """spec: remote-access / Login before the service / Signing keys unavailable"""

    def fail(self: jwt.PyJWKClient) -> None:
        raise jwt.PyJWKClientConnectionError("down")

    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", fail)
    with TestClient(create_app(prod), base_url=f"https://{HOST}") as c:
        assert c.get("/api/health", headers=token()).status_code == 503


@pytest.mark.parametrize("path", ["/", "/api/health", "/mcp", "/api/calendar/x.ics"])
def test_hostname_published_too_early(settings: Settings, path: str) -> None:
    """spec: remote-access / Closed without configuration / Hostname published too early"""
    app = create_app(settings.model_copy(update={"env": "prod"}))
    with TestClient(app, base_url=f"https://{HOST}") as c:
        assert c.get(path).status_code == 403
        assert c.get(path, headers=token()).status_code == 403


@pytest.mark.parametrize("host", ["evil.example", "localhost.evil.example", f"x.{HOST}", "[", ""])
def test_unknown_host(remote: TestClient, host: str) -> None:
    """spec: remote-access / Closed without configuration / Unknown host"""
    for headers in ({}, token()):
        assert remote.get("/api/health", headers=headers | {"Host": host}).status_code == 403


def test_mcp_public_host(remote: TestClient) -> None:
    """spec: mcp-server / Accepted hosts and origins / Public host"""
    headers = MCP_HEADERS | token(aud=["mcp"])
    r = remote.post("/mcp", json=LIST_TOOLS, headers=headers)
    assert r.status_code == 200
    local = remote.post("/mcp", json=LIST_TOOLS, headers=MCP_HEADERS | {"Host": "localhost:8420"})
    assert r.json()["result"]["tools"] == local.json()["result"]["tools"] != []


def test_mcp_foreign_origin_under_the_public_host(remote: TestClient) -> None:
    """spec: mcp-server / Accepted hosts and origins / Foreign origin"""
    headers = MCP_HEADERS | token()
    for origin, status in ((f"https://{HOST}", 200), ("https://evil.example", 403)):
        r = remote.post("/mcp", json=LIST_TOOLS, headers=headers | {"Origin": origin})
        assert r.status_code == status


def test_calendar_app_without_a_login(remote: TestClient) -> None:
    """spec: calendar-feed / Secret feed address / Calendar app without a login"""
    path = remote.get("/api/calendar-address", headers=token()).json()["path"]
    r = remote.get(path)
    assert r.status_code == 200 and r.text.startswith("BEGIN:VCALENDAR")


def test_refusals_do_not_log_the_token(
    remote: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    """spec: service-operations / No secrets in the logs (Access token)"""
    headers = token(OTHER_KEY)
    with caplog.at_level(logging.DEBUG):
        remote.get("/api/health", headers=headers)
    assert "invalid Access token (InvalidSignatureError)" in caplog.text
    assert headers["Cf-Access-Jwt-Assertion"] not in caplog.text
