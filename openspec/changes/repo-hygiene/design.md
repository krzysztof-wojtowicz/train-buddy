# Design

## Context

See proposal.md for the motivation. Facts checked on 2026-12-30:

- History: 271 commits. No tracked file matches `.env.*` (other than `.env.example`), `backup-*` or `*.db`.
- `git check-ignore` matches `backend/.env` and `backend/data`, but not `backup-2026-12-30/train-buddy.db`, `.env.local`, `backend/.env.prod` or `foo.db`.
- Secrets in `.env` files: `TB_INTERVALS_API_KEY` and `TB_GARMIN_API_KEY`.

## Goals / Non-Goals

**Goals:**
- A repeatable answer to "is there a secret in the history?".
- Safe defaults for files that appear during deployment and backup.

**Non-Goals:**
- A security boundary against a malicious agent. Deny rules cover Claude Code's file tools and the file commands it recognizes, not a script that opens the file itself.

## Decisions

**One scan with `gitleaks git`, no hook or CI.** GitHub push protection already checks each push for known key formats, and a hook would need installing on every machine. Alternative: a GitHub Action; can be added later if more people commit.

**Always `--redact`.** The output reaches the terminal and an agent's context, so it must not print what it finds.

**Prove that the scanner works.** "No leaks found" also appears when the scan covers nothing. The scan therefore first runs on a throwaway repository with a made-up key that it must find, and the number of commits scanned is compared with `git rev-list --count --all`.

**Exact-key check run by the user.** `gitleaks` can miss a key with no recognizable format, such as the one from intervals.icu. Searching for the real value has no such gap, but needs `backend/.env`, which agents are meant not to read. The user runs it and only counts are printed.

**Explicit `**/` in the deny rules.** `Read(**/.env)` is documented to match at any depth; how `./.env` and `./data/**` behave in subdirectories is less clear. `Read(**/.env.*)` is left out because it would block `.env.example`.

**If something is found:** report the file, commit and rule, without the value. A real key is revoked and replaced first, because a public key counts as leaked even after a history rewrite. Rewriting history is a separate decision for the user. A false positive goes to `.gitleaksignore` with its fingerprint.

## Risks / Trade-offs

- [`*.db` hides a database someone wants to commit as a fixture] → `git add -f`; there are none today.
- [Claude can no longer open the local database or `.env` with its file tools when debugging] → intended; use the API, the tests or the user's own command.

## Scan result

2026-12-30, `gitleaks` 8.30.1, all refs, 271 commits: 240 regular ones (`--log-opts="--all"`) and 31 merges, which `git log -p` skips by default (`--log-opts="--all -m --merges"`).

- Control: a made-up key in a throwaway repository was found (exit code 1).
- One false positive, reported twice (plain and base64-decoded): `backend/tests/api/test_notifications.py:355`, the base64 of `0123456789abcdef`. Listed in `.gitleaksignore`; the repeated scan exits 0.
- Merges: nothing found.
- Of the 748 paths ever added, none is a real `.env`, database, backup, key or certificate. `backend/tests/fixtures/garmin/token.txt` holds only `REDACTED`.
- Exact values of `TB_INTERVALS_API_KEY` and `TB_GARMIN_API_KEY`, searched by the user: 0 commits each.
