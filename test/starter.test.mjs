// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * starter.md agrees with itself and with the pages that quote it. Each check is a function over text that returns the
 * faults. Each check is also run on a bad copy of the text, to show that it can fail.
 *
 * Usage: node tools/run.mjs -k starter.test.mjs
 * Exit codes: those of the test runner.
 * Limits: the checks read structure, order and a few key words. They do not judge the sentences.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ROOT } from './helpers/repo.mjs';
import { blocks, fill, lines, parseTemplates, part, parts, read } from './helpers/starter.mjs';

const STARTER = read('starter.md');

/** A bad copy: `from` must be in the text, so that a change of starter.md cannot make the copy equal to it. */
function bad(text, from, to) {
  const copy = text.replace(from, to);
  assert.notEqual(copy, text, `not in the text: ${from}`);
  return copy;
}

const agentPart = (text) => part(text, '##', 'For the agent');
const step = (text, number) => part(agentPart(text), '###', `Step ${number}.`);
const flat = (text) => text.replace(/\s+/g, ' ');

/** From rows of [what, text, pattern], the `what` of each row whose text does not have the pattern. */
const missing = (wanted) => wanted.filter(([, text, pattern]) => !pattern.test(flat(text))).map(([what]) => what);

/** The faults where the patterns are not all in the text in this order. */
function order(text, patterns) {
  let rest = flat(text);
  return patterns.flatMap((pattern) => {
    const found = pattern.exec(rest);
    if (!found) return [`missing or out of order: ${pattern.source}`];
    rest = rest.slice(found.index + found[0].length);
    return [];
  });
}

/** The file table of step 4 and the template headings name the same files. */
function tableFaults(text) {
  const table = [...step(text, 4).matchAll(/^\| `([^`]+)` \|/gm)].map((row) => row[1]);
  const headings = [...parseTemplates(text).keys()];
  return [
    ...(table.length ? [] : ['no file table in step 4']),
    ...table.filter((path) => !headings.includes(path)).map((path) => `no template: ${path}`),
    ...headings.filter((path) => !table.includes(path)).map((path) => `not in the table: ${path}`),
  ];
}

/** What each template must hold, because another part of starter.md relies on it. */
const NEEDED = {
  'AGENTS.md': [/^## Where to look$/m, /^## Commands$/m, /^- Set up: /m, /^- One test, while you work: /m,
    /^- \*\*The check, before every commit:\*\* `python3 \.agents\/tools\/check\.py`$/m, /^## The loop$/m,
    /^## Stop and ask the owner when$/m, /^## Rules$/m],
  'CLAUDE.md': [/^@AGENTS\.md\n$/],
  'docs/dev/decisions.md': [/^\| ID \| Status \| Decision \|$/m, /^## D-\[\[FILL: number of the decision\]\]: \[\[FILL/m, /^- Said by: /m, /^- Why: /m, /^- Where: /m, /^- Test: /m,
    /^- Proof: in `[^`]+` replace `[^`]+` with `[^`]+`$/m, /^## Open questions$/m],
  'docs/dev/specs/TEMPLATE.md': [/^Status: /m, /^## Criteria$/m, /^## Choices$/m, /^## Progress$/m],
  'test/rules.test.mjs': [/from 'node:test'/, /^test\('/m, /assert\./],
  'tests/test_rules.py': [/^import unittest$/m, /def test_/, /self\.assert/, /unittest\.main\(\)/],
  '.github/workflows/check.yml': [/^on:$/m, /^jobs:$/m, /actions\/checkout@/,
    /- run: \|\n +python3 \.agents\/tools\/check\.py\n/],
  '.agents/project.json': [/^  "main": "\[\[FILL: default branch\]\]",$/m, /^  "check": /m, /^  "one_test": /m, /^  "agent": /m,
    /^  "decisions": "docs\/dev\/decisions\.md",$/m, /^  "specs": "docs\/dev\/specs",$/m, /^  "backlog": "docs\/dev\/backlog\.md"$/m],
  '.agents/tools/orient.py': [/^#!\/usr\/bin\/env python3$/m],
  '.agents/tools/wiki.py': [/^#!\/usr\/bin\/env python3$/m, /"about"/],
  '.agents/tools/check.py': [/^#!\/usr\/bin\/env python3$/m, /gate/],
  '.githooks/pre-push': [/^#!\/bin\/sh$/m, /tools\/check\.py" gate/],
  '.gitattributes': [/^\.agents\/tools\/\*\.py text eol=lf$/m, /^\.githooks\/\* text eol=lf$/m],
  '.claude/settings.json': [/"SessionStart"/, /"allow"/],
  '.agents/skills/finish/SKILL.md': [/^name: finish$/m, /tools\/check\.py/],
  '.agents/skills/review/SKILL.md': [/^name: review$/m],
  'docs/dev/backlog.md': [/^\| ID \| Status \| Area \| What \| Where \| Found by \|$/m],
  '.github/rulesets/main.json': [/"~DEFAULT_BRANCH"/, /\[\[FILL: name of the CI job, for example check\]\]/],
};

function templateFaults(text) {
  // An odd number of fences leaves the end of the file in a code block.
  const faults = lines(`${text}\nend`).at(-1).code ? ['a code block is not closed'] : [];
  const templates = parseTemplates(text);
  for (const [path, patterns] of Object.entries(NEEDED)) {
    const block = templates.get(path);
    if (!block?.closed) faults.push(`${path}: no closed code block`);
    else {
      faults.push(...patterns.filter((p) => !p.test(block.body)).map((p) => `${path}: no ${p.source}`));
      if (/^### `/m.test(block.body)) faults.push(`${path}: the block holds the next template`);
    }
  }
  // Each file in docs/ that a template names must be a template or a folder of one.
  for (const [path, block] of templates) {
    for (const [, named] of (block?.body ?? '').matchAll(/`(docs\/[^`]+)`/g)) {
      if (![...templates.keys()].some((other) => other === named || other.startsWith(named))) {
        faults.push(`${path}: names ${named}, which no template makes`);
      }
    }
  }
  return faults;
}

/** Each program of the kit that starter.md tells a person to run is in the repository. */
const commandFaults = (text, has) => [...text.matchAll(/node (tools\/[\w.-]+)/g)]
  .map((found) => found[1]).filter((path) => !has(path)).map((path) => `no ${path}`);

const QUESTIONS = [/looks wrong.*is right/i, /never touch/i, /past mistake/i, /permission/i];

function questionFaults(text) {
  const asked = [...step(text, 2).matchAll(/^\d\. \*\*(.+?)\*\*/gm)].map((found) => found[1]);
  const wrong = QUESTIONS.filter((p, i) => !p.test(asked[i] ?? '')).map((p) => `question: ${p.source}`);
  if (wrong.length || asked.length !== 4) return [...wrong, `${asked.length} questions`];
  const five = step(text, 5);
  const agents = parseTemplates(text).get('AGENTS.md')?.body ?? '';
  const decisions = parseTemplates(text).get('docs/dev/decisions.md')?.body ?? '';
  const quotes = (question) => new RegExp(`\\[\\[FILL: each answer to "${question.replace('?', '\\?')}"`);
  return missing([
    ['questions 1 to 3 go to the decisions', five, /questions 1 to 3, write one entry in the decisions file/],
    ['question 1: kind of test', five, /\*\*Looks wrong, but is right:\*\*/],
    ['question 2: kind of test', five, /\*\*Must never be touched:\*\*/],
    ['question 3: kind of test', five, /\*\*A past mistake:\*\*/],
    ['question 4 goes to the stop list', five, /from question 4 go in the stop list of `AGENTS\.md`/],
    ['decisions entry', decisions, /- Why: .*- Test: /],
    ['question 2 in the rules', part(agents, '##', 'Rules'), quotes(asked[1])],
    ['question 4 in the stop list', part(agents, '##', 'Stop and ask'), quotes(asked[3])],
  ]);
}

function pinFaults(text) {
  return [
    // The pinning comes before the table of files: these files include the rule tests.
    ...order(step(text, 4), [/If the project has no tests/, /first pin the results that the owner named/,
      /pin only what the owner named/, /\| File \| Purpose \|/]),
    ...order(step(text, 5), [/Count the source files/]),
    ...missing([
      ['step 2 asks which results to pin', step(text, 2), /If the project has no tests.*same tomorrow/],
      ['the report line', step(text, 8), /"Tests run N of M source files"/],
    ]),
  ];
}

function homeFaults(text) {
  const home = /\*\*A home for decisions\.\*\*[\s\S]*?(?=\n- \*\*)/.exec(step(text, 1))?.[0] ?? '';
  return order(home, [/Choose the first that fits/, /1\. The project already records decisions/, /docs\/adr\//,
    /2\. The folder `docs\/` is published/, /dev-notes\//, /3\. Otherwise use `docs\/dev\/`/]);
}

/** Each "step N" for the person and the agent: the words around it, and a word that the title of step N holds. */
const REFERENCES = [
  [/Follow "For the agent" from step (\d)/g, 'Look'], [/plan in step (\d)/g, 'plan'],
  [/places from step (\d)/g, 'Look'], [/fact from step (\d) or step \d/g, 'Look'],
  [/fact from step \d or step (\d)/g, 'Ask'], [/table with each fact from step (\d)/g, 'Ask'],
  [/results from step (\d)/g, 'fail'], [/show the addition in step (\d)/g, 'plan'],
  [/start it in step (\d)/g, 'Create'], [/Fill the table from step (\d)/g, 'Look'],
  [/In step (\d),\*\* ask these/g, 'Ask'], [/In step (\d),\*\* the plan/g, 'plan'],
  [/In step (\d),\*\* if there is no commit/g, 'Create'], [/In step (\d),\*\* the numbers/g, 'tests'],
];

function stepFaults(text) {
  const titles = parts(agentPart(text), '###').map(([title]) => title).filter((title) => title.startsWith('Step '));
  const faults = titles.flatMap((title, i) => (title.startsWith(`Step ${i + 1}. `) ? [] : [`number: ${title}`]));
  if (titles.length !== 8) faults.push(`${titles.length} steps`);
  if (!/in the eight steps below/.test(text)) faults.push('the text does not say eight steps');
  // The templates have their own numbered loop; it is checked below.
  const prose = flat(text.slice(0, text.indexOf('\n## Templates')) + text.slice(text.indexOf('\n## Later')));
  const checked = new Set();
  for (const [pattern, word] of REFERENCES) {
    for (const found of prose.matchAll(pattern)) {
      checked.add(found.index + found[0].indexOf(`step ${found[1]}`));
      if (!titles[found[1] - 1]?.includes(word)) faults.push(`"${found[0]}": step ${found[1]} is not about ${word}`);
    }
  }
  for (const found of prose.matchAll(/\bsteps? \d/g)) {
    if (!checked.has(found.index)) faults.push(`unchecked: ${prose.slice(found.index - 40, found.index + 8)}`);
  }
  const loop = part(parseTemplates(text).get('AGENTS.md')?.body ?? '', '##', 'The loop');
  const items = [...loop.matchAll(/^(\d)\. \*\*(\w+)/gm)];
  const range = /work through steps (\d) to (\d)/.exec(loop);
  if (items[range?.[1] - 1]?.[2] !== 'Build' || items[range?.[2] - 1]?.[2] !== 'Report') {
    faults.push('the loop: the steps after the approval are not Build to Report');
  }
  return faults;
}

/** The text blocks that a person copies, without the indent that a list gives them. */
function messages(text) {
  const plain = text.replace(/^ {1,4}/gm, '');
  return blocks(plain).filter((block) => block.lang === 'text').map((block) => block.body);
}

function messageFaults(starter, pages) {
  const [start, work] = messages(starter);
  if (!start?.startsWith('Prepare this project for coding agents')) return ['no start message'];
  return Object.entries(pages).flatMap(([page, text]) => (text === null ? [`${page}: no page`] : [
    ...(messages(text).includes(start) ? [] : [`${page}: another start message`]),
    ...(page === 'docs/getting-started.md' && !messages(text).includes(work) ? [`${page}: another work message`] : []),
  ]));
}

/** A clear request is the approval. Only the setup itself (step 3) stops each time. */
function approvalFaults(text) {
  const templates = parseTemplates(text);
  const loop = part(templates.get('AGENTS.md')?.body ?? '', '##', 'The loop');
  const stops = part(templates.get('AGENTS.md')?.body ?? '', '##', 'Stop and ask');
  const [, work] = messages(text);
  return [
    ...order(loop, [/2\. \*\*Specify\.\*\*/, /work breaks no decision, the request is the approval: go on\./,
      /Stop for the owner's yes (?=only if you must guess)/, /only if .*cannot be done without breaking a decision\. The stop list below still applies\./, /3\. \*\*Build/]),
    ...(/stop\s+for/.test(work ?? 'stop for') ? ['the work message stops the agent each time'] : []),
    ...missing([
      ['spec template', templates.get('docs/dev/specs/TEMPLATE.md')?.body ?? '', /or when the request is the approval/],
      ['how to read the plan first', part(text, '##', 'For the person'), /a decision\. If you want to read the plan first, add this line/],
      ['a new package', stops, /adds a package that the owner did not name or approve/],
      ['the scope', stops, /outside what the owner asked for or approved/],
      ['the setup stops', step(text, 3), /\*\*Stop here\. Continue only after the owner approves\.\*\*/],
    ]),
  ];
}

test('a clear request is the approval, and the agent stops only for a guess or a broken decision', () => {
  assert.deepEqual(approvalFaults(STARTER), []);
  const copies = [
    bad(STARTER, 'the request is the approval: go on', 'ask the owner'),
    bad(STARTER, 'only if you must guess', 'each time, also if you must not guess'),
    bad(STARTER, /or when the\s+request is the approval/, ''),
    bad(STARTER, 'notice that it works>.\n', 'notice that it works>.\nWrite the spec and stop for my approval.\n'),
    bad(STARTER, 'read the plan first, add this line', 'read more'),
    bad(STARTER, 'If you want to read the plan first', 'Always stop. If you want to read the plan first'),
    bad(STARTER, 'The stop list below still applies.', ''),
    bad(STARTER, /that the owner did not name or\s+approve/, 'that the spec does not name'),
    bad(STARTER, 'outside what the owner asked for or approved', 'outside the spec'),
    bad(STARTER, '**Stop here. Continue only after the owner approves.**', 'Go on.'),
  ];
  for (const [i, copy] of copies.entries()) assert.notDeepEqual(approvalFaults(copy), [], `copy ${i}`);
});

test('the file table in step 4 names the same files as the template headings', () => {
  assert.deepEqual(tableFaults(STARTER), []);
  assert.deepEqual(tableFaults(bad(STARTER, '| `CLAUDE.md` |', '| `GEMINI.md` |')),
    ['no template: GEMINI.md', 'not in the table: CLAUDE.md']);
  assert.deepEqual(tableFaults(bad(STARTER, '### `CLAUDE.md`', '### CLAUDE')), ['no template: CLAUDE.md']);
});

test('each template has a closed code block with what the rest of starter.md names', () => {
  assert.deepEqual(templateFaults(STARTER), []);
  const copies = [
    bad(STARTER, '\n## Choices\n', '\n## Options\n'),
    bad(STARTER, '**The check, before every commit:**', 'Tests:'),
    bad(STARTER, '          python3 .agents/tools/check.py', '          npm test'),
    bad(STARTER, '- Proof: in', '- Evidence: in'),
    bad(STARTER, '@AGENTS.md\n```', '@AGENTS.md'),
    bad(STARTER, 'Work in progress | `docs/dev/specs/`', 'Work in progress | `docs/dev/plans/`'),
  ];
  for (const [i, copy] of copies.entries()) assert.notDeepEqual(templateFaults(copy), [], `copy ${i}`);
});

test('each program that starter.md names is in the repository', () => {
  assert.match(STARTER, /node tools\/check-setup\.mjs/);
  assert.deepEqual(commandFaults(STARTER, (path) => existsSync(join(ROOT, path))), []);
  assert.deepEqual(commandFaults('run `node tools/none.mjs x`', () => false), ['no tools/none.mjs']);
});

test('step 2 asks the four questions and each answer has a place in a template', () => {
  assert.deepEqual(questionFaults(STARTER), []);
  const copies = [
    bad(STARTER, '**Which past mistake must not return?**', '**What else?**'),
    bad(STARTER, 'answer to "What must an agent never touch?"', 'answer to question 2'),
    bad(STARTER, 'answer to "What needs your permission first?"', 'answer to question 4'),
    bad(STARTER, '- **A past mistake:**', '- **Other:**'),
    bad(STARTER, 'go in the stop list', 'go nowhere near the list'),
  ];
  for (const [i, copy] of copies.entries()) assert.notDeepEqual(questionFaults(copy), [], `copy ${i}`);
});

test('a project without tests gets the named results pinned first and a report of the covered files', () => {
  assert.deepEqual(pinFaults(STARTER), []);
  const copies = [
    bad(STARTER, '| File | Purpose |', '| Purpose | File |'),
    bad(STARTER, 'first pin the results', 'pin the results'),
    bad(STARTER, 'N of M source files', 'some files'),
    bad(STARTER, 'must be the same tomorrow', 'matter'),
  ];
  for (const [i, copy] of copies.entries()) assert.notDeepEqual(pinFaults(copy), [], `copy ${i}`);
});

test('the home for decisions is an existing place, else dev-notes for a published docs folder, else docs/dev', () => {
  assert.deepEqual(homeFaults(STARTER), []);
  const swapped = bad(bad(STARTER, '  1. The project already records', '  3. The project already records'),
    '  3. Otherwise use', '  1. Otherwise use');
  assert.notDeepEqual(homeFaults(swapped), []);
  assert.notDeepEqual(homeFaults(bad(STARTER, 'Choose the first that fits', 'Choose one')), []);
  assert.notDeepEqual(homeFaults(bad(STARTER, 'Use `dev-notes/`.', 'Use `docs/dev/`.')), []);
});

test('the setup steps are numbered 1 to 8 and each step reference points to the right step', () => {
  assert.deepEqual(stepFaults(STARTER), []);
  const copies = [
    bad(STARTER, '### Step 5.', '### Step 6.'),
    bad(STARTER, 'approve your plan in step 3', 'approve your plan in step 4'),
    bad(STARTER, 'results from step 6', 'results from step 5'),
    bad(STARTER, 'Then stop.', 'Then go to step 2.'),
    bad(STARTER, 'work through steps 3 to 6', 'work through steps 2 to 6'),
  ];
  for (const [i, copy] of copies.entries()) assert.notDeepEqual(stepFaults(copy), [], `copy ${i}`);
});

test('the messages for the owner are the same in README.md, getting started and the student page', () => {
  const names = ['README.md', 'docs/getting-started.md', 'docs/student-guide.md'];
  const pages = Object.fromEntries(names.map((page) => [page, existsSync(join(ROOT, page)) ? read(page) : null]));
  assert.deepEqual(messageFaults(STARTER, pages), []);
  for (const page of names) {
    const changed = { ...pages, [page]: bad(pages[page], /approve\s+your\s+plan/g, 'see your plan') };
    assert.deepEqual(messageFaults(STARTER, changed), [`${page}: another start message`]);
    assert.deepEqual(messageFaults(STARTER, { ...pages, [page]: null }), [`${page}: no page`]);
  }
  const work = bad(pages['docs/getting-started.md'], 'I want: <what you want', 'Do: <what you want');
  assert.equal(messageFaults(STARTER, { 'docs/getting-started.md': work }).length, 1);
});

test('filling a template refuses a missing fill and an unused fill', () => {
  assert.equal(fill('[[FILL: a]]-[[FILL: a]]', [['a', '1'], ['a', '2']]), '1-2');
  assert.throws(() => fill('[[FILL: a]] [[FILL: b]]', [['a', '1']]), /no fill for \[\[FILL: b\]\]/);
  assert.throws(() => fill('[[FILL: a]]', [['a', '1'], ['b', '2']]), /unused fill: b/);
});
