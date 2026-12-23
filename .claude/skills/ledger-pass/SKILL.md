---
name: ledger-pass
description: Update the project's memory in docs/dev once at the end of the work - log line and spec without asking, backlog and decisions after the owner's answer. Use it as a part of the finish skill, or when the owner asks to record a finding or a decision.
---
<!-- Copy of .agents/skills/ledger-pass/SKILL.md. Do not edit: change the source and run node tools/sync.mjs -->

# Ledger pass

The forms are in [docs/dev/README.md](../../../docs/dev/README.md). Write nothing there during the work, except the spec.

## Part 1. Without asking, before the full test run

1. Run `node tools/spec.mjs docs/dev/specs/<name>.md --write`. It ticks what passes. Never tick a box by hand.
2. Add one Progress line to the spec: date, last check and its result, next step. Write down what failed and why.
3. Add one line to `docs/dev/log.md`. Details belong in the commit.

## Part 2. With the owner, after CI is green

1. List new backlog rows, new decisions, and rows that can close.
2. Ask the owner: **write**, **edit** or **skip**. On skip, write nothing and say so.
3. On write, commit only `docs/dev/`, push, and read CI again.
4. When all criteria of a spec pass and the change is merged, the spec can go. Git keeps it.
