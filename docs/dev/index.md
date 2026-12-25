<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Index of docs/dev

Read this first. Where the work stands: `node tools/orient.mjs`. What is known about one file:
`node tools/about.mjs <file>`. The rules for this folder: [README.md](README.md).

## How the parts fit

- [starter.md](../../starter.md) is the product. A user gives it to an agent, and the agent sets up the user's project.
  Nothing else in this repository goes into that project.
- `tools/check-setup.mjs` checks such a project from the outside. It runs that project's own check command and breaks each
  recorded rule on purpose.
- [examples/invoice](../../examples/invoice/README.md) is a small old project with facts that only its owner knows.
- The other tools serve only this repository. `tools/run.mjs` tests and records the tested tree. `tools/gate.mjs` reads the
  record before a push. `tools/orient.mjs` reads it at the start of a session.
- `tools/mutate.mjs` checks the tests: it puts small faults into a copy of a program and lists those that no test sees.
- `tools/spec.mjs` runs the test that each criterion names, so a ticked box always has a passing test behind it.

## Pages

- [Decisions](decisions.md): read the table at the top
- [Backlog](backlog.md)
- [Log](log.md)
- [Specs](specs/README.md). Active: [v0.4](specs/v0.4-starter-and-harness.md), [student start](specs/student-start.md),
  [autonomy](specs/launchpad-autonomy.md), [Small or Full](specs/small-or-full.md),
  [deep tests](specs/deep-tests.md). Draft: [rule guard](specs/rule-guard.md)
- [Lessons from local-ai-launchpad](lessons-learnt/launchpad-golden-standard.md): why the harness looks like this
- [How the kit changed in 2026](../reports/evolution-2026.md)
- [Does the kit work? A simulation](../reports/simulation-2026.md)
