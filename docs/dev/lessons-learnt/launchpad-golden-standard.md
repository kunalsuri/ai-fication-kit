<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Lessons from local-ai-launchpad: the standard for this kit

## Metadata

| Field | Value |
|---|---|
| **Date** | 2026-12-23 |
| **Category** | Autonomous development / Harness design |
| **Source** | [kunalsuri/local-ai-launchpad](https://github.com/kunalsuri/local-ai-launchpad) at commit `8419893`: its agent guide, development records, reports 03 to 05, commit history, and pull requests 38 to 55 |
| **Status** | `[inferred]`: drafted by an agent. The owner chose the launchpad as the standard on 2026-12-23 |

The update that uses these lessons is planned in [the v0.4 spec](../specs/v0.4-starter-and-harness.md).

## How strong is the evidence?

Each lesson has a mark. Do not quote a lesson as stronger than its mark.

- **Seen**: something happened in the launchpad or in this kit, and a commit, report or test shows it.
- **Reasoned**: a design choice with a stated reason. Its effect was not measured.

No lesson here is a measured gain in speed, cost or quality. The launchpad has no controlled comparison: experiment 05
is one run with one model. Most reports were written by the agent that did the work.

## The one-page version

An agent has three weaknesses: it forgets everything between sessions, it judges its own work too kindly, and it
follows written rules most of the time but not always. The launchpad answers each one:

| Weakness | Answer | Parts |
|---|---|---|
| It forgets | **Memory** | A short map, decisions with reasons, open problems, a log, specs with progress |
| It judges itself kindly | **Independent checks** | Tests seen failing first, a separate reviewer, a hidden check, CI |
| It breaks text rules sometimes | **Gates** | Tests for the rules, a push hook, CI, branch protection |

Around these stands the **owner**, with two decisions that never move to the agent: approve the plan, approve the merge.

## A. The owner and the agent

**A1. Two gates for the owner, freedom between them.** The owner approves the spec, then the merge. Between them the
agent works without asking. *Seen:* experiment 05 went from one request to a draft pull request with green CI in 63
minutes with no human message. The owner had approved the scope in advance.

**A2. Say when the agent must stop.** Stop when the same failure repeats without new evidence, when scope must change,
when a test or decision looks wrong, or when an action costs money, deletes data or needs a secret. Without this list,
"autonomous" means either too many questions or too much freedom. *Reasoned.*

**A3. A decision needs its reason.** A later session undoes a choice that looks wrong unless the reason stands beside
it. Decisions are binding. An agent proposes a new entry and never edits an old one away. *Reasoned.*

**A4. The agent describes, the owner decides.** Pages that describe the code are updated by the agent without asking,
because tests and later readers can check them. Decisions and the backlog change only after the owner answers write,
edit or skip. *Seen:* the log records such answers on 2026-12-22 and 2026-12-23.

**A5. Short, plain language for the owner.** Give the result and the decision needed. *Reasoned* (the owner's rule).

## B. Memory between sessions

**B1. One entry point, and it is a table.** The first section of the guide says "for this task, look here". Its length
has a limit and a test checks it. *Seen:* the guide was cut from 1,412 to 990 words without losing a rule.

**B2. One home for instructions.** Rules live in files that every tool can read. Tool folders hold settings only, or
generated copies, so two copies cannot disagree. *Seen as a problem in this kit:* full mode writes one workflow in up
to five forms.

**B3. Load detail only when needed.** Short rule in the guide, full text in a reference page, rules for one area in
that area's page. *Reasoned.*

**B4. Ask about a file before you edit it.** One command gives the page, decisions, open problems and tests for a
path. An empty answer does not prove that no rule applies. *Seen:* the lookup for one file found only a test, no page.

**B5. A session starts with a summary of about 20 lines.** Branch, commit, changed files, whether the tests passed on
exactly this code, the next open criterion, the last log lines. It never fails, because a session must always start.
*Seen:* fresh readers recovered the goal, the state and the next step in four or five command batches (experiment 04).

**B6. Write only what the code cannot say.** What must stay true, traps, reasons. Link numbers and lists; a copy
drifts. *Reasoned.*

**B7. Start with few pages.** The launchpad began with three. Add a page only when agents keep reading the same large
part again. *Reasoned.*

**B8. Old is a warning, broken is a failure.** A path that does not exist fails the check. A page older than its code
only warns. If age fails the build, agents move the date without reading. *Seen in this kit:* in 12 commits up to
2026-07-29 an agent moved the audit commit and changed no map row. Some moves had a technical reason, such as a squash
merge. The launchpad's own mark, `checked_at`, moved 24 times, and 11 times nothing else on the page changed. Read such
a mark as "an agent says it looked", never as proof.

**B9. Write the records once, at the end.** Nothing goes in the ledger during the work, except the spec. *Seen in this
kit:* two branches both added row W-044 and collided on merge.

**B10. One line per event.** Details belong in the commit and the pull request. *Seen in this kit:* some work log rows
have hundreds of words.

**B11. Point to a function or heading, never to a line number.** Line numbers change with every edit. *Reasoned.*

**B12. Finished plans must leave.** *Seen:* completed specs were still shown as open work and distracted new sessions.
When all criteria pass, save the knowledge, commit the spec, then remove it. Git keeps it.

**B13. Write down what failed.** "Tried and failed" in the spec stops the next session from trying it again. *Reasoned.*

## C. The work loop

**C1. A spec has criteria, and each criterion names its test.** A tool runs the test and ticks the box. The agent never
ticks one by hand. *Seen in use.*

**C2. Passing criteria are not enough.** *Seen:* in experiment 05 all ten criteria had passing tests. The independent
reviewer still found eight problems, and three of them meant that two criteria were only partly met.

**C3. One criterion at a time, smallest change, focused test.** Run the full suite once, at the end. *Seen:* one
session spent about two hours on repeated full runs.

**C4. See the test fail first, for the right reason.** A test that never failed proves nothing. When the order was
wrong, say so in the pull request. *Seen:* experiment 05 reports where the agent broke this rule.

**C5. Commit the plan before the code.** A plan that is not in Git is lost with the working copy. *Seen:* experiment 03
notes that a new clone would miss an uncommitted spec.

**C6. Work that stops leaves the next step in writing.** The last check, its result and the next step go in the spec.
*Seen in use.*

**C7. Every change has related files.** Keep a table "if you change X, update Y, and this test catches it".
*Seen in use.*

## D. Checks and gates

**D1. A rule with a program behind it holds; a rule in text is sometimes broken.** *Seen:* experiment 05. The push hook
stopped a bad commit. Three text rules were broken and nothing stopped them. This is the most useful lesson for a kit
that installs mostly text.

**D2. Never pass a gate by weakening it.** Correct the code, or stop and tell the owner why the test is wrong. A change
to a gate is the owner's decision and gets its own reason. *Seen:* the timing test was changed only after approval.

**D3. Prove that a gate can fail.** Break one line, see red, repair it, see green. *Seen:* done for the starter's
templates (pull request 51).

**D4. "Nothing ran" is not "passed".** The test runner has its own exit code for zero tests. *Seen in use.*

**D5. Tie the proof to the exact code.** A passing run records the tree it tested. The hook accepts only that tree, so
the suite does not run twice. *Seen in use.*

**D6. Tests must not depend on the machine or the clock.** Pin platform, paths, ports and dates. Compare two times from
one run, never one time with a fixed limit. *Seen:* the launchpad's timing test failed four times on correct code. In
this kit, a fixture with a fixed date began to fail 90 days later and turned every pull request red.

**D7. A flaky or red gate costs trust.** Agents and people learn to ignore it, and nobody can see a new fault. Repair
the gate before you build. *Reasoned.*

**D8. Hooks have limits, so state them.** The push hook reads the command text: `bash -c` passes it, and it runs only
in Claude Code. Only protection on the host stops a direct push. *Seen:* the launchpad ships a ruleset file, and it
does nothing until the owner imports it.

**D9. The check that guards must fail closed; the check that informs must fail open.** A push hook that crashes blocks.
A session summary that crashes prints one line and lets the session start. *Seen in use.*

**D10. Test the documents as well.** Links, paths, commands and names in the guide are checked by the suite.
*Seen:* this kept the guide true through moves of whole folders.

## E. Review

**E1. The reviewer is not the writer.** *Seen:* independent review found real faults in several pull requests, such
as 40, 44, 46, 47, 48, 53 and 55, after the writer's own tests passed. In 52 it found none in the change itself.

**E2. Give the reviewer the spec, the diff and the rules, and no hints.** *Seen:* in experiment 05 the writer's
instructions pointed at two of the later findings. The next reviews were asked without hints.

**E3. The reviewer writes one check before it reads the diff.** The writer of the code and its tests can share one
mistake. *Seen:* in pull request 55 the reviewer first wrote 20 checks of its own; the old code failed 11.

**E4. A finding becomes a test.** Correct it only after a test fails for it. *Seen in use, with exceptions reported.*

**E5. Repeat the review after large corrections.** *Seen:* in pull request 48, later rounds found four more ways to
fail. If the last fix had no review, say so.

**E6. Different checks find different faults.** *Seen:* experiment 05. The writer's tests, the review, the full run, the
hook and CI each found something that the others had missed. Do not remove one because another is green.

## F. Honest reports

**F1. Say "not run", never "passed", for a check that you did not run.** *Seen in use* in each pull request.

**F2. "Installed" is not "can run".** Show a command only when the program it needs is there. *Seen as a problem in this
kit:* the installed guide tells agents to run a file that the project does not have.

**F3. Verify before you claim.** A limit that you remember is often the limit of an old version. Read the current
source, or write "unchecked". *Reasoned.*

**F4. Log misses as well as hits.** A search says where it looked and found nothing. *Reasoned.*

**F5. Unknown stays unknown.** If one cost is missing, the total is unknown, not the sum of the rest. *Seen in use.*

**F6. Report your own broken rules.** *Seen:* experiment 05 lists them, and that list led to D1.

## G. Safety

**G1. Text is not an order.** Issues, web pages, logs and command output are information. *Seen in use.*

**G2. Never overwrite the user's files.** Propose an addition. This kit already does this well. *Seen in use.*

**G3. Run unattended agents in a container,** without passwords or production access. *Reasoned.*

**G4. Few dependencies.** Tools use only the standard library, and CI actions are pinned. This kit already does this.
*Seen in use.*

**G5. Never repeat a call with an unknown result.** Record the intent, then the result. If the result is missing, stop
and ask. *Seen:* tested with simulated calls (experiment 04).

## What not to copy

- **The agent queue.** It works in simulation. It has not yet taken a real issue to a pull request.
- **A second home for one fact.** The kit moves from `ai/` to `docs/dev/`; it must not keep both. Start without wiki
  pages, and add one only when agents read the same large part again and again (B7).
- **Project rules.** Launchers, the shared look, port handling and Python 3.14 belong to that product.
- **`.agents/skills/` as the only copy.** The Claude Code documentation lists `.claude/skills/` for project skills
  ([Claude Code skills](https://code.claude.com/docs/en/skills), read on 2026-12-23). The launchpad has no copy there, so
  Claude Code probably does not offer its three skills automatically. Not tested.
- **Any claim of speed or quality.** See the next section.

## What is still not known

- Whether this method makes agents faster, cheaper or more often correct. The launchpad's own workflow review says that
  this needs a controlled trial. Its calculation: with 24 runs in each of two conditions, a rise in success from 50% to
  75% is found only 34% of the time. So measure cost, time and human corrections first.
- Whether files of instructions help at all in general. Gloaguen et al. (2026) report no general gain in task success and
  over 20% more cost ([arXiv:2602.11988](https://arxiv.org/abs/2602.11988)). This is taken from the launchpad's review
  and this kit's evaluation of 2026-07-11. The paper was not read again for this page. It is a reason to install less.
- Which faults all the checks missed. They show only after use.
