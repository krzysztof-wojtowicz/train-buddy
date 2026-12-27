"""Record anonymized Garmin Personal API fixtures into tests/fixtures/garmin/.

Run once by hand with TB_GARMIN_API_KEY in the environment or backend/.env:
    PYTHONPATH=. uv run python scripts/record_garmin_fixtures.py
Only allowlisted fields are written; dates are moved and values rescaled.
"""

import json
import random
import re
import time
from collections.abc import Callable
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import httpx

from app.core.config import Settings
from app.integrations.garmin import BARE_TOKEN, BASE_URL, TOKEN_PATH

OUT_DIR = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "garmin"
FAKE_TODAY = date(2030, 1, 1)
WINDOW_DAYS, WINDOWS = 28, 13  # a year back at most
TOKEN_NAMES = ("access_token", "accessToken", "token")
TOKEN_FIELDS = {*TOKEN_NAMES, "token_type", "tokenType", "expires_in", "expiresIn", "scope"}

VO2 = {"calendarDate": "date", "vo2MaxPreciseValue": "number", "vo2MaxValue": "number"}
MAXMET = [{"generic": VO2, "cycling": VO2}]
HRV = {
    "hrvSummaries": [
        {
            "calendarDate": "date",
            "weeklyAvg": "number",
            "lastNightAvg": "number",
            "status": "enum",
            "baseline": {"balancedLow": "number", "balancedUpper": "number"},
        }
    ]
}


def scrub(
    value: Any, schema: Any, shift: timedelta, factor: float, dropped: set[str], at: str
) -> Any:
    """Keep the fields in `schema`; nulls and types stay. Errors name the field, never a value."""
    rest = (shift, factor, dropped)
    if value is None:
        return None
    if isinstance(schema, dict) and isinstance(value, dict):
        dropped.update(value.keys() - schema.keys())
        return {k: scrub(v, schema[k], *rest, f"{at}.{k}") for k, v in value.items() if k in schema}
    if isinstance(schema, list) and isinstance(value, list):
        return [scrub(v, schema[0], *rest, f"{at}[]") for v in value]
    if schema == "number" and type(value) in (int, float):
        scaled = value * factor
        return round(scaled) if isinstance(value, int) else round(scaled, 1)
    if schema == "date" and isinstance(value, str) and re.fullmatch(r"\d{4}-\d\d-\d\d", value):
        return str(date.fromisoformat(value) - shift)
    if schema == "enum" and isinstance(value, str) and re.fullmatch(r"[A-Z_]+", value):
        return value
    raise SystemExit(f"Unexpected answer at {at} ({type(value).__name__}). Nothing written.")


def _send(
    client: httpx.Client, method: str, path: str, auth: str, what: str, bare: bool = False
) -> Any:
    """The parsed JSON, None for 204, or with `bare` a token sent as text or a JSON string.

    Messages hold no body or exception text; of the headers only the media type.
    """
    try:
        r = client.request(method, path, headers={"Authorization": auth})
    except (httpx.HTTPError, UnicodeError) as e:
        raise SystemExit(
            f"Request for {what} failed ({type(e).__name__}). Nothing written."
        ) from None
    if r.status_code == 204:
        return None
    if r.status_code != 200:
        raise SystemExit(f"Garmin answered {r.status_code} for {what}. Nothing written.")
    try:
        data = r.json()
    except ValueError:
        data = r.text.strip()
    else:
        if not (bare and isinstance(data, str)):
            return data
    if bare and BARE_TOKEN.fullmatch(data):
        return data
    media = r.headers.get("content-type", "none").split(";")[0].strip()
    markup = "yes" if r.text.lstrip().startswith("<") else "no"
    raise SystemExit(
        f"The answer for {what} is not JSON (Content-Type {media}, {len(r.content)} bytes, "
        f'starts with "<": {markup}). Nothing written.'
    )


def record(
    client: httpx.Client,
    key: str,
    today: date,
    out_dir: Path,
    sleep: Callable[[float], None] = time.sleep,
    factor: float | None = None,
) -> None:
    factor = factor or random.uniform(0.85, 1.15)
    shift = today - FAKE_TODAY
    dropped: set[str] = set()

    answer = _send(client, "POST", TOKEN_PATH, f"ApiKey {key}", "the token", bare=True)
    files: dict[str, str] = {}
    if isinstance(answer, str):
        token = answer
        files["token.txt"] = "REDACTED"
    else:
        fields: dict[str, Any] = answer if isinstance(answer, dict) else {}
        token = next((fields[n] for n in TOKEN_NAMES if fields.get(n)), None)
        if not isinstance(token, str):
            names = ", ".join(sorted(fields)) or "none"
            raise SystemExit(f"No access token in the answer. Fields: {names}. Nothing written.")
        dropped.update(fields.keys() - TOKEN_FIELDS)
        redacted = {
            k: None if v is None else "REDACTED" if isinstance(v, str) else type(v)()
            for k, v in fields.items()
            if k in TOKEN_FIELDS
        }
        files["token.json"] = json.dumps(redacted, indent=1)

    for name, what, path, schema in (
        ("maxmet", "VO2 max", "/metrics-service/metrics/maxmet/daily", MAXMET),
        ("hrv", "HRV", "/hrv-service/hrv/daily", HRV),
    ):
        end = today
        for _ in range(WINDOWS):
            start = end - timedelta(days=WINDOW_DAYS - 1)
            sleep(1.0)
            raw = _send(client, "GET", f"{path}/{start}/{end}", f"Bearer {token}", what)
            data = scrub(raw, schema, shift, factor, dropped, name)
            if data and (name == "maxmet" or data.get("hrvSummaries")):
                files[f"{name}.json"] = json.dumps(data, indent=1)
                break
            end = start - timedelta(days=1)
        else:
            seen = ", ".join(sorted(dropped)) or "none"
            raise SystemExit(f"No {what} data in a year. Other fields: {seen}. Nothing written.")

    out_dir.mkdir(parents=True, exist_ok=True)
    for file, content in files.items():
        (out_dir / file).write_text(content + "\n")
    for stale in {"token.json", "token.txt"} - files.keys():
        (out_dir / stale).unlink(missing_ok=True)
    # Names only: shows whether Garmin uses a field the allowlist misses.
    print(f"Dropped fields: {', '.join(sorted(dropped)) or 'none'}")
    print(f"Wrote {', '.join(files)} to {out_dir}. Review them before committing.")


def main() -> None:
    key = Settings().garmin_api_key
    if not key:
        raise SystemExit("Set TB_GARMIN_API_KEY in the environment or backend/.env first.")
    with httpx.Client(base_url=BASE_URL, timeout=30) as client:
        record(client, key.get_secret_value(), date.today(), OUT_DIR)


if __name__ == "__main__":
    main()
