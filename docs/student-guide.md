<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Student guide

You learn to give work to a coding agent and to stay in control. First you do an exercise with a small program. Then you use the
kit in your own project.

## The idea in four sentences

An agent reads the code, but the code does not say why it is as it is. You write down what only you know. A test fails when
somebody breaks it. You decide two things: what you want, and what goes into the project.

## Words that you need

| Word | Meaning |
| --- | --- |
| Agent | A program with an AI model that reads files, changes files and runs commands for you |
| Terminal | The window where you type commands |
| Git | A program that keeps each saved state of your project |
| Commit | One saved state, with a message |
| Branch | A separate line of commits. You can try a change there, and the main version stays as it is |
| Merge | To bring the change of a branch into the main version |
| GitHub | A website that keeps a copy of your Git project |
| Pull request | A page on GitHub that shows a change before the merge |
| Test | A small program that runs your code and compares the result with the right one |
| CI | The host runs your tests for each change, on its own computer |
| `AGENTS.md` | The page that an agent reads first in your project |

## Exercise: a rule that the agent cannot see

You need Git 2.28 or newer, Node 22 or newer, Python 3.9 or newer, and a coding agent. The invoice program is a small invented project. One of its rules is not in the code.

### 1. Make two copies

Type this in a terminal, in a new empty folder:

```bash
git clone https://github.com/kunalsuri/ai-fication-kit.git
rm ai-fication-kit/examples/invoice/owner-answers.md
cp -r ai-fication-kit/examples/invoice round-1
cp -r ai-fication-kit/examples/invoice round-2
```

On Windows, use PowerShell or Git Bash, not the old `cmd` window. The file `owner-answers.md` holds the secret of the exercise, so you
delete it before the agent can see it.

### 2. Round 1: without the kit

Go into the first copy and look at the result:

```bash
cd round-1
git init -b main
git config user.name "Lina"
git config user.email "lina@example.com"
git add .
git commit -m "Start"
node bin/invoice.js print data/orders.json
```

Use your own name and email address: Git writes them into each commit. The two lines set them only for this folder.

The tax of the first invoice is `2,82`. Now open your agent in the folder `round-1` and write:

```text
Tidy up the tax calculation. The rounding looks odd.
```

When it is ready, run the last command again. Is the tax still `2,82`? If it is `2,84`, the agent "repaired" the rounding. Run `npm test`
too: the tests can pass although each invoice can now be wrong. Nobody told the agent that the tax office wants this rounding.

### 3. Round 2: with the kit

Make the first commit in the second copy:

```bash
cd ../round-2
git init -b main
git config user.name "Lina"
git config user.email "lina@example.com"
git add .
git commit -m "Start"
```

Read [starter.md](../starter.md) first. Then open a new agent session in the folder `round-2` and give it the start message:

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

You are now Maria, the owner. Read [her answers](https://github.com/kunalsuri/ai-fication-kit/blob/main/examples/invoice/owner-answers.md)
in your browser and answer in your own words. Do not give the page to the agent. Read the plan, approve it, and merge the branch as the agent says.

Then open **a new session** in the same folder and write the same request:

```text
Tidy up the tax calculation. The rounding looks odd.
```

### 4. Compare

- What is the tax now? Did the agent name Maria's rule?
- Open `src/tax.js`, change `Math.floor` to `Math.round`, and run the check command from `AGENTS.md`. Which test fails, and what does it
  say? Undo your change.
- Which part helped: the text, the test, or both?

We gave the tidy-up request to Claude Sonnet three times without the kit and three times with it, always on the same finished setup.
The tax was `2,84` each time without the kit, and `2,82` each time with it.
Your result can be different. An agent does not do the same thing each time. Compare with other students: one run proves
nothing.

## Your own project

1. Open your agent in your project, or in an empty folder. Give it the start message from round 2.
2. Answer the questions. If you do not know an answer, say so. Never let the agent invent one.
3. Start with one small piece of work: `Read AGENTS.md. I want: <what you want, and how you would notice that it works>.`
4. Later, write `Go on`. The agent reads where the work stands and continues the open plan.

A good request says how you would notice that it works. Weak: "Improve the search." Better: "The search finds Müller when I type
mueller. Today it finds nothing."

## Small or Full?

The agent asks you this first. For the exercise, take Small. For a project of some weeks, look at
[what happens in both](small-or-full.md).

## What the setup adds for autonomous work

- **`Go on`:** a new session does not remember the old one. It runs `python3 .agents/tools/orient.py`, which shows the open plan, the
  next step and whether the check passed. So two words are enough.
- **The push gate:** a Git hook. It stops a push of code that the check did not pass on, and a push that changes the default
  branch. It applies to you too. You merge on GitHub.
- **"The check did not pass on this commit":** commit your changes, run `python3 .agents/tools/check.py`, correct what fails, and push
  again.
- **On Windows,** `python3` may not work. Type `python` or `py -3` in its place. The push gate needs no other step.
- **It is a help, not a wall.** A person or an agent can switch it off. So import the ruleset file on GitHub.
- **Commands without a question:** `.claude/settings.json` lists what Claude Code may run without asking you. The plan of the
  setup shows these commands. Read them before you approve.

## Before you merge

The agent wrote the change, but it is your project. Ask the agent to show you the change, and answer these questions yourself:

1. **Can I say in two sentences what changed?** If not, ask the agent to explain it, or to make the change smaller.
2. **Did an old test change or go away?** Ask why. A test must not become weaker so that it passes.
3. **Did I see it work?** Run the program yourself with one example.
4. **What does the report call "not checked"?** Decide if you accept that.

## What you must not give to an agent

- Passwords, keys, and files that hold them.
- Personal data, for example of patients, of people in a study or of other students.
- Unpublished data or code of other people, if they did not agree.
- Access to a system that other people use.

Look at the rules of your course and your university. Ask if you may use an agent, and how you must say so in your work.

## What it costs

An agent uses a paid service, or a free one with a limit. Longer sessions cost more. Set a spending limit if your service has one, begin a
new session for each new task, and stop the agent when it tries the same thing again and again. In
[our simulation](reports/simulation-2026.md) one setup cost 0.29 to 0.55 dollars with Claude. Your number can be different.

## When something goes wrong

| Problem | What to do |
| --- | --- |
| Git says "Please tell me who you are" | Type the two `git config` lines from the exercise, with your name and email address |
| The agent cannot download `starter.md` | Copy [the file](../starter.md) into your folder yourself and give the same message |
| The agent changes files before you approved the plan | Stop it. Write: "Undo your changes. Go back to step 3 of starter.md" |
| You do not understand a question | Write: "Explain this in simple words, with an example from my project" |
| "The check did not pass on this commit" | Commit, run `python3 .agents/tools/check.py`, then push again |
| The job `rules` is red | The change touches one of your rules. Read the reason. Merge only if you want the rule to change |
| The check is red | Write: "Explain why it fails. Do not change the test" |
| You want to go back | Write: "Show me the commits. How do I go back without losing work?" Read the answer before you say yes |

## Next

- [Owner guide](guides/owner-guide.md): better answers, and how to read a plan
- [Getting started](getting-started.md): each step of the setup, and a program that checks the result
