import json
from collections.abc import Callable
from datetime import date
from pathlib import Path

import httpx
import pytest
from pydantic import SecretStr

from app.integrations.garmin import GarminAuthError, GarminClient, GarminError

FIXTURES = Path(__file__).parents[1] / "fixtures" / "garmin"
KEY, TOKEN = "key-SECRET", "token-SECRET-0123456789"
DAYS = date(2029, 12, 5), date(2030, 1, 1)


def fixture(name: str) -> httpx.Response:
    return httpx.Response(200, json=json.loads((FIXTURES / f"{name}.json").read_text()))


def client(
    seen: list[httpx.Request], answer: Callable[[httpx.Request], httpx.Response]
) -> GarminClient:
    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return answer(request)

    return GarminClient(
        SecretStr(KEY), httpx.MockTransport(handle), monotonic=lambda: 0.0, sleep=lambda s: None
    )


def ok(r: httpx.Request) -> httpx.Response:
    if r.method == "POST":
        return httpx.Response(200, text=TOKEN)  # plain text, like the recorded token.txt
    return fixture("maxmet" if "maxmet" in r.url.path else "hrv")


def test_recorded_answers_parse() -> None:
    """spec: garmin-sync / Daily Garmin metrics / First run (recorded answers)"""
    seen: list[httpx.Request] = []
    c = client(seen, ok)
    met, hrv = c.max_met(*DAYS), c.hrv(*DAYS)
    assert any(e.generic and not e.cycling for e in met)
    assert any(e.cycling and not e.generic for e in met)
    assert all(h.baseline and h.baseline.balancedLow for h in hrv)
    assert [r.method for r in seen] == ["POST", "GET", "GET"]  # one token for both
    assert seen[0].headers["authorization"] == f"ApiKey {KEY}"
    assert seen[1].headers["authorization"] == f"Bearer {TOKEN}"
    assert seen[1].url.path.endswith("/maxmet/daily/2029-12-05/2030-01-01")


def test_requests_are_a_second_apart() -> None:
    """spec: garmin-sync / Daily Garmin metrics / First run (request pacing, design D5)"""
    sleeps: list[float] = []
    c = GarminClient(
        SecretStr(KEY), httpx.MockTransport(ok), monotonic=lambda: 5.0, sleep=sleeps.append
    )
    c.hrv(*DAYS)
    assert sleeps == [1.0]


def test_no_content_is_no_data() -> None:
    """spec: garmin-sync / Daily Garmin metrics / No data"""

    def answer(r: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text=TOKEN) if r.method == "POST" else httpx.Response(204)

    assert client([], answer).hrv(*DAYS) == []


def test_token_expired() -> None:
    """spec: garmin-sync / Garmin access tokens / Token expired"""
    seen: list[httpx.Request] = []
    tokens = iter(["old-token-0123456789abc", "new-token-0123456789abc"])
    refused = {"Bearer old-token-0123456789abc"}
    expired = False

    def answer(r: httpx.Request) -> httpx.Response:
        if r.method == "POST":
            return httpx.Response(200, text=next(tokens))
        if expired and r.headers["authorization"] in refused:
            return httpx.Response(401)
        return fixture("hrv")

    c = client(seen, answer)
    assert c.hrv(*DAYS)
    expired = True
    assert c.hrv(*DAYS)
    assert [r.method for r in seen] == ["POST", "GET", "GET", "POST", "GET"]
    assert seen[-1].headers["authorization"] == "Bearer new-token-0123456789abc"


@pytest.mark.parametrize(("token", "data"), [(401, 200), (403, 200), (200, 401)])
def test_key_rejected(token: int, data: int) -> None:
    """spec: garmin-sync / Garmin access tokens / Key rejected"""

    def answer(r: httpx.Request) -> httpx.Response:
        if r.method == "POST":
            return httpx.Response(token, text=TOKEN)
        return httpx.Response(data, json=[])

    with pytest.raises(GarminAuthError, match="Garmin key rejected or expired"):
        client([], answer).max_met(*DAYS)


def test_refused_stored_token_is_exchanged_once() -> None:
    """spec: garmin-sync / Garmin access tokens / Key rejected"""
    seen: list[httpx.Request] = []
    data = iter([200])

    def answer(r: httpx.Request) -> httpx.Response:
        if r.method == "POST":
            return httpx.Response(200, text=TOKEN)
        return httpx.Response(next(data, 401), json={"hrvSummaries": []})

    c = client(seen, answer)
    c.hrv(*DAYS)
    with pytest.raises(GarminAuthError):
        c.hrv(*DAYS)
    assert [r.method for r in seen] == ["POST", "GET", "GET", "POST", "GET"]


@pytest.mark.parametrize(
    "answer",
    [
        httpx.Response(429, text=TOKEN),
        httpx.Response(500, text=KEY),
        httpx.Response(200, text=f"<html>{KEY}"),
        httpx.Response(200, json={"hrvSummaries": KEY}),
    ],
)
def test_errors_hold_no_secret(answer: httpx.Response) -> None:
    """spec: garmin-sync / Garmin key from local configuration / Key stays secret"""

    def handle(r: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text=TOKEN) if r.method == "POST" else answer

    with pytest.raises(GarminError) as e:
        client([], handle).hrv(*DAYS)
    assert "SECRET" not in str(e.value)
    assert e.value.__cause__ is None


@pytest.mark.parametrize("body", ["", "<html>SECRET</html>", '{"error": "SECRET"}'])
def test_bad_token_answer(body: str) -> None:
    """spec: garmin-sync / Garmin key from local configuration / Key stays secret"""
    with pytest.raises(GarminError, match="Garmin sent no access token"):
        client([], lambda r: httpx.Response(200, text=body)).hrv(*DAYS)


def test_network_error() -> None:
    """spec: garmin-sync / Garmin key from local configuration / Key stays secret"""

    def boom(r: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError(f"Illegal header value ApiKey {KEY}", request=r)

    with pytest.raises(GarminError, match="ConnectError") as e:
        client([], boom).hrv(*DAYS)
    assert "SECRET" not in str(e.value)
    assert e.value.__suppress_context__  # a traceback would not quote the header
