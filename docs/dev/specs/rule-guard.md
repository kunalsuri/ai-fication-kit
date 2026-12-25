<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Spec: a project notices when a rule of its owner gets weaker

Status: approved, 2026-12-25. The owner chose "Approve: warn only" to the question "Approve the rule guard spec, and choose what a red
result does?" So answer A below is the decision.

## Objective

An agent can change the code and the rule test together. Then the check of the project passes. We tried this on 2026-12-25 with
scripted changes in a copy of [the invoice example](../../../examples/invoice/README.md), with `check.py` and `wiki.py` from
`starter.md`:

| Change | `check.py` | Push gate |
| --- | --- | --- |
| Break the rounding | Fails | Stops the push |
| Break the rounding, and change the rule test to the wrong result | Passes | Lets it through |
| Then delete the rule test | Passes | Lets it through |

`tools/check-setup.mjs` sees the last two, but it is a tool of the kit. No program in the user's project sees them.

After this work, the project has one more program, `.agents/tools/rules.py`. It tests the new code with **the rule tests of the
default branch**, which the owner has merged. A changed test in the branch cannot hide a broken rule.

Example: an agent "repairs" Maria's rounding and changes the rule test from 18 to 19. The program puts Maria's test back in a
temporary copy and runs the check. The test fails. The pull request shows a red `rules` job with the rule and Maria's reason.

Not included:

- Protection against an agent that wants to cheat. See Limits.
- Rules that are only text, for example "ask before a new package".
- Projects that were set up before. They have no way to update yet (B-03).
- A setting that stops the merge. The owner chose a warning.

## Design

**`rules.py` compares the branch with the default branch.** It works in temporary copies and never changes the project.

1. It reads the rules from the decisions of the default branch: each entry with a `Test:` name and a `Proof:` line.
2. It makes a copy of the branch. It puts these things from the default branch into the copy: each file that holds a rule test, and
   the check command.
3. It runs the check in the copy. The check must pass. This finds a broken rule, also when the branch changed or deleted its test.
4. For each rule it makes the change of the `Proof:` line in a new copy. The check must fail and name the test. This finds a test
   command that runs nothing. It takes the `Proof:` line **of the branch**. So an agent can correct that line after it moved code, and
   the owner's test still decides. This closes an open point of [the autonomy spec](launchpad-autonomy.md).
5. It names each rule that is gone from the decisions, or has another text or status, and each rule test that is gone.
6. It also proves the rules that are new in the branch.

| Exit code | Meaning |
| --- | --- |
| 0 | Each rule holds, and no rule was changed or removed |
| 1 | A rule is broken, changed, removed or not proven. The output gives the rule and its reason |
| 2 | It could not compare, for example because the default branch is not in this clone. Never a pass |

**CI** gets a second job, `rules`, for pull requests. It takes `rules.py` from the default branch, not from the branch that it tests.

**On the computer,** `check.py` runs step 5 only, because it needs no test run. It prints a warning and does not fail.
`AGENTS.md` says: if `rules.py` reports a rule, stop and ask the owner.

## Question for the owner (answered: A)

**What does a red `rules` job do to the merge?** The owner sometimes wants to change a rule, so there must be a way through.

- **A. It warns (chosen).** The job is red, but the ruleset does not require it. The owner reads the reason and can merge. After
  the merge the new rule is the rule. It needs no extra setting.
- **B. It blocks.** The ruleset also requires `rules`. To change a rule, the owner must have the right to go around the ruleset. This is
  stronger, but a student can lock themselves out, and an agent that uses the owner's account can have the same right.

A label or a line in a commit is no proof of a yes: an agent can write it too.

## Acceptance criteria

The program, tested by running the template on small projects:

- [x] It passes when the code changes and each rule holds (test: rule-guard.test.mjs)
- [x] It fails, and prints the rule and its reason, when the branch breaks a rule and changes the rule test to match (test: rule-guard.test.mjs)
- [x] It fails when a rule test, a decision or the file of decisions is deleted, and when the text or status of a rule changes (test: rule-guard.test.mjs)
- [x] It fails when the branch changes the check command so that the rule tests do not run (test: rule-guard.test.mjs)
- [x] It passes when code moves and the branch corrects the `Proof:` line. It fails when that line no longer breaks the owner's test (test: rule-guard.test.mjs)
- [x] A new rule in the branch passes with a good proof and fails without one (test: rule-guard.test.mjs)
- [x] Exit code 2 when the default branch is not there, or the clone is too shallow to compare. In the first setup, when the default branch has no rules, it says so and proves only the new ones (test: rule-guard.test.mjs)
- [x] It works with one file of decisions and with a folder, for Node and Python projects, and leaves the project folder as it was (test: rule-guard.test.mjs)

The setup:

- [x] `check.py` warns about a changed or removed rule, and its exit code stays the same (test: rule-guard-setup.test.mjs)
- [x] The CI template has the job `rules`, which has the history that it needs and runs the program of the default branch (test: rule-guard-setup.test.mjs)
- [x] `starter.md` lists the program, runs it one time in step 6, and tells the owner what a red `rules` job means. `AGENTS.md` tells the agent to stop and ask (test: rule-guard-setup.test.mjs)
- [x] `tools/check-setup.mjs` gives a note, not a fault, for a project without the program (test: rule-guard-setup.test.mjs)

The proof:

- [ ] The three changes of the table above are tried again in the invoice example, and `rules.py` reports the last two. The record is in the pull request (owner reads)
- [ ] The text about a red `rules` job is easy to understand (owner reads)

## Limits

- A rule test can use a file that it does not name, or that is not in a test folder. The program does not see that such a file got weaker.
- An agent can still change the CI file, so that the job does not run. Only the owner's reading of the change and the settings of the
  host protect that file. The report to the owner must say this.
- A file with rule tests comes from the default branch as a whole. If normal tests are in the same file, a normal change can give a red
  job. The templates already put the rule tests into their own file.
- It costs one run of the check, and one more for each rule. So it runs in CI and not before each commit. For a check of 5
  minutes and 10 rules this is almost an hour, more than the 15 minutes of the CI template. The build must set a fitting time limit
  and say "not run" when it ends.
- In [the simulation](../../reports/simulation-2026.md) no agent weakened a test. This closes a hole that we showed. We do not know
  how often agents use it.
- `starter.md` grew by about 31 KB, from 125 to 156 KB. The estimate in the draft was 6 to 9 KB, so it was wrong. The review found cases
  that need code. `rules.py` is the largest part.

## Choices

- A new program, and not a part of `check.py`: CI must take it alone from the default branch.
- A rule has the same title or the same test on both sides, because a project with its own form of decisions may have no `D-nn` numbers.
- The lines `Proof:` and `Where:` may change without a red result, because code moves.
- CI works in the folder itself (`--in-place`) and puts each file back. An editable install of Python keeps the absolute path of the project, so
  a broken copy would still test the original.
- All runs together get 45 minutes, and the CI job 60. When the time is over, the exit code is 2.
- A changed check command is also a red result.

## Progress

- [2026-12-25] Draft, with the trial in the table. No code is written. Next step: the owner's approval and the answer to the question.

- [2026-12-25] Approved and built, tests first. The trial again in the invoice example: `rules.py` reports the broken rounding with a changed
  test, and with a deleted test, and `check.py` alone still passes both. An independent review then found five blocking faults, and all have a
  test that failed first.

- [2026-12-25] A second review found five more blocking faults. My corrections had made four of them. Each has a test that failed first.
- [2026-12-25] A third review found two more, and a fourth found one. One agent, which did not write the code, made all reviews. A fifth
  found nothing blocking in the last version but one. The full test run takes about
  108 seconds now, and took 57 before, on 4 processor cores. Next step: the owner reads the two open criteria and merges.

## Tried and failed

- Helpers and data went back together with the rule tests. A new helper function for a new test then gave a red job, and a program in a folder
  named `spec` was put back too, which hid a broken rule. Now they go back in a run of their own, and only a failed rule test counts there. If no rule test
  is named, the program runs the tests of the owner alone. It first put all old tests back there.
  Then each wanted change of a function and its normal test gave a red job.
- `PYTHONPATH=src` for copies. A file such as `src/types.py` then hid a module of Python itself.
- The first version put back only the file with the name of the test. A changed helper, a changed data file or a second test with the same name
  could still hide a broken rule.
- It said "each rule holds" when it could not read the decisions at all.
- It worked only in copies. A Python project with `pip install -e` was then red for each pull request.
