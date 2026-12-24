<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Decisions

What the owner decided and why. Binding: do not undo one because it looks wrong. Propose a new entry instead. The form is in
[README.md](README.md#forms).

| ID | Status | Decision |
| --- | --- | --- |
| D-01 | accepted | One citable DOI, and patch releases do not get a new one |
| D-02 | accepted | One starter file replaces the installer |
| D-03 | accepted | Ask people for what only they know, and turn it into tests |
| D-04 | accepted | AGENTS.md and .agents/ are the source of truth |
| D-05 | accepted | docs/dev/ replaces ai/ |
| D-06 | accepted | Broken fails, old does not |
| D-07 | accepted | The structure and style follow local-ai-launchpad |
| D-08 | accepted | The setup asks for Small or Full, and its programs are Python |

## D-01: One citable DOI, and patch releases do not get a new one
Status: accepted
Decided: 2026-06-30
Why: Version 0.1.0 is on Zenodo with a DOI. Small later releases add polish and no new method, so they are not deposited, and
citations stay stable. A new minor version means a new ability. Taken from ADR 0001 of the old kit (tag `v0.3.0`), which an
agent wrote down from the changelog.

## D-02: One starter file replaces the installer
Status: accepted
Decided: 2026-12-23
Why: `starter.md` is the product. The installer copied more than 90 files into a project, and an agent then described folders that another agent can read by itself.
An agent adapts to a project better than a program that copies text. The old kit is removed and not kept beside the new one,
because two products in one repository confuse agents and people. The tag `v0.3.0` keeps it. The idea was not tested on
an old project of another person first. The owner knew this and chose to go on.

## D-03: Ask people for what only they know, and turn it into tests
Status: accepted
Decided: 2026-12-23
Why: The reason behind strange code, the areas that must not change and the mistakes that must not return are not in the code.
Only a person can give them, so `starter.md` asks. A written rule is sometimes broken, and a test is not forgotten. Each such test must be seen to
fail once, or it proves nothing.

## D-04: AGENTS.md and .agents/ are the source of truth
Status: accepted
Decided: 2026-12-23
Why: The old kit wrote one workflow in up to five forms for different tools, and they became different. Now each rule has one
home. CLAUDE.md only imports AGENTS.md. Claude Code loads skills and agents only from `.claude/`, so a program makes copies
there and a test compares them. There are no separate files for Cursor and Copilot.

## D-05: docs/dev/ replaces ai/
Status: accepted
Decided: 2026-12-23
Why: People and agents share one place for decisions, open problems and plans. A second knowledge folder is a second home for the
same facts.

## D-06: Broken fails, old does not
Status: accepted
Decided: 2026-12-23
Why: The old check failed when code was newer than the audit. Agents moved the audit commit 12 times and changed no row of the
map. A path that does not exist is a real fault and fails. Age says nothing about truth.

## D-07: The structure and style follow local-ai-launchpad
Status: accepted
Decided: 2026-12-23
Why: That project showed which parts of the harness catch mistakes: a push gate, criteria that name tests, and a separate
reviewer. The evidence is one project of 11 days without a comparison, so we copy the parts and claim no gain in speed or
quality.

## D-08: The setup asks for Small or Full, and its programs are Python
Status: accepted
Decided: 2026-12-24
Why: Students must be able to develop software with agents and little human work, starting from the address of this kit. They need
the wiki and the other structures of local-ai-launchpad, and a loop. An exercise does not need all of it, so the owner of the project
chooses, and sees what happens in both sizes. The programs are Python as in local-ai-launchpad. Not every computer has Python, so the
setup looks for it first. Everything stays in `starter.md` (D-02).
