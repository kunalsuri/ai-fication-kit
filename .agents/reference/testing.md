<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Testing

Run tests only through `tools/run.mjs`. Its docstring lists the options and exit codes.

## Spend test time once

- **While you work:** `node tools/run.mjs -k <text>`. The text is part of a file name or of a test name.
- **At the end:** commit, then one full run with `--quiet`. A full pass on a clean checkout records the Git tree in the
  `.git` folder. The push hook accepts that record, so the tests do not run again.
- **Not by hand:** the other operating systems. CI runs them.

A run on uncommitted work records nothing, because nobody can name the code that it tested.

## Write a test

- One file for each tool or area: `test/<area>.test.mjs`. The name of a test says the behaviour, not the function.
- Use the helper in `test/helpers/repo.mjs`. It copies the real tool into a small project in a temporary folder.
- Test what a user sees: exit code, output, files. Do not test that a text contains a sentence when you can run it.
- Include one case where something goes wrong: a missing file, a damaged file, no Git.
- `clock.test.mjs` runs all other tests with the clock one year ahead and without network. If it fails and the test alone
  passes, the test depends on today's date or on another machine.

## When a test fails

Read the message and find the cause. Do not run it again and hope. Use `--repeat 5` with `-k` to see whether a failure is
random. A test that fails at random is a fault: correct it, or stop and tell the owner.
