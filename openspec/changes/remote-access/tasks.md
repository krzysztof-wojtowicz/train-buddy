# Tasks

## 1. Closed by default

- [x] 1.1 Add `TB_PUBLIC_HOST`, `TB_ACCESS_TEAM` and `TB_ACCESS_AUD` to the settings and `.env.example` (all or none, D2); verify with tests that a partial set stops the start and names what is missing
- [x] 1.2 Add the guard of D1 in front of every route; verify with tests named after the `remote-access` scenarios, using a key made in the test and no network: valid, missing, expired, wrong key, wrong team, wrong application, unknown host, not configured, keys unavailable, localhost, and frontend, API and `/mcp` paths
- [x] 1.3 Allow the public host and origin in the MCP server; verify with tests that a client with a token lists the tools under the public host and that foreign hosts and origins are still refused, in development too

## 2. Calendar address

- [x] 2.1 Add the `calendar_address` table with its migration, the feed at `/api/calendar/<secret>.ics` and `GET`/`POST /api/calendar-address`, and remove `/api/calendar.ics` (D5); verify with tests for the spec's scenarios, including that reading or replacing the address without a token is refused, and update `backend/app/db/README.md`
- [x] 2.2 Keep the secret out of the access log (D6); verify with a test for the current and a wrong address
- [x] 2.3 Change the Calendar card: address from the server, replacing with a second press, new text, failed load; verify with page tests

## 3. Frontend behind a login

- [x] 3.1 Tell signed out from offline and show the sign-in button (D7); verify with tests for a redirect, a 401, a network failure and a recovery, and check the look on a phone width
- [x] 3.2 Request the manifest with cookies; verify with a test
- [x] 3.3 Show the connector address or the local command on the Claude card; verify with page tests for both hosts

## 4. Tunnel and guide

- [x] 4.1 Add the `tunnel` service (D8) and its two lines in `.env.example`; verify with file-level tests that it is in a profile, pinned, and that the app is still published on loopback only, and with `docker compose config` with and without the profile
- [x] 4.2 Write the README guide in the order of the design's migration plan, with the checks from outside, the service token fallback and how to close access; replace the tailnet texts in Notifications, Connect Claude, Calendar subscription and Deployment; verify `grep -rniE "tailnet|tailscale" README.md frontend/src` finds only the note that remote access replaces it
- [x] 4.3 Remove `remote-access` from `openspec/ROADMAP.md`; verify only `garmin-export-history` remains

## 5. Final check

- [x] 5.1 Run the production image locally with made-up Access settings: localhost and the container health check answer, a public host name without a token gets 403, the calendar address works without one, and no log line holds the secret
- [x] 5.2 Run all quality gates from `CLAUDE.md` after the last edit; verify they pass

## Workflow follow-up

- User: release, then set up Cloudflare and the tunnel by the README guide and run its checks from outside.
- User: install the app at the new address on the iPhone (login, icon, notifications), subscribe to the calendar, add the connector in Claude.
- If the connector or the icon fails: apply the fallback of D4 or D9.
