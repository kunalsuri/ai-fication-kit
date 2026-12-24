<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Getting started

You prepare a project for coding agents with one file. You answer some questions and approve one plan. The agent does the
rest. If words such as commit or pull request are new to you, begin with the [student guide](student-guide.md). This page uses the project in [examples/invoice](../examples/invoice/README.md), a small program that writes invoices.

## Before you start

- If your project is in Git, all changes are committed. If it is not, the agent offers to start Git. An empty folder is fine too.
- Your agent can read files, edit files and run commands. If it works without supervision, use a container or a cloud session
  without your passwords.
- You, or a person who knows the project well, have time to answer. An agent cannot do this part.

## 1. Give the file to the agent

Open your agent in the folder of your project. Read [starter.md](../starter.md), then write to your agent:

```text
Prepare this project for coding agents with the file starter.md. I am the owner.
If starter.md is not in this folder, download the whole file with a command such as curl. Do not use a summary of it:
https://raw.githubusercontent.com/kunalsuri/ai-fication-kit/main/starter.md
Read all of it. Follow "For the agent" from step 1.
Do not create or change any other file until I approve your plan in step 3.
```

## 2. Answer the questions

The agent looks at the project and changes nothing. Then it asks. For the invoice program, Maria could answer:

| Question | Maria's answer |
| --- | --- |
| What looks wrong here, but is right? | "The tax is rounded down for each line. The tax office wants it like that. Do not round the total." |
| What must an agent never touch? | "The format of the export file. The bookkeeper's program reads it." |
| Which past mistake must not return? | "Once we gave a customer the discount two times." |
| What needs your permission first? | "New packages." |

"I do not know" is a good answer. The [owner guide](guides/owner-guide.md) has more help.

## 3. Read the plan

The agent first shows a table: what your project has, what is missing, and why it matters. Then it shows each file that it will create or change, the check command, and one row for each of your facts: the rule, the
test, and the line that it will break to prove the test. Correct it until it is right. Then answer: `Approved.`

## 4. Read the report

At the end the agent tells you:

- which rules have a test, and that it saw each test fail once,
- which rules are only text,
- how little of the code is covered by tests,
- what it did not check.

Look at the new files on the branch `agent-setup`. Then you merge. Protect your default branch on the host, so that nobody
can push to it without the check.

## Check the result

If you have Node 22 or newer, a program can check the setup. **It runs the check command of that project**, so use it only for
projects that you trust.

```bash
git clone https://github.com/kunalsuri/ai-fication-kit.git
cd ai-fication-kit
node tools/check-setup.mjs <your project folder>
```

It works on a copy. It looks for missing files, also the CI file, and open places. It runs the check, breaks each rule
that has a proof, and expects a red test each time.

## 5. Work with it

For each new piece of work, write to your agent:

```text
Read AGENTS.md. I want: <what you want, and how you would notice that it works>.
```

A clear request is your approval. The agent does the work and opens a pull request, and you merge. It stops if it must
guess, or if the request breaks a decision. If you want to read the plan first, add this line:
`Write the spec and stop for my approval.`

When you remember a new fact, tell the agent. It proposes an entry and a test.
