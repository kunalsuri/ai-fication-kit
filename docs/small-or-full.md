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
  L([Lina approves the roadmap:<br/>3 features]):::person --> N{loop.sh next:<br/>what is the next step?}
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
$ sh .agents/loop.sh run 20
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

AGENTS.md            start page         .agents/loop.sh           the loop: next step, run, ticks, wiki check
CLAUDE.md                               .agents/README.md         what is in this folder
.agents/                                .agents/rules/            rules for each area of the code
  harness.sh         start, check, gate .agents/reference/        why the rules exist, testing, CI
  skills/finish/     before "done"      .agents/skills/loop/      what to do in each kind of step
  skills/review/     how to review      .agents/skills/wiki-lint/ how to repair the wiki
.githooks/pre-push   the push gate      docs/dev/
.claude/settings.json                     README.md, index.md     how the memory works, where to begin
                                          wiki/                   one page for each important part
docs/dev/                                 roadmap.md              the features, and which ones you approved
  decisions.md       what you said        features.md             what the program can do, and where
  backlog.md         open problems        layout.md               the map of the files
  specs/             plans                log.md                  one line for each event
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
- two rounds change nothing, or the agent program fails two times,
- you press Ctrl-C, or create the file named `STOP` in the folder `.agents`.

It never works on your default branch, and it never merges.

## Before you start a loop

1. **It costs money without asking again.** Each round is a new paid session. Begin with `sh .agents/loop.sh run 3` and look at
   your bill.
2. **Nobody watches it.** Run it in a container, a virtual machine or a cloud session, without your passwords.
3. **The list decides the quality.** For each feature, write how you would notice that it works.
4. **Read before you merge.** You see one large change and not three small ones. The plans and the log help you.

## What is not proven

Nobody measured if Full gives better results than Small. A simulation of an earlier version, which was like Small, found that the kit
made work slower and more expensive than work without it. See [what we know](../README.md#what-we-know-and-what-is-not-proven).
