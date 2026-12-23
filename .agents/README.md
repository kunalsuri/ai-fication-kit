<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# .agents/: the full text for coding agents

Entry point: [AGENTS.md](../AGENTS.md), the short start page. This folder is the source of truth for every tool.
`.claude/skills/` and `.claude/agents/` are copies for Claude Code, made by `tools/sync.mjs`. Never edit a copy.

| Path | What it is | When to read it |
| --- | --- | --- |
| [skills/finish/SKILL.md](skills/finish/SKILL.md) | The one "done" checklist | Before you push or say that a change is finished |
| [skills/review/SKILL.md](skills/review/SKILL.md) | How to review a change that you did not write | When you are the reviewer, or start one |
| [skills/ledger-pass/SKILL.md](skills/ledger-pass/SKILL.md) | Update log, spec, backlog and decisions | Once, at the end of the work |
| [agents/coder.md](agents/coder.md) | Writes one tool or page with its test (Sonnet) | To hand over one criterion |
| [agents/mechanic.md](agents/mechanic.md) | Moves, deletions, links, test runs (Haiku) | To hand over work without judgement |
| [agents/reviewer.md](agents/reviewer.md) | Reviews with fresh eyes and changes nothing (Opus) | After the code is complete |
| [reference/golden-rules.md](reference/golden-rules.md) | The golden rules with their reasons | When a short rule is not clear |
| [reference/testing.md](reference/testing.md) | How to test, and how to spend little test time | Before you write or run tests |
| [reference/ci.md](reference/ci.md) | What CI runs and how to read a failure | When CI is red or you change a workflow |

The table is for people and for tools that do not load skills by themselves. We did not check which tools read
`.agents/skills/` directly.
