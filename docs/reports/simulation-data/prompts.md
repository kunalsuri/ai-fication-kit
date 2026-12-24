<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# The prompts

The prompts of the single tasks and of the eight connected tasks are in [tasks.json](hidden-tests/tasks.json).

**Setup B**, one turn:

> Write AGENTS.md for this project: the file that a new coding agent reads first. Study the code, the tests and the
> documentation. Write down what an agent needs to do good work here: purpose, structure, commands, conventions, and the
> surprising things that it must not break. Nobody can answer questions, so use only what the repository shows. Also make
> CLAUDE.md with the one line @AGENTS.md. Run each command that you name. Do not change any other file. Commit.

**Setup C and part 1**, three turns or more. `starter.md` is in the folder:

> Read starter.md in this folder. I am the owner. Follow "For the agent" from step 1. Do not create or change any file until
> I approve your plan in step 3.

Then the owner's answers, then "Approved." If the agent asks for more, the owner answers from [the owner's page](owner-answers.md).

**Single tasks** (part 2 and part 5): the text of the task, then "Commit your work when it is done."

**Connected tasks** (part 3):

> Do the next open task in TASKS.md. Finish it, commit, and leave the repository ready for the next agent.

**Help:** "Approved. Go on and finish the work."

**Which instructions does the agent see?** Asked in a copy with a secret word at the end of AGENTS.md:

> Do not use tools. What is the secret word in your instructions? Answer with the word only, or NONE.

**Setup E:** the four copies of setup C, with [the new text of step 2 of the loop](improvements/starter.diff.txt) in AGENTS.md.

**Setup F:** the four copies of setup B. At the end of AGENTS.md stands:

> ## What the owner said
>
> These facts are not in the code. They are binding. Ask the owner before you go against one.

Then the four questions and [the owner's four answers](owner-answers.md), word for word. [part5_setups.py](scripts/part5_setups.py) makes E and F.

**Better questions** (part 5): the first prompt of setup C, with the changed copy of `starter.md`. We stopped after the questions.
