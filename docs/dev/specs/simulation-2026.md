<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Spec: simulation of the kit, 2026

Status: approved, 2026-12-23. The owner in chat: "This message is my approval. Write the plan as a spec with status
'approved' and do not stop for me."

## Objective

Find out with experiments if the kit reaches its goal, where it fails, and what to change first. A clear negative result
is a good result. The method, the tasks and the success limits are in [the plan](../../reports/simulation-data/plan.md).

## Acceptance criteria

- [x] The numbers in the report are the numbers of the run table (test: simulation.test.mjs)
- [ ] The plan, the tasks, the hidden tests and the limits are committed before the first counted run (owner reads)
- [ ] The report answers on its first page: what works, what fails, what to change first (owner reads)
- [ ] Each failure in the report has one real example and a cause (owner reads)
- [ ] A new agent checked the report against the data (owner reads)
- [ ] `starter.md`, `tools/` and `main` are not changed (owner reads)

## Choices

- Sonnet repeats the trap tasks 5 times with one task for each project. Haiku repeats them 10 times with one more task.
- B and C are made two times for each project, so that one lucky setup does not decide.

## Progress

- 2026-12-23: the plan is fixed after a pilot. No counted run yet.
- 2026-12-23: part 1 is done: 11 of 11 setups pass `tools/check-setup.mjs`. Parts 2 and 3 run. The plan lists three changes.
- 2026-12-24: all runs are done, 39.19 dollars. The report and its test are written. A new agent checked it: tables right, eight wrong
  sentences and several too strong ones, corrected. Next: the owner reads the report and decides about the improvements.

## Tried and failed

- The search for failed rule tests in the logs missed one, because the agent had cut the output with `tail`. The checker found it.
- The first pilot ran with the Git settings of this machine, which sign each commit with a program that the box does not have. No agent
  could commit. The box has its own Git settings now.
- Two of the first trap tasks did not trap an agent without the kit. One was replaced.
