# Proposal

## Why

The app is about to be hosted under its own address, and its name ends up in the installed PWA, the calendar subscription and the Claude connector. The final name has to be there first. The current name is a working title, the favicon is the Svelte logo and the app icon is a placeholder square.

## What Changes

- The product is called **runtime**, always in lower case (run + time, and the environment a program runs in) wherever a user sees its name: page title, installed app, notifications without a title, calendar, MCP server, Settings and docs.
- A logo in the app's own coral: a Run button followed by a terminal cursor (`▶_`). It is the favicon, the home-screen icon and the notification icon.
- Internal identifiers keep the old name, so no data, calendar event or pushed workout is lost or duplicated.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: product name; name and icon of the installed app
- `calendar-feed`: name of the subscribed calendar
- `mcp-server`: name the server gives to clients

## Impact

- Frontend: `routes/+layout.svelte`, `routes/settings/+page.svelte`, `lib/assets/favicon.svg`, `static/` (icons, manifest, `sw.js`).
- Backend: `domain/calendar_feed.py`, `mcp/server.py`, title in `main.py`.
- Docs: `README.md`, `CLAUDE.md`, purpose line of `openspec/specs/sport-catalog/spec.md`.
- No migration, no new dependency, no API change.
- An already installed PWA may keep its old name and icon until it is added again. A calendar app may keep the old calendar name.
- Out of scope: hosting, domain and access protection (`openspec/ROADMAP.md`).
