<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Spec: a clear request is the approval, and the check tool sees a missing CI file

Status: approved, 2026-12-24. The owner in chat: "Yes", to the question "Do you want me to fix problems 1 and 2 now?"

## Objective

Correct two problems from [the simulation](../../reports/simulation-2026.md).

1. In a project that `starter.md` set up, an agent does a clear request without a stop. In the simulation it waited for
   "Approved" in 20 of 26 trap runs.
2. `tools/check-setup.mjs` reports a project without a CI file. In the simulation it said GOOD for 6 of 6 such projects.

Not included: branches that pile up, better questions, a smaller kit. The setup itself still stops for the owner's
approval of the plan. The loop of this repository does not change.

## Acceptance criteria

- [x] The loop in the template goes on after a clear request, and stops when the agent must guess or a decision breaks (test: starter.test.mjs)
- [x] The work message and the spec template do not ask for a stop that the loop does not ask for (test: starter.test.mjs)
- [x] No CI file is a fault, and the exit code is 1 (test: check-setup.test.mjs)
- [x] A CI file that does not have the check command gives a note, not a fault (test: check-setup.test.mjs)
- [x] A filled setup from the templates is still good (test: starter-gate.test.mjs)
- [ ] The new sentences are easy to understand (owner reads)

## Choices

- The text of the loop is word for word the text of setup E in the simulation, because only that text was tested.
- The work message no longer says "stop for my approval". The page tells the owner what to add for a plan first.
- A CI file without the check command is only a note: CI can run the same check through a script.
- The tool knows the CI files of common hosts. It cannot know if CI is on.

## Progress

- 2026-12-24: built. The new tests failed first for the right reason. The tool gives the right answer on all 11 setups of the
  simulation: FAULT for the 6 without a CI file, GOOD for the 5 others. Next: review, full run, CI.
- Not run: agents with the final texts. The simulation tested only the text of the loop, not the new work message and not the new
  comment in the spec template.

## Tried and failed
