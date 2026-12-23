<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Specs

A spec is the plan for one piece of work. It lives here from the owner's approval until the change is merged. Then it goes, and
Git keeps it. Copy this form to `<name>.md`:

```markdown
# Spec: <name>

Status: draft

## Objective
What a user can do afterwards, with one example. Then what is not included.

## Acceptance criteria
- [ ] When X happens, the tool does Y (test: <name>.test.mjs)
- [ ] When Z is missing, the tool stops and says so (test: <name>.test.mjs)
- [ ] The page is easy to understand (owner reads)

## Choices
Details that the spec left open, and what the agent chose.

## Progress
- [YYYY-MM-DD] Last check and its result. Next step.

## Tried and failed
```

- **Status** is `draft`, `approved` or `done`. Write `approved` only after the owner says so in a message, with the date.
- **One line for each criterion,** and each one names its test file. `node tools/spec.mjs <spec> --write` runs the test and ticks
  the box. A test that does not exist is never a pass.
- **Include a case where something goes wrong.**
- A criterion that only a person can judge ends with `(owner reads)`. Its box stays open until the owner has read it.
