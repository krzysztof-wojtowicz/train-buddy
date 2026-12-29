# Design

## Context

See proposal.md for the motivation. The old name is both a label and an identifier. Some of the identifiers are stored outside the app: event UIDs in calendar apps, `external_id` in intervals.icu, the database file and the Docker volume.

## Goals / Non-Goals

**Goals:**
- One name and one mark wherever a user looks.
- An upgrade needs nothing but a redeploy.

**Non-Goals:**
- Renaming identifiers, the repository or its folder.
- A wordmark in the navigation: `app-shell` / Icon navigation forbids it.

## Decisions

### D1: Rename labels, keep identifiers

| Changes to runtime | Stays |
|---|---|
| `<title>`, manifest `name` and `short_name` | `TB_*` variables |
| fallback notification title in `sw.js` | `train-buddy.db`, volume, Compose service and image |
| `X-WR-CALNAME`, `PRODID` | event UID `workout-<id>@train-buddy` |
| MCP server name and first line of its instructions, FastAPI title | `external_id` `train-buddy-<id>` in intervals.icu |
| `claude mcp add ... runtime ...` in Settings and README | Python package name, GitHub repository, agent and skill files |

A changed UID would duplicate every calendar event, and a changed `external_id` would detach workouts already pushed. The other identifiers would cost a migration that no user can see. Alternative, a full rename: rejected for that cost.

The name is written `runtime` in lower case everywhere, also at the start of a sentence or a title, so labels, the MCP server name and the command agree. An existing `train-buddy` entry in Claude Code keeps working, because the client chooses that name itself.

### D2: The mark

A Run triangle with a cursor on its baseline, in one color: dark (`--on-primary`) on coral (`--primary`). The user picked variant 3 over 7, its inverse: it stands out on any wallpaper and tab bar. The play shape keeps it apart from the author's own `k_` logo, which a `>_` prompt would resemble. The variants are in `logo/`; the first six are compared in `logo/sheet.png`, the two finalists, 3 and 7, in `logo/compare-3-7.png`:

| File | Idea |
|---|---|
| `1-solid.svg` | solid triangle and cursor |
| `2-outline.svg` | outlined triangle |
| `3-coral-tile.svg` | dark mark on a coral tile (**chosen**) |
| `4-stripes.svg` | triangle cut by speed lines |
| `5-button.svg` | a key with a Run sign, then the cursor |
| `6-track.svg` | triangle above a track line |
| `7-coral-on-dark.svg` | variant 3 with inverted colors: coral mark on the page background |

### D3: One SVG source, PNGs made once

The chosen SVG becomes `favicon.svg`. `icon-192.png` and `icon-512.png` are rendered from it once with headless Chrome and committed, under their present names. No build step or image dependency: the icon changes about never.

The tile is full-bleed without rounded corners, because platforms apply their own mask. The mark stays inside the maskable safe zone (a centered circle of 80% of the width), so one file serves `any maskable`.

Hex colors in the SVG are literal: a favicon cannot read the CSS tokens.

### D4: Apple touch icon

The layout links `icon-192.png` as `apple-touch-icon`, so an iPhone gets the icon even when it does not read the manifest.

## Risks / Trade-offs

- [Installed apps keep the old name or icon] -> remove the app from the home screen and add it again. Do it once, after the move to the final address, which needs a new install anyway.
- [Two names in the repo confuse a reader] -> one sentence in `README.md` and `CLAUDE.md` says that `train-buddy` remains as the internal identifier.
