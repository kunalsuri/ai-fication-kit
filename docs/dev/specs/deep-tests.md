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
- [x] `tools/mutate.mjs` puts small faults into a copy of a program and lists each one that no test sees, with file and line. It never writes into the project (test: mutate.test.mjs)
- [x] With `--changed` it takes only the lines that differ from the default branch (test: mutate.test.mjs)
- [x] When the tests are red before any fault, or when no place for a fault is found, it stops with exit code 2 (test: mutate.test.mjs)
- [x] Random shell lines with a fixed seed: each line with which a real `bash` pushes is seen by the push gate (test: properties.test.mjs)
- [x] Random pages with a fixed seed: a synced copy links to the same files as its source, and `spec.mjs` changes only boxes (test: properties.test.mjs)
- [x] Random plans with a fixed seed: `wiki.py` changes only boxes, never in a code block, and a second run changes nothing (test: python-properties.test.mjs)
- [x] Random pushes with a fixed seed: the gate of a project decides as a simple model of its rules does (test: python-properties.test.mjs)
- [x] A skipped or pending test of Mocha, RSpec and CTest is no pass (test: loop.test.mjs)
- [x] The second run of all tests also uses a temporary folder with a space, a quote and a letter that is not ASCII (test: clock.test.mjs)
- [ ] The full run takes no longer than before, measured on the same computer (owner reads)
- [ ] The testing page says when to use each kind of test (owner reads)

## Choices
- Seeds are fixed. A failure prints its seed and its case. `AIKIT_SEED` and `AIKIT_CASES` try more by hand.
- `mutate.mjs` is a tool for the writer and the reviewer, not a gate. Some faults change nothing that a user sees, and a limit in
  percent would invite tests without a purpose.
- The review found that RSpec and Jest repeat the asked name, so a test that does not exist passed. Jest and .NET were added to
  that criterion, because the fault is the same. The .NET line comes from its source text, not from a real run.

## Progress
- [2026-12-24] Measured. Next: build.
- [2026-12-24] Built, reviewed by an agent that did not write it, and its findings corrected. The full run has 275 tests, before 240.
  Three runs of each on the same computer, one after the other: the middle value went from 33.6 to 34.7 seconds. So the
  run is about 1 second slower, and the owner decides about that criterion. Next: the owner reads and merges.
- [2026-12-24] The owner asked if the tests can run in parallel. They did: 3 files at a time on 4 cores. Now 12, because the tests
  mostly wait for other programs. Middle of three runs, one after the other: 35.4 seconds before, 31.8 after. That is more than
  the second that the new tests cost. Two full runs at the same time also passed.

## Tried and failed
- Fewer random cases in the second run of `clock.test.mjs`: three more runs of each showed no gain above the noise. Taken back.
- After the test files ran 12 at a time, one test failed on macOS in CI: it gave an agent session 0.6 seconds, and a busy computer
  was slower. The overload trial on Linux did not show it. The test now has its own clock and does not wait.
