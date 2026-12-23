<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# From version 0.3 to version 0.4

Version 0.3 installed a folder `ai/` and files for several tools. Version 0.4 is one file, [starter.md](../../starter.md),
and needs no `ai/` folder. You can stay on version 0.3, but it gets no more updates, and **you must change one line in your CI**.

## If you have the workflow `ai-check.yml`

Version 0.3 put `.github/workflows/ai-check.yml` into your project. This workflow installs the kit from the newest state of
its repository, and the command `ai-fication-kit` is no longer there. The workflow then fails with "command not found". Do one
of these two things:

- **You stay on version 0.3:** in `ai-check.yml`, change `github:kunalsuri/ai-fication-kit` to
  `github:kunalsuri/ai-fication-kit#v0.3.0`. Use the same ending if you call the kit with `npx`.
- **You move to version 0.4:** delete the workflow, and remove it from the required checks on GitHub.

## Before you uninstall

**Be careful with the old uninstaller.** It deletes each file that it installed, **also if you changed the file**. This
includes your map, your `AGENTS.md`, your `CLAUDE.md` and your work log. We checked this with version 0.3.0 on 2026-12-23.
Commit everything and save your facts first.

## 1. Commit

```bash
git add -A && git commit -m "Before the move to ai-fication-kit 0.4"
git switch -c kit-0.4
```

Files that Git ignores are not in this commit. Look at them with `git status --ignored`.

## 2. Keep what only people know

Most of the old map describes the code, and an agent can read that by itself. Keep only facts that came from a person:

| Old file | Keep | New place |
| --- | --- | --- |
| `ai/guide/MODULE_MAP.md` | Rows marked `frozen`, with the reason. Notes about traps | A rule in the decisions, with a test if possible |
| `ai/guide/CONVENTIONS.md` | Rules that a person wrote and that no tool checks | The rules in `AGENTS.md` |
| `ai/guide/FEATURE_MAP.md` | Only the gotchas | A rule in the decisions |
| `ai/lab/decisions/` | All real decisions | The decisions of the project |
| `ai/lab/specs/` | Plans for work that is not finished | The new folder for specs |
| `ai/lab/WORKLOG.md`, `ai/analysis/`, the JSON files | Nothing. Git keeps them | |
| Your own lines in `AGENTS.md` and `CLAUDE.md` | All of them | The new `AGENTS.md` |

A row marked `[verified]` says that a person agreed. It does not say that the row holds a fact that an agent could not find.

Copy these facts into a file outside the project, for example `old-facts.md`. You give it to the agent in step 4.

## 3. Uninstall with the old version

You need Node 18 or newer. Get exactly the version that you installed. This example uses the tag `v0.3.0`:

```bash
git clone --branch v0.3.0 https://github.com/kunalsuri/ai-fication-kit.git ../kit-0.3
node ../kit-0.3/install.mjs uninstall . --dry-run    # shows what it will delete
node ../kit-0.3/install.mjs uninstall .
git status
```

The uninstaller reads `ai/install-manifest.json`. It keeps files that it did not install, such as pages that an agent added to
`ai/`, and the backups with `_bkp_` in the name. Look at them, then delete what you do not need. If you used the mode without
an `ai/` folder, there may be no list of files: then delete the files by hand and compare with Git.

Check that the workflow `ai-check.yml` is gone too.

Commit the result. If something is missing, take it back with `git restore --source=HEAD~1 -- <file>`.

## 4. Set up version 0.4

Follow [Getting started](../getting-started.md). Add this line to your first message:

```text
These facts come from the old kit. Ask me about each one before you use it: <path to old-facts.md>
```
