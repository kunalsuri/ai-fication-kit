<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# docs/dev/: the project's memory

A new session, human or AI, knows nothing about the last one. This folder is what remains. Keep it short. Start at
[the index](index.md).

| File | What it holds |
| --- | --- |
| [index.md](index.md) | How the parts fit, and one line for each page |
| [decisions.md](decisions.md) | What the owner decided and why. Binding |
| [backlog.md](backlog.md) | One row for each open problem or idea |
| [log.md](log.md) | One line for each event, newest last |
| [specs/](specs/README.md) | The plan for work in progress |
| [lessons-learnt/](lessons-learnt/launchpad-golden-standard.md) | What we learned from earlier work. History, not rules |

## Rules

1. Write nothing here during the work, except your spec. At the end, use
   [the ledger pass](../../.agents/skills/ledger-pass/SKILL.md).
2. An agent adds log lines and Progress lines without asking. Backlog and decisions change only after the owner agrees.
3. Never change an old decision. Set its status to `superseded` and add a new entry.
4. Nothing outside this folder names an ID such as a decision number. Code and pages give the reason in words, because an ID
   tells a reader nothing.
5. Name a function or a heading, never a line number.

## Forms

- **Decision:** `## D-01: title`, then the lines `Status:` (`accepted` or `superseded`), `Decided:` (YYYY-MM-DD) and
  `Why:`. Add the same ID, status and title to the table at the top. Numbers have no gaps.
- **Backlog:** `| ID | Status | Area | What | Where | Found by | Ref |`. Status is `open`, `doing`, `done` or `wontfix`. Area is
  `starter`, `tools`, `docs`, `ci` or `evidence`. Where is a path, with a function or heading if that helps. A `done` or
  `wontfix` row needs a Ref. An ID is never used again: advance the counter on the page.
- **Log:** `- [YYYY-MM-DD] kind | what happened`. Kinds: `build`, `decide`, `repair`, `release`, `wip` (stopped before the
  end: name the branch and the next step).
