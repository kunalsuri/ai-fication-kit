---
name: finish
description: The one checklist before you say "done" in this repository - independent review, records, commit, one full test run, push, CI, and an honest report. Use it before a git push, before you open a pull request, or before you say that a change is finished.
---
<!-- Copy of .agents/skills/finish/SKILL.md. Do not edit: change the source and run node tools/sync.mjs -->

# Finish a change

1. **Look at the change.** `git status` and `git diff`: no stray files, no secrets, nothing outside the task.
2. **Try small faults** when you changed a program: `node tools/mutate.mjs --changed`. Add a case for each missed fault that a
   user would notice. Exit code 2 means that nothing ran.
3. **Review.** An agent that did not write the change uses [the review skill](../review/SKILL.md). Correct each real
   finding, with a test that fails first. After a large correction, review again. If no other agent is possible, report
   "review: not run".
4. **Records.** Do part 1 of [the ledger pass](../ledger-pass/SKILL.md).
5. **Commit,** then run `node tools/run.mjs --quiet` once. Exit code 0 is a pass, 1 a failure, 2 means that nothing ran.
6. **Push** your branch. The hook lets the push through when this exact tree passed. Open a draft pull request if there is
   none. Its title and description must be true for all commits, not only the last one.
7. **Read CI** on the last commit. If it is red, read the failed step ([CI](../../../.agents/reference/ci.md)), correct the cause and
   start again at 4.
8. **Report** to the owner, in short sentences: what is ready, what failed on the way, each check that did not run, and the
   decision that you need. Then do part 2 of the ledger pass.

The owner merges. After a merge, check CI on `main`.
