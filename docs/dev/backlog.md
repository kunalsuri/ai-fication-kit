<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Backlog

One row for each open problem or idea. Forms and rules: [README.md](README.md#forms). Closed rows stay in Git.

Next unused ID is B-12. Advance it when you add a row.

| ID | Status | Area | What | Where | Found by | Ref |
| --- | --- | --- | --- | --- | --- | --- |
| B-01 | open | evidence | A real comparison on an old project that we did not write: no setup, a setup without answers, a setup with the owner's answers. Count broken rules, finished tasks, tokens and corrections by people | `docs/reports/evolution-2026.md` | owner, old roadmap C12 | |
| B-02 | open | starter | A repository with many packages: one start page or one for each package, and which check command | `starter.md` | old roadmap C4 | |
| B-03 | open | starter | A project that was set up with an older starter has no way to learn what changed | `starter.md` | old roadmap C7 | |
| B-04 | open | starter | Ask the owner again about an area when the next task touches it, not about everything on the first day | `starter.md` | old roadmap C21 | |
| B-05 | open | docs | Which tools besides Claude Code read `.agents/skills/` without help is not checked | `.agents/README.md` | agent, planning | |
| B-06 | open | evidence | Most sources for the 2026 statements are known only from search results. Open each one before a report quotes it | `docs/reports/evolution-2026.md` heading "Not verified" | agent, planning | |
| B-07 | open | docs | The abstract, version and date for citation still describe v0.3.0. Change them with the release | `CITATION.cff`, `.zenodo.json` | agent, build | D-01 |
| B-08 | open | ci | `main` is not protected on GitHub (checked on 2026-12-23): no required pull request, no required checks. Without it the gates are only advice. Only the owner can change this | `.agents/reference/ci.md` | agent, build | |
| B-09 | open | ci | GitHub switched off the CodeQL and Scorecard workflows because of inactivity. The owner can switch them on again under Actions | `.github/workflows/codeql.yml`, `.github/workflows/scorecard.yml` | agent, build | |
| B-10 | open | evidence | Run the loop of a Full project on GitHub until it opens a pull request by itself. The trial used a local folder as remote, and `gh pr create` was not in the list of allowed commands | `starter.md`, skill `loop`, part DELIVER | agent, loop trial | D-08 |
| B-11 | open | evidence | A trial with a real student, Small and Full: which questions are not clear, how often the loop stops, cost, and what the student corrects before the merge | `docs/small-or-full.md` | agent, loop trial | D-08 |
