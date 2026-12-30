#!/usr/bin/env bash
# Replaces the stored data with a backup and starts the service (README: Restore).
# Usage: scripts/restore-offsite.sh [snapshot], default: latest
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose stop train-buddy
docker compose run --rm -T restore restore "${1:-latest}" --target /
# The replaced database stays as train-buddy.db.old.
docker compose run --rm -T --entrypoint sh restore -euc '
  cd /data
  if [ -f train-buddy.db ]; then mv train-buddy.db train-buddy.db.old; fi
  rm -f train-buddy.db-wal train-buddy.db-shm
  mv backup/train-buddy.db train-buddy.db'
docker compose run --rm -T --no-deps train-buddy python -c '
import sqlite3
result = sqlite3.connect("/data/train-buddy.db").execute("PRAGMA integrity_check").fetchone()[0]
print("integrity_check:", result)
raise SystemExit(result != "ok")'
docker compose up -d train-buddy
