# Tasks

## 1. Scan the history

- [x] 1.1 Install `gitleaks` with Homebrew and prove it detects: in a throwaway repository in the scratchpad, commit a made-up key and verify `gitleaks git --redact` reports it with a non-zero exit code
- [x] 1.2 Run `gitleaks git --redact --log-opts="--all"` on this repository; verify the number of commits scanned against `git rev-list --count --all` and explain any difference (e.g. merges)
- [x] 1.3 List every path ever added in the history and verify there is no `.env` (other than `.env.example`), database, backup, key or certificate file
- [x] 1.4 Handle each finding as design.md says, stopping for the user if a key is real; verify that a repeated scan exits 0
- [x] 1.5 Give the user a command that counts the commits containing each `*_API_KEY` value from `backend/.env` without printing the value, first tried on a made-up `.env`; verify the user reports 0 for each key
- [x] 1.6 Record the date, `gitleaks` version, commits scanned and results under "Scan result" in design.md; verify it contains no secret value

## 2. Keep secrets and data out

- [x] 2.1 Extend `.gitignore` with `.env.*`, `!.env.example`, `backup-*/`, `*.db`, `*.db-wal` and `*.db-shm`; verify with `git check-ignore` that `backup-2026-12-30/train-buddy.db`, `backend/.env.prod` and `foo.db` are ignored and `.env.example` is not, and that `git ls-files -ci --exclude-standard` lists nothing
- [x] 2.2 In `.claude/settings.json` replace `Read(./.env)` and `Read(./data/**)` with `Read(**/.env)` and `Read(**/data/**)`; verify the JSON parses, and that in a new session the Read tool is refused for a made-up `.env` and `data/` file in a subdirectory while `.env.example` still opens

## 3. Final check

- [x] 3.1 Run all quality gates from `CLAUDE.md` after the last edit; verify they pass
