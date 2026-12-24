// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The templates of starter.md, once filled, give a project whose rule test can fail. A Node sample and a Python sample
 * are built in temporary folders. The check of the sample really runs, by hand and through tools/check-setup.mjs.
 *
 * Usage: node tools/run.mjs -k starter-gate.test.mjs
 * Exit codes: those of the test runner.
 * Limits: the CI file is filled but not run. The Python tests are skipped only without Python and without CI.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { exec, project, ROOT } from './helpers/repo.mjs';
import { fill, parseTemplates, read } from './helpers/starter.mjs';

const TEMPLATES = parseTemplates(read('starter.md'));
const REASON = 'The tax office wants it. Ask the owner before you change this';

function findPython() {
  for (const name of ['python3', 'python', ...(process.platform === 'win32' ? ['py'] : [])]) {
    try {
      const done = exec(name, ['--version']);
      if (done.code === 0 && /^Python 3/.test(done.out)) return name;
    } catch { /* this program does not exist */ }
  }
  return null;
}

const PYTHON = findPython();
const needsPython = { skip: !PYTHON && !process.env.CI && 'no Python on this machine' };

const NODE = {
  source: 'billing.mjs',
  code: 'export function lineTax(cents, percent) {\n  return Math.floor((cents * percent) / 100);\n}\n',
  rounding: ['Math.floor', 'Math.round'],
  testFile: 'test/rules.test.mjs', testFolder: 'test',
  testName: 'the tax of a line is rounded down',
  command: 'node --test',
  ruleTest: (cents, result) => [['function', 'lineTax'], ['path to the file', '../billing.mjs'],
    ['the rule in one sentence', 'the tax of a line is rounded down'], ['call', `lineTax(${cents}, 19)`],
    ['right result', result], ['the reason, and "ask the owner before you change this"', REASON]],
};

const PY = {
  source: 'billing.py',
  code: 'import math\n\n\ndef line_tax(cents, percent):\n    return math.floor(cents * percent / 100)\n',
  rounding: ['math.floor', 'math.ceil'],
  testFile: 'tests/test_rules.py', testFolder: 'tests',
  testName: 'test_tax_is_rounded_down',
  command: `${PYTHON} -m unittest discover -s tests`,
  ruleTest: (cents, result) => [['module', 'billing'], ['function', 'line_tax'],
    ['the_rule_in_a_few_words', 'tax_is_rounded_down'], ['call', `line_tax(${cents}, 19)`], ['right result', result],
    ["the reason, and 'ask the owner before you change this'", REASON]],
};

/** A sample project with all files of a setup. By default the input 999 gives 189 rounded down, 190 rounded. */
function sample(t, kind, { cents = 999, result = '189' } = {}) {
  const template = (path, values) => {
    assert.ok(TEMPLATES.get(path), `no template: ${path}`);
    return fill(TEMPLATES.get(path).body, values);
  };
  const spec = 'docs/dev/specs/TEMPLATE.md';
  const kept = (path) => template(path, []);
  return project(t, { files: {
    '.agents/harness.sh': template('.agents/harness.sh', [
      ["the project's own command for all tests and lint; join more than one with &&", kind.command],
      ['default branch', 'main']]),
    '.githooks/pre-push': kept('.githooks/pre-push'),
    '.gitattributes': kept('.gitattributes'),
    '.claude/settings.json': kept('.claude/settings.json'),
    '.agents/skills/finish/SKILL.md': kept('.agents/skills/finish/SKILL.md'),
    '.agents/skills/review/SKILL.md': kept('.agents/skills/review/SKILL.md'),
    'docs/dev/backlog.md': kept('docs/dev/backlog.md'),
    '.github/rulesets/main.json': template('.github/rulesets/main.json', [['name of the CI job, for example check', 'check']]),
    [kind.source]: kind.code,
    [kind.testFile]: template(kind.testFile, kind.ruleTest(cents, result)),
    'AGENTS.md': template('AGENTS.md', [
      ['one or two sentences: what the project does and for whom', 'It computes the tax of invoices for Maria.'],
      ['folder', '.'], ['folder', kind.testFolder], ['command, or "nothing to install"', 'nothing to install'],
      ['command', kind.command],
      ['each answer to "What needs your permission first?", or remove this line', 'A new package.'],
      ['each answer to "What must an agent never touch?", or "nothing named by the owner"', 'the export format']]),
    'CLAUDE.md': template('CLAUDE.md', []),
    'docs/dev/decisions.md': template('docs/dev/decisions.md', [
      ['the rule in one sentence', 'The tax of a line is rounded down'], ['name or role', 'Maria'],
      ["today's date", '2001-02-03'], ['the reason, close to the owner\'s own words, or "reason unknown"', REASON],
      ['file', kind.source], ['function or heading', 'the tax function'], ['name of the test', kind.testName],
      ['file', kind.source], ['text', kind.rounding[0]], ['text that breaks the rule', kind.rounding[1]],
      ['each question that the owner could not answer, or "none"', 'none']]),
    // The form for plans keeps its open places: the agent fills a copy for each piece of work.
    [spec]: TEMPLATES.get(spec)?.body ?? '',
    '.github/workflows/check.yml': template('.github/workflows/check.yml', [
      ['default branch', 'main'], ['current release', 'v0'],
      ['steps that install the language and the project\'s packages, or remove this line', 'nothing to install']]),
  } });
}

/** Run the check command as AGENTS.md of the sample gives it. */
function check(dir) {
  const page = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
  const [program, ...args] = /\*\*The check, before every commit:\*\* `([^`]+)`/.exec(page)[1].split(' ');
  // Without this, Python can run old byte code after a change of the same size in the same second.
  return exec(program, args, { cwd: dir, env: { PYTHONDONTWRITEBYTECODE: '1' } });
}

/** Make the change of the Proof line in the decisions of the sample. Returns a function that undoes it. */
function breakRule(dir) {
  const decisions = readFileSync(join(dir, 'docs/dev/decisions.md'), 'utf8');
  const [, file, from, to] = /^- Proof: in `([^`]+)` replace `([^`]+)` with `([^`]+)`$/m.exec(decisions);
  const before = readFileSync(join(dir, file), 'utf8');
  assert.equal(before.split(from).length, 2, `"${from}" must occur exactly once in ${file}`);
  writeFileSync(join(dir, file), before.replace(from, () => to));
  return () => writeFileSync(join(dir, file), before);
}

function proveByHand(t, kind) {
  const { dir } = sample(t, kind);
  const first = check(dir);
  assert.equal(first.code, 0, first.out + first.err);
  const undo = breakRule(dir);
  const red = check(dir);
  assert.notEqual(red.code, 0, 'the check passes with the broken rule');
  assert.ok((red.out + red.err).includes(kind.testName), red.out + red.err);
  undo();
  const last = check(dir);
  assert.equal(last.code, 0, last.out + last.err);
}

const checkSetup = (dir) => exec(process.execPath, [join(ROOT, 'tools', 'check-setup.mjs'), dir], { cwd: ROOT });

function proveByTool(t, kind) {
  const done = checkSetup(sample(t, kind).dir);
  assert.equal(done.code, 0, done.out + done.err);
  assert.match(done.out, /^ok +gate:/m, done.out);
}

/** 1000 cents give 190 with each rounding, so this rule test cannot fail. */
function cannotFail(t, kind) {
  const { dir } = sample(t, kind, { cents: 1000, result: '190' });
  const undo = breakRule(dir);
  assert.equal(check(dir).code, 0, 'the weak test should pass with the broken rule');
  undo();
  const done = checkSetup(dir);
  assert.equal(done.code, 1, done.out + done.err);
}

test('a filled Node setup passes, fails with the broken rule and passes after the repair', (t) => proveByHand(t, NODE));

test('a filled Python setup passes, fails with the broken rule and passes after the repair', needsPython,
  (t) => proveByHand(t, PY));

test('check-setup accepts a filled Node setup', (t) => proveByTool(t, NODE));

test('check-setup accepts a filled Python setup', needsPython, (t) => proveByTool(t, PY));

test('check-setup rejects a Node rule test that cannot fail', (t) => cannotFail(t, NODE));

test('check-setup rejects a Python rule test that cannot fail', needsPython, (t) => cannotFail(t, PY));
