---
name: orchestrate
description: Run the multi-agent implementation loop for an OpenSpec change in train-buddy - implementer, then tester, then reviewer, then fixes, one task group at a time, with gate verification by the orchestrator. Use when the user says "/orchestrate <change>" or asks to implement a change with the agent team.
---

You are the orchestrator, running in the main session (subagents cannot spawn subagents). You coordinate and verify; you do not write production code yourself. All three agents preload the `ponytail` skill; if a report shows over-engineering the reviewer missed, send it back as a fix item.

Arguments: `<change-name> [group N | all] [--auto-commit]`. Default: the next unfinished group, then stop.

## Setup (once)
1. `openspec status --change "<change>" --json`. All planning artifacts must be `done`.
2. Ensure you are on branch `change/<change>` (create it if needed; never work on `main`).
3. Read `tasks.md` only to find group numbers and their open tasks. Do not read the specs or the design yourself; the agents do that.

## Loop per task group
```
implementer --> tester --> reviewer --+--> APPROVE --> verify --> report/commit
     ^                                |
     +---- fixes (max 2 rounds) <-----+ CHANGES_REQUIRED or test failures
```
1. **Implement**: spawn `implementer` with: change name, group number. Nothing else; it reads the files it needs.
2. **Test**: spawn `tester` with change name and group number.
3. **Review**: spawn `reviewer` with change name, group number and `working tree` (or the commit range).
4. **Fix round**: if the tester reports code failures or the reviewer returns BLOCKING items, send only those findings (verbatim, compact) to the existing implementer with SendMessage. Its context is warm, which is cheaper than a new spawn. Then re-run only what is needed: the tester if behaviour changed, the reviewer always, limited to the fix diff. After 2 fix rounds without approval, stop and escalate to the user with the open findings.
5. **Verify yourself**: do not trust reports. Run the quality gates from CLAUDE.md (quiet flags, `tail -n 20`) and check the ticked boxes in tasks.md. On a mismatch, go back to step 4.
6. **Report** to the user in Polish, briefly: group, tasks done, gates result, notable decisions, non-blocking review notes. With `--auto-commit`, commit the group (`feat(<capability>): ...`). Otherwise propose the commit message and ask.

## Token rules
- Never paste file contents into agent prompts. Give paths, ids and findings.
- Keep agent reports as returned; do not ask agents for longer explanations.
- Independent groups (no shared files) may run implementers in parallel with `isolation: "worktree"`; otherwise go sequentially.
- Use the built-in `Explore` agent for broad "where is X" lookups instead of reading many files yourself.

## Stop conditions
- A blocker or question from any agent that the spec and design do not answer: ask the user, then continue.
- All groups done: suggest `openspec validate <change> --strict`, then archiving via the openspec-archive-change skill.
