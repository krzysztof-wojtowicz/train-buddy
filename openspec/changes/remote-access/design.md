# Design

## Context

Read in the code and in the Cloudflare and Claude docs on 2026-12-30:

- The API has no protection. Compose publishes the app on `127.0.0.1:8420` only. The domain's DNS is on Cloudflare.
- The MCP library already checks host and origin; by default it allows localhost only and takes other hosts through `TransportSecuritySettings`.
- Access adds a signed token (`Cf-Access-Jwt-Assertion`, RS256) to each request it lets through. Its keys are at `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs` and rotate every 6 weeks.
- An Access application for a longer path takes precedence and inherits nothing. A "public path override" opens one path of an application; it needs no separate Bypass application.
- Access **Managed OAuth** lets an OAuth client such as Claude log in through the same policies. The docs name MCP servers as a use and require the server to validate the Access token. Reading a service token from the `Authorization` header is documented only through the API or CLI, not the dashboard.
- Access sessions last at most one month.
- An expired session answers `fetch` with a redirect to another origin, which the browser reports like a network failure.
- `sw.js` never touches `/api/` and passes a redirected page load through, so the login works with it.

Not tested: Claude with Managed OAuth or a service token, and logging in inside the installed app on an iPhone.

## Goals / Non-Goals

**Goals:** closed by default, even after a mistake in the Cloudflare dashboard; no secret or login code of our own except the calendar address; the update command on the Pi stays the same.

**Non-Goals:** several users, roles, rate limiting, access without Cloudflare.

## Decisions

**D1. The app checks the Access token itself.** A small ASGI guard runs before every route. In production (`TB_ENV=prod`):

| Host | Path | Result |
| --- | --- | --- |
| localhost, 127.0.0.1, ::1 | any | pass |
| public host | GET `/api/calendar/...` | pass (the secret decides) |
| public host | any other | valid token, otherwise 403; 503 when the keys cannot be loaded |
| anything else | any | 403 |

So a hostname published before Access works shows nothing. Development is unchanged: it listens on localhost. The check uses PyJWT's `PyJWKClient` (RS256 only, audience, issuer, expiry), in a worker thread because it may fetch keys. Alternative: `cloudflared`'s "Protect with Access"; its docs do not say how it treats a public path or whether the dashboard offers it, and it would protect only as long as the tunnel is set up right.

**D2. Settings.** `TB_PUBLIC_HOST`, `TB_ACCESS_TEAM` and `TB_ACCESS_AUD` (comma-separated, one per application), all or none. The MCP server gets the public host and its `https://` origin added to its allowed lists.

**D3. Two Access applications.** One for the whole host (one e-mail address, one month, public path `/api/calendar/*`), one for `/mcp` with Managed OAuth. OAuth changes how an application answers clients that are not signed in, so it stays off the UI, whose expired-session detection depends on that answer.

**D4. Managed OAuth first, service token as the fallback.** This swaps the order in the roadmap. Claude logs in as the user, there is no long-lived secret to store, and it is a switch in the dashboard. The redirect address allowed is `https://claude.ai/api/mcp/auth_callback`. If Claude cannot connect this way: a service token in `Authorization`, set through Cloudflare's API. The app needs no change, because both end in the same Access token. The cost is signing in again when the grant expires.

**D5. Feed address.** `GET /api/calendar/<secret>.ics`, with the secret from `secrets.token_urlsafe(32)` in a one-row table `calendar_address`, created on first use like the notification key, so a backup keeps it. Compared in constant time, sent with `Cache-Control: no-store` so that a replaced address is not served from a cache. The UI reads it with `GET /api/calendar-address` and replaces it with `POST /api/calendar-address`; these must not sit under `/api/calendar/`, which is public. The button confirms by a second press, like deleting an event.

**D6. Logs.** A filter on the access log replaces what follows `/api/calendar/`. The guard logs the reason of a refusal, never the token.

**D7. Signed out.** The health poll uses `redirect: 'manual'`. An `opaqueredirect` response or a 401 means signed out, a failure means offline. The button reloads the page, which Access turns into the login. No automatic redirect, because a form may hold unsaved text.

**D8. Tunnel in Compose.** Service `tunnel`, image `cloudflare/cloudflared` at a pinned version (newest today: 2026.12.2, has arm64), `restart: unless-stopped`, in a Compose profile. `.env` holds `COMPOSE_PROFILES=tunnel` and `TUNNEL_TOKEN`, so `docker compose up -d --build` keeps being the only command. The tunnel is managed in the dashboard and points to `http://train-buddy:8420`; adding the route creates the DNS record.

**D9. The iPhone icon.** If iOS asks for `/icon-192.png` without cookies and gets no icon, the icon becomes a second public path in both Access and the guard. It is not opened in advance.

## Risks / Trade-offs

- [Claude cannot connect through Managed OAuth] → the fallback in D4; the rest of the change works without it.
- [Claude sends an `Origin` header of its own site, which `/mcp` refuses as foreign] → the log says "Invalid Origin header"; then allow exactly that origin.
- [The calendar address leaks] → only planned workouts are readable; replace it in Settings.
- [Login in the installed iPhone app opens a separate browser sheet that does not share the session] → checked on the phone; not known before that.
- [`tailscale serve` to the app stops working, because its host name is not localhost] → remote access replaces it; the README says so. SSH forwarding still works.
- [Cloudflare or the tunnel is down] → the app is still reachable through SSH forwarding.
- [Wrong `Host` override in the tunnel route, e.g. `localhost`] → would switch off the app's own check, leaving only Access; the README says not to set it.

## Migration Plan

1. Release the code. Nothing changes for a local user except the calendar address and other host names.
2. In Cloudflare: Zero Trust, then both applications. Then `.env` on the Pi, then the tunnel, and the public route last.
3. From outside: without a login no page, API answer or MCP answer; the calendar address works; the old one gives 404.
4. App on the phone, notifications, calendar, connector.

Rollback: delete the public route in the dashboard, which closes the address at once. The migration only adds a table.
