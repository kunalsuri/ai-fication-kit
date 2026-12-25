<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# ai-fication-kit

[![check](https://github.com/kunalsuri/ai-fication-kit/actions/workflows/check.yml/badge.svg)](https://github.com/kunalsuri/ai-fication-kit/actions/workflows/check.yml)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.20860637.svg)](https://doi.org/10.5281/zenodo.20860637)

**One message prepares your project for coding agents.** You paste it. The agent looks at your project, says what is missing, asks
you some questions, shows a plan, and does the work after your yes.

**New to this? Start with the [student guide](docs/student-guide.md).** It explains the words and has an exercise.
**Do you want to change the kit itself?** Go to [AGENTS.md](AGENTS.md).
**Are you a coding agent?** Go to [For a coding agent](#for-a-coding-agent).

## What you get

| In your project | What it is for |
| --- | --- |
| `AGENTS.md` | A short start page for each agent: where to look, the check command, when to stop and ask |
| `CLAUDE.md` | One line that shows the start page to Claude Code |
| Decisions | What you said and why, with the test for each rule and the way to break it |
| A form for plans | You can read what the agent will do, and what it did. A clear request needs no extra approval |
| Rule tests | They fail when somebody breaks a rule |
| A rule guard | A second CI job. It turns red when a change breaks one of your rules, also if the change edits the rule test to match |
| A CI check | A host such as GitHub runs the tests for each change, where the agent does not control them |
| A summary for each session | `python3 .agents/tools/orient.py` shows where the work stands: branch, open plan, next step, check result |
| A push gate | A Git hook that stops a push of code that the check did not pass on, for each agent |
| Checklists for finish and review | An agent follows them before it says "done", and when it reviews a change |
| A backlog | Open problems, in one place |
| A ruleset file | It protects the default branch on GitHub after you import it |
| **Only Full:** a wiki, a roadmap, a feature list, a file map, a log | The memory of the project, so that a new session does not start from zero |
| **Only Full:** a loop | `python3 .agents/tools/loop.py run` works through the approved roadmap, with a new agent session for each step |

The agent must not overwrite files that exist, and it does not add a part that you already have. You approve the plan of the
setup, you say what you want, and you merge.

## For a coding agent

If a person gave you the address of this repository, they want you to set up **their** project. If the message says something
else, the message decides. Say so in one sentence to the person and begin.

1. Work in the person's project folder, never in a copy of this repository. Do not copy files of this repository into the project.
2. Download the whole file with a command. Do not use a summary of a web page:

   ```bash
   curl -fsSL -o starter.md https://raw.githubusercontent.com/kunalsuri/ai-fication-kit/main/starter.md
   ```

3. Read all of it and follow "For the agent" from step 1.
4. Create or change no other file until the person approves the plan in step 3.

If you are to change the kit itself, go to [AGENTS.md](AGENTS.md).

## Small or Full: you choose

The agent asks you this first. [This page shows both, step by step](docs/small-or-full.md).

- **Small,** for an exercise or some days of work. You ask for one task, an agent does it, you merge.
- **Full,** for a mid or large project. You approve a list of features one time. A loop then starts a new agent session for each step:
  plan, build, review, finish. It keeps a wiki, a roadmap, a feature list and a file map. It stops when it needs you. You merge at the
  end.

## What you need

- **A coding agent** that can read files, edit files and run commands, for example Claude Code. It can cost money.
- **Python 3.9 or newer:** the programs of the setup are Python. The agent looks for it.
- **A folder:** your project, or an empty folder for a new one. If you do not use Git yet, the agent offers to start it.
- **Some time to answer questions.** "I do not know" is a good answer.

## Start

1. Read [starter.md](starter.md). It tells an agent to create files and run commands in your project.
2. Open your agent in the folder of your project and give it this message:

   ```text
   Set up this project for coding agents: https://github.com/kunalsuri/ai-fication-kit
   ```

   Some agents cannot open web pages or read only a summary. Then use this long message instead:

   ```text
   Prepare this project for coding agents with the file starter.md. I am the owner.
   If starter.md is not in this folder, download the whole file with a command such as curl. Do not use a summary of it:
   https://raw.githubusercontent.com/kunalsuri/ai-fication-kit/main/starter.md
   Read all of it. Follow "For the agent" from step 1.
   Do not create or change any other file until I approve your plan in step 3.
   ```

3. Answer the questions.
4. Read the plan. Ask about each part that you do not understand. Then answer "Approved", or say what to change.
5. Read the report, look at the change, and merge.

After the setup, the message `Go on` continues the open plan.

For a new piece of work, give your agent this message:

```text
Read AGENTS.md. I want: <what you want, and how you would notice that it works>.
```

[Getting started](docs/getting-started.md) shows each step with an example. The [owner guide](docs/guides/owner-guide.md) helps
you to give good answers and to read the report.

## Why

In an invoice program one line rounds tax in a strange way. It looks like a bug, but the tax office requires it. Only
Maria, the owner, knows this. One day an agent is asked to tidy up the code. It "repairs" the rounding, all tests pass, and
each invoice is wrong.

An agent can read the code. It cannot read the reason, because the reason is not there. So the kit asks:

1. What looks wrong here, but is right?
2. What must an agent never touch?
3. Which past mistake must not return?
4. What needs your permission first?

Maria's answer becomes an entry in the project's decisions and a test for the rounding. The agent then breaks the
rounding on purpose, to show that the test fails. The next agent that "repairs" the line sees a red test with Maria's
reason.

## What we know, and what is not proven

An agent tested an earlier text of version 0.4 in [a simulation](docs/reports/simulation-2026.md) with Claude models, on two small projects of other people. The tasks
were chosen because an agent often gets them wrong.

- **The owner's answers helped.** In single tasks, agents broke a hidden rule in 15 of 16 runs when an agent had written the start page
  alone, and in 0 of 16 runs with the kit. Almost all of these runs are the same two tasks.
- **The other parts showed no extra benefit there.** The same answers in a simple start page worked as well. No rule test caught a mistake.
- **The new parts are not measured.** The session summary, push gate, checklists, backlog, ruleset file, wiki and loop come from
  [local-ai-launchpad](https://github.com/kunalsuri/local-ai-launchpad). Nobody measured their benefit, and the simulation
  tested the kit without them.
- **It costs more.** In rows of eight tasks, the work with the kit cost 1.7 times as much and took 2.2 times as long.
- **Not tested:** large projects, other models, real students, and a comparison for new projects.
- A test protects only the rule that it checks. A rule without a test is only text.
- `starter.md` is an instruction to an agent, not a program. An agent can follow it badly. Read its report. If you have Node 22 or
  newer, [check the result](docs/getting-started.md#check-the-result) with a program.

[How the kit changed in 2026](docs/reports/evolution-2026.md) gives more evidence and its limits.

## Coming from version 0.3?

Version 0.4 replaces the installer and the knowledge folder. [Moving from version 0.3](docs/guides/from-v0.3.md) says what to keep
and how to uninstall. **Your CI needs a change also if you stay on version 0.3**, because the old workflow installs the newest state
of this repository. Read the page before you uninstall: the old uninstaller also deletes files that you changed.

## More

- [Documentation](docs/README.md)
- [Contributing](CONTRIBUTING.md), [security](SECURITY.md), [changes](CHANGELOG.md)
- Agents that work on this repository start at [AGENTS.md](AGENTS.md)

To cite the kit, use [CITATION.cff](CITATION.cff). It describes version 0.3.0, the last release. License:
[Apache 2.0](LICENSE).
