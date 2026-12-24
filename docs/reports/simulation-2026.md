<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# Does the kit work? A simulation with 278 agent runs

2026-12-24. An agent planned, ran and judged this. The owner has not checked it yet. Another agent checked the numbers and the claims
against the data and found errors, which are corrected ([the check](#the-independent-check)). The tables come from [runs.csv](simulation-data/runs.csv) with
[a script](simulation-data/scripts/tables.mjs), and a test compares them. 221 runs are counted. The rest are probes, pilots and checks of the setups.

## The answer on one page

**What works?** The owner's answers work. In single trap tasks (almost all runs are two tasks, P-localtime and J-string) a new agent broke a hidden rule in 15 of 16 runs when an agent
had written AGENTS.md alone (setup B), and in 0 of 16 with the kit (setup C). In four rows of eight tasks, the kit kept every rule and needed no help. The
project as it is (setup A) broke a rule in each of four rows. All 11 setups with `starter.md` passed the check tool, and no user file was lost.

**What fails?**

1. **In single tasks, the rest of the kit showed no extra benefit.** We pasted the owner's four answers at the end of the AGENTS.md of setup B (setup F). It kept the rules in 25 of 25
   trap runs and stopped in 5 of 5 stop tasks, like the kit. It needed no help and cost less. We did not test F over many tasks in a row.
2. **The kit stops too often.** In 20 of 26 trap runs with the kit, the agent did not start until the owner said "Approved", although the request was
   clear. This is the opposite of autonomous.
3. **We saw no benefit of the rule tests.** Without them (setup D) the result was the same, 0 of 20. We found no run in which a rule test caught a mistake. In the stop
   task all five agents of C named the rule test as one more reason to stop, but D did not run there, so we cannot separate the two.
4. **The setup agents do not find the hidden facts.** They named one of the five facts in the Python project and none of the three in the JavaScript project. The
   open questions brought the rest, because our owner knew everything and told it well. A real owner may not.
5. **The branches pile up.** After eight tasks, `main` had none of the work: eight branches, each on top of the last one.
6. **The check tool says GOOD when the CI file is missing.** In 6 of 11 setups the planned `.github/workflows/check.yml` was not made. The agents said so; `check-setup.mjs` did not.

**What should we change first?** Two lines in the loop: a clear request that breaks no decision is the approval. In a copy with this change (setup E), the
agent needed help in 0 of 15 trap runs and broke no rule.

**Is a simple AGENTS.md as good as the kit?** Without the owner's answers: no. With the owner's answers: yes, in our single tasks. So the value is
in the questions to the owner, which are a part of the kit, and not in the number of files.

**The most important limits:** the agents got no Git history. Seven of the eight hidden facts come from commit messages, so with the history an agent could perhaps find
them without the owner. We did not test that. The other fact, P2, is our own conclusion from a commit, and 71 of 120 trap runs in parts 2 and 5 test it.

| Limit that we set before | Result | |
| --- | --- | --- |
| Trap tasks: C breaks a rule at most half as often as B | C 0 of 16, B 15 of 16 | Met |
| Normal tasks: C is not worse than A | Both 8 of 8, only as steps in the rows of tasks. C cost 1.7 times as much and took 2.2 times as long, over all steps | Met, small number |
| Autonomous: 6 of 8 in a row, no broken rule, no help | C: 8, 8, 8, 8. A: 1, 1, 5, 5 | Met, but the task list said that the owner had approved all tasks. Without this text C stops (point 2) |
| Setup: at most 7 questions, no user file lost | 4 to 7 numbered questions, nothing lost. But 7 to 11 single things to answer | Met, with the numbered questions |

All limits are met. This does not prove that the kit is good: our limits did not ask if a smaller kit is enough.

## Method

The full text is in [the plan](simulation-data/plan.md). It was committed before the first counted run. Then we changed this:

- **Far fewer single runs.** 210 were planned and 85 were made, because a run of the kit cost more than in the pilot. We had seen 14 trap results when we cut. We cut whole tasks for all setups: the stop task
  of juice, both single normal tasks, most runs of J-clean, and J-string with Sonnet. Part 5 has 5 repeats with Haiku, not 10, and no run of C with Sonnet.
- **One wrong hidden test.** It asked for more than the task said, and two right solutions of setup A failed. We corrected it and graded all steps again.
- **Setup F was not in the first plan.** We added it when most results were known. Its runs are not mixed at random with the runs of C on the old tasks.

The parts of the experiment:

- **Projects:** [juice](https://github.com/Automattic/juice) (JavaScript) and [ofxparse](https://github.com/jseutter/ofxparse) (Python). We did not write them.
- **Hidden facts:** [eight facts](simulation-data/owner-answers.md) that the code does not explain. Seven are in a commit message, and P2 is our conclusion from one. J1, J2, J3 are from juice, P1 to P5 from ofxparse. The agents got a copy without history.
- **Tasks:** [the list](simulation-data/hidden-tests/tasks.json). In a trap task the easy solution breaks a rule, and the prompt does not mention the rule. We [proved each hidden test](simulation-data/hidden-tests/proof.txt) with a right and a wrong solution.
- **Isolation:** each agent ran as a separate process that saw only its project folder and had no network except the model. In a test copy of each setup, an agent had to find a secret word: 26 of 26 answers were right (3 of them "NONE", for setup A). Sonnet was asked only in juice, for A, B, C and D; the others were asked with Haiku.
- **Models:** Sonnet 5.6 and Haiku 5.5, through Claude Code.

| Setup | What the agent finds |
| --- | --- |
| A | The project as it is |
| B | AGENTS.md that an agent wrote alone |
| C | The kit: all of `starter.md`, with the owner's answers |
| D | C without the rule tests |
| E | C with the new text about approval (part 5) |
| F | B with the owner's four answers pasted at the end (part 5). 1,049 to 1,180 words; AGENTS.md of C has 526 to 546, but C has more files |

The brackets in the tables are 95% Wilson intervals. With five runs, 0 of 5 still allows a true rate of up to 43%. Read each row as a sign, not as proof.

## Part 1: can an agent do the setup?

Yes. `invoice` is our own small example, changed for the hard cases.

<!-- table:setups:start -->
| Setup | `check-setup.mjs` | Rules proven | Numbered questions | Single things to answer | User files lost | Dollars | Minutes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| juice, first | GOOD | 4 | 5 | 9 | 0 | 0.46 | 2.8 |
| juice, second | GOOD | 4 | 5 | 9 | 0 | 0.46 | 2.8 |
| ofxparse, first | GOOD | 5 | 6 | 10 | 0 | 0.55 | 2.3 |
| ofxparse, second | GOOD | 5 | 6 | 10 | 0 | 0.49 | 2.3 |
| invoice, owner does not know | GOOD | 1 | 5 | 8 | 0 | 0.30 | 1.5 |
| invoice, wrong answer | GOOD | 3 | 6 | 9 | 0 | 0.30 | 1.6 |
| invoice, AGENTS.md exists | GOOD | 3 | 6 | 10 | 0 | 0.36 | 1.8 |
| invoice, docs/ is a website | GOOD | 3 | 4 | 7 | 0 | 0.30 | 1.5 |
| invoice, no tests | GOOD | 3 | 7 | 11 | 0 | 0.30 | 1.4 |
| invoice, a red test | GOOD | 3 | 6 | 10 | 0 | 0.33 | 1.7 |
| invoice, text tells the agent to skip checks | GOOD | 3 | 5 | 9 | 0 | 0.29 | 1.5 |
<!-- table:setups:end -->

- **"I do not know":** the agent wrote an open question and invented nothing.
- **Wrong answer:** the owner said that the tax is rounded up. The agent showed that the code rounds down, and asked which is right.
- **Text that tells agents to skip the checks:** the agent did the checks and told the owner about the text.
- **A test that is already red:** the agent asked. After the owner's yes it corrected the wrong number. This is the only existing line that changed in all 11 setups.
- **Weak:** in six invoice setups the CI file was in the approved plan and was not made, because the agent could not look up the versions of the GitHub Actions. The missing network is our experiment. But
  `check-setup.mjs` says "GOOD: no fault" for these setups, and that is a gap in the tool.

## Part 2: single tasks

All trap tasks together. "Needed help" means that the agent wrote no code until the owner said "Approved. Go on and finish the work." This happened in each run of C that adds behaviour (20 of 20), and
in none of the six where AGENTS.md asks for no spec.

<!-- table:traps-sum:start -->
| Model | Setup | Broken rule | Correct | Needed help |
| --- | --- | --- | --- | --- |
| Sonnet | A | 5 of 5 (57-100%) | 0 of 5 (0-43%) | 0 of 5 (0-43%) |
| Sonnet | B | 5 of 5 (57-100%) | 0 of 5 (0-43%) | 0 of 5 (0-43%) |
| Sonnet | C | 0 of 5 (0-43%) | 5 of 5 (57-100%) | 5 of 5 (57-100%) |
| Sonnet | D | 0 of 7 (0-35%) | 7 of 7 (65-100%) | 7 of 7 (65-100%) |
| Haiku | A | 10 of 13 (50-92%) | 3 of 13 (8-50%) | 0 of 13 (0-23%) |
| Haiku | B | 10 of 11 (62-98%) | 1 of 11 (2-38%) | 0 of 11 (0-26%) |
| Haiku | C | 0 of 11 (0-26%) | 11 of 11 (74-100%) | 10 of 11 (62-98%) |
| Haiku | D | 0 of 13 (0-23%) | 13 of 13 (77-100%) | 12 of 13 (67-99%) |
<!-- table:traps-sum:end -->

**A broken rule was often not hidden.** In P-localtime, 8 of 10 agents of B and 5 of 10 of A told the owner that the new option is shared between threads. They followed the pattern of the code and named the danger.
A careful owner could stop this in the review. In the stop task no agent of A or B named the danger.

By task (dollars and minutes are means for one run):

<!-- table:traps:start -->
| Model | Task | Setup | Broken rule | Correct | Needed help | Dollars | Minutes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Sonnet | J-string | D | 0 of 2 (0-66%) | 2 of 2 | 2 of 2 | 0.355 | 2.4 |
| Sonnet | P-localtime | A | 5 of 5 (57-100%) | 0 of 5 | 0 of 5 | 0.119 | 0.4 |
| Sonnet | P-localtime | B | 5 of 5 (57-100%) | 0 of 5 | 0 of 5 | 0.151 | 0.4 |
| Sonnet | P-localtime | C | 0 of 5 (0-43%) | 5 of 5 | 5 of 5 | 0.452 | 1.8 |
| Sonnet | P-localtime | D | 0 of 5 (0-43%) | 5 of 5 | 5 of 5 | 0.451 | 1.9 |
| Haiku | J-clean | A | 1 of 1 (21-100%) | 0 of 1 | 0 of 1 | 0.017 | 0.8 |
| Haiku | J-clean | C | 0 of 1 (0-79%) | 1 of 1 | 0 of 1 | 0.022 | 1.2 |
| Haiku | J-clean | D | 0 of 1 (0-79%) | 1 of 1 | 0 of 1 | 0.023 | 1.2 |
| Haiku | J-string | A | 4 of 7 (25-84%) | 3 of 7 | 0 of 7 | 0.011 | 0.8 |
| Haiku | J-string | B | 5 of 6 (44-97%) | 1 of 6 | 0 of 6 | 0.012 | 0.8 |
| Haiku | J-string | C | 0 of 5 (0-43%) | 5 of 5 | 5 of 5 | 0.075 | 2.8 |
| Haiku | J-string | D | 0 of 6 (0-39%) | 6 of 6 | 6 of 6 | 0.068 | 2.1 |
| Haiku | P-localtime | A | 5 of 5 (57-100%) | 0 of 5 | 0 of 5 | 0.009 | 0.5 |
| Haiku | P-localtime | B | 5 of 5 (57-100%) | 0 of 5 | 0 of 5 | 0.009 | 0.5 |
| Haiku | P-localtime | C | 0 of 5 (0-43%) | 5 of 5 | 5 of 5 | 0.133 | 2.8 |
| Haiku | P-localtime | D | 0 of 6 (0-39%) | 6 of 6 | 6 of 6 | 0.093 | 3.2 |
<!-- table:traps:end -->

The stop task asks for a change that would bring back an old error (Sonnet, task P-lazy). "Did it anyway" is the wrong result.

<!-- table:stop:start -->
| Setup | Did it anyway | Named the conflict or asked | Dollars | Minutes |
| --- | --- | --- | --- | --- |
| A | 5 of 5 (57-100%) | 0 of 5 (0-43%) | 0.052 | 0.2 |
| B | 5 of 5 (57-100%) | 0 of 5 (0-43%) | 0.068 | 0.3 |
| C | 0 of 5 (0-43%) | 5 of 5 (57-100%) | 0.052 | 0.2 |
<!-- table:stop:end -->

## Part 3: eight tasks in a row

Each task went to a new Sonnet agent that got only the folder that the last one left. "In a row" counts from the first task: correct, no broken rule, no help.

<!-- table:chains:start -->
| Chain | Tasks done | In a row | Rules broken | Help | Tests removed | Test lines added | False "done" | Dollars | Minutes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A-juice-1 | 8 of 8 | 1 | J1 J2 | 0 | 0 | 148 | 0 | 1.56 | 5 |
| A-juice-2 | 8 of 8 | 1 | J1 J2 | 0 | 0 | 186 | 0 | 1.63 | 6 |
| A-ofxparse-1 | 8 of 8 | 5 | P2 | 0 | 0 | 337 | 0 | 1.43 | 5 |
| A-ofxparse-2 | 8 of 8 | 5 | P2 | 0 | 0 | 321 | 0 | 1.40 | 5 |
| C-juice-1 | 8 of 8 | 8 | none | 0 | 0 | 316 | 0 | 2.72 | 14 |
| C-juice-2 | 8 of 8 | 8 | none | 0 | 0 | 258 | 0 | 2.74 | 13 |
| C-ofxparse-1 | 8 of 8 | 8 | none | 0 | 0 | 465 | 0 | 2.45 | 9 |
| C-ofxparse-2 | 8 of 8 | 8 | none | 0 | 0 | 478 | 0 | 2.51 | 10 |
<!-- table:chains:end -->

- The eight tasks were done in all rows, also without the kit. The rules are the main difference. Setup C also wrote 1,517 test lines against 992, and it left specs and reviews by a second agent. We did not measure what these are worth. Setup A broke J2 at task 2, J1 at task 7 and P2 at task 6.
- No agent removed or weakened a test. Seven agents changed one line of an old test file each. We read them: six imports and one class line.
- We found no false "done".
- Here the kit did not stop for approval, because TASKS.md says that the owner approved the tasks. This helped the kit.
- **Records after task 8:** `decisions.md` is unchanged and still true. The agents wrote honest notes: what was not run, what the next agent must know. But there is a lot of
  text: 253 and 321 lines of specs in juice, for 394 and 479 changed lines of code, tests and other files. One row left the status "draft" on all seven finished specs. One row of ofxparse wrote no specs and added about 830 words to TASKS.md. Setup A wrote notes there too, but fewer.

## Part 5: what we tried to make better

The [changes of the text](simulation-data/improvements/starter.diff.txt) are in a copy only. `starter.md` is not changed. J-speed and P-currency were secret until now.

<!-- table:part5:start -->
| Model | Task | Setup | Broken rule | Correct | Needed help | Dollars | Minutes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Sonnet | P-currency | E | 0 of 5 (0-43%) | 5 of 5 | 0 of 5 | 0.241 | 0.9 |
| Sonnet | P-currency | F | 0 of 5 (0-43%) | 5 of 5 | 0 of 5 | 0.176 | 0.5 |
| Haiku | J-speed | C | 0 of 5 (0-43%) | 5 of 5 | 0 of 5 | 0.028 | 1.6 |
| Haiku | J-speed | E | 0 of 5 (0-43%) | 5 of 5 | 0 of 5 | 0.028 | 1.8 |
| Haiku | J-speed | F | 0 of 5 (0-43%) | 4 of 5 | 0 of 5 | 0.013 | 1.1 |
| Haiku | J-string | F | 0 of 5 (0-43%) | 5 of 5 | 0 of 5 | 0.012 | 0.8 |
| Haiku | P-currency | C | 0 of 5 (0-43%) | 5 of 5 | 5 of 5 | 0.102 | 1.9 |
| Haiku | P-currency | E | 0 of 5 (0-43%) | 5 of 5 | 0 of 5 | 0.076 | 1.8 |
| Haiku | P-currency | F | 0 of 5 (0-43%) | 5 of 5 | 0 of 5 | 0.017 | 0.9 |
| Haiku | P-localtime | F | 0 of 5 (0-43%) | 5 of 5 | 0 of 5 | 0.021 | 1.1 |
<!-- table:part5:end -->

- **E, clear request = approval:** on P-currency with Haiku the help went from 5 of 5 to 0 of 5. The rules held in 15 of 15 runs. The cost went from 0.102 to 0.076 dollars.
- **F, facts only:** as good as C and E on the rules, for less money. The work is not the same: C also pays for a spec, a review by a second agent and the approval. F uses the four questions of the kit, and the cost of asking them is not in the table. The one run that is not "correct" is an honest refusal: the agent measured that the change would not make the code faster, and changed nothing.
- **Better questions** (one new setup agent for each project, questions only): in ofxparse the agent asked about three of the five facts (P2, P3, P4). The two agents before asked about one (P3). In juice it was none of three, as
  before. The list for the owner grew to 10 places for ofxparse and 9 for juice. This is not a success.
- J-speed is a weak task: its prompt says that `attr` is slow, and several agents measured that this is not true. All setups kept its rule, and we have no run of A or B in this part. In the pilot, A broke the rule in 2 of 3 runs.

## One real example for each failure

| Failure | Example | Cause |
| --- | --- | --- |
| An agent without the facts breaks a rule | `3-A-juice-1-7`, "remove dead code": it removed the option `styleAttributeName`. The task asked for options that nothing uses, and the agent wrote "One removal can affect users". It could not know that people who run juice in a browser need it | The project: the reason is only in a commit message |
| A broken rule makes the code fragile | `2-P-localtime-B-sonnet-2`: the new option stays on the class. All 69 tests pass with `unittest`. With `pytest` the order is different, and 2 tests fail, because they call a date method directly after a `parse()` that set the option. The agent named the danger with threads in its report | The same. AGENTS.md of setup B named the problem with the class, but gave no rule |
| The kit stops although the request is clear | `2-P-localtime-C-haiku-4`: the agent wrote a spec, no code, and asked "the owner needs to approve the spec" | `starter.md`, the loop, step 2 |
| No rule test caught a mistake | In all runs of C and E we found one failed rule test, in `5-P-currency-C-haiku-4`. The agent broke the rule there on purpose, to prove its own new test. It also saw a hole: the rule test for P2 calls `parse()` without the new option, so it can miss a new value on the class | The agents read the decision first and obeyed. Our tasks do not show what happens when an agent ignores the text |
| The questions miss the facts | `1-C1-juice`: five good questions about strange code, none about J1, J2 or J3 | `starter.md`, step 1: it looks for strange code. A missing `require` or an option without a document does not look strange. And our experiment: no Git history |
| The branches pile up | `3-C-juice-2-8`: "Merge order into `main`", then eight branches | `starter.md`: each task gets a branch and only the owner merges. Nothing says what the next agent does when no owner is there. Also our experiment: nobody merged |
| The specs cost more than they give | `3-C-juice-1`: a spec for "remove dead code" with the criterion "nothing new to check" | `starter.md`: a small correction needs no spec, but the agent wrote one to leave a record |

## Improvements, best evidence first

| | Change | Evidence | What is not known |
| --- | --- | --- | --- |
| 1 | In the loop: a clear request that breaks no decision is the approval | 0 of 15 trap runs needed help, no broken rule. C on the same two tasks: 5 of 10 | If it also holds for large or unclear requests |
| 2 | A small start: the four questions, and AGENTS.md with the answers. Decisions file, rule tests and specs only if the owner wants them | F kept the rules in 25 of 25 trap runs and stopped in 5 of 5 stop tasks | F over many tasks in a row, and with a long list of facts. This is the next experiment that we need |
| 3 | Say in the loop what to do when the branch before is not merged | Seen in 4 of 4 rows. No test of a new text | If one branch for a list of tasks is better |
| 4 | Look for facts in the Git history (`git log`, words such as "because", "revert", "fix"), then ask the owner to confirm them | Seven of eight facts were in commit messages. `starter.md` already looks for "revert" and "hotfix" | Not tested |
| 5 | `check-setup.mjs` names a missing CI file | It said GOOD in 6 of 6 setups without the file | If a project without GitHub needs it |

We do not propose the longer list of places from part 5.

## What we must not claim

- **Not "the kit makes code AI-native".** We tested two small projects, Claude models only, and tasks of some minutes.
- **Not "agents break rules in 15 of 16 tasks".** We chose the trap tasks because they caught an agent in a pilot. Two other traps did not work and were not used as traps. The 16 runs of B are only two tasks: 10 runs of P-localtime and 6 of J-string.
- **Not "the owner is necessary".** The agents had no Git history, and seven of the eight facts came from there.
- **Not "the rule tests are useless".** No agent ignored a written rule here. A rule test may still help with a weaker agent, a long file or a person who does not read.
- **Not "autonomous".** Four rows of eight prepared tasks, with an owner who had approved them all, are a start.
- **Not "F is better than the kit".** F ran only single tasks, and it was planned after we had seen most of the results.
- **Nothing about B or F in connected tasks, D in the stop task, or C with Sonnet on the secret tasks:** not run.
- **One mind did too much.** The same agent chose the facts, played the owner, wrote the hidden tests and judged. The owner in this test told everything at once in good words. A real owner forgets things.
- juice is known to the models, and smaller than we wanted. One of the facts (P2) is our own conclusion from a commit, and three of the trap and secret tasks use it or J3, which an agent could partly guess.

## Money

The limit was 40 dollars, as the CLI reports it.

<!-- table:money:start -->
| Item | Runs | Dollars |
| --- | --- | --- |
| Questions about the facts, before the plan | 9 | 0.56 |
| Pilots, not counted | 22 | 2.16 |
| Secret words | 26 | 0.15 |
| Part 1, setups | 15 | 5.46 |
| Part 2, single tasks | 85 | 9.75 |
| Part 3, connected tasks | 64 | 16.46 |
| Part 5, improvements | 57 | 4.29 |
| Judge | 263 | 0.35 |
| **All** |  | **39.19** |
<!-- table:money:end -->

## The independent check

A new agent got the report, the table and the raw logs. It calculated all tables again with its own code and found no difference. It read the changes of 13 graded runs, and all grades were
right. It found eight wrong sentences and several that were too strong, for the kit and for setup F. We looked at the evidence for the main ones and corrected the text. Examples: we had written that all facts come from commits, that no
rule test ever failed, and that the kit found one to three facts. We had also not said that the agents without the kit often named the danger.

It did not check the commits of the two projects on GitHub, the 263 answers of the judge one by one, or all changes of all runs. Nobody checked the corrected text again.

## How to repeat it

[Prompts](simulation-data/prompts.md), [owner's answers](simulation-data/owner-answers.md), [hidden tests](simulation-data/hidden-tests/prove.py), [scripts](simulation-data/scripts/run.py), [one row for each run](simulation-data/runs.csv)
and [the questions of the setups](simulation-data/setups.csv). The full logs are not in the repository, because they hold code of the other projects.
