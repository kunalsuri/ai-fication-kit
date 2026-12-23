<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# CI

| Workflow | When | What |
| --- | --- | --- |
| `check.yml` | Pull request, push to `main` | The full test run on Linux, macOS and Windows, and on each supported Node release |
| `codeql.yml` | The same, and weekly | GitHub's security scan of the JavaScript code |
| `scorecard.yml` | Push to `main`, weekly | OpenSSF Scorecard for the repository's settings |

- **A branch without a pull request gets no CI.** Open a draft pull request.
- **Read the failed step,** not only the red mark. Reproduce it with `node tools/run.mjs -k <name>`.
- **Fails on one system only:** look for path separators, line endings, upper and lower case in names, and slow programs.
- **Actions are pinned** to a full commit, with the version in a comment. Dependabot proposes updates. Take the commit from
  the action's own release page, never from memory.
- **Node versions** are the releases in long-term support. Look at [the release schedule](https://github.com/nodejs/Release)
  before you change them.
- **GitHub switches off a workflow with a schedule** when a repository is quiet for a long time. A missing check is not a green
  check. Only the owner switches it on again.
- **CI is a gate only when the host requires it.** The owner sets branch protection for `main`: a pull request, green
  checks, no force push. An agent does not change these settings and says when they are missing.
