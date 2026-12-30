# Proposal

## Why

The repository is public and the app is about to run on a server with real keys and health data. Before that, two things need settling: that no secret is already in the git history (so far only a pattern search says so), and that keys, data and backups cannot get into git or into an agent's context by accident.

## What Changes

- Scan the whole git history once with `gitleaks`, and record the result in this change.
- Give the user a command that checks whether the exact keys from their `backend/.env` ever appeared in the history. It prints counts only, never the keys.
- Ignore in git what is not ignored today:
  - `backup-*/`: the upgrade steps in the README copy the whole data directory to `./backup-<date>` inside the repository, so `git add .` would stage the database.
  - `.env.*` variants such as `.env.prod`, except `.env.example`.
  - SQLite files (`*.db`, `*.db-wal`, `*.db-shm`) outside `data/`.
- Deny Claude Code reading `.env` files and `data/` directories at any depth. The rules now name `./.env` and `./data/**`, while the real files are `backend/.env` and `backend/data/`.

Out of scope: rewriting history, removing fixtures or the commit e-mail (they stay public, decided 2026-12-29), a pre-commit hook or CI scan (GitHub push protection is on).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. The app behaves the same, so the change sets `skip_specs: true`.

## Impact

- `.gitignore`, `.claude/settings.json`, `.gitleaksignore` (new, one false positive).
- `gitleaks` is installed on the developer's Mac with Homebrew; the project gains no dependency.
- No app code, API or database change.
