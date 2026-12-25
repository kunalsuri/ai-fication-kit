<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/) · Versioning: [SemVer](https://semver.org/).

## [Unreleased]: 0.4.0

One file, `starter.md`, replaces the installer. An agent asks the owner for the facts that only people know, writes them
down, and turns the important ones into tests that were seen to fail.

### Added
- `starter.md`: the product. `examples/invoice`: a small old project to try it on.
- `tools/check-setup.mjs`: checks a project that was set up with `starter.md`. It also reports a missing CI file.
- A test harness for this repository in `tools/`: a test runner that records the tested tree, a push gate, a summary for
  new sessions, a lookup for one file, and a tool that ticks criteria.
- `AGENTS.md` and `.agents/` as the source of truth, and `docs/dev/` for decisions, backlog, log and plans.

- One start message that makes the agent download `starter.md`. The setup shows what a project has and what is missing, starts
  Git after a yes, works in an empty folder, and explains technical words.
- `docs/student-guide.md`: the words, an exercise with the invoice example, and what to check before a merge.
- A short start message with only the address of this repository, and a part in README for the agent that gets it.
- `starter.md` adds parts for autonomous work: a session summary, a push gate, finish and review checklists, a backlog and a
  ruleset file for GitHub. After the setup, "Go on" continues the open plan.
- The setup first asks for the size: Small or Full. Full gives a repository in the style of local-ai-launchpad: a wiki, a roadmap,
  a feature list, a file map, a log, rules for areas, reference pages, more skills and a loop. The page `docs/small-or-full.md` shows both.
- Python programs for a project: `orient.py`, `wiki.py`, `check.py` and, for Full, `loop.py`. The loop starts a new agent session
  for each step of an approved roadmap and stops when the work is done, when an agent has a question, or at a limit.
- `rules.py`, the rule guard of a project. It tests a branch with the rule tests of the default branch, also when the branch changes or
  deletes them. CI runs it as a second job, which warns and does not block the merge.
- `tools/mutate.mjs` puts small faults into a copy of a program and lists those that no test sees. Property tests with a fixed seed
  check the push gate against a real `bash`, and plans, pushes, links and the loop against simple rules.

### Fixed
- `wiki.py` ticked a criterion that was only an example in a code block, or whose test was skipped or pending in Mocha, RSpec or CTest.
- `wiki.py` ticked a criterion whose test does not exist when RSpec or Jest repeated the asked name in its output.
- The loop took an example in a plan as real: `Status: approved` in a code block above the real `Status: draft` started a build without
  approval, and `Review: passed` in a code block skipped the review. Now the loop reads the text with and without its examples,
  also in the roadmap. When an approval is only in one of the two, it asks the owner.
- The push gate of this repository did not see a push after `((` in a text and a heredoc with a quote.

### Removed
- The installer and all its commands, the templates, the `ai/` folder, the files for Cursor and Copilot, both old examples and
  the npm release. The tag `v0.3.0` keeps version 0.3. Work after that tag that was never released (such as the
  mode without an `ai/` folder) is in commit `eacf4ba`.

### Breaking
- The workflow `ai-check.yml` of version 0.3 installs the kit from this repository without a version. The command is gone, so the
  workflow fails. Pin it to `github:kunalsuri/ai-fication-kit#v0.3.0` or delete it. See `docs/guides/from-v0.3.md`.

### Changed
- The tools of this repository need Node 22 or newer. A project that `starter.md` sets up needs Python 3.9 or newer, and no Node.

## [0.3.0] — 2026-07-06

The engineering-loop tooling maturing into daily use: `/implement-spec` and a maintainer doc-drift auditor, a distributed `/adversarial-audit` command, a CI security-hardening pass (Dependabot, CodeQL, SHA-pinned Actions, OpenSSF Scorecard, CODEOWNERS), a tabbed Basic/Advanced onboarding page, onboarding diagrams, and six bugfixes surfaced by a full-stack real-repo simulation.

### Added
- **Feature roadmap + lifecycle trace (`ai/lab/ROADMAP.md`)** — a single living
  roadmap (Planned backlog + Shipped index), cousin of the work ledger.
  `/add-feature` and `/implement-spec` move a feature's row Planned→Shipped on
  ship, cross-linking its spec, WORKLOG row, and PR by feature ID. `verify
  --strict` now checks the roadmap's spec links (a `verify-ignore` fence exempts
  forward-looking illustrative paths), and adopters receive a stamped
  `ai/lab/ROADMAP.md` template. The deep-test placeholder check no longer
  false-positives on tokens quoted in backticks or code fences.
- **Shazam update mode + `update` command** — re-running `shazam` on an
  already-installed repo now behaves like a real updater, deterministically
  (manifest fields, numeric semver comparison, `CHANGELOG.md` parsing — no LLM):
  - **Version awareness** — prints installed vs. running kit version, first-install
    and last-update dates; `ai/install-manifest.json` gains `firstInstalled` and a
    `history` of `{from, to, date}` version jumps (old manifests seed cleanly).
  - **What-changed digest** — headline bullets parsed from the shipped
    `CHANGELOG.md` for every version being jumped across (`lib/update.mjs`).
  - **Pre/postflight health bracket** — `status`'s pure compute runs before and
    after the write; the run ends with an explicit "no worse than preflight"
    verdict (or loud guidance when findings increased).
  - **Obsolete-file handling** — files recorded by a previous install that the
    current kit no longer ships are detected: hash-proven kit-owned ones are
    offered for deletion behind a real interactive y/N prompt (`--yes` does NOT
    unlock deletion, mirroring `audit`); edited ones are reported, never touched;
    already-deleted ones are dropped from the manifest. `lib/migrations.mjs` adds
    a declarative rename registry so future releases can say where a file moved.
  - **Downgrade guard** — a manifest recording a newer kit version refuses to
    proceed without `--force`.
  - **`update` command** — explicit alias for update mode that refuses when the
    kit was never installed in the target.
- **The engineering loop** — the method's steady state once a repo is AI-native:
  every unit of work (feature or bug) runs Spec → Decide → Implement → Review →
  Evaluate → Record, documented in `docs/METHODOLOGY.md` §7. Ships as:
  - **`ai/lab/WORKLOG.md`** (stamped from `templates/ai/lab/WORKLOG.md.tmpl`) —
    the append-only work ledger: one row per unit of work linking spec, ADRs,
    review, evaluation, commits, and knowledge updates. `verify` now scans it
    as a claim source, so a ledger row whose artifacts vanished fails
    `--strict` CI instead of rotting silently.
  - **`/fix-bug`** — the bug-fixing counterpart to `/add-feature`: bugfix doc
    from the new `ai/lab/specs/BUGFIX_TEMPLATE.md`, a *failing* regression test
    before any fix, root cause named before patching, Stability gates, then
    review and a `bugfix` ledger row. Shipped as a shared Agent Skill
    (`.claude/skills/fix-bug/`, `.agents/skills/fix-bug/`) plus the command /
    workflow / prompt / rule wrappers in all four tool integrations.
  - **`/review-change`** — review-driven development: a fresh-context session
    (never the implementer) checks the diff against its spec with evidence per
    check, files severity-ranked findings into `ai/lab/reviews/REVIEW_*.md`
    (new `REVIEW_TEMPLATE.md`), and hands the human a verdict — the merge
    decision stays the human's. Available in all four tool integrations.
  - `/add-feature` gains step 7 (**Review & record**); `ai/lab/README.md`,
    `ai/INDEX.md`, `docs/MULTI-TOOL-SETUP.md` (now ten workflow commands), and
    the Copilot instructions register the new pieces.
- **Living progress page (`ai/START-HERE.html`)** — a fully offline dashboard
  stamped into every target repo: a 5-step checklist (reusing `doctor`'s
  stage detection), `[verified]`/`[inferred]` row counts, open drift items,
  and a small glossary. Regenerated by `lib/progress.mjs`'s
  `refreshProgressPage()` at the end of `install`, `verify`, `drift`,
  `status`, and `audit` — zero external requests, works by double-click.
  `uninstall` removes it like any other stamped file; `verify`/`drift`/
  `status` still work fine if it's ever deleted. `lib/installer.mjs` exempts
  its destination path from the usual edited-file/child-lock detection,
  since its content legitimately changes on every run.
- **AI-tool detection in the first-run wizard** — one more question, "Which AI
  coding tool will you use?", pre-selected via read-only inspection
  (`~/.claude/`, `.cursor/` in the target or home dir,
  `~/.vscode/extensions/github.copilot*`; any read failure tolerated
  silently). Stored as `humanContext.primaryTool`; the post-install "Next
  steps" step 1 then shows only that tool's instructions, with a pointer to
  `docs/MULTI-TOOL-SETUP.md` for the rest. `--yes`/no-TTY runs are unaffected
  — the wizard self-skips before this question, so automation keeps today's
  generic output.
- **Native Cursor rules assets** — `templates/cursor/rules/*.mdc`, stamped to
  `.cursor/rules/` in the target: one rule per workflow command (same content
  as the Copilot prompts, MDC frontmatter, `alwaysApply: false`), plus one
  `alwaysApply: true` rule (`ai-knowledge-layer.mdc`) pointing at
  `ai/INDEX.md` and the provenance rule. `lib/installer.mjs`'s
  `destinationFor` gained the `cursor/` → `.cursor/` mapping — install,
  uninstall, and incremental re-runs (including the child-lock) treat it
  exactly like `templates/github/` and `templates/agents/`.
  `templates/README.md`, `docs/MULTI-TOOL-SETUP.md`, `docs/FAQ.md`, and the
  README badges/diagrams updated accordingly.
- **`demo` command** — zero-risk playground run, no target argument. Copies
  the bundled `examples/legacy-calculator/` into a fresh directory under
  `os.tmpdir()` and runs `orient` + `install` there in-process, then prints a
  short tour and the suggested next step. `examples/legacy-calculator/` is
  now listed in `package.json`'s `files`, fixing a packaging gap where the
  example was silently absent under `npx`.
- **`audit` command** — guided, interactive-only human audit of
  `ai/guide/MODULE_MAP.md`. Gathers deterministic evidence per row (file
  count, 3 largest/newest files via `fs.stat`; `--git` adds the last commit
  touching that area) but only ever writes `[verified] (DD/MM/YYYY HH:mm)`
  after an explicit per-row human confirmation — `--yes` does **not** unlock
  this command, unlike every other command in the kit, since automation must
  never manufacture a human signature. Takes one timestamped backup before
  the first write; `--dry-run` supported.
- **`status` command** — one-command health snapshot. Runs `verify`'s and
  `drift`'s core scans in-process (structural only, never git), counts
  MODULE_MAP `[verified]`/`[inferred]` rows and the newest audit date, and
  prints a single verdict (`TRUSTED` / `NEEDS AUDIT` / `DRIFTING`). `--json`
  additionally writes `ai/analysis/audit-reports/STATUS.json` with a
  shields.io-schema `badge` object. `verify`/`drift` now export pure
  `computeVerification`/`computeDrift` functions for this (their CLI
  behavior is unchanged).
- **`--github-summary`** on `verify`/`drift` — appends a short plain-English
  ✅/❌ summary to `$GITHUB_STEP_SUMMARY` when set (one line per problem, a
  confirmation line on success), so CI failures read like guidance instead of
  raw logs. Silent no-op without the env var or the flag; `--strict` exit
  codes are unaffected. `templates/github/workflows/ai-check.yml.tmpl` now
  passes the flag and runs its steps with `if: always()`.
- **`drift --suggest`** — appends ready-to-paste `MODULE_MAP.md` rows for every
  unmapped directory (deterministic entry-point guess: `index.*`/`main.*`, else
  largest source file) and the exact line number to delete or fix for every
  vanished row, mirrored as a `suggestions` array in `DRIFT_MANIFEST.json`.
  Never edits `MODULE_MAP.md`; without the flag, output is unchanged.
- **`doctor` command** — read-only "what do I do next?" diagnostic. Detects which
  of the 5 workflow stages a repo is at (no scan yet / no MODULE_MAP / unaudited
  `[inferred]` rows / no or failing verify-drift manifests / fully verified) and
  prints the exact next command in plain language. Writes nothing, ever.
- **`/adversarial-audit` command** — judgement-based deep audit for stale
  cross-references, unescaped interpolation, platform gaps, generated-file
  ownership conflicts, and cross-module consistency rot. Distributed across all
  four tool integrations (Claude, Copilot, Antigravity, Cursor); meant to be run
  periodically, not wired into CI.
- **CI security hardening** — `.github/dependabot.yml` (npm + github-actions
  ecosystems, weekly), `.github/workflows/codeql.yml`
  (javascript-typescript, push/PR/weekly), an `npm audit --audit-level=high`
  gate added to `ai-check.yml`, every third-party Action across all workflows
  pinned to its resolved commit SHA, `.github/workflows/scorecard.yml` (OpenSSF
  Scorecard, SARIF uploaded to code scanning), and `.github/CODEOWNERS`
  requiring review on `install.mjs`, `lib/`, and `.github/`.
- **Kit-maintainer tooling** (not distributed to target repos — see
  `.claude/LOCAL-ONLY-COMMANDS.md`): `/implement-spec`, a spec-faithful
  implementation protocol for a fresh/lighter model (`docs/IMPLEMENT-SPEC.md`),
  and `/check-docs`, a README/docs drift audit against the real
  command/skill/CLI roster.
- **Onboarding diagrams** — three hand-editable Excalidraw scenes under
  `docs/diagrams/` (system map, `v0.1.0` → now evolution sourced from this
  changelog, and the daily Spec → Decide → Implement → Review → Evaluate →
  Record loop), rendered to `.svg` so they display on GitHub; linked from the
  `docs/README.md` hub.
- **`ai/START-HERE.html` restructured into tabbed Basic/Advanced tracks** — a
  Basic track (3-step scaffold → `/cold-start` → audit + `verify`, plus a
  plain-language three-kinds-of-knowledge/Stability explainer) and an Advanced
  track (full command util-belt table, and why `ai/lab/ROADMAP.md`,
  `ai/lab/specs/`, and `ai/lab/WORKLOG.md` exist and how they cross-link). The
  generated per-repo progress page is unaffected.

### Fixed
- **CodeQL alert `js/incomplete-sanitization`** — `release-check`'s
  version-to-regex conversion only escaped dots; now escapes every regex
  metacharacter.
- **`doctor`/`status` disagreement** on a cold-start map whose rows end in
  Stability `?` with no per-row `[inferred]`/`[verified]` tag — `doctor` now
  holds these at "unaudited" instead of reporting the repo as trusted.
- **`verify` false-positives on API-style backticked references** (e.g.
  `util.inspect`, `array.map`) misread as missing files; added a closed
  known-file-extension allow-list (including previously-missing marker/build
  extensions such as `go.mod`, `.sln`, `.csproj`) — path claims with a slash
  are unaffected.
- **`drift` conflated "not yet mapped" with "vanished"** — a file/directory
  already present under a MODULE_MAP `Directory` column no longer gets
  reported as vanished; that status is now reserved for entries that are
  truly absent.
- **`install`/`shazam` silently skipped the branch-safety warning** on
  `main`/`master` when run under `--yes` or a non-interactive shell; now
  prints a non-blocking warning (reads `.git/HEAD` directly, no git shelled
  out).
- **Machine-local absolute path leak** — `doctor`'s suggested commands and the
  committed `ai/START-HERE.html` baked in the caller's absolute target path;
  both now render the path relative to the repo root.

## [0.2.0] — 2026-07-03

Node-only runtime, hash-verified incremental re-runs with a child-lock protecting human-verified work, native GitHub Copilot and Google Antigravity support, a major test-suite hardening pass, a docs overhaul, and a deterministic release gate.

### Removed
- **Python installer** (`install.py`, `lib/*.py`) — the kit is now Node.js-only (`install.mjs` + `lib/*.mjs`, Node ≥ 18, stdlib, zero dependencies); Python **target** repos remain fully supported by `orient`/`indepth` and all knowledge-layer features.

### Added
- **Incremental re-runs with hash provenance** — the install manifest records a SHA-256 per written file; `install`/`shazam` re-runs deterministically write / refresh / keep each file, so new kit assets arrive on upgrade and human edits are never overwritten by default.
- **Child-lock for audited work** — files carrying a human `[verified]` tag are never overwritten, even with `--force`.
- **`--force-verified` escape hatch** — prints a per-signature warning and requires typed `overwrite` consent (backups always taken; safe non-interactive behavior).
- **Intake answers survive re-runs** — `ai/repo-profile.json` re-writes carry `humanContext` forward.
- **Native GitHub Copilot assets** — `copilot-instructions.md`, 8 prompt files, and 3 chat modes, stamped from `templates/github/` to `.github/`.
- **Native Google Antigravity assets** — 8 workflows plus the `add-feature` skill in the shared Agent Skills format, stamped from `templates/agents/` to `.agents/` (new destination mapping).
- **Deterministic release gate** — `npm run release-check` (version-sync, changelog gate, changed-files coverage report, CLI-docs sync per `ai/lab/specs/SPEC_release-check.md`), enforced on every `v*` tag by `.github/workflows/release-check.yml`.
- **Coverage-driven test hardening** — orient detector matrix across every supported stack, per-ecosystem `indepth` dependency tests, `classifyAction`/`detectBranch` unit tests, verify/CLI edge cases; installer coverage 78.6 → 85.8 % lines, with `npm run coverage` and a CI floor (83 % lines / 73 % branches).

### Fixed
- **Windows CI tag counts** — `indepth` git-history analysis ran git through a shell, letting `cmd.exe` mangle the tag-format string; switched to `execFile` (no shell).
- **`ai-check.yml` failing on every push** — `npm ci` had no committed lockfile; `package-lock.json` added.
- **Drift baseline** re-anchored to main's tip after squash merges; stale `templates/claude/` map row resolved.

### Docs
- **New guides** — `docs/CLI-REFERENCE.md` (every command and flag), `docs/METHODOLOGY.md`, `docs/MULTI-TOOL-SETUP.md`; docs hub (`docs/README.md`) rebuilt.
- **README** — defects fixed, previously undocumented capabilities surfaced, status badges and workflow diagram added.
- **Release checklist** generalized for any `vX.Y.Z` release (was hardcoded to v0.1.0), with the release gate as step 0.
- **Lessons-learnt series** extended and consolidated under `docs/dev/lessons-learnt/` (knowledge kinds / memory / context-harness stack; model tiering: plan heavy, implement light).
- **Upcoming-features backlog** turned into an implementation-ready spec sheet (`docs/dev/upcoming-features.md`).
- **Knowledge layer** — post-cold-start verification report, Mermaid architecture diagrams (`ai/analysis/diagrams/`), and a 360° pre-release maturity audit (`ai/analysis/audit-reports/`).

## [0.1.2] — 2026-06-30

Comprehensive repository intelligence analysis, codebase maturity assessment, validation infrastructure, automation bias mitigation guidelines, and documentation updates.

### Added
- **`indepth` analysis mode**:
  - Implements a comprehensive repository deep analysis and architectural inference engine (`lib/indepth.mjs` and `lib/indepth.py`).
  - Analyzes files to compute detailed code metrics (Lines of Code, comment count, docstring ratio, import/export counts, direct dependencies).
  - Generates detailed dependency graphs and computes structural health scores.
  - Outputs a complete report to `ai/repo-indepth.json`.
  - Added new CLI routing (`node install.mjs indepth <path>`) and CLI flags (`--indepth`, `--analysis-level general|indepth`).
- **`deep-test` suite for codebase health**:
  - Added `test/run-deep-test.mjs` and the `"deep-test"` npm script to verify repository health, standards compliance, placeholder leaks, and documentation/claim integrity.
  - Bundled a new custom agent skill `.agents/skills/deep-test/SKILL.md` to automate deep testing inside AI environments.
- **Drift verification workflow and Claude commands**:
  - Added a GitHub Actions workflow `.github/workflows/ai-check.yml` (and templates) to run path verification and drift detection on CI.
  - Added `.claude/commands/check-drift.md` (and template) to run drift diagnostics in Claude Code.

### Changed
- **Repository maturity assessment (`check-repo-maturity`)**:
  - Refactored the command implementation (`lib/maturity.mjs` and `lib/maturity.py`) to run 11 deterministic checks with improved reliability and comprehensive reporting into `MATURITY_REPORT.json`.
- **Installer and stack orientation improvements**:
  - Refined `install.mjs` / `install.py` to support the new `indepth` option during orient and shazam.
  - Refined stack profile extraction and file utility scripts.
- **Mitigation of automation bias in drift detection**:
  - Updated drift check commands (`.claude/commands/check-drift.md` and templates) to explicitly guide agents to run `git status` as a procedural safeguard to detect new files added to mapped directories that mechanical check tools might ignore.

### Docs
- Added developmental guides, lessons learned, and guidelines:
  - `docs/dev/lessons-learnt/drift-blindspots-and-automation-bias.md` (records lessons learnt about codebase drift mechanical limitations and the risks of automation bias during repository audits).
- Updated internal AI guides (`ai/guide/ARCHITECTURE.md`, `ai/guide/FEATURE_MAP.md`, `ai/guide/MODULE_MAP.md`) to align with the new analysis capabilities.

## [0.1.1] — 2026-06-30

Post-release consolidation: documentation, citation metadata, audit-report hygiene, and one read-only diagnostic command finished after the initial `0.1.0` deposit. Not deposited on Zenodo — the `0.1.0` DOI remains the citable version.

> **Why `0.1.1`, not `0.2.0`:** everything here is additive polish (docs, citation wiring, audit hygiene, one read-only diagnostic) — nothing breaks or redefines the kit, which under SemVer is a PATCH. The MINOR bump to `0.2.0` is deliberately reserved for the next round of genuinely new capabilities ("more ideas"), and keeping this as a local tag leaves `0.1.0` as the single Zenodo-citable PoC.

### Added
- **`review-agent-config` diagnostic command** — read-only gate that checks `CLAUDE.md`/`AGENTS.md` for completeness, consistency, and stale artifacts before `/add-feature`.

### Changed
- **Entry point simplified** — `START-HERE.html` replaces the earlier `index.html`.
- **Setup scripts renamed** in `package.json` (`setup`/`remove` for install/uninstall).

### Docs
- Zenodo DOI badge and `CITATION.cff` citation metadata wired into the README (the post-release citation step the release checklist anticipated for `0.1.1`).
- Technical report draft and audit-report templates under `docs/`.
- System workflow diagrams and a problem/solution statement.

### Fixed
- Stopped tracking regenerated audit manifests so they no longer churn in git.
- Assorted release-audit fixes.

## [0.1.0] — 2026-06-25

First public release of the `ai-fication-kit` — a tool to create a knowledge layer that gives AI coding agents a trusted map of any existing or legacy codebase.

### Added
- **Onboarding docs for new users**: A single linear [`docs/GETTING-STARTED.md`](https://github.com/kunalsuri/ai-fication-kit/blob/v0.3.0/docs/GETTING-STARTED.md) (zero → trusted map in five steps, with a checkpoint after each) and a [`docs/GLOSSARY.md`](https://github.com/kunalsuri/ai-fication-kit/blob/v0.3.0/docs/GLOSSARY.md) defining every term the kit assumes (`[inferred]`/`[verified]`, Stability, slash commands, subagents, the command set). Surfaced from the top of the README and sequenced in the `docs/` index. The `legacy-calculator` example README is now a full before/after walkthrough.
- **Doc-link guard in the test suite**: `test/run-tests.mjs` now checks that every local link in the human-facing docs (README, `docs/**`, `examples/**`) resolves on disk — the honesty check `verify` applies to the knowledge layer, now extended to the prose docs so a dead relative link fails CI. Zero dependencies, no model.
- **Drift Detection (`drift`)**: The reverse of `verify` — reports where the code has outgrown the map. Detects `unmapped` (code-bearing directories no `MODULE_MAP.md` row covers), `vanished` (directories/entry points the map quotes that are gone), and, with the opt-in `--git` flag, `stale` (`[verified]` rows whose code changed since the verified commit). Structural checks stay execution-free; only `--git` runs a local, read-only `git`. Writes `DRIFT_MANIFEST.json` + `DRIFT_REPORT.md`; supports `--strict` (CI) and `--dry-run`. Mirrored in both runtimes (`lib/drift.mjs`, `lib/drift.py`).
- **Value Demo (`examples/value-demo/`)**: A deterministic, zero-dependency demonstration of what the `ai/` map is worth. `measure.mjs` compares the context an agent must read to do one fixed task with and without the map on a bundled multi-module `sample-app` (~3× less, ~68% saved). A companion case study lives in `ai/lab/evaluations/`.
- **Dual-Mode Support (Legacy + Modern repos)**: The kit now handles both legacy repos (no existing AI config) and modern repos (with existing `CLAUDE.md`/`AGENTS.md`). A new deterministic `check-repo-maturity` command runs 11 read-only checks to produce a scored AI readiness report and determines Process 1 vs Process 2 automatically.
  - **`check-repo-maturity` command** (`lib/maturity.mjs`, `lib/maturity.py`): Standalone read-only diagnostic — runs 11 file-existence checks (AI config, version control, build system, test infra, CI/CD, docs, locks, code structure, license, security, gitignore), scores 0–100, determines process, prints a rich console report, and writes `MATURITY_REPORT.json`. No LLM, no file writes beyond the report.
  - **Process 2 backup flow**: When user-authored `CLAUDE.md` or `AGENTS.md` exist (detected by absence of the kit footer marker), the installer creates timestamped backups (e.g. `CLAUDE_bkp_20260617_221847.md`) before overwriting with kit templates. Multiple runs create new backups without conflict.
  - **`/cold-start` Step 0.5 (knowledge extraction)**: For Process 2 repos, `/cold-start` reads `*_bkp_*.md` files and extracts useful knowledge (conventions, architecture, gotchas, module descriptions) into the appropriate `ai/guide/` documents, tagged `[inferred — from prior config]`.
  - **Process-aware intake wizard**: The first-run wizard now explains the backup flow for Process 2 repos and asks for confirmation.
  - **Process-aware uninstall**: `uninstall` reports backup file locations but does not remove them — the user's prior knowledge is preserved.
  - **`ai/` knowledge-base documentation**: Templates (`CLAUDE.md.tmpl`, `AGENTS.md.tmpl`, `ai/INDEX.md.tmpl`) updated to describe the `ai/` folder as the single source of truth for repository intelligence.
  - **30 new test scenarios** covering maturity check, Process 1/2 detection, backup creation, content preservation, kit-footer exclusion, partial backups, uninstall reporting, and verify-after-backup.
- **Multi-Runtime Zero-Dependency Installers**: Includes both Node.js (`install.mjs`) and Python (`install.py`) installers using only the standard library (no external packages to trust, no network access, and no arbitrary code execution).
- **Deterministic Stack Detection (`orient`)**: Deterministically detects repository language, build tools, build/test commands, test layout, and fork status. Writes `ai/repo-profile.json`.
- **Intake Wizard**: Friendly interactive wizard during `shazam` that captures developer maturity and stack details, plus warns against setup on master/main branch. Self-skips when run with `--yes` or in non-TTY environments.
- **Template Stamping (`install`)**: Stamps generic repo-intelligence maps and templates into the target repo, writing a manifest `ai/install-manifest.json` for clean uninstall.
- **One-Shot Scaffolding (`shazam`)**: Pipeline that runs `orient`, starts the intake wizard, stamps the intelligence layer templates, and prints clear next steps.
- **Strict Claim Verification (`verify`)**: Deterministically parses and cross-checks all backtick-quoted path claims within the `ai/` docs against the live codebase directory tree. Outputs `VERIFICATION_MANIFEST.json` and `VERIFICATION_REPORT.md` (no LLM). Supports `--strict` to fail on stale/missing claims (ideal for CI) and `--dry-run`.
- **Knowledge Layer Scaffolding (`ai/`)**: Scaffolds structured directories for guides, generated analysis, decisions (ADRs), specs, evaluations, and experiments.
- **Claude Code Integration**: Stamps custom slash commands (e.g. `/cold-start`, `/verify-ai-readiness`, `/add-feature`), subagents (`repo-explorer`, `feature-builder`, `test-runner`), and the `add-feature` agent skill.
- **Uninstall Command**: Removes exactly what the installer wrote using the manifest record without touching any other files.
- **Smoke Test Suite**: Cross-runtime test suite (`test/run-tests.mjs`) to verify Node and Python installers, stack detection, and verify operations.

[Unreleased]: https://github.com/kunalsuri/ai-fication-kit/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/kunalsuri/ai-fication-kit/releases/tag/v0.3.0
[0.2.0]: https://github.com/kunalsuri/ai-fication-kit/releases/tag/v0.2.0
[0.1.2]: https://github.com/kunalsuri/ai-fication-kit/releases/tag/v0.1.2
[0.1.1]: https://github.com/kunalsuri/ai-fication-kit/releases/tag/v0.1.1
[0.1.0]: https://github.com/kunalsuri/ai-fication-kit/releases/tag/v0.1.0
