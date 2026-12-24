<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Spec: Small or Full, and a loop that works without a person

Status: approved, 2026-12-24. The request is the approval. The owner in chat: "I need all the wiki etc ideas from Launchpad. [...]
clearly ask user if this will be a small project or normal mid or large project. Then, we give the option to the user And show what
happens in both options. [...] fully autonomous agentic Software development with limited human interaction They need structures
that will help to run the loops etc." Later on the same day: "Everyone system has python by default, so we will use it. I need all
the structures in place so that anyone can replicate what I did in launchpad".

## Objective

The setup asks one more question first: **Small or Full?** The agent shows what each choice gives and how a week with it looks.

- **Small:** what `starter.md` makes today. One request, one session, one merge.
- **Full:** a repository in the style of local-ai-launchpad. The owner approves a roadmap **one time**. A loop then starts a new
  agent session for each step: write a plan, build a criterion, review, finish. The owner merges **one time** at the end.

Example: Omar plans an app with five features. He chooses Full, answers questions, and approves a roadmap with five rows. He starts
`sh .agents/loop.sh run`. Sessions write plans, build, review each other and keep the wiki true. The loop stops when the work is done,
when it needs Omar, or at the limit of rounds. He reads one report and merges one pull request.

| Part of local-ai-launchpad | In Full |
| --- | --- |
| `index.md`, wiki pages with `sources`, `tests`, `decisions`, `checked_at` | Yes |
| `log.md`, `features.md`, `layout.md`, `roadmap.md`, backlog, decisions, specs | Yes |
| `orient.py` | `.agents/tools/orient.py`, in both sizes |
| `wiki.py`: about, lint, stale, graph, spec `--write` | `.agents/tools/wiki.py`, in both sizes |
| The record of a full test run, and `pre_push_gate.py` | `.agents/tools/check.py`, for each agent and not only Claude Code |
| `.agents/README.md`, `rules/`, `reference/` (golden rules, project, testing, CI, method) | Yes |
| Skills pre-push, ledger-pass, wiki-lint | `finish`, `ledger-pass`, `wiki-lint`, and also `review` and `loop` |
| `D-nn` decisions with an index table, `B-nn` backlog rows with a status | Yes, in both sizes |
| CI, ruleset, pull request template | Yes |
| Issue queue with a worker | The roadmap is the queue and `.agents/tools/loop.py run` is the worker. No GitHub account or database is needed |

Not included: more than one agent at the same time, a merge without the owner, a loop in the cloud on a schedule.

## Design

**One file stays one file.** The part for Full is at the end of `starter.md`, under `## Full size`. The agent reads up to there, and
reads that part only if the owner chooses Full.

**The state is in files, not in a session.** `loop.sh next` reads the plans and the roadmap and prints exactly one line. The first
match wins:

| Line | When |
| --- | --- |
| `BUILD <plan>: <criterion>` | An approved plan has an open criterion |
| `REVIEW <plan>` | All its criteria are ticked, and it has no line `Review: passed` |
| `FINISH <plan>` | The review passed. Wiki, features, layout, log, then `Status: done` |
| `PLAN <feature>` | The roadmap has a row with the status `approved` and no plan |
| `COMMIT` | No work is open, but files are not committed |
| `DELIVER` | Nothing else can be built, and the branch has commits that the default branch does not have |
| `OWNER <question>` | A plan is `blocked` or `draft`, or roadmap rows are only `idea`. Other work goes first |
| `DONE` | Nothing is left |

**`loop.sh run [rounds]`** starts one new agent session for each line, 20 rounds at most by default. It never runs on the default
branch. It stops at `OWNER` and `DONE`, after two rounds without a change, when the same step comes three times, when the agent command fails two times, or
when the file `.agents/STOP` exists. A session has a time limit. Each round is one line in a log in the Git folder. An approved roadmap row is the approval of its plan.

**`loop.sh tick <plan>`** runs the test of each open criterion and ticks what passes. The name must be in the output of the run: a run
of nothing is no pass.

**Python, and one file for the facts of the project** (added after the owner's second message). All programs are Python 3.9 or newer,
standard library only, in `.agents/tools/`. Where the text above says `loop.sh next`, `run` and `delivered` it is now `loop.py`;
`lint`, `stale` and `tick` are `wiki.py lint`, `stale` and `spec --write`; `harness.sh` is `orient.py`, `wiki.py about` and `check.py`.
A program has no place to fill: the facts are in `.agents/project.json`. So a program is copied byte for byte.

## Acceptance criteria

The choice:

- [x] Step 2 of `starter.md` starts with the question Small or Full, recommends one from what the agent saw, and shows both side by side: files, who does what, number of times the owner is needed, cost, and when to choose it. The owner decides (test: size-choice.test.mjs)
- [x] The agent reads `## Full size` only after the choice Full, and a Small project can become Full later (test: size-choice.test.mjs)
- [x] `docs/small-or-full.md` shows one wish in both sizes, step by step, with the two file trees and a picture of the loop, and says what is not measured. README, getting started and the student page link to it (test: size-choice.test.mjs)

The loop program, tested by running the template:

- [x] `next` prints the right line for each state of the table above, also with Windows line ends (test: loop.test.mjs)
- [x] `run` with a false agent goes from an approved roadmap row to `DONE`, one session for each step (test: loop-run.test.mjs)
- [x] `run` stops for each reason above, says the reason, and never runs on the default branch (test: loop-run.test.mjs)
- [x] `tick` ticks only a criterion whose test ran and passed. A failed test, a test that does not exist and a skipped test stay open (test: loop.test.mjs)
- [x] `lint` fails for a missing source, test, decision, link in the index, path in features or layout, and a bad log line. `stale` only warns (test: loop-wiki.test.mjs)

The setup:

- [x] The filled templates of Full give a project that passes `lint`, its own check and `tools/check-setup.mjs`, and `next` prints a first step (test: full-setup.test.mjs)
- [x] The Full part has the steps to make the wiki, the rules for areas and the roadmap from the project and the owner's answers, and shows the owner the command, the limits and the possible cost before the first loop (test: full-setup.test.mjs)

Python and the rest of the Launchpad structure:

- [x] The programs are Python, standard library only, have no `[[FILL`, and do what the shell programs did (test: loop.test.mjs)
- [x] `check.py` records a commit that passed, and the push hook stops one that did not (test: harness.test.mjs)
- [x] One command takes all programs of the chosen size out of `starter.md`, byte for byte (test: programs.test.mjs)
- [x] The filled templates of Full have each part of the table above, and `wiki.py lint` checks `D-nn` and the links from the index (test: full-setup.test.mjs)

The proof:

- [ ] A trial with real agents: a Full setup in an empty folder, and a loop that takes at least two roadmap rows to a delivered branch without a person. The record is in the pull request (owner reads)

## Choices

- Two sizes and not three. Medium and large need the same parts; the wiki grows with the project.
- The loop calls the agent's own command, so it is not tied to one agent. Only Claude Code is tried.
- One branch for one approved roadmap. A second feature can need the first one, and the owner merges only at the end.
- The review is a new session because each round is a new session. The writer cannot review itself.

## Progress

- 2026-12-24: plan. Next step: tests and programs.
- 2026-12-24: shell programs, templates and tests: 10 of 10 criteria. The owner then asked for Python and all structures of Launchpad: four
  new criteria. Next step: port the programs.
- 2026-12-24: programs in Python, 14 of 14 criteria, CI green on three systems. An independent review found 7 blocking faults in the loop, and a
  first real loop could not commit: Claude Code ignores the allow list of a folder that nobody trusted. Both are corrected, with tests.
  Next step: repeat the trial from the address of the kit.
- 2026-12-24: the trial from the address of the kit ran to `DONE`: two features, 26 rounds in two runs, no help inside a run. Record:
  [evolution file](../../reports/evolution-2026.md#the-loop-trial-of-2026-12-24). 240 tests pass. Next step: the owner reads the trial.

## Tried and failed

- The allow list in `.claude/settings.json` alone: a `claude -p` session ignores it until a person accepts the trust question. The list is now
  part of the `agent` command, and one short session tests it before the first round.
- "No change in two rounds" as the only sign of a stuck loop: a session that only adds a Progress line is a change. Now the loop also
  stops when the same step comes three times.
