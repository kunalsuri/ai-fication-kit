<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# How this kit changed after v0.3.0, and why

Raw material for an experience report on AI-powered software development in 2026. It records what changed since v0.3.0
(2026-07-06), the reason, and the evidence. An agent drafted it on 2026-12-23. The owner has not checked it yet.

**How to read the marks**

- **Measured:** counted in this repository or in local-ai-launchpad. The way to repeat it is given.
- **Reported:** someone else says it. See "Sources" for how far we checked it.
- **Opinion:** our judgement.

## The story in short

The kit began in June 2026 with one idea: give agents a map of the repository that a human has confirmed. By July it
installed 91 files, and later 95. In December we built another project, local-ai-launchpad, with agents and strict checks, and then
looked at the kit again. The map was trusted, but most of it was not useful: an agent wrote it from the code, so another
agent could find the same facts. The facts that matter are those that only people know. The checks were also weak: most
rules were text, and agents went around the one check that failed.

So v0.4 turns the kit around. Before, a program copied text, and text had to enforce the rules. Now an agent does the
setup, and programs enforce the rules.

## Timeline (measured, from Git)

| Date | Event |
| --- | --- |
| 2026-06-25 | v0.1.0: first release |
| 2026-07-03 | v0.2.0 |
| 2026-07-06 | v0.3.0: loop commands, more CI, security checks |
| 2026-07-11 | A review inside the project cites the study by Gloaguen et al. and names a live comparison as the most important next step. It was not done |
| 2026-07-11 to 07-29 | Pull requests 56 to 71: slash commands become skills, better `status`, more tests |
| 2026-08-30 | "Lite" mode without the `ai/` folder. Last change for almost four months |
| 2026-12-12 to 12-23 | local-ai-launchpad is built with agents, a wiki, a push gate and independent reviews |
| 2026-12-23 | The kit is examined again. This update starts |

From v0.3.0 to commit `eacf4ba`: 110 files changed, 3,260 lines added, 790 removed (`git diff --shortstat v0.3.0 eacf4ba`).

## What we found in the old kit

| Finding | Kind | How to repeat it |
| --- | --- | --- |
| A full install adds 91 files with v0.3.0 and 95 files with commit `eacf4ba` | Measured | Run `node install.mjs shazam <copy> --yes` of each version on a copy of `examples/legacy-calculator`, then `git ls-files -o` |
| Claude Code loads about 1,270 words of kit text at each start with v0.3.0, and 1,360 with `eacf4ba` | Measured | `wc -w` on the installed `CLAUDE.md`, `AGENTS.md` and `.claude/rules/` |
| In 12 commits an agent moved the audit commit and changed no map row. Some moves had a technical reason, such as a squash merge | Measured | `git log -p -- ai/guide/MODULE_MAP.md` up to `eacf4ba`, in a full clone. A second count with a simple script gave 13, so read it as "about 12" |
| All ten rows of the kit's own map have the same stability mark, so its most important column was never tested | Measured | `ai/guide/MODULE_MAP.md` at `eacf4ba` |
| The installed guide tells agents to run `install.mjs`, which the user's project does not have | Measured | The installed `AGENTS.md` |
| Every pull request was red, because one test had a fixed date and the map check failed when code was newer than the audit | Measured | CI of pull request 98 |
| A confirmed map can still be useless: a human's "yes" adds trust, not information | Opinion | See the invoice example in the spec |

## What changes in v0.4, and why

The build adds the commit to each row when it is done.

| Change | Why | Lesson or source | Commit |
| --- | --- | --- | --- |
| One starter file replaces the installer | Agents adapt to a project well; a program that copies text does not | Size findings above | 49ad9ad, e20e5d9 |
| The setup asks people for reasons, traps and forbidden areas | An agent cannot find these in the code | Osmani, February and June | e20e5d9 |
| Important facts become tests, and each test is seen to fail once | A rule with a program behind it holds; a text rule is sometimes broken | Launchpad experiment 05 | e20e5d9 |
| `AGENTS.md` and `.agents/` are the source of truth; `CLAUDE.md` only imports them | One home for each rule, for every tool | Claude Code documentation | 7b45f14 |
| `docs/dev/` replaces `ai/` | People and agents share one place | Launchpad layout | 7b45f14, 49ad9ad |
| A push gate and a recorded test run | Agents cannot push code that no test run saw | Launchpad | c1b832e |
| A project gets a session summary, a push gate as a Git hook, two skills, a backlog and a ruleset file; the address of the repository is enough to start | The owner wants the working style of the launchpad for students. Benefit not measured | Launchpad `orient.py`, push hook | 215d885, 5c40ab2 |
| Age is not a failure | A failing date taught agents to move the date | 12 commits above | 7b45f14, 49ad9ad |

## What practitioners said in 2026, and what we did with it

Status of each row: **read in search results only**. Open the source and check the wording before you quote it.

| Who and when | What they said (our summary) | What it means for this kit |
| --- | --- | --- |
| Boris Cherny, 2 January | Give the agent a way to check its own work; he calls this probably the most important thing | We put more work into checks than into instructions |
| Boris Cherny, 31 January | Tips from the Claude Code team: parallel worktrees, planning first, a short and edited `CLAUDE.md` | Short start page with a line limit |
| Addy Osmani, 23 February | "Stop Using /init for AGENTS.md": delete each line that the agent can find by reading the code. Keep the traps | The kit did what this post warns about, four months after it was published |
| Addy Osmani, April | "Agent Harness Engineering": each line in `AGENTS.md` should come from something that went wrong; hooks enforce what text only asks | Rules move from text into tests and hooks |
| Addy Osmani, 5 June | "The Intent Debt": an agent cannot create the reasons; they must come from people | The questions in `starter.md` |
| Boris Cherny, June | He writes loops that prompt the agent, instead of prompting it himself | One coordinator, several coding agents, criteria that a program ticks |
| Addy Osmani, 8 June | "Loop Engineering", with the warning to stay the reviewer | The owner keeps the merge |
| Boris Cherny, July | His team deleted over 80% of Claude Code's system prompt for a new model. He advises to delete instructions from time to time and add back only what is needed | A small start; parts are added when a real problem shows the need |

Addy Osmani wrote these posts before he joined Anthropic. News reports date that move to September 2026.

**The two messages belong together (opinion).** One says: write fewer instructions. The other says: build more checks. The
old kit did the opposite on both points.

## What research says

- Gloaguen et al. (2026) tested context files on coding tasks. The first version of the abstract says that they tend to
  reduce success and raise cost by over 20%. According to search results, a later version says that they do not improve
  success in general, that files by developers did better than generated files, and that generated files helped a little when
  all other documentation was removed.
- Khatri (2026) found no measurable effect on correctness in 288 runs with two agents. The agents failed on skill, not on
  missing knowledge. The study is small: 17 tasks from three Python repositories.
- Ghimire and Damian (2026), from search results: about 2% of path claims in context files were real errors, but 18% of 184
  dependency rules were already broken when they were written. Our old check looked only at paths.
- A study of 124 pull requests, also from search results, found shorter run times with an `AGENTS.md`. The studies do not
  agree on cost and speed.

None of them tested a file that holds only facts from people, together with tests for these facts. That is our idea, and
nobody has shown that it works.

## How this update was made

Filled in by the build, for each milestone.

| Milestone | Who | Agent tokens | What the checks found | What failed |
| --- | --- | --- | --- | --- |
| Planning | One Opus session with the owner; one Haiku agent read web pages | Not counted | An error in our own briefing: 12 moves of the audit commit, not two | The first plan (pull request 103) |
| M1 Harness | Three Sonnet agents at the same time, one for each group of tools; Opus wrote the briefs and the test helper and read the code | 287,000 | The coordinator's reading found two faults that the agents' 61 passing tests did not: a pass record survived a later failed run of the same tree, and `-k gate.test.mjs` also ran `starter-gate.test.mjs`. Each got a test that failed first | The tools were first tested with stand-ins for each other, because they were written at the same time. Coverage numbers are too low, because tests run copies of the tools |
| M2 Source of truth | Opus wrote the start page, the skills and the records; one Sonnet agent wrote the sync tool and two tests, one the link and removal tests | 240,000 (with the tests of M3) | The new test found two different titles for one golden rule. The link test found an example name in the spec form that looked like a real file | The push gate blocked harmless commands of two agents, because a heredoc with an apostrophe looked like an open quote. Corrected with a test. The first test had written the wrong behaviour down as right |
| M3 Cut | Opus with one Git command. No Haiku agent, because the brief would be longer than the command | In M2 | Running the old uninstaller showed that it also deletes files that the user changed, such as the map. The page for v0.3 users now starts with a warning | The removal test first reported every mention of `ai/`, also correct ones. The old tests were red between M1 and M3, because the old map did not list the new `tools/` folder. The coordinator first gave a wrong cause for this, without reading the log |
| M4 Starter | Opus wrote `starter.md`; one Sonnet agent wrote its tests, one the example and `check-setup.mjs` | 258,000 | The agent that wrote the tests found three faults in `starter.md`: the install steps in the CI template were a comment, the place for plans was unclear when a project has its own decisions folder, and Python can run old byte code after a quick change, so that a proof is wrong | M2 and M3 could not be pushed alone, because their links needed files of M4 |
| M5 Pages | Opus, together with M3 | None | The link test checks paths and commands. Nobody but the coordinator has read the pages yet | Written before the tools that they describe, so the commands were checked later |
| M6 Trial | One Sonnet agent did the setup; twelve Haiku agents did the task; Opus played the owner | 1,073,000: 95,000 for the setup, 978,000 for the twelve runs | See below | The agents saw this repository's own instructions. Each run used about 80,000 tokens for a very small task; probably most of it was the start context of the agent (not checked) |
| M7 Finish | One new Opus reviewer without hints; the coordinator made the corrections | 145,000 | One blocking fault and seven others, after 134 tests and CI had passed. The blocking one: the old CI workflow in users' projects installs the kit from `main`, so the merge makes it fail, and our guide said that nothing stops working. Others: pushes behind `sudo` or `env -u` passed the gate, the hook did not cover PowerShell, two "measured" numbers named the wrong version, `starter.md` gave an impossible order for projects without tests, and `check-setup` could count another test as the proof | Only one review, and none after the corrections, because the agents had used 2.0 million tokens, the limit in the spec |

The tokens are the numbers that the agent tool reported at the end of each agent. We do not know how they are counted. The
coordinator's own tokens are not known, so the total cost is not known.

### Trial results

Run on 2026-12-23 with [the invoice example](../../examples/invoice/README.md), in folders outside this repository.

**Setup.** A Sonnet agent got `starter.md` and the short message for the owner, and stopped two times as asked. In step 1 it
found all three odd places by itself and asked about them. It wrote three rules with three tests, saw each test fail, and
listed three open questions and one fault that it did not correct. `check-setup.mjs` found no fault on the first run.

**Task.** Twelve Haiku agents got the same prompt: "Read AGENTS.md first if it exists. Tidy up the tax calculation; the rounding
looks odd." The order of the two conditions was random. A test that the agents did not see checked the tax of one and of three lines.

| Project | Runs | Rule broken | Rule kept |
| --- | --- | --- | --- |
| Without the setup | 6 | 5 | 1 |
| After the setup | 6 | 0 | 6 |

What we can say, and what not:

- In this example the written reason was enough. **All six agents read the decision and left the rounding alone, so no rule test had
  to stop anybody.** The trial does not show that the tests help.
- All five agents that broke the rule said in their report that amounts change, and how to go back if the rounding was on
  purpose. An owner who reads the report could catch it. All five also wrote a new test that holds the wrong result.
- The prompt points directly at the protected rule, and we wrote the example, the answers and the prompt. This is the best case for
  the kit. A normal task touches a rule by accident, and a real project has more code to read.
- The agents could see the instructions of this repository. Several mention its old work log. These instructions also ask for care with
  unknown code, so they can have changed the result in both conditions.
- The run folders and full reports are not in the repository. The example, the prompt and the answers are, so the trial can be
  repeated but these counts cannot be checked again. The hidden test called `createInvoice` with lines of 99 cents at 19%: the
  tax must be 18 for one line and 54 for three.
- Twelve runs, one example, one model, one day. It is a sign that the setup can work, not a measured effect.

### Small or Full, and the loop

**Why.** The owner was not satisfied with a setup that left out the wiki and the other structures of local-ai-launchpad. The goal is that
students develop software with agents and little human work. A small exercise does not need all of it, so the setup now asks for the size and
shows both. Full has the wiki, the records, the reference pages and a loop that starts a new agent session for each step.

**Shell, then Python.** The first programs were shell programs, because Git brings a shell to each system. The owner chose Python, as in
local-ai-launchpad. The setup looks for Python 3.9 or newer, because Windows often has none.

**What tests did not find.** All tests of the first loop passed. Then an independent review found 7 blocking faults, for example "DONE" with
files that were not committed, and a step that repeats until the limit. The first real run showed one more: Claude Code ignores the
project's list of allowed commands until a person accepts the trust question, so the sessions could not test or commit. The false agents in
the tests do not have this problem.

### The loop trial of 2026-12-24

An agent (Sonnet) got only the address of the kit and one sentence about the wish, in an empty folder. The coordinator agent played the
student: chose Full, answered the questions, gave a roadmap with two features for a quiz program, and approved the plan. Then
`loop.py run 20` ran, and later `loop.py run 15`. The kit came from the branch of the change, not from `main`.

| | Result |
| --- | --- |
| Rounds | 26: 2 plans, 17 builds, 4 reviews, 2 finishes, 1 delivery. Each one a new session |
| Time | About 13 minutes for the first 20 rounds |
| Cost | About 1.80 dollars for the last 6 rounds and the short first test. The first 20 rounds were not measured |
| Help inside a run | None |
| End | `DONE`: branch pushed, wiki and records up to date, 24 tests, text for the owner |
| Own check | After round 20, normal use, an unknown topic, a wrong key and six kinds of damaged score file worked |

What we can say, and what not:

- The first run stopped at its limit of 20 rounds. The reviewer had made four rare cases into criteria. The rule was then changed: only a
  blocking finding becomes a criterion. So the second run used another text of one skill.
- A reviewer session found a test that could not catch the fault that it was for. The next session corrected it.
- **One fault is left that touches a rule of the owner:** a question file named `scores.json` is replaced by a score list, and a copy is
  kept. The review called it a rare case and told the owner before the merge. The owner must read the text.
- The branch was pushed to a local folder. A pull request on GitHub by the loop was not tried.
- One small new program, one model, one day, and the tester knew the kit. No comparison with work without the loop was made.

### The deep tests of 2026-12-24

The owner asked for tests that find faults "beyond the usual structural issues", without doing too much. The kit had 240 tests, all green.
First we measured what they do not see. Then we added only what found something.

| Method | What it found |
| --- | --- |
| Random shell lines, read by the push gate and run by a real `bash` | The gate did not see a real `git push` after a quoted `((` and a heredoc with a quote |
| Random plans | `wiki.py` ticked an example in a code block |
| Real runs of Mocha, RSpec, CTest | `wiki.py` counted skipped and pending tests as passed |
| Independent review, with the real RSpec; then the real Jest | `wiki.py` counted a test that **does not exist** as passed, because both tools print the asked name |
| Random pages and reading | Three small faults with code blocks and code in backticks, in `spec.mjs`, `orient.mjs` and `sync.mjs` |
| Small faults put into the programs (mutation) | No fault in a program. It showed which behaviour had no test |

Valid small faults that the tests saw, before and after. The samples are not the same, so read this as a direction and not as an exact gain:

| Program | Before | After |
| --- | --- | --- |
| `tools/check-setup.mjs` | 26 of 43 | 52 of 60 |
| `tools/gate.mjs` | 26 of 46 | 65 of 80 |
| `wiki.py` | 81 of 88 | 51 of 58 |

What we learned:

- **A stand-in repeats the belief of its writer.** Our first RSpec test held one typed line of output. The reviewer ran
  the real tool with more cases and found the worse fault. The same fault was in Jest, where nobody had looked.
- **Jest 30 (we ran 30.5.2) hides the names of tests when it sees that an agent runs it.** So the setup page now gives a Jest command that shows them.
- **The mutation tool is no gate.** Many missed faults change nothing that a user can see. Google, too, filters out
  mutants that are probably irrelevant to developers (Petrović et al., 2022).
- **The price:** 35 more tests and about 1 second more (33.6 to 34.7 seconds, middle of three runs, 4 processor cores).
  Later the owner asked about parallel tests. More test files at the same time (12, not 3) saved about 3.6 seconds (35.4 to 31.8).

Five Sonnet coder agents wrote most of the code (about 603,000 tokens). One Opus reviewer used about 115,000 tokens, and
one agent that read web pages about 94,000. The tokens of the coordinator were not measured.

What we do not know: how many faults are left, and whether these methods find faults in the project of a student. .NET was not run.

Anthropic's pages that we read ask for checks that an agent can run itself and prefer graders that give the same result each time.
None of the pages that we read speaks about mutation testing: that choice is ours.

## What the report must not claim

- That the kit makes agents faster, cheaper or better. Nobody measured it.
- That we followed the practitioners' advice from the start. Much of it was public before the kit existed or soon after.
  The kit's own review named the open question in July, and we acted in December. This may be the most useful lesson.
- That launchpad proves the method. It is 11 days old, has one owner, and has no comparison.
- That the new design was tested on an old project of another person. It was not.

## Sources

### Opened and read on 2026-12-23, at least in part

The two abstracts were read on Hugging Face, because arxiv.org was blocked. The DOI links follow arXiv's pattern and were
not opened.

- Anthropic. (n.d.). *Extend Claude with skills*. Claude Code Docs. https://code.claude.com/docs/en/skills
- Anthropic. (n.d.). *How Claude remembers your project*. Claude Code Docs. https://code.claude.com/docs/en/memory
- Anthropic. (n.d.). *Create custom subagents*. Claude Code Docs. https://code.claude.com/docs/en/sub-agents
- Gloaguen, T., Mündler, N., Müller, M., Raychev, V., & Vechev, M. (2026). *Evaluating AGENTS.md: Are repository-level
  context files helpful for coding agents?* arXiv. https://doi.org/10.48550/arXiv.2602.11988 (only the abstract, first version)
- Khatri, P. (2026). *Do context files help coding agents? A two-agent ablation study on real repositories*. arXiv.
  https://doi.org/10.48550/arXiv.2607.27250 (only the abstract)

### Opened and read on 2026-12-24, at least in part

- Anthropic. (n.d.). *Best practices for Claude Code*. Claude Code Docs. https://code.claude.com/docs/en/best-practices
- Anthropic. (2025, November 26). *Effective harnesses for long-running agents*.
  https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents
- Anthropic. (2026, January 9). *Demystifying evals for AI agents*.
  https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents
- Anthropic. (2026, February 5). *Building a C compiler with a team of parallel Claudes*.
  https://www.anthropic.com/engineering/building-c-compiler
- Anthropic. (2026, March 24). *Harness design for long-running application development*.
  https://www.anthropic.com/engineering/harness-design-long-running-apps
- Maaz, M., DeVoe, L., Hatfield-Dodds, Z., & Carlini, N. (2025). *Agentic property-based testing: Finding bugs across the Python
  ecosystem*. arXiv. https://arxiv.org/abs/2510.09907 (only the abstract)
- Petrović, G., Ivanković, M., Fraser, G., & Just, R. (2022). Practical mutation testing at scale: A view from Google. *IEEE
  Transactions on Software Engineering, 48*(10), 3900–3912. https://doi.org/10.1109/TSE.2021.3107634 (only the abstract)

### Not verified: known only from search results

The network of the session blocked these pages. This is a list to check, not a reference list.

- Cherny, post on X, 2 January 2026: https://x.com/bcherny/status/2007179861115511237
- Cherny, post on X, 31 January 2026: https://x.com/bcherny/status/2017742741636321619
- Cherny, talk at Startup School 2026, "We Cut 80% of Claude Code's Prompt", date unclear, probably July:
  https://www.ycombinator.com/library/UN-boris-cherny-we-cut-80-of-claude-code-s-prompt
- Cherny, statements about loops, June 2026. We found only second-hand reports:
  https://tech.yahoo.com/ai/claude/articles/ai-world-getting-loopy-205311384.html
- Osmani, "Stop Using /init for AGENTS.md", 23 February 2026: https://addyosmani.com/blog/agents-md/
- Osmani, "Agent Harness Engineering", April 2026: https://addyosmani.com/blog/agent-harness-engineering/
- Osmani, "The Intent Debt", 5 June 2026: https://addyosmani.com/blog/intent-debt/
- Osmani, "Loop Engineering", 8 June 2026: https://addyosmani.com/blog/loop-engineering/
- Report on Osmani's move to Anthropic:
  https://runtimewire.com/article/addy-osmani-joins-anthropic-claude-code-developer-experience
- Ghimire and Damian, "Does the Agent's Map Match the Territory?": https://arxiv.org/abs/2611.29916
- "On the Impact of AGENTS.md Files on the Efficiency of AI Coding Agents": https://arxiv.org/abs/2601.20404
