<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Getting started

You prepare a project for coding agents with one file. You answer some questions and approve one plan. The agent does the
rest. If words such as commit or pull request are new to you, begin with the [student guide](student-guide.md). This page uses the project in [examples/invoice](../examples/invoice/README.md), a small program that writes invoices.

## Before you start

- Python 3.9 or newer is on your computer. The programs of the setup are Python.
- If your project is in Git, all changes are committed. If it is not, the agent offers to start Git. An empty folder is fine too.
- Your agent can read files, edit files and run commands. If it works without supervision, use a container or a cloud session
  without your passwords.
- You, or a person who knows the project well, have time to answer. An agent cannot do this part.

## 1. Give the file to the agent

Read [starter.md](../starter.md) first: it tells an agent to create files and run commands. Then open your agent in the folder
of your project and write:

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

## 2. Answer the questions

The agent looks at the project and changes nothing. Then it asks. The first question is the size:
[Small or Full](small-or-full.md). For the invoice program, Maria could answer:

| Question | Maria's answer |
| --- | --- |
| What looks wrong here, but is right? | "The tax is rounded down for each line. The tax office wants it like that. Do not round the total." |
| What must an agent never touch? | "The format of the export file. The bookkeeper's program reads it." |
| Which past mistake must not return? | "Once we gave a customer the discount two times." |
| What needs your permission first? | "New packages." |

"I do not know" is a good answer. The [owner guide](guides/owner-guide.md) has more help.

## 3. Read the plan

The agent first shows a table: what your project has, what is missing, and why it matters. Then it shows each file that it
will create or change, the check command, and one row for each of your facts: the rule, the test, and the line that it will break to prove the test.

The plan also names the parts that let an agent work alone: a small program (the session summary, the check and more),
a Git hook as push gate, two checklists (finish and review), a backlog, a ruleset file for GitHub, and
`.claude/settings.json` for Claude Code. It names each command that an agent may then run without a question.

Correct the plan until it is right. Then answer: `Approved.`

## 4. Read the report

At the end the agent tells you:

- which rules have a test, and that it saw each test fail once,
- which rules are only text,
- how little of the code is covered by tests,
- what it did not check.

Look at the new files on the branch `agent-setup`. Then you merge. Protect your default branch on the host, so that nobody
can push to it without the check. On GitHub, import the ruleset file of the setup: Settings, Rules, Rulesets.

## Check the result

If you have Node 22 or newer, a program can check the setup. **It runs the check command of that project**, so use it only for
projects that you trust.

```bash
git clone https://github.com/kunalsuri/ai-fication-kit.git
cd ai-fication-kit
node tools/check-setup.mjs <your project folder>
```

It works on a copy. It looks for missing files, also the CI file, and open places. It runs the check, breaks each rule
that has a proof, and expects a red test each time. It also tries the push gate: closed before the check, open after it.

## 5. Work with it

At the start of a session the agent runs `python3 .agents/tools/orient.py`. To continue the open plan, write `Go on`.

For each new piece of work, write to your agent:

```text
Read AGENTS.md. I want: <what you want, and how you would notice that it works>.
```

A clear request is your approval. The agent does the work and opens a pull request, and you merge. It stops if it must
guess, or if the request breaks a decision. The [owner guide](guides/owner-guide.md#the-push-gate) explains the push gate.
If you want to read the plan first, add this line:
`Write the spec and stop for my approval.`

When you remember a new fact, tell the agent. It proposes an entry and a test.
