<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Testing

Run tests only through `tools/run.mjs`. Its docstring lists the options and exit codes.

## Spend test time once

- **While you work:** `node tools/run.mjs -k <text>`. The text is part of a file name or of a test name.
- **At the end:** commit, then one full run with `--quiet`. A full pass on a clean checkout records the Git tree in the
  `.git` folder. The push hook accepts that record, so the tests do not run again.
- **Before the review:** `node tools/mutate.mjs --changed`. It tries small faults on the lines that you changed.
- **Not by hand:** the other operating systems. CI runs them.

A run on uncommitted work records nothing, because nobody can name the code that it tested.

## Write a test

- One file for each tool or area: `test/<area>.test.mjs`. The name of a test says the behaviour, not the function.
- Use the helper in `test/helpers/repo.mjs`. It copies the real tool into a small project in a temporary folder.
- Test what a user sees: exit code, output, files. Do not test that a text contains a sentence when you can run it.
- Include one case where something goes wrong: a missing file, a damaged file, no Git.
- `clock.test.mjs` runs all other tests with the clock one year ahead, without network, and in a temporary folder with a space, a
  quote and a special letter in its name. If it fails and the test alone passes, the test depends on today's date or on
  another machine, or a program does not quote a path.

## Which kind of test

Take the first kind that can see the fault. Each kind costs more time than the one above it.

| Kind | When | Example |
| --- | --- | --- |
| Example | One known input and its result | Most files in `test/` |
| Property with a fixed seed | A rule must hold for each input, and you cannot list the inputs: a parser, a file that is changed, a gate | `properties.test.mjs`, `python-properties.test.mjs` |
| Comparison with the real program | The code copies the behaviour of another program | The push gate against a real `bash`, in `properties.test.mjs` |
| Small faults (mutation) | You want to know if the tests are good. By hand, not in the full run | `node tools/mutate.mjs tools/gate.mjs` |

- **A property states a rule that a user needs,** not a copy of the code. Break the code one time and see it fail.
- **The seed is fixed,** so each run gives the same result. A failure prints its seed. Repeat it with `AIKIT_SEED=<seed> AIKIT_CASES=1`.
- **Search longer by hand** after a change in a parser or a gate: another `AIKIT_SEED` and, for example, `AIKIT_CASES=3000`. Each
  fault that you find also becomes one plain example test.
- **Read each missed fault of `tools/mutate.mjs`.** If a user would notice it, add a case to a test. If not, leave it. There is no
  number to reach: a number would invite tests without a purpose.
- **Call an exported function** when you test many inputs, and start the real program for the exit code and the output. A new
  process for each input makes the run slow.

## When a test fails

Read the message and find the cause. Do not run it again and hope. Use `--repeat 5` with `-k` to see whether a failure is
random. A test that fails at random is a fault: correct it, or stop and tell the owner.
