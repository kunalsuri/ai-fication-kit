// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/** Tests for the selection, the output and the exit codes of tools/run.mjs. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { project } from './helpers/repo.mjs';
import { startOrder } from '../tools/run.mjs';

const HEAD = "import { test, describe } from 'node:test';\nimport assert from 'node:assert/strict';\n";
const GOOD = `${HEAD}test('apple is red', () => {});\ntest('pear is green', () => {});\n`;
const BAD = `${HEAD}test('plum is blue', () => assert.fail('plum went wrong'));\ntest('kiwi is ripe', () => {});\n`;

function runIn(t, files, args = []) {
  const made = project(t, { files, tools: ['run.mjs'], git: false });
  return { ...made, ...made.node('tools/run.mjs', args) };
}

test('a passing run exits 0 and looks only at the top folder', (t) => {
  const done = runIn(t, { 'test/a.test.mjs': GOOD, 'test/sub/b.test.mjs': BAD });
  assert.equal(done.code, 0, done.out + done.err);
  assert.match(done.out, /PASS: 2 passed, 0 failed, 0 skipped/);
});

test('a failing test exits 1 and quiet output shows name, message, file and summary only', (t) => {
  const done = runIn(t, { 'test/a.test.mjs': GOOD, 'test/b.test.mjs': BAD }, ['--quiet']);
  assert.equal(done.code, 1);
  assert.match(done.out, /plum is blue \(test.b\.test\.mjs\)\r?\n {2}plum went wrong/);
  assert.match(done.out, /FAIL: 3 passed, 1 failed/);
  assert.doesNotMatch(done.out, /apple|kiwi/);
});

test('quiet output of a pass is one line, also when a test prints', (t) => {
  const noisy = `${HEAD}test('noisy', () => { console.log('NOISE'); console.error('NOISE'); });\n`;
  const done = runIn(t, { 'test/a.test.mjs': noisy }, ['--quiet']);
  assert.equal(done.out.trim(), 'PASS: 1 passed, 0 failed, 0 skipped');
});

test('a file that crashes on load exits 1 and shows why', (t) => {
  const files = { 'test/a.test.mjs': GOOD, 'test/c.test.mjs': "throw new Error('cannot load');\n" };
  const done = runIn(t, files, ['--quiet']);
  assert.equal(done.code, 1);
  assert.match(done.out, /Error: cannot load/);
  assert.match(done.out, /c\.test\.mjs/);
});

test('a file without tests or with only skipped tests is not a pass', (t) => {
  const skipped = `${HEAD}test.skip('later', () => {});\ntest.todo('much later');\n`
    + "describe('empty suite', () => {});\n";
  for (const content of ['', skipped]) {
    assert.equal(runIn(t, { 'test/a.test.mjs': content }).code, 2);
    const mixed = runIn(t, { 'test/a.test.mjs': GOOD, 'test/e.test.mjs': content });
    assert.equal(mixed.code, 1, mixed.out);
    assert.match(mixed.out, /no test ran in test.e\.test\.mjs/);
  }
});

test('a project without test files exits 2', (t) => {
  assert.equal(runIn(t, { 'test/readme.md': 'none' }).code, 2);
});

test('a text that is part of a file name takes the whole file', (t) => {
  const done = runIn(t, { 'test/fruit.test.mjs': GOOD, 'test/b.test.mjs': BAD }, ['-k', 'fruit']);
  assert.equal(done.code, 0, done.out);
  assert.match(done.out, /PASS: 2 passed/);
});

test('other texts select tests by name and more than one text is an OR', (t) => {
  const files = { 'test/fruit.test.mjs': GOOD, 'test/b.test.mjs': BAD };
  const byName = runIn(t, files, ['-k', 'kiwi']);
  assert.equal(byName.code, 0, byName.out);
  assert.match(byName.out, /PASS: 1 passed/);
  const both = runIn(t, files, ['-k', 'fruit', '-k', 'kiwi']);
  assert.match(both.out, /PASS: 3 passed/);
});

test('a text is taken literally and no match exits 2', (t) => {
  assert.equal(runIn(t, { 'test/a.test.mjs': GOOD }, ['-k', 'app.e']).code, 2);
});

test('list shows files and names and runs nothing', (t) => {
  const marker = `${HEAD}import { writeFileSync } from 'node:fs';\nwriteFileSync('ran', '');\n`
    + "test('it\\'s here', () => {});\n";
  const done = runIn(t, { 'test/a.test.mjs': marker, 'test/b.test.mjs': BAD }, ['--list']);
  assert.equal(done.code, 0, done.err);
  assert.match(done.out, /a\.test\.mjs\r?\n {2}it's here\r?\n.*b\.test\.mjs\r?\n {2}plum is blue/s);
  assert.equal(existsSync(join(done.dir, 'ran')), false);
  const some = done.node('tools/run.mjs', ['--list', '-k', 'kiwi']);
  assert.doesNotMatch(some.out, /plum|here/);
  assert.match(some.out, /kiwi is ripe/);
  assert.equal(done.node('tools/run.mjs', ['--list', '-k', 'nothing']).code, 2);
});

test('repeat runs the selection again each time', (t) => {
  const done = runIn(t, { 'test/a.test.mjs': GOOD }, ['--repeat', '3']);
  assert.match(done.out, /PASS: 6 passed/);
});

test('bad usage exits 2 and prints the usage', (t) => {
  const made = project(t, { files: { 'test/a.test.mjs': GOOD }, tools: ['run.mjs'], git: false });
  for (const args of [['--nope'], ['-k'], ['--repeat', '0'], ['--repeat', 'x'], ['extra']]) {
    const done = made.node('tools/run.mjs', args);
    assert.equal(done.code, 2, args.join(' '));
    assert.match(done.err, /Usage:/);
  }
});

test('cov prints the coverage of tools', (t) => {
  const uses = `${HEAD}import { used } from '../tools/lib.mjs';\ntest('uses the tool', () => used());\n`;
  const files = { 'test/a.test.mjs': uses, 'tools/lib.mjs': 'export function used() {}\n' };
  const done = runIn(t, files, ['--cov']);
  assert.equal(done.code, 0, done.out);
  // run() of Node measures coverage from 22.10 on. An older Node must say that it cannot.
  const [major, minor] = process.versions.node.split('.').map(Number);
  const measures = major > 22 || minor >= 10;
  assert.match(done.out, measures ? /^ *[1-9][\d.]* \|.*lib\.mjs/m : /100\.0 .*lib\.mjs|No coverage/);
});

test('a run inside another test run still runs the tests', (t) => {
  const made = project(t, { files: { 'test/b.test.mjs': BAD }, tools: ['run.mjs'], git: false });
  assert.equal(made.node('tools/run.mjs', [], { env: { NODE_TEST_CONTEXT: 'child-v8' } }).code, 1);
});

test('a complete file name selects only that file', (t) => {
  const file = (name) => `import { test } from 'node:test';\ntest('${name}', () => {});\n`;
  const made = project(t, { tools: ['run.mjs'],
    files: { 'test/gate.test.mjs': file('one'), 'test/starter-gate.test.mjs': file('two') } });
  const done = made.node('tools/run.mjs', ['-k', 'gate.test.mjs']);
  assert.match(done.out, /one/);
  assert.doesNotMatch(done.out, /two/);
});

test('the file that runs all others starts first, then the largest', (t) => {
  const { dir } = project(t, { git: false, files: { 'a.test.mjs': 'x', 'b.test.mjs': 'xxx', 'c.test.mjs': 'xxx', 'clock.test.mjs': '' } });
  const names = ['a.test.mjs', 'c.test.mjs', 'clock.test.mjs', 'b.test.mjs'];
  assert.deepEqual(startOrder(names.map((name) => join(dir, name))),
    ['clock.test.mjs', 'b.test.mjs', 'c.test.mjs', 'a.test.mjs'].map((name) => join(dir, name)));
});
