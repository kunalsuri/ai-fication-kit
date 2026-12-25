<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Owner guide

You are the owner: the person who knows why the project is as it is. This page helps you with the parts that no agent can do
for you.

## Good answers

A good answer has three parts: **the rule, the reason, and an example with numbers or names.** The example becomes the test.

| Weak | Better |
| --- | --- |
| "Be careful with the tax." | "Round the tax down for each line. The tax office requires it. Three lines of 0.99 with 19% give 0.54, not 0.56." |
| "Do not change the export." | "`export.js` writes the columns in this order. The bookkeeper's program breaks if it changes." |
| "We had a bug with discounts." | "A customer with a coupon got the discount two times. An invoice of 100 with 10% must be 90, never 81." |

If you do not remember facts, look at these places:

- code that made a new colleague ask "why?",
- commits with "revert", "hotfix" or "again" in the message,
- rules from outside: law, contracts, other companies' programs,
- things that you always check by hand before a release,
- the person who will call you when it breaks.

Say "I do not know" when you do not know. An invented reason is worse than an open question, because the next agent believes it.
Start with two or three facts. You can add more when you need them.

## Read the plan

- **Is each rule what you meant?** Read the sentence as a stranger would.
- **Is the proof a real mistake?** The changed line must be something that a helpful agent could do, such as another kind of
  rounding. It must not be nonsense that breaks everything.
- **Does the plan change files that you did not expect?** Ask why.
- **Is the check one command, and does it run on your computer?**

## Read the report

- "I saw the test fail" must name the rule and the failed test. "All tests pass" is not enough.
- A rule without a test is only text. Decide whether you accept that.
- "Tests run 2 of 14 source files" means that nothing protects the other 12. The setup does not make old code safe.
- "Not checked" is honest. Ask for the check if it is important to you.

## After the setup

**You keep two decisions:** you say what you want, and you merge. Between them the agent can work alone. It stops and asks if it
must guess, if the request breaks a decision, or for a point on the stop list in `AGENTS.md`.

**To continue**, write `Go on`. The agent runs `python3 .agents/tools/orient.py`, which shows the open plan, the next step and
whether the check passed, and continues from there.

**When a rule test fails** in later work, do not let the agent change the test. Either the change is wrong, or the rule is old. If
the rule is old, say so. The agent then writes a new decision, marks the old one as replaced, and changes the test with it.

**When the job `rules` is red in a pull request,** the change breaks a rule of yours, or it changes the rule or its test. The output gives
the rule and your reason. The job tests the new code with the rule tests that you merged before, and with the helpers and data in the test folders that they name.

- You did not want this: do not merge. Tell the agent to keep the rule.
- You wanted this: you can still merge. After the merge, the new text and test are the rule, and the job is green again.
- It says "not compared" or "not run": nothing was shown. That is not a pass.

It is a help, not a wall. A line that starts with `note` names changed files that can weaken the checks, such as the CI file or an old test. Read them.

**When an agent makes a mistake that you must correct,** ask yourself: could it know better? If not, tell it the fact and
ask for an entry and a test.

**Protect the default branch** on the host: a pull request, a green check, no force push. Without this, an agent can go around
all the rules by mistake. The setup makes a ruleset file for this. On GitHub, import it: Settings, Rules, Rulesets.

## The push gate

The push gate is a Git hook, so it works for each agent and for you. It stops a push when the check did not pass on exactly this
code, when the push changes the default branch, and when it replaces commits. The first push of the default branch to an empty
host works.

- **"The check did not pass on this commit":** commit all changes, run `python3 .agents/tools/check.py`, then push again.
- **You merge on the host.** The gate also stops your own direct push to the default branch.
- **A new clone:** `python3 .agents/tools/orient.py` turns the gate on. It never replaces hooks that the project has, and then says
  that the gate is off.
- **It is a help, not a wall.** `git push --no-verify` goes around it. So import the ruleset.

## Commands without a question

`.claude/settings.json` lists the commands that Claude Code may run without asking you. The plan of the setup shows each one.
Read them before you approve. Remove a line if you want to be asked.
