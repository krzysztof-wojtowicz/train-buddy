#!/usr/bin/env bash
# Consistent backup of the database and raw/ tree while the service runs.
# Usage: scripts/backup.sh <data_dir> <dest_dir>
set -euo pipefail
src=${1:?data dir}; dest=${2:?destination dir}
mkdir -p "$dest"
rm -f "$dest/train-buddy.db.tmp"  # VACUUM INTO refuses to overwrite; keep the old backup until it succeeds
sqlite3 "$src/train-buddy.db" "VACUUM INTO '$dest/train-buddy.db.tmp'"
mv "$dest/train-buddy.db.tmp" "$dest/train-buddy.db"
mkdir -p "$dest/raw"
[ ! -d "$src/raw" ] || cp -R "$src/raw/." "$dest/raw/"
echo "Backup written to $dest"
