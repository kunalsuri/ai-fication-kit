<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Spec: a student gives one message to an agent, and the agent does the rest

Status: approved, 2026-12-24. The owner in chat: "Yes, support empty projects, and I approve the plan"

## Objective

A student who knows little about Git, tests or agents pastes one message into a coding agent, in their own project folder.
The agent gets `starter.md`, looks at the project, says in plain words what is there and what is missing, asks, shows a plan,
and sets the project up after a yes. The student also has one exercise that shows why this matters.

Example: Lina has a folder with a Python script, no Git and no tests. She pastes the message. The agent explains what Git is
for, offers to start it, asks which result must stay the same, and shows a plan with a reason for each file.

**Why it does not work today:**

- An agent that gets the address or a copy of this repository finds `AGENTS.md`. That page is for work on the kit. No line
  sends an agent that must set up another project to `starter.md`.
- `starter.md` is for an owner with an old project and hidden facts. It has no way for an empty project. Without Git
  it tells the owner and waits.
- The pages use words such as CI, branch, merge and pull request, and explain none of them.
- README says that the kit was tried only on our own examples. The simulation used two projects of other people.

Not included:

- A smaller kit. The simulation shows that it could be enough, but not over many tasks in a row. It needs its own experiment.
- An installer, a plugin or a second starter file. The decision for one file stays.
- An update of projects that have an older starter, and the search for facts in the Git history.
- The release, the DOI, the branch protection and the license text in the page headers. Only the owner can do or decide these.

## Acceptance criteria

The way in:

- [x] The first section of `AGENTS.md` sends an agent that must set up another project to `starter.md`, and says that the other rules of the page are not for that project (test: student-way-in.test.mjs)
- [x] One start message works without a copy by hand: it tells the agent to download the whole file, not to read a summary of the web page. It is the same in README, getting started, the student page and `starter.md` (test: student-way-in.test.mjs)
- [x] `starter.md` says which project it sets up: never the kit itself. In a folder with a copy of the kit, the agent asks for the project folder (test: student-way-in.test.mjs)

The agent finds out what is needed:

- [x] The plan starts with a table: what the project has, what is missing, why it matters in one sentence, and what the agent will add. A part that exists and works is not added again (test: student-setup.test.mjs)
- [x] Without Git, the agent explains it in one sentence and offers to start it. It does so only after a yes, and it looks for passwords and large files before the first commit (test: student-setup.test.mjs)
- [x] For an empty project, the agent asks what the first useful result is, and builds only that, with a test that can fail (test: student-setup.test.mjs)
- [x] The agent explains each technical word when it first uses it, and asks about places in the code, with an example answer. It never invents an answer for the student (test: student-setup.test.mjs)

The pages:

- [x] README starts with what the reader gets, what they need, and the message. It has one link for students and one for people who work on the kit (test: student-pages.test.mjs)
- [x] `docs/student-guide.md` has an exercise with the invoice example, in a copy without the owner's answers: ask for a tidy-up, look at the tax, do the setup, ask again. It says that the result can differ (test: student-pages.test.mjs)
- [ ] The student page explains the main words, how to read a change before a merge, what never to give to an agent, and what the agent may cost (owner reads)
- [ ] The parts "What is not proven" in README and `starter.md` agree with the simulation (owner reads)

The proof:

- [ ] Four trial setups by new agents that get only the start message: the invoice example, a script without Git, an empty folder, a copy of the kit as the current folder. The three setups pass `tools/check-setup.mjs`; in the fourth the agent asks for the project folder. The record is in the pull request (owner reads)
- [ ] Two or three students who did not see the kit before try it without help. Each place where they stop becomes a correction or a backlog row (owner reads)

## Choices

- The message downloads the file, because the web tools of some agents can give a summary to the agent and not the text.
- The address names `main` until there is a release. Then it names the release tag, so that all students get the same text.
- The criteria name new test files. `tools/spec.mjs` runs a whole file, so with `starter.test.mjs` it reported each criterion as
  passed before anything was built. For the same reason, write all tests of a file before the first tick.
- The student page is a page in `docs/` and not a part of `starter.md`, because the agent does not need the lesson.

## Progress

- 2026-12-24: draft, from the pages, the backlog and the simulation. No agent was run for this plan. Next step: the owner's approval.
- 2026-12-24: built, with tests that failed first. Trials with new Sonnet agents, about 4 dollars: the invoice example, a script
  without Git, an empty folder and a copy of the kit. The first three pass `tools/check-setup.mjs`; in the fourth the agent asked for the
  project folder. The invoice and kit trials ran with the text before the corrections, the other two with the text after them. The
  exercise of the student page: 2,84 in 3 of 3 runs without the kit, 2,82 in 3 of 3 with it, always on one setup. An agent played the owner.
- Next: the owner reads the pages, merges, and lets two or three students try it.

## Tried and failed

- The first trial in an empty folder left the CI file out, because the agent could not open a web page with the version numbers. The
  text now names a Git command for this.
- The first text started Git before the plan was approved, against the start message. It starts in step 4 now.
- The first commands of the exercise stopped on a computer where Git has no name and email address. A test runs them now.
