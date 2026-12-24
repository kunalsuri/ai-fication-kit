<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# ai-fication-kit

[![check](https://github.com/kunalsuri/ai-fication-kit/actions/workflows/check.yml/badge.svg)](https://github.com/kunalsuri/ai-fication-kit/actions/workflows/check.yml)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.20860637.svg)](https://doi.org/10.5281/zenodo.20860637)

**One file that prepares an existing project for coding agents.** You give [starter.md](starter.md) to an agent. The
agent asks you for the facts that only people know, writes them down, and turns the important ones into tests.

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

## Start

You need a project in Git and an agent that can read files, edit files and run commands. There is nothing to install.

1. Read [starter.md](starter.md). It tells an agent to create files and run commands in your project.
2. Copy it into your project folder.
3. Give your agent this message:

   ```text
   Read starter.md in this folder. I am the owner. Follow "For the agent" from step 1.
   Do not create or change any file until I approve your plan in step 3.
   ```

4. Answer the questions, and read the plan before you approve it.

[Getting started](docs/getting-started.md) shows each step with the invoice example. The
[owner guide](docs/guides/owner-guide.md) helps you to give good answers and to read the report.

## What your project gets

| File | What it is for |
| --- | --- |
| `AGENTS.md` | A short start page for each agent: where to look, the check command, when to stop and ask |
| `CLAUDE.md` | One line that shows the start page to Claude Code |
| Decisions | What you said and why, with the test for each rule and the way to break it |
| A form for plans | You can read what the agent will do, and what it did. A clear request needs no extra approval |
| Rule tests | They fail when somebody breaks a rule |
| A CI check | It runs the tests where the agent does not control them |

The agent adds to files that exist. It must not overwrite them. Your decisions stay yours: you approve the plan of the
setup, you say what you want, and you merge.

## What is not proven

- **Nobody has measured** that the kit makes agents faster, cheaper or more often correct. We promise none of that.
- Version 0.4 was tried only on small examples that we wrote. It was not tested on an old project of another person.
- A test protects only the rule that it checks. A rule without a test is only text, and agents sometimes break text.
- The file is an instruction to an agent, not a program. An agent can follow it badly. Read its report. If you have Node 22 or
  newer, [check the result](docs/getting-started.md#check-the-result) with a program.

[How the kit changed in 2026](docs/reports/evolution-2026.md) gives the evidence and its limits.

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
