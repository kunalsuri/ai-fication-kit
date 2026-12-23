<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Security

## What the kit does on your computer

- **`starter.md` is an instruction for your agent.** The agent creates files and runs commands with the rights that you give
  it. Read the file first. For work without supervision, use a container, a virtual machine or a cloud session, without
  your passwords.
- **Check where the file comes from.** Copy it from this repository. A changed copy can tell your agent to do something else.
- **`tools/check-setup.mjs` runs code.** It runs the check command that stands in the `AGENTS.md` of the project that you
  name, in a copy of that project. A copy is not a sandbox. Use the tool only for projects that you trust.
- **The other tools** run Git and the tests of this repository. No tool uses the network, and there are no packages.

## Report a problem

Open a private report on GitHub: **Security**, then **Report a vulnerability**, or go to
<https://github.com/kunalsuri/ai-fication-kit/security/advisories/new>. Please do not open a public issue for it.
