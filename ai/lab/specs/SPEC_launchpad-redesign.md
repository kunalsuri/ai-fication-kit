<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# SPEC: Redesign the kit to the launchpad standard (v0.4.0)
> **Status:** draft
> **Author:** AI draft `[inferred]` · **Date:** 2026-12-23 · **Revision:** 1

This is the plan for the whole redesign. The owner approves it once. Each milestone in §6 is then one pull request.
The reasons are in `docs/dev/lessons-learnt/launchpad-golden-standard.md`; codes such as (D1) point to lessons there.

<!-- verify-ignore:start -->

## 1. Goal

One command prepares an existing project so that a coding agent can take an approved plan to a tested pull request
without help. The kit installs three things: a **memory**, **gates** and a **loop** with two decisions for the owner.

Today the kit is mainly a map with many text instructions. After this change it is a small harness whose rules are
checked by programs. The human-verified map stays: it is what the launchpad does not have.

**These stay true:** the kit never overwrites a user's file without a backup and consent. Agents never write
`[verified]`. No npm dependencies. No model calls in the CLI. No network use by an installed tool.

## 2. Decisions for the owner

| # | Question | Recommendation and reason |
|---|---|---|
| Q1 | Does old knowledge fail CI? | **No, it warns.** Broken paths still fail. Today agents move the audit commit to get green (B8). This loosens a gate, so it needs your yes |
| Q2 | How large is the default install? | **The core in §3**, about 20 files, down from about 95. The rest becomes `--with audits`. It replaces lite mode |
| Q3 | How does an installed project run the tools? | **One file inside the project**, `ai/tools/kit.mjs`. It works offline and has a fixed version. Cost: developers need Node 18 or newer, also in a Python project. Without Node the text parts still work and CI is the gate |
| Q4 | May the kit's tool run the project's tests? | **Yes, for two commands only** (`check` and `spec`), and only the check command that the owner approved. Today the kit promises that it never executes code. Without this, no gate is possible (D1). The installer itself still executes nothing |
| Q5 | Which tools get native files? | **AGENTS.md and `.agents/skills/` for all**, plus a generated `.claude/skills/` copy. The Cursor rules and Copilot prompt files stop. Copilot support for `.agents/skills/` has conflicting documentation, so test it before the old files go |

## 3. What the user's project gets

```text
AGENTS.md                      The map: task → where to look, commands, the loop, stop rules, golden rules. Max. 110 lines
CLAUDE.md                      One line: @AGENTS.md
.agents/skills/
  cold-start/SKILL.md          Fill the map (exists today)
  build/SKILL.md               Spec → approval → one criterion at a time → pull request
  review/SKILL.md              Independent review: own check first, no hints
  finish/SKILL.md              Before "done": records, one full check, push, read CI, ask the owner
.claude/skills/...             Generated copies of the four skills
.claude/settings.json          Two hooks: session summary, check before push. Only if the owner says yes
.github/workflows/ai-check.yml The check command and the knowledge check, outside the agent's control
.github/pull_request_template.md  What, why, how checked, not run, findings
ai/
  guide/MODULE_MAP.md          Directory → purpose → entry point → stability → status
  guide/<part>.md              Pages for important parts, with front matter. Starts empty; the agent proposes up to three
  decisions.md                 What the owner decided and why. Binding
  backlog.md                   Found and not fixed
  log.md                       One line per event
  specs/TEMPLATE.md            Goal, not included, criteria with tests, choices, progress, tried and failed
  config.json                  The check command, the single-test command, the default branch
  tools/kit.mjs                The tool in §4
```

An existing `AGENTS.md`, `CLAUDE.md`, settings file or pull request template is never replaced silently. The installer
keeps the current backup rules. For `.claude/settings.json` it prints the lines to add when the file already exists.

### Two marks, two meanings

Today one line ("Last verified ... @ commit") carries the human's audit and also the technical drift point. Split them:

- `[verified] (date)`: a **human** confirmed this. Only a human writes it.
- `checked_at: <commit>`: an **agent** read the code at this commit and found the text true. An agent may write it.

`stale` compares with `checked_at` and warns. The human's audit is never touched to make a check pass.

## 4. The installed tool

`node ai/tools/kit.mjs <command>`. Standard library only, one file, generated from `lib/`.

| Command | What it does | Lessons |
|---|---|---|
| `now` | Session summary, about 20 lines. Always exits 0 | B5, D9 |
| `about <file>` | Map row, stability, pages, decisions, open problems, specs and tests for a file. Says where it looked when it finds nothing | B4, F4 |
| `lint` | Broken paths, bad rows, unlinked pages, guide too long. Exit 1 on a problem | B8, D10 |
| `stale` | Pages older than their code. Warns, exits 0 | B8 |
| `spec <file> [--write]` | Runs each criterion's test. With `--write`, ticks only what passed | C1 |
| `check` | Runs the check command. On a clean commit that passes, records the exact tree in `.git/` | D5 |
| `gate` | For the push hook: allows a recorded tree, otherwise runs `check`. A crash blocks | D1, D9 |

"No test ran" is a failure when the test program shows it (D4). Where the kit cannot tell, it says so.

## 5. What happens to today's parts

| Today | After |
|---|---|
| `MODULE_MAP.md`, stability, `[inferred]` and `[verified]`, guided `audit` | Stay |
| Installer safety: hashes, backups, uninstall, update, migrations | Stay, and carry the change to v0.4.0 |
| `verify`, `drift`, `status`, `doctor`, `orient` in the kit's CLI | Stay. `drift --strict` fails on missing or unmapped paths, not on age |
| `ARCHITECTURE.md`, `FEATURE_MAP.md`, `CONVENTIONS.md`, `PROJECT_OVERVIEW.md` | No longer installed as empty forms. Existing filled files stay and still work |
| `WORKLOG.md`, `ROADMAP.md`, `lab/` folders | Replaced by `log.md`, `backlog.md`, `decisions.md`, `specs/` in new installs. Existing ones are kept |
| add-feature, fix-bug, implement-spec | One skill: `build`. A small fix needs no spec, only a failing test |
| review-change | `review`, with its own check first |
| The seven audit and report workflows | Optional: `--with audits` |
| Lite mode, `simply-ai-native` | The command stays and installs the core |
| `.cursor/rules`, `.github/prompts`, `.github/chatmodes` | No longer installed (Q5). VS Code now calls chat modes custom agents |

An update never deletes a file that the user edited. Files that the kit owns are offered for deletion, as today.

## 6. Milestones and criteria

Work goes in this order. Each milestone is one pull request, with an independent review, and leaves the kit releasable.
New tests use Node's own test runner, one file per area in `test/unit/`, so that one test can run alone.

### M0. A gate that can be trusted
- [x] No test depends on today's date: a fresh audit is always "today" (done in the pull request with this spec)
- [ ] The suite also passes with the clock one year ahead (test: clock.test.mjs)
- [ ] A page older than its code gives a warning and exit 0 with `--strict`; a missing path still gives exit 1 (test: drift-stale.test.mjs) (Q1)
- [ ] The open Dependabot updates are in, with the CodeQL steps on one version (checked by CI)

### M1. True instructions
- [ ] Every command in every installed file can run in the project that received it (test: installed-commands.test.mjs)
- [ ] Every path in every installed file exists, or the text says who creates it (test: installed-paths.test.mjs)
- [ ] No installed file contains `<fill in` text except the templates and the map (test: installed-placeholders.test.mjs)

### M2. The small core
- [ ] A default install writes only the files in §3 (test: core-files.test.mjs)
- [ ] The installed AGENTS.md has at most 110 lines and links every skill (test: core-guide.test.mjs)
- [ ] Each `.claude/skills/` file equals its source in `.agents/skills/` after generation (test: skill-copies.test.mjs)
- [ ] An update from v0.3.0 keeps each edited and each `[verified]` file, byte for byte (test: update-from-030.test.mjs)
- [ ] Uninstall after a default install restores the project exactly (test: core-uninstall.test.mjs)

### M3. Memory
- [ ] `about` returns the map row, decisions, open problems and tests for a file, and says where it looked when empty (test: about.test.mjs)
- [ ] `now` exits 0 without Git, without `ai/` and with a damaged file (test: now.test.mjs)
- [ ] `lint` fails on a missing path, a duplicate ID and a line number in "Where" (test: lint.test.mjs)

### M4. Gates and the loop
- [ ] `spec --write` ticks a criterion only when its test passed, and unticks it when the test fails (test: spec.test.mjs)
- [ ] `check` records a tree only for a clean commit and a pass (test: check.test.mjs)
- [ ] `gate` blocks a push after a failed check, after a crash and after an edit since the last pass (test: gate.test.mjs)
- [ ] The hook does not react to a commit message that only contains the words "git push" (test: gate-command.test.mjs)
- [ ] In a sample project, one broken line makes the installed check fail, and the repair makes it pass (test: gate-proof.test.mjs)

### M5. The kit uses its own design
- [ ] This repository runs on the installed core: one guide, no second copy of a rule, its own hooks (test: dogfood.test.mjs)
- [ ] README and the user guides describe the new core, with no claim of speed or quality without data (owner reads)
- [ ] A fresh agent sets up a project it has not seen, from one message, and the owner reads the record (owner checks)

### M6. Evidence (needs your budget approval, not part of v0.4.0)
- [ ] Two conditions, project with and without the kit: cost, time and human corrections per task. Replaces roadmap item C12

## 7. Not included

The agent queue, a search index, a server (roadmap item C19), monorepo work (C4), new languages for `orient`, a merge by
an agent, and publishing to npm.

## 8. Risks

| Risk | Answer |
|---|---|
| A small install loses something that users need | `--with audits` keeps it, and an update deletes no edited file |
| The kit starts to execute code (Q4) | Two commands, one approved command line, stated in `SECURITY.md` |
| The hook gives false safety | The guide states its limits, and the report names missing branch protection (D8) |
| The design is copied from one project | The launchpad is one Python project with one owner. M5 tests on another project before release |
| More instructions could cost more and help nothing | The install becomes smaller, and M6 measures it |

## 9. Progress
- [2026-12-23] Read the launchpad's records and installed the kit in a sample project. Corrected the test with the fixed
  date: 526 of 526 pass. Next: the owner answers Q1 to Q5, then M0.

## 10. Tried and failed
- Nothing yet.

<!-- verify-ignore:end -->
