#!/usr/bin/env bash
# PostToolUse hook: auto-format the file Claude just edited.
# Silent no-op when the toolchain is not set up yet. Never blocks.
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
file=$(python3 -c 'import json,sys; print(json.load(sys.stdin).get("tool_input",{}).get("file_path",""))' 2>/dev/null)
[ -z "$file" ] || [ ! -f "$file" ] && exit 0

case "$file" in
  "$root"/backend/*.py)
    if [ -f "$root/backend/pyproject.toml" ] && command -v uv >/dev/null; then
      # Format only: `ruff check --fix` would delete an import added in one edit
      # before the next edit uses it. Lint runs in the quality gates instead.
      (cd "$root/backend" && uv run --quiet ruff format "$file" >/dev/null 2>&1)
    fi ;;
  "$root"/frontend/*.ts|"$root"/frontend/*.svelte|"$root"/frontend/*.js|"$root"/frontend/*.css)
    if [ -x "$root/frontend/node_modules/.bin/prettier" ]; then
      "$root/frontend/node_modules/.bin/prettier" --write --log-level silent "$file" >/dev/null 2>&1
    fi ;;
esac
exit 0
