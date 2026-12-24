// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * starter.md sets up a student's project: a plan that shows what is missing, a way without Git, a way for an empty
 * project, and words that a student understands. Each check is a function over text that returns the faults. Each check
 * is also run on a bad copy of the text, to show that it can fail.
 *
 * Usage: node tools/run.mjs -k student-setup.test.mjs
 * Exit codes: those of the test runner.
 * Limits: the checks read structure, order and a few key words. They do not show how an agent behaves.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { part, read } from './helpers/starter.mjs';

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

function planFaults(text) {
  const three = step(text, 3);
  const header = ['Part', 'What you have', 'What is missing', 'Why it matters', 'What I will add'];
  const table = new RegExp(`^\\| *${header.join(' *\\| *')} *\\|\\n\\|[-| :]+\\|$`, 'im').exec(three);
  const command = /exact\s+\*\*check\s+command\*\*/i.exec(three);
  return [
    ...(table && command && table.index < command.index ? [] : ['no table of parts before the check command']),
    ...missing([
      ['no rule for a part that works', three, /exists and works/i],
      ['a part can be added again', three, /do not add it again/i],
    ]),
  ];
}

/** Look in step 1, ask in step 2, and start Git in step 4: nothing changes before the owner approves the plan. */
const noGitFaults = (text) => [
  ...order(step(text, 1), [/no Git\b/i, /passwords/i, /large files/i, /Change nothing yet/i]),
  ...order(step(text, 2), [/no Git\b/i, /one sentence/i, /offer to start it/i, /what must stay out/i, /says no, stop/i]),
  ...order(step(text, 4), [/no Git\b/i, /only after the owner says yes/i, /\.gitignore/, /first commit/i, /agent-setup/]),
  ...(/first commit|git init/i.test(flat(step(text, 1))) ? ['step 1 changes something'] : []),
];

function emptyFaults(text) {
  const empty = part(agentPart(text), '###', 'An empty project');
  if (!empty) return ['no part for an empty project'];
  return missing([
    ['no first result', empty, /first useful result/i],
    ['no example', empty, /one example/i],
    ['more than the result', empty, /Build only this result/i],
    ['the test never fails', empty, /see it fail/i],
    ['no proof line', empty, /`Proof:`/],
    ['the four questions are asked too', empty, /in place of the four/i],
    ['no place for the rules', empty, /never do are rules: each gets an entry and a test/i],
    ['no place for the permission', empty, /permission go in the stop list/i],
    ['step 1 does not name the part', step(text, 1), /An empty project/i],
  ]);
}

function wordFaults(text) {
  const agent = agentPart(text);
  const rules = agent.split(/^### /m)[0];
  return missing([
    ['technical words are not explained', rules, /Explain each technical word/i],
    ['not at the first use', rules, /first use it/i],
    ['no example answer', step(text, 2), /example answer/i],
    ['the example can become the answer', step(text, 2), /Never use the example as the answer/i],
    ['the agent may invent', agent, /never invent/i],
  ]);
}

/** Each change must give a fault. A change is [from, to]; `from` is a pattern, because lines may break anywhere. */
function failsOn(faults, changes) {
  for (const [from, to] of changes) assert.notDeepEqual(faults(bad(STARTER, from, to)), [], `${from}`);
}

test('the plan of step 3 starts with a table of what is there and what is missing', () => {
  assert.deepEqual(planFaults(STARTER), []);
  failsOn(planFaults, [
    [/What\s+I\s+will\s+add/g, 'What changes'],
    [/exists\s+and\s+works/gi, 'exists'],
    [/do\s+not\s+add\s+it\s+again/gi, 'add it again'],
    [/(^\| *Part *\|[\s\S]*?)(exact\s+\*\*check\s+command\*\*)/im, '$2 $1'],
  ]);
});

/** Without the web an agent left the CI file out. Git can read the versions, and the file is never left out. */
const ciFaults = (text) => missing([
  ['no way to find a version', part(part(text, '##', 'Templates'), '###', '`.github/workflows/check.yml`'), /git ls-remote --tags/],
  ['the file can be left out', part(part(text, '##', 'Templates'), '###', '`.github/workflows/check.yml`'), /Never leave this file out/],
]);

test('the agent can find the versions for the CI file without a web page', () => {
  assert.deepEqual(ciFaults(STARTER), []);
  failsOn(ciFaults, [[/git\s+ls-remote/g, 'git'], [/Never\s+leave\s+this\s+file\s+out/g, 'You can leave it out']]);
});

test('without Git, the agent looks, explains and asks, and starts Git only after the approved plan', () => {
  assert.deepEqual(noGitFaults(STARTER), []);
  failsOn(noGitFaults, [
    [/no\s+Git\b/gi, 'Git'],
    [/one\s+sentence/gi, 'a text'],
    [/offer\s+to\s+start\s+it/gi, 'start it'],
    [/only\s+after\s+the\s+owner\s+says\s+yes/gi, 'at once'],
    [/passwords/gi, 'words'],
    [/large\s+files/gi, 'files'],
    [/first\s+commit/gi, 'commit'],
    [/Change\s+nothing\s+yet/gi, 'Make the first commit'],
    [/what\s+must\s+stay\s+out/gi, 'and commit them'],
    [/says\s+no,\s+stop/gi, 'says no, go on'],
  ]);
});

test('an empty project gets one useful result with a test that can fail', () => {
  assert.deepEqual(emptyFaults(STARTER), []);
  failsOn(emptyFaults, [
    [/### An empty project/, '### A new project'],
    [/first\s+useful\s+result/gi, 'plan'],
    [/one\s+example/gi, 'examples'],
    [/Build\s+only\s+this\s+result/gi, 'Build it all'],
    [/see\s+it\s+fail/gi, 'see it pass'],
    [/in\s+place\s+of\s+the\s+four/gi, 'after the four'],
    [/each\s+gets\s+an\s+entry\s+and\s+a\s+test/gi, 'are text'],
    [/permission\s+go\s+in\s+the\s+stop\s+list/gi, 'permission go nowhere'],
    [/`Proof:`/g, 'proof'],
    [/An\s+empty\s+project(?![\s\S]*### Step 2\.)/g, 'A new project'],
    [/### Step 1\.[\s\S]*?(?=\n### )/, (body) => body.replace(/An\s+empty\s+project/gi, 'a new project')],
  ]);
});

test('the agent explains technical words and never answers for the owner', () => {
  assert.deepEqual(wordFaults(STARTER), []);
  failsOn(wordFaults, [
    [/Explain\s+each\s+technical\s+word/gi, 'Use technical words'],
    [/first\s+use\s+it/gi, 'want'],
    [/example\s+answer/gi, 'example'],
    [/Never\s+use\s+the\s+example\s+as\s+the\s+answer/gi, 'Use the example'],
    [/never\s+invent/gi, 'you may guess'],
  ]);
});
