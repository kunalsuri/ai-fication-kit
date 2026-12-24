<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Spec: the address of this repository gives a project the autonomy of local-ai-launchpad

Status: approved, 2026-12-24. The request is the approval. The owner in chat: "anyone of my students can copy the url of this
GitHub repo into their coding agent and then the coding agent will [...] ask the students a few question and setup their repo
which shall have the autonomy style like launchpad". On 2026-12-23 the owner asked for autonomous work on this kit.

## Objective

A student opens an agent in a project folder and gives it only the address of this repository. The agent finds `starter.md`, asks,
shows a plan, and sets the project up. After that, an agent can work there from a request to a pull request alone, because
programs, and not only text, tell it where the work stands and stop a push that no test run saw.

Example: Lina pastes the address. After the setup she writes "Go on". A new session sees the open plan, the next criterion and
that the check has not run on this commit. It builds, checks, gets a review, and opens a pull request. Lina merges.

**What a project gets today, compared with local-ai-launchpad:**

| Part in local-ai-launchpad | In a project after `starter.md` today | After this spec |
| --- | --- | --- |
| Start page, decisions, plans, stop list, rule tests, CI | Yes | Yes |
| Summary at the start of a session (`orient.py`) | No | `harness.sh start` |
| What is known about a file (`wiki.py about`) | "Search for its name" | `harness.sh about` |
| Push gate for exactly the tested code | No | A Git hook, for each agent and not only Claude Code |
| Checklist for "done", independent review | One line each | Two short skills |
| Backlog | "Later" | Yes |
| Ruleset for the default branch | One sentence | A file that GitHub can import |
| Wiki, features, layout, roadmap, issue queue, ticks by a program | No | No, see below |

Not included:

- A wiki, a feature list and a file map. They pay only in a large project. `starter.md` names them under "Later".
- A program that ticks criteria. It needs a way to run one test by name in each language, and many test tools pass when no test
  has the name. The review looks at the ticks.
- The issue queue with its worker. It runs agents without a person, and a beginner should not start there.
- An installer or a second starter file. The decision for one file stays: the program is a template in `starter.md`.

## Acceptance criteria

The way in:

- [x] README has a part for a coding agent near its start: which file to download, with a command, that a summary is not enough, that it works in the person's project and not in the kit, and that nothing changes before the plan is approved (test: url-way-in.test.mjs)
- [x] README, getting started and the student page give a short message with only the address, and the long message for agents that cannot open it (test: url-way-in.test.mjs)

The program in the project, `.agents/harness.sh`, tested by running the template:

- [x] `start` shows the branch, files that are not committed, whether the check passed on this commit, the open plans with the next criterion and the last progress line, and the open backlog rows. It ends with exit code 0 also without Git, commits or plans (test: harness.test.mjs)
- [x] `start` turns the push gate on in a new clone. It never replaces hooks that the project has, and says that the gate is off (test: harness.test.mjs)
- [x] `about <file>` lists where the decisions, plans, backlog and tests name the file. With no result it says that this is no proof (test: harness.test.mjs)
- [x] `check` ends with the exit code of the project's command. It records the commit only when nothing is uncommitted before and after the run (test: harness.test.mjs)
- [x] A real `git push` is stopped when the check did not pass on exactly this code, when it changes the default branch, and when it replaces commits. The first push of the default branch to an empty host works (test: harness.test.mjs)

The setup:

- [x] `starter.md` has the templates for the program, the hook, the settings for Claude Code, the two skills, the backlog and the ruleset, and its steps create, prove and explain them. The plan names each command that an agent may then run without a question (test: autonomy-setup.test.mjs)
- [x] The start page of the project says what "Go on" means (test: autonomy-setup.test.mjs)
- [x] `tools/check-setup.mjs` proves the push gate in a copy: closed before the check, open after it. A project without the program gets a note and no fault (test: check-setup-gate.test.mjs)

The proof:

- [ ] A new agent that gets only the address sets up a project, and `tools/check-setup.mjs` passes. A second new agent that gets one request works to a commit on a branch with a passed gate. The record is in the pull request (owner reads)

## Choices

- **One program in POSIX shell.** Git needs a shell for its hooks on each system, also on Windows, so a project with Git has one.
  Two versions, for Node and Python, would be two homes for the same thing.
- **A Git hook in place of a hook of Claude Code.** It stops each agent and each person. `git push --no-verify` goes around it,
  so the ruleset on the host stays the real protection.
- The check command has its home in `.agents/harness.sh`. `AGENTS.md` and CI call the program.
- The long start message and its tests stay as they are.

## Progress

- 2026-12-24: plan, from a comparison of both repositories. Next step: the tests and the program.

- 2026-12-24: built and reviewed. The review found two blocking faults, both corrected with a test first; the corrections had no second
  review. Trials with new Sonnet agents, about 2.4 dollars, an agent played the owner: the invoice example (message: only the address)
  and a Python script without Git (address and one sentence). Both setups pass `tools/check-setup.mjs`. Then a new agent got one
  request in the Python project: branch, test, review by another agent, passed gate, push to a local repository. It wrote no spec,
  because it was a small correction. In the invoice project "Go on" without an open plan gave one proposal and a question. "Go on" with
  an open plan was not tried with an agent. The trials used the address of the branch and `starter.md` before the corrections.
- Next: the owner merges, and two or three students try it.

## Tried and failed

- The first program said "push gate: on" for a hook that Git ignores, and it did not find plans outside `docs/dev/`.
- Open: a correct change can move the code that a `Proof:` line names. The trial agent then asked the owner to change the line.
