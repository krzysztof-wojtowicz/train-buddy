# Proposal

## Why

The app runs on the Raspberry Pi but is reachable only from the Pi itself, and its API has no protection of its own. It should work on a phone away from home, over HTTPS, and be usable by Claude and by calendar apps, without the app getting accounts or passwords.

## What Changes

- The app is published at `runtime.krzysztofwojtowicz.com` through Cloudflare Tunnel, with Cloudflare Access as the login: one e-mail address, a session of one month. No port is opened on the router or the LAN.
- In production the app itself refuses every request that arrives under a public host without a valid Access token. If Access is missing or misconfigured, the data stays closed.
- `/mcp` also answers under the public host, so Claude on the web, desktop and phone can use it as a custom connector.
- **BREAKING**: the calendar feed moves from `/api/calendar.ics` to a long random address, the only one that needs no login. Settings can replace it, which cuts off everyone who knew the old one. It is kept out of the app's logs.
- An expired session is shown as "signed out" with a sign-in button, not as "offline".
- The web manifest is requested with cookies, so the app can be installed behind the login.
- Settings and the README describe the new addresses instead of the tailnet.

Out of scope: more than one user, access without Cloudflare, alerts when the tunnel is down, importing the Garmin export.

## Capabilities

### New Capabilities

- `remote-access`: how the service is reached from outside and what it refuses.

### Modified Capabilities

- `mcp-server`: accepts the configured public host besides localhost.
- `service-operations`: settings for the public host; the health endpoint needs no login only on the host itself; the tunnel in Compose; secrets kept out of the logs.
- `calendar-feed`: secret, replaceable address; card text.
- `app-shell`: signed-out indicator next to the offline one; installing behind a login.
- `settings`: the Claude card shows the address that fits where the app is opened.

## Impact

- Backend: `main.py`, `core/config.py`, `core/logging.py`, `api/calendar_feed.py`, `mcp/server.py`, a request guard, a migration for the feed address. No new dependency: PyJWT is already used.
- Frontend: `Offline.svelte`, `api.ts`, the Settings page, `+layout.svelte`.
- `compose.yaml`, `.env.example`, `README.md`, `openspec/ROADMAP.md`.
- New container image `cloudflare/cloudflared` on the Pi. Cloudflare decrypts the traffic (accepted earlier).
- The user sets up Zero Trust and the tunnel, then installs the app, turns notifications on, subscribes to the calendar and adds the connector at the new address.
