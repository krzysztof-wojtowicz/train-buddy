# Tasks

Work on the branch `change/rebrand-runtime`. Read the design decisions named in each heading.

## 1. Logo and icons (D2, D3, D4)

- [x] 1.1 Copy the variant the user picked (default `logo/3-coral-tile.svg`) to `frontend/src/lib/assets/favicon.svg`. Verify: the browser tab shows it at `npm run dev`
- [x] 1.2 Render `icon-192.png` and `icon-512.png` from it with headless Chrome. Verify: the files are 192x192 and 512x512, and the mark is inside the safe zone when cropped to a circle (app-shell / Installable web app / Masked icon, manual)
- [x] 1.3 Link the `apple-touch-icon` in the layout. Verify with a layout test

## 2. Name in the frontend (D1)

- [x] 2.1 Page title, manifest `name` and `short_name`, fallback title in `sw.js`, command on the Claude card. Tests: app-shell / Product name (all), and the manifest name. Verify with FE gates

## 3. Name in the backend (D1)

- [x] 3.1 Calendar name and `PRODID`. Tests: calendar-feed / Calendar name (both; the UID and `external_id` tests stay unchanged). Verify with their test files
- [x] 3.2 MCP server name and guidance, FastAPI title. Tests: mcp-server / Server name. Verify with BE gates

## 4. Docs (D1)

- [x] 4.1 `README.md` and `CLAUDE.md` call the product runtime and say that `train-buddy` remains the internal identifier; purpose line of the sport-catalog spec. Verify: `git grep -ni "train-buddy" -- ':!openspec/changes'` finds only what D1 keeps

## 5. Final check

- [x] 5.1 All gates of CLAUDE.md and `openspec validate rebrand-runtime --strict` pass after the last edit

## Workflow follow-up

- Archive with the openspec-archive-change skill.
- After the move to the final address, the user installs the PWA there and checks its name and icon (app-shell / Installable web app / Add to home screen, manual).
