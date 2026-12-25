<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Log

One line for each event, newest last. The form is in [README.md](README.md#forms). Never edit an old line. Events before
2026-12-23 are in the old work log at tag `v0.3.0` and in Git.

- [2026-12-23] decide | The owner approved [the v0.4 plan](specs/v0.4-starter-and-harness.md): one starter file and a test harness.
- [2026-12-23] repair | A test fixture with a fixed date had expired and made each pull request red. It uses today's date now.
- [2026-12-23] build | Version 0.4: `starter.md`, the harness in `tools/`, `docs/dev/`, new pages; the old kit is removed. Trial and review are in [the evolution file](../reports/evolution-2026.md).
- [2026-12-24] build | [Simulation](../reports/simulation-2026.md) with 278 agent runs on two real projects. The owner's answers keep the rules; the rest of the kit showed no extra benefit in single tasks.
- [2026-12-24] repair | `starter.md`: a clear request is the approval. `tools/check-setup.mjs`: a missing CI file is a fault. Plan: [spec](specs/clear-request-and-ci-check.md).
- [2026-12-24] build | One start message, a way for projects without Git or without code, and a [student guide](../student-guide.md). Trials are in the [spec](specs/student-start.md).
- [2026-12-24] build | A project gets the working style of local-ai-launchpad from only the address of the kit: session summary, push gate, skills, backlog, ruleset. Trials are in the [spec](specs/launchpad-autonomy.md).
- [2026-12-24] build | The setup asks for Small or Full. Full gives the wiki, the records and a loop in Python, as in local-ai-launchpad. Plan: [spec](specs/small-or-full.md). Trial: [evolution file](../reports/evolution-2026.md#the-loop-trial-of-2026-12-24).
- [2026-12-24] build | Tests that find wrong behaviour: small faults, random cases with a fixed seed, comparison with a real `bash`. They found faults in the push gate and in `wiki.py`. Plan: [spec](specs/deep-tests.md). Numbers: [evolution file](../reports/evolution-2026.md#the-deep-tests-of-2026-12-24).
- [2026-12-24] repair | `starter.md`: the loop reads approvals and reviews with and without the examples of a plan or the roadmap. When the two do not agree, it asks or reviews again. Before, such an example could start a build without approval.
- [2026-12-25] build | A project notices when a branch breaks, changes or removes a rule of its owner: `rules.py`, a second CI job that warns, and a warning in `check.py`. Four rounds of independent review found thirteen blocking faults before the merge. Plan: [spec](specs/rule-guard.md).
