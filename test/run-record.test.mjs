// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/** Tests for the record that tools/run.mjs writes after a full pass on a clean checkout. */
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tested, treeState } from '../tools/run.mjs';
import { project } from './helpers/repo.mjs';

const PASS = "import { test } from 'node:test';\ntest('passes', () => {});\n";
const make = (t, files = { 'test/a.test.mjs': PASS }) => project(t, { files, tools: ['run.mjs'] });
const recordOf = (made) => join(made.dir, '.git', 'aikit-tested.json');

test('the tree state is the tree of HEAD only when the checkout is clean', (t) => {
  const made = make(t);
  const tree = made.git('rev-parse', 'HEAD^{tree}');
  assert.equal(treeState(made.dir), tree);
  made.write({ 'new.txt': 'untracked' });
  assert.equal(treeState(made.dir), null);
  made.commit();
  made.write({ 'new.txt': 'changed' });
  assert.equal(treeState(made.dir), null);
});

test('the tree state is null without Git', (t) => {
  const made = project(t, { git: false });
  assert.equal(treeState(made.dir), null);
  assert.equal(tested(made.dir), null);
});

test('a full pass on a clean checkout writes the record', (t) => {
  const made = make(t);
  assert.equal(tested(made.dir), null);
  assert.equal(made.node('tools/run.mjs').code, 0);
  const record = tested(made.dir);
  assert.equal(record.tree, made.git('rev-parse', 'HEAD^{tree}'));
  assert.match(record.node, /^v\d+\./);
  assert.ok(Date.parse(record.when));
});

test('the record is not valid after a change', (t) => {
  const made = make(t);
  made.node('tools/run.mjs');
  made.write({ 'new.txt': 'untracked' });
  assert.equal(tested(made.dir), null);
  made.commit();
  assert.equal(tested(made.dir), null);
});

test('a damaged record gives null', (t) => {
  const made = make(t);
  const tree = treeState(made.dir);
  for (const text of ['', '{', 'null', '[]', JSON.stringify({ tree })]) {
    writeFileSync(recordOf(made), text);
    assert.equal(tested(made.dir), null, text);
  }
});

test('no record after a selection, a list or a failure', (t) => {
  const made = make(t);
  made.node('tools/run.mjs', ['-k', 'a']);
  made.node('tools/run.mjs', ['--list']);
  assert.equal(existsSync(recordOf(made)), false);
  made.write({ 'test/b.test.mjs': "throw new Error('no');\n" });
  made.commit();
  assert.equal(made.node('tools/run.mjs').code, 1);
  assert.equal(existsSync(recordOf(made)), false);
});

test('no record when the checkout is not clean at the start', (t) => {
  const made = make(t, { 'test/a.test.mjs': PASS, 'junk.txt': 'x' });
  made.write({ 'other.txt': 'untracked' });
  assert.equal(made.node('tools/run.mjs').code, 0);
  assert.equal(existsSync(recordOf(made)), false);
});

test('no record when the tests leave a file behind', (t) => {
  const dirty = `${PASS}import { writeFileSync } from 'node:fs';\nwriteFileSync('left.txt', 'x');\n`;
  const made = make(t, { 'test/a.test.mjs': dirty });
  assert.equal(made.node('tools/run.mjs').code, 0);
  assert.equal(existsSync(recordOf(made)), false);
});

test('no record when HEAD moves during the run', (t) => {
  const moves = `${PASS}import { execFileSync } from 'node:child_process';\nimport { writeFileSync } from 'node:fs';\n`
    + "writeFileSync('n.txt', 'x');\nexecFileSync('git', ['add', '-A']);\n"
    + "execFileSync('git', ['commit', '-q', '-m', 'moved']);\n";
  const made = make(t, { 'test/a.test.mjs': moves });
  assert.equal(made.node('tools/run.mjs').code, 0);
  assert.equal(made.git('status', '--porcelain'), '');
  assert.equal(existsSync(recordOf(made)), false);
});

test('a failed full run removes the record of the same tree', (t) => {
  const flaky = "import { test } from 'node:test';\ntest('a', () => { if (process.env.BAD) throw new Error('no'); });\n";
  const made = make(t, { 'test/a.test.mjs': flaky });
  assert.equal(made.node('tools/run.mjs').code, 0);
  assert.ok(tested(made.dir));
  assert.equal(made.node('tools/run.mjs', [], { env: { BAD: '1' } }).code, 1);
  assert.equal(tested(made.dir), null);
});
