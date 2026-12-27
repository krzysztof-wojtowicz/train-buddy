# Planned changes

Ideas agreed on but not yet proposed. Turn one into a change with the openspec-propose skill and remove it from this list.

## fix-database-locked
**Problem:** saving something in the app while an intervals.icu sync runs can fail with "database is locked".
**Likely cause:** `make_engine` (`backend/app/db/engine.py`) opens every transaction with a deferred `BEGIN`. A transaction that reads first and then writes cannot get the write lock when the sync has written in between, and SQLite fails at once instead of waiting.
**Done when:** a write during a sync waits and succeeds, with a test that reproduces the conflict.
**Affects:** data-store.

## morning-push
**Goal:** a web push notification in the morning that opens `/today`.
**To decide:** the time and how it is set, what it says (readiness, today's workouts), and what happens when last night's data has not arrived yet.
**Needs:** a service worker push handler, VAPID keys in the server configuration, stored subscriptions and a switch in Settings. On an iPhone, web push works only for the installed PWA over HTTPS.
**Affects:** daily-briefing, app-shell, settings, service-operations.
