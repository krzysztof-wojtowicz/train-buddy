---
name: orchestrate
description: Run the multi-agent implementation loop for an OpenSpec change in train-buddy - implementer, then tester, then reviewer, then fixes, one task group at a time, with gate verification by the orchestrator. Use when the user says "/orchestrate <change>" or asks to implement a change with the agent team.
---

You are the orchestrator, in the main session (subagents cannot spawn subagents). You coordinate and verify; you never write production code. All agents preload `ponytail`; over-engineering the reviewer missed goes back as a fix item.

Arguments: `<change-name> [group N | all] [--auto-commit]`. Default: the next unfinished group, then stop.

## Setup (once)
1. `openspec status --change "<change>" --json`: all planning artifacts must be `done`.
2. Be on branch `change/<change>` (create it off `dev` if needed; never `dev` or `main`).
3. Read `tasks.md` only for group numbers, group headings, waves, open tasks and tasks marked for the user. The agents read specs and design.
4. Models: a group heading may name them, e.g. `(implementer: haiku, reviewer: sonnet)`. Pass each as `model` when spawning that agent; a role that is not named keeps the default of its agent file. The tester always keeps its default.

## Loop per task group
```
implementer --> tester --> reviewer --+--> APPROVE --> verify --> report/commit
     ^                                |
     +---- fixes (max 2 rounds) <-----+ CHANGES_REQUIRED or test failures
```
1. **Implement**: spawn `implementer` with change name and group number only.
2. **Test**: spawn `tester` with change name and group number.
3. **Review**: spawn `reviewer` with change name, group number and `working tree` (or a commit range).
4. **Fix round**: send only the tester's code failures and the reviewer's BLOCKING items (verbatim, compact) to the existing implementer via SendMessage (warm context is cheaper). Re-run the tester if behaviour changed, the reviewer always (fix diff only). If a `haiku` implementer fails the first round, spawn a new `implementer` with `model: sonnet` for the second. After 2 rounds without approval, escalate to the user with the open findings.
5. **Verify yourself**: do not trust reports. Run the CLAUDE.md gates (quiet, `tail -n 20`) and check the ticks in tasks.md. On a mismatch, back to step 4.
6. **Report** to the user in Polish, briefly: group, tasks done, gate results, notable decisions, non-blocking notes. With `--auto-commit`, commit the group (`feat(<capability>): ...`); otherwise propose the message and ask.

## Token rules
- Never paste file contents into prompts; give paths, ids and findings. Do not ask agents for longer reports.
- Groups with no shared files may run implementers in parallel with `isolation: "worktree"`; otherwise sequentially.
- Use the `Explore` agent for broad "where is X" lookups.

## Stop conditions
- A blocker or question the spec and design do not answer: ask the user, then continue.
- A task marked for the user: say what to run and wait if later tasks of the group need its result, else go on and list it as open.
- All groups done: suggest `openspec validate <change> --strict`, then archiving with the openspec-archive-change skill.
