<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Spec: tests that find wrong behaviour, not only wrong structure

Status: approved, 2026-12-24 (the owner asked for this work and wrote "I want all the implementations to be done
autonomously")

## Objective
The tests of the kit find wrong behaviour that nobody thought of, give the same result each time, and the full run does not get
slower. Example: a person changes `&&` to `||` in `tools/gate.mjs`. One command then says whether a test sees it.

Not included: a package from npm or PyPI, tests that call a model, a limit in percent that must be reached, new CI jobs.

## What we measured first (2026-12-24, 4 processor cores)
- The full run: 240 tests, 35 seconds. The file `clock.test.mjs` runs all other files a second time, so it decides the time.
- Small faults put into the programs on purpose: the tests missed about one in five of the valid ones in `tools/`.
- 2500 random shell lines, run by a real `bash` and read by the push gate: 695 pushed, and the gate saw all of them.
- Random plans: `wiki.py` ticks a criterion that is only an example in a code block.
- Real runs of Mocha, RSpec and CTest: `wiki.py` ticks a criterion when its test was skipped or is pending.

## Acceptance criteria
- [ ] `tools/mutate.mjs` puts small faults into a copy of a program and lists each one that no test sees, with file and line. It
  never writes into the project (test: mutate.test.mjs)
- [ ] With `--changed` it takes only the lines that differ from the default branch (test: mutate.test.mjs)
- [ ] When the tests are red before any fault, or when no place for a fault is found, it stops with exit code 2 (test: mutate.test.mjs)
- [ ] Random shell lines with a fixed seed: each line with which a real `bash` pushes is seen by the push gate (test: properties.test.mjs)
- [ ] Random pages with a fixed seed: a synced copy links to the same files as its source, and `spec.mjs` changes only
  boxes (test: properties.test.mjs)
- [ ] Random plans with a fixed seed: `wiki.py` changes only boxes, never in a code block, and a second run changes nothing
  (test: python-properties.test.mjs)
- [ ] Random pushes with a fixed seed: the gate of a project decides as a simple model of its rules does (test: python-properties.test.mjs)
- [ ] A skipped or pending test of Mocha, RSpec and CTest is no pass (test: loop.test.mjs)
- [ ] The second run of all tests also uses a temporary folder with a space, a quote and a letter that is not ASCII
  (test: clock.test.mjs)
- [ ] The full run takes no longer than before, measured on the same computer (owner reads)
- [ ] The testing page says when to use each kind of test (owner reads)

## Choices
- Seeds are fixed. A failure prints its seed and its case. `AIKIT_SEED` and `AIKIT_CASES` try more by hand.
- `mutate.mjs` is a tool for the writer and the reviewer, not a gate. Some faults change nothing that a user sees, and a limit in
  percent would invite tests without a purpose.

## Progress
- [2026-12-24] Measured. Next: build.

## Tried and failed
