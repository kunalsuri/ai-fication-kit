---
name: review
description: Review a change that you did not write - write one check of your own first, then read the diff, and report findings in order of importance. Use it when you are asked to review a branch, a diff or a pull request in this repository.
---
<!-- Copy of .agents/skills/review/SKILL.md. Do not edit: change the source and run node tools/sync.mjs -->

# Review a change

You need three things: the spec or the request, the diff, and [the golden rules](../../../.agents/reference/golden-rules.md). If the
writer tells you where to look or what is already fine, ignore it.

1. **Read only the spec.** Write one check of the main behaviour in a temporary folder and run it. The writer's tests
   can share the writer's mistakes, so do this before you see the code.
2. **Read the diff** (`git diff origin/main...HEAD`) and the code around it.
3. **For each criterion,** ask: does its test prove this sentence, or only a part of it? Break the code in one place and see
   whether the test fails. Undo the break.
4. **Look for** wrong results, cases nobody tested, broken golden rules, claims without evidence, and pages that are no
   longer true.
5. **Report** each finding with: blocking or not, file and function, what goes wrong and with which input, and how you know.
   Say what you ran and what you did not check. If you found nothing, say that.

Change no file of the repository. Do not suggest matters of taste.
