"""Record anonymized intervals.icu fixtures into tests/fixtures/intervals/.

Run once by hand with credentials in the environment or backend/.env:
    PYTHONPATH=. uv run python scripts/record_intervals_fixtures.py [--dynamics|--athlete]
Add `--dynamics` to record only streams_run_dynamics.json (newest Garmin run, extra channels),
`--athlete` to record only athlete.json (sport settings).
This is the only code outside tests that talks to the network.
"""

import json
import sys
from copy import deepcopy
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import httpx

BASE_URL = "https://intervals.icu/api/v1"
OUT_DIR = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "intervals"
FAKE_ORIGIN = (52.0, 21.0)
MAX_SAMPLES = 120
STREAM_TYPES = "time,latlng,altitude,distance,heartrate,watts,cadence,velocity_smooth"
DYNAMICS_TYPES = (
    f"{STREAM_TYPES},grade_smooth,stance_time,stance_time_balance,"
    "vertical_oscillation,vertical_ratio,step_length"
)
DYNAMICS_SAMPLES = 300
TEXT_KEYS = {"name", "description", "comments", "external_id", "device_name", "athlete_name"}
# Identifying values seen in real payloads; nulled (the activity `id` is kept).
NULL_KEYS = {
    "power_meter_serial",
    "gear",
    "attachments",
    "route_id",
    "strava_id",
    "oauth_client_name",
    "icu_athlete_id",
    "paired_event_id",
    "icu_chat_id",
}


def _shift(lat: float, lng: float, origin: tuple[float, float]) -> tuple[float, float]:
    return FAKE_ORIGIN[0] + lat - origin[0], FAKE_ORIGIN[1] + lng - origin[1]


def anonymize_activity(activity: dict[str, Any], n: int) -> dict[str, Any]:
    """Replace free text and null identifying fields; the activity id is kept."""
    out = deepcopy(activity)
    for key in TEXT_KEYS & out.keys():
        if out[key]:
            out[key] = f"{key} {n}"
    for key in NULL_KEYS & out.keys():
        out[key] = None
    return out


def anonymize_streams(
    streams: list[dict[str, Any]], max_samples: int = MAX_SAMPLES
) -> list[dict[str, Any]]:
    """Truncate to max_samples and shift the track so its first point is the fake origin."""
    out = deepcopy(streams)
    origin: tuple[float, float] | None = None
    for s in out:
        s["data"] = s["data"][:max_samples]
        if s.get("data2") is not None:
            s["data2"] = s["data2"][:max_samples]
        if s["type"] == "latlng" and s["data"]:
            origin = (s["data"][0], s["data2"][0])
            pairs = [_shift(a, b, origin) for a, b in zip(s["data"], s["data2"], strict=True)]
            s["data"], s["data2"] = [p[0] for p in pairs], [p[1] for p in pairs]
    return out


ATHLETE_KEYS = ("types", "ftp", "lthr", "threshold_pace", "hr_zones", "power_zones", "pace_zones")


def anonymize_athlete(athlete: dict[str, Any]) -> dict[str, Any]:
    """Keep only the thresholds and zones per sport type; everything else identifies the person."""
    return {
        "sportSettings": [
            {k: e.get(k) for k in ATHLETE_KEYS} for e in athlete.get("sportSettings") or []
        ]
    }


def _get(client: httpx.Client, path: str, **params: str) -> Any:
    r = client.get(path, params=params)
    r.raise_for_status()
    return r.json()


def main() -> None:
    from app.core.config import Settings

    s = Settings()
    if not s.sync_configured or s.intervals_api_key is None:
        raise SystemExit("Set TB_INTERVALS_ATHLETE_ID and TB_INTERVALS_API_KEY first.")
    today = date.today()
    window = {"oldest": str(today - timedelta(days=30)), "newest": str(today)}
    athlete = f"/athlete/{s.intervals_athlete_id}"
    auth = httpx.BasicAuth("API_KEY", s.intervals_api_key.get_secret_value())
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with httpx.Client(base_url=BASE_URL, auth=auth, timeout=30) as client:
        if "--athlete" in sys.argv:
            out = OUT_DIR / "athlete.json"
            out.write_text(json.dumps(anonymize_athlete(_get(client, athlete)), indent=1) + "\n")
            print(f"Wrote {out}. Review it for personal data before committing.")
            return
        activities = _get(client, f"{athlete}/activities", **window)
        if "--dynamics" in sys.argv:
            runs = [
                a
                for a in activities
                if str(a.get("type", "")).endswith("Run")
                and "latlng" in (a.get("stream_types") or [])
                and a.get("source") == "GARMIN_CONNECT"
            ]
            if not runs:
                raise SystemExit("No Garmin run with GPS in the last 30 days.")
            run = max(runs, key=lambda a: a["start_date"])
            raw = _get(client, f"/activity/{run['id']}/streams.json", types=DYNAMICS_TYPES)
            out = OUT_DIR / "streams_run_dynamics.json"
            out.write_text(json.dumps(anonymize_streams(raw, DYNAMICS_SAMPLES), indent=1) + "\n")
            print(f"Wrote {out}. Review it for personal data before committing.")
            return

        def has_gps(a: dict[str, Any]) -> bool:
            return "latlng" in (a.get("stream_types") or [])

        picks = {
            "outdoor": next((a for a in activities if has_gps(a) and not a.get("trainer")), None),
            "indoor": next((a for a in activities if not has_gps(a)), None),
            "virtual_ride": next(
                (a for a in activities if a.get("trainer") and a.get("icu_average_watts")), None
            ),
        }
        if missing := [k for k, v in picks.items() if v is None]:
            raise SystemExit(f"No matching activity in the window for: {', '.join(missing)}.")
        files = {
            "activities.json": [anonymize_activity(a, i) for i, a in enumerate(activities)],
            "wellness.json": [
                anonymize_activity(w, i)
                for i, w in enumerate(_get(client, f"{athlete}/wellness", **window)[-3:])
            ],
        }
        for label, act in picks.items():
            assert act is not None
            raw = _get(client, f"/activity/{act['id']}/streams.json", types=STREAM_TYPES)
            files[f"streams_{label}.json"] = anonymize_streams(raw)
    for name, data in files.items():
        (OUT_DIR / name).write_text(json.dumps(data, indent=1) + "\n")
    print(
        f"Wrote {len(files)} files to {OUT_DIR}. Review them for personal data before committing."
    )


if __name__ == "__main__":
    main()
