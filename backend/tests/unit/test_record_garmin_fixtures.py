import importlib.util
import json
from collections.abc import Callable
from datetime import date
from pathlib import Path

import httpx
import pytest

spec = importlib.util.spec_from_file_location(
    "record_garmin", Path(__file__).parents[2] / "scripts" / "record_garmin_fixtures.py"
)
assert spec and spec.loader
rec = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rec)

KEY, TOKEN = "key-SECRET", "token-SECRET"
TODAY = date(2026, 3, 15)
TOKEN_ANSWER = {"access_token": TOKEN, "expires_in": 86400, "scope": None, "userId": 777}
VO2 = {"calendarDate": "2026-03-14", "vo2MaxPreciseValue": 50.0, "vo2MaxValue": 50}
MAXMET = [{"userId": 777, "generic": {**VO2, "fitnessAge": 30}, "cycling": None}]
HRV = {
    "userProfilePk": 777,
    "hrvSummaries": [
        {
            "calendarDate": "2026-03-14",
            "weeklyAvg": 60,
            "lastNightAvg": None,
            "status": "BALANCED",
            "feedbackPhrase": "HRV_BALANCED_7",
            "deviceId": 777,
            "baseline": {"balancedLow": 50, "balancedUpper": 70, "markerValue": 0.4},
        }
    ],
}


def garmin(
    seen: list[httpx.Request], **answers: Callable[[httpx.Request], httpx.Response]
) -> httpx.Client:
    default: dict[str, Callable[[httpx.Request], httpx.Response]] = {
        "token": lambda r: httpx.Response(200, json=TOKEN_ANSWER),
        "maxmet": lambda r: httpx.Response(200, json=MAXMET),
        "hrv": lambda r: httpx.Response(200, json=HRV),
    }
    default.update(answers)

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        path = request.url.path
        name = "token" if path.endswith("/token") else "maxmet" if "maxmet" in path else "hrv"
        return default[name](request)

    return httpx.Client(base_url=rec.BASE_URL, transport=httpx.MockTransport(handle))


def run(client: httpx.Client, out: Path, sleeps: list[float] | None = None) -> None:
    log = sleeps if sleeps is not None else []
    rec.record(client, KEY, TODAY, out, sleep=log.append, factor=1.1)


def test_fixtures_hold_only_redacted_allowlisted_fields(tmp_path: Path) -> None:
    """spec: garmin-sync / Garmin key from local configuration / Key stays secret"""
    seen: list[httpx.Request] = []
    sleeps: list[float] = []
    run(garmin(seen), tmp_path, sleeps)

    files = {p.name: p.read_text() for p in tmp_path.iterdir()}
    everything = "".join(files.values())
    for leak in ("SECRET", "777", "userId", "userProfilePk", "deviceId", "2026-"):
        assert leak not in everything
    assert json.loads(files["token.json"]) == {
        "access_token": "REDACTED",
        "expires_in": 0,
        "scope": None,
    }
    day = "2029-12-31"  # yesterday stays yesterday
    assert json.loads(files["maxmet.json"]) == [
        {
            "generic": {"calendarDate": day, "vo2MaxPreciseValue": 55.0, "vo2MaxValue": 55},
            "cycling": None,
        }
    ]
    assert json.loads(files["hrv.json"]) == {
        "hrvSummaries": [
            {
                "calendarDate": day,
                "weeklyAvg": 66,
                "lastNightAvg": None,
                "status": "BALANCED",
                "baseline": {"balancedLow": 55, "balancedUpper": 77},
            }
        ]
    }
    assert seen[0].method == "POST" and seen[0].headers["authorization"] == f"ApiKey {KEY}"
    assert [r.headers["authorization"] for r in seen[1:]] == [f"Bearer {TOKEN}"] * 2
    assert seen[1].url.path.endswith("/maxmet/daily/2026-02-16/2026-03-15")  # 28 days
    assert sleeps == [1.0, 1.0]  # between the three requests


@pytest.mark.parametrize(
    "answer",
    [
        httpx.Response(200, text="bare.token-SECRET_0123456789\n"),
        httpx.Response(200, json="bare.token-SECRET_0123456789"),
    ],
    ids=["text", "json-string"],
)
def test_bare_token(tmp_path: Path, answer: httpx.Response) -> None:
    """spec: garmin-sync / Garmin key from local configuration / Key stays secret"""
    seen: list[httpx.Request] = []
    (tmp_path / "token.json").write_text("{}")
    run(garmin(seen, token=lambda r: answer), tmp_path)
    assert (tmp_path / "token.txt").read_text() == "REDACTED\n"
    assert not (tmp_path / "token.json").exists()
    assert seen[-1].headers["authorization"] == "Bearer bare.token-SECRET_0123456789"
    assert "SECRET" not in "".join(p.read_text() for p in tmp_path.iterdir())

    run(garmin([]), tmp_path)  # a rerun with the other kind of answer
    assert not (tmp_path / "token.txt").exists()
    assert (tmp_path / "token.json").exists()


def test_walks_back_in_windows_until_there_is_data(tmp_path: Path) -> None:
    """spec: garmin-sync / Daily Garmin metrics / No data"""
    seen: list[httpx.Request] = []

    def hrv(r: httpx.Request) -> httpx.Response:
        first = r.url.path.endswith("/2026-03-15")
        return httpx.Response(204) if first else httpx.Response(200, json=HRV)

    run(garmin(seen, hrv=hrv), tmp_path)
    assert seen[-1].url.path.endswith("/daily/2026-01-19/2026-02-15")


@pytest.mark.parametrize(
    ("name", "answer", "message"),
    [
        ("token", httpx.Response(401, text=KEY), "401 for the token"),
        ("maxmet", httpx.Response(429, text=TOKEN), "429 for VO2 max"),
        ("hrv", httpx.Response(500, text=TOKEN), "500 for HRV"),
        (
            "hrv",
            httpx.Response(200, html=f"<html>{TOKEN}"),
            'HRV is not JSON .Content-Type text/html, 18 bytes, starts with "<": yes',
        ),
        ("maxmet", httpx.Response(200, text=TOKEN), 'VO2 max is not JSON.*"<": no'),
        (
            "token",
            httpx.Response(200, html=f"<html>{TOKEN}</html>"),
            'token is not JSON .Content-Type text/html, 25 bytes, starts with "<": yes',
        ),
        ("token", httpx.Response(200), 'Content-Type none, 0 bytes, starts with "<": no'),
        ("token", httpx.Response(200, text=f"{TOKEN}-long-enough\nsecond"), "not JSON"),
        ("token", httpx.Response(200, json=f"no {TOKEN} here, spaces"), "not JSON"),
        ("hrv", httpx.Response(204), "No HRV data"),
        ("token", httpx.Response(200, json={"jwt": TOKEN}), "No access token.*jwt"),
        ("hrv", httpx.Response(200, json={"hrvSummaries": TOKEN}), "hrvSummaries"),
    ],
)
def test_failure_writes_nothing_and_keeps_secrets(
    tmp_path: Path, name: str, answer: httpx.Response, message: str
) -> None:
    """spec: garmin-sync / Garmin key from local configuration / Key stays secret"""
    out = tmp_path / "garmin"
    with pytest.raises(SystemExit, match=message) as e:
        run(garmin([], **{name: lambda r: answer}), out)
    assert "SECRET" not in str(e.value)
    assert not out.exists()


def test_network_error_message_has_no_details(tmp_path: Path) -> None:
    """spec: garmin-sync / Garmin key from local configuration / Key stays secret"""

    def boom(r: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError(KEY, request=r)

    with pytest.raises(SystemExit, match="ConnectError") as e:
        run(garmin([], token=boom), tmp_path / "garmin")
    assert "SECRET" not in str(e.value)


def test_missing_key(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    """spec: garmin-sync / Garmin key from local configuration / No key"""
    monkeypatch.chdir(tmp_path)  # no .env
    monkeypatch.delenv("TB_GARMIN_API_KEY", raising=False)
    with pytest.raises(SystemExit, match="TB_GARMIN_API_KEY"):
        rec.main()
