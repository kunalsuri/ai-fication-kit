// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The pages for a student: README starts with what the reader gets and needs, and the student page has an exercise whose
 * numbers the invoice example really prints. Each check is a function over text that returns the faults. Each check is
 * also run on a bad copy of the text, to show that it can fail.
 *
 * Usage: node tools/run.mjs -k student-pages.test.mjs
 * Exit codes: those of the test runner.
 * Limits: the commands of the student page run only where Bash is the usual shell, so not on Windows. The checks read structure, order and a few key words. They do not run an agent, so the change that an agent
 * makes in the exercise is made here by hand.
 */
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { exec, project, ROOT } from './helpers/repo.mjs';
import { blocks, parts, read } from './helpers/starter.mjs';

const STARTER = read('starter.md');
const GUIDE = 'docs/student-guide.md';

/** A bad copy: `from` must be in the text, so that a change of the page cannot make the copy equal to it. */
function bad(text, from, to) {
  const copy = text.replace(from, to);
  assert.notEqual(copy, text, `not in the text: ${from}`);
  return copy;
}

const flat = (text) => text.replace(/\s+/g, ' ');

/** The text blocks that a person copies, without the indent that a list gives them. */
function messages(text) {
  const plain = text.replace(/^ {1,4}/gm, '');
  return blocks(plain).filter((block) => block.lang === 'text').map((block) => block.body);
}

/** The first text block of starter.md, if it is the new start message. If not, undefined. */
function startMessage() {
  const [start] = messages(STARTER);
  return flat(start ?? '').startsWith('Prepare this project for coding agents') ? start : undefined;
}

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

function readmeFaults(text) {
  const start = startMessage();
  const sections = parts(text, '##');
  const need = sections.findIndex(([title], i) => i > 0 && /what you need/i.test(title));
  const begin = need < 0 ? undefined : sections.slice(need + 1).find(([title]) => /start/i.test(title));
  const link = (path) => new RegExp(`\\]\\((?:\\./)?${path.replaceAll('.', '\\.')}(?:#[^)]*)?\\)`);
  return [
    ...(/what you get/i.test(sections[0]?.[0] ?? '') ? [] : ['the first section is not what you get']),
    ...(need > 0 ? [] : ['no section for what you need after it']),
    ...(begin ? [] : ['no start section after that']),
    ...(start && messages(begin?.[1] ?? '').includes(start) ? [] : ['the start section has no start message']),
    ...[GUIDE, 'AGENTS.md'].filter((path) => !link(path).test(text)).map((path) => `no link to ${path}`),
  ];
}

const exercise = (text) => parts(text, '##').find(([title]) => /exercise/i.test(title))?.[1] ?? '';

function exerciseFaults(text) {
  if (text === null) return [`no page ${GUIDE}`];
  const body = exercise(text);
  if (!body) return ['no exercise'];
  const start = startMessage();
  const escaped = start && flat(start).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tidy = /Tidy up the tax calculation/i;
  return [
    ...order(body, [/examples\/invoice/, /owner-answers\.md/, tidy, /2,82/,
      new RegExp(escaped ? `start message|${escaped}` : 'start message', 'i'), tidy]),
    ...(/can be different/i.test(flat(body)) ? [] : ['it does not say that the result can differ']),
  ];
}

const guide = () => (existsSync(join(ROOT, GUIDE)) ? read(GUIDE) : null);

test('README starts with what the reader gets and needs, then the start message', () => {
  const readme = read('README.md');
  assert.deepEqual(readmeFaults(readme), []);
  const copies = [
    bad(readme, /^## .*what you get.*$/im, '## Why'),
    bad(readme, /^## .*what you need.*$/im, '## Other'),
    bad(readme, /Do\s+not\s+use\s+a\s+summary/gi, 'Use a summary'),
    bad(readme, /\]\(docs\/student-guide\.md/g, '](docs/other.md'),
    bad(readme, /\]\(AGENTS\.md/g, '](OTHER.md'),
  ];
  for (const [i, copy] of copies.entries()) assert.notDeepEqual(readmeFaults(copy), [], `copy ${i}`);
});

test('the student page has the exercise in the right order', () => {
  const text = guide();
  assert.deepEqual(exerciseFaults(text), []);
  const copies = [
    bad(text, /^## .*exercise.*$/im, '## Task'),
    bad(text, /examples\/invoice/g, 'examples/other'),
    bad(text, /owner-answers\.md/g, 'the answers'),
    bad(text, /Tidy\s+up\s+the\s+tax\s+calculation/i, 'Change the code'),
    bad(text, /2,82/g, '2,00'),
    bad(text, /can\s+be\s+different/gi, 'is the same'),
  ];
  for (const [i, copy] of copies.entries()) assert.notDeepEqual(exerciseFaults(copy), [], `copy ${i}`);
});

/** The tax of the first invoice that the example in `dir` prints. */
function firstTax(dir) {
  const done = exec(process.execPath, ['bin/invoice.js', 'print', 'data/orders.json'], { cwd: dir });
  assert.equal(done.code, 0, done.err);
  return /^Tax +(\S+)$/m.exec(done.out)?.[1];
}

test('the invoice example prints the numbers that the exercise names, and its tests miss the change', (t) => {
  const example = join(ROOT, 'examples', 'invoice');
  const { dir } = project(t, { git: false });
  cpSync(example, dir, { recursive: true });
  const tax = join(dir, 'src', 'tax.js');
  writeFileSync(tax, bad(readFileSync(tax, 'utf8'), 'Math.floor', 'Math.round'));
  const [before, after] = [firstTax(example), firstTax(dir)];
  assert.deepEqual([before, after], ['2,82', '2,84']);
  const tests = exec(process.execPath, ['--test', '--test-reporter=tap'], { cwd: dir });
  assert.equal(tests.code, 0, tests.out);
  assert.match(tests.out, /^# pass [1-9]/m);
  const body = exercise(guide() ?? '');
  assert.deepEqual([before, after].filter((number) => !body.includes(number)), [], `${GUIDE} does not name these`);
});

/** Run the commands of the exercise, as a person with a new Git types them. The clone is a copy of this project. */
function runExercise(t, text) {
  const { dir } = project(t, { git: false });
  const work = join(dir, 'work');
  const kit = join(work, 'ai-fication-kit', 'examples');
  mkdirSync(kit, { recursive: true });
  cpSync(join(ROOT, 'examples', 'invoice'), join(kit, 'invoice'), { recursive: true });
  const typed = blocks(exercise(text)).filter((block) => block.lang === 'bash').map((block) => block.body).join('');
  const clone = 'git clone https://github.com/kunalsuri/ai-fication-kit.git\n';
  assert.ok(typed.startsWith(clone), 'the first command is not the clone');
  const script = `set -e\n${typed.slice(clone.length)}\ncd ..\nif find . -name owner-answers.md | grep .; then exit 3; fi\n`
    + 'git -C round-1 log --oneline\ngit -C round-2 log --oneline\n';
  return exec('bash', ['-c', script], { cwd: work, env: {
    HOME: dir, XDG_CONFIG_HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, 'none'),
    GIT_AUTHOR_NAME: undefined, GIT_AUTHOR_EMAIL: undefined, GIT_COMMITTER_NAME: undefined, GIT_COMMITTER_EMAIL: undefined,
    EMAIL: undefined, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'user.useConfigOnly', GIT_CONFIG_VALUE_0: 'true' } });
}

const needsBash = { skip: process.platform === 'win32' && 'the commands are written for Bash' };

test('the commands of the exercise work with a new Git, and the answers are not near the agent', needsBash, (t) => {
  const text = guide();
  const done = runExercise(t, text);
  assert.equal(done.code, 0, done.out + done.err);
  assert.match(done.out, /^Tax +2,82$/m);
  assert.notEqual(runExercise(t, bad(text, /^git config user\.email.*\n/m, '')).code, 0, 'no email address');
  assert.notEqual(runExercise(t, bad(text, /^rm .*owner-answers\.md\n/m, '')).code, 0, 'the answers stay');
  assert.notEqual(runExercise(t, bad(text, 'cd ../round-2', 'cd round-2')).code, 0, 'a wrong folder');
});

/** The numbers that README takes from the simulation and that are not in the report. */
function numberFaults(readme, report) {
  const body = parts(readme, '##').find(([title]) => /not proven/i.test(title))?.[1] ?? '';
  const numbers = flat(body).match(/\d+ of \d+|\d+\.\d+ times/g) ?? [];
  return numbers.length ? numbers.filter((number) => !flat(report).includes(number)) : ['no numbers'];
}

test('the numbers of the simulation in README are in the report', () => {
  const [readme, report] = [read('README.md'), read('docs/reports/simulation-2026.md')];
  assert.deepEqual(numberFaults(readme, report), []);
  assert.deepEqual(numberFaults(bad(readme, '15 of 16', '3 of 16'), report), ['3 of 16']);
});
