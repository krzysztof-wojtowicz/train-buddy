#!/usr/bin/env bash
# Encrypted backup of the running service to the restic repository in .env.backup (README: Backup).
# Keeps 14 daily and 12 monthly copies. Any failure stops the script before old copies are removed.
set -euo pipefail
cd "$(dirname "$0")/.."

# A consistent copy: the live database file may be mid-write.
docker compose exec -T train-buddy python - <<'PY'
import os
import sqlite3

os.makedirs("/data/backup", exist_ok=True)
os.makedirs("/data/raw", exist_ok=True)  # none before the first sync
tmp = "/data/backup/train-buddy.db.tmp"
if os.path.exists(tmp):
    os.remove(tmp)  # VACUUM INTO refuses to overwrite
con = sqlite3.connect("/data/train-buddy.db", timeout=60)
con.execute("VACUUM INTO ?", (tmp,))
con.close()
os.replace(tmp, "/data/backup/train-buddy.db")
PY

restic() { docker compose run --rm -T backup "$@"; }
restic unlock # only locks left by a killed run
restic backup --exclude '*.tmp' /data/backup /data/raw
restic forget --keep-daily 14 --keep-monthly 12 --prune
echo "Backup finished $(date '+%F %T')"
