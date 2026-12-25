<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Small or Full: choose the size of your setup

The setup asks you this question first. This page shows what happens in each case. You can start with Small and change to Full
later: nothing is lost.

## In ten seconds

| | **Small** | **Full** |
| --- | --- | --- |
| Think of it as | One good worker with a checklist | A team that works from a list, while you do something else |
| Choose it for | An exercise, a script, a project of some days | A project of some weeks or more, or with many features |
| You say | What you want, one task at a time | A list of features, one time |
| You are needed | For each task: ask, then merge | One time to approve the list, one time to merge. Also when an agent has a question |
| An agent session | Does a whole task | Does one small step, then a new session does the next one |
| The project's memory | Decisions, plans, backlog | The same, and a wiki, a feature list, a file map, a log and a roadmap |
| Cost | One session for each task | Many sessions: about one for each criterion, and three or four more for each feature |

**Not sure? Take Small.** Change to Full when you have a list of features and do not want to start each one by hand.

## The same wish in both sizes

Lina has a program for marks. She wants three things: an average for each student, an export for the school, and a warning for
missing marks.

### Small: Lina leads, task by task

```mermaid
flowchart LR
  L([Lina asks for<br/>one task]):::person --> A[One agent session:<br/>plan, build, test, review] --> G{{Push gate:<br/>did the check pass?}} --> M([Lina reads<br/>and merges]):::person
  M -->|next task: 3 times| L
  classDef person fill:#ffe0b3,stroke:#b36b00,color:#000
```

The orange steps need Lina. Three tasks: Lina writes three times and merges three times. She sees each change while it is small.

### Full: Lina approves a list, and a loop works through it

```mermaid
flowchart TD
  L([Lina approves the roadmap:<br/>3 features]):::person --> N{loop.py next:<br/>what is the next step?}
  N -->|PLAN| P[New session writes<br/>the plan of a feature]
  N -->|BUILD| B[New session builds one criterion:<br/>test, code, check]
  N -->|REVIEW| R[New session, not the writer,<br/>looks for faults]
  N -->|FINISH| F[New session updates<br/>wiki, features, map and log]
  P --> N
  B --> N
  R --> N
  F --> N
  N -->|OWNER| Q([The loop stops<br/>and asks Lina]):::person
  Q --> N
  N -->|DELIVER| D[Pull request for all 3 features] --> M([Lina reads and merges]):::person
  classDef person fill:#ffe0b3,stroke:#b36b00,color:#000
```

The orange steps need Lina. Three features: Lina approves once and merges once. The steps between them need no person. This is what she sees:

```text
$ python3 .agents/tools/loop.py run 20
round 1   PLAN    average for each student
round 2   BUILD   average.md: an absence counts as 0
round 3   BUILD   average.md: a mark that is not a number gives a clear message
round 4   REVIEW  average.md
round 5   FINISH  average.md
round 6   PLAN    export for the school
...
stopped: OWNER export.md: must the export have names, or only student numbers?
```

This text is an invented example. Your steps and their number will be different.

## What is in the folder

```text
Small                                   Full: all of Small, and

AGENTS.md            start page         .agents/tools/loop.py       the loop: next step, run, delivered
CLAUDE.md                               .agents/README.md           what is in this folder
.agents/                                .agents/rules/              rules for each area of the code
  project.json       facts for programs .agents/reference/          project, method, golden rules, testing, CI
  tools/             the programs:      .agents/skills/loop/        what to do in each kind of step
    orient.py        session start      .agents/skills/ledger-pass/ writes the memory at the end
    wiki.py          about, lint, ticks .agents/skills/wiki-lint/   how to repair the wiki
    check.py         check, push gate   docs/dev/
    rules.py         the rule guard
  skills/finish/     before "done"        README.md, index.md       how the memory works, where to begin
  skills/review/     how to review        wiki/                     one page for each important part
.githooks/pre-push   the push gate        roadmap.md                the features, and which ones you approved
.claude/settings.json                     features.md               what the program can do, and where
docs/dev/                                 layout.md                 the map of the files
  decisions.md       what you said        log.md                    one line for each event
  backlog.md         open problems        specs/README.md           how plans work
  specs/             plans              .github/pull_request_template.md
tests for your rules
.github/             CI and ruleset
```

Full has the parts of [local-ai-launchpad](https://github.com/kunalsuri/local-ai-launchpad), the project of the author that this
kit follows.

## What stops the loop

A loop without a person needs a good way to stop. It stops when:

- all approved features are done and delivered,
- a plan has a question for you. The agent writes the question in the plan and does not guess,
- the number of rounds that you gave is used up,
- two rounds change nothing, the same step comes three times, or the agent program fails two times,
- one session takes longer than the time limit (30 minutes, if you set no other),
- the short first test session shows that the agent may not run commands,
- you press Ctrl-C, or create the file named `STOP` in the folder `.agents`. The file takes effect between two sessions.

It never works on your default branch, and it never merges. It opens a pull request only if your project is on GitHub and the
agent has its tool; otherwise it writes the text for you.

## Before you start a loop

1. **It costs money without asking again.** Each round is a new paid session. In [one trial](reports/evolution-2026.md#the-loop-trial-of-2026-12-24),
   a small feature took 10 to 15 rounds, and the six measured rounds cost about 0.30 dollars each. Yours can cost more. Begin with
   `python3 .agents/tools/loop.py run 3` and look at your bill.
2. **Nobody watches it.** Run it in a container, a virtual machine or a cloud session, without your passwords.
3. **The list decides the quality.** For each feature, write how you would notice that it works.
4. **A message about trust is normal.** Claude Code can print "Ignoring ... permissions.allow entries" in each round. The loop does not need them:
   its own command holds the list of allowed commands.
5. **Read before you merge.** You see one large change and not three small ones. The plans and the log help you.

## What is not proven

Nobody measured if Full gives better results than Small. A simulation of an earlier version, which was like Small, found that the kit
made work slower and more expensive than work without it. See [what we know](../README.md#what-we-know-and-what-is-not-proven).
