// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/** Tests for tools/spec.mjs, with a small stand-in for tools/run.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { project } from './helpers/repo.mjs';

// The stand-in notes each call and fails for a name that starts with "bad".
const RUN = `import { appendFileSync } from 'node:fs';
const args = process.argv.slice(2);
appendFileSync('calls.txt', args.join(' ') + '\\n');
console.log('output of ' + args.at(-1));
process.exitCode = args.at(-1).startsWith('bad') ? 1 : 0;
`;

const make = (t, spec, files = {}) => project(t, {
  tools: ['spec.mjs'], git: false,
  files: { 'tools/run.mjs': RUN, 'test/good.test.mjs': '', 'test/bad.test.mjs': '', 's.md': spec, ...files },
});
const read = (p, name) => readFileSync(join(p.dir, name), 'utf8');

const SPEC = ['# Spec é', '- [ ] one (test: good.test.mjs)', '- [x] two (test: bad.test.mjs)',
  '- [ ] three (test: good.test.mjs)', '- [ ] four (test: missing.test.mjs)', '- [x] five (owner reads)',
  '- [ ] six (record in the log)', ''].join('\r\n');

test('spec runs each named test once and exits 1 when one fails', (t) => {
  const p = make(t, SPEC);
  const { code, out } = p.node('tools/spec.mjs', ['s.md']);
  assert.equal(code, 1);
  assert.deepEqual(read(p, 'calls.txt').trim().split('\n'),
    ['--quiet -k good.test.mjs', '--quiet -k bad.test.mjs']);
  assert.match(out, /^pass +one/m);
  assert.match(out, /^FAIL +two/m);
  assert.match(out, /^no such test +four/m);
  assert.match(out, /^by hand +five/m);
  assert.match(out, /^by hand +six/m);
  assert.match(out, /^2\/4 named criteria pass, 2 by hand$/m);
  assert.match(out, /output of bad\.test\.mjs/);
  assert.doesNotMatch(out, /output of good/);
  assert.equal(read(p, 's.md'), SPEC);
});

test('spec --write ticks and unticks by result and changes only the box', (t) => {
  const p = make(t, SPEC);
  assert.equal(p.node('tools/spec.mjs', ['s.md', '--write']).code, 1);
  const want = SPEC.replace('[ ] one', '[x] one').replace('[x] two', '[ ] two').replace('[ ] three', '[x] three');
  assert.equal(read(p, 's.md'), want);
});

test('spec --write never leaves a tick on a test that does not exist', (t) => {
  const p = make(t, '- [x] gone (test: missing.test.mjs)\n- [ ] new (test: none.test.mjs)');
  const { code, out } = p.node('tools/spec.mjs', ['--write', 's.md']);
  assert.equal(code, 1);
  assert.match(out, /no such test/);
  assert.equal(read(p, 's.md'), '- [ ] gone (test: missing.test.mjs)\n- [ ] new (test: none.test.mjs)');
});

test('spec exits 0 when all named tests pass', (t) => {
  const p = make(t, '- [ ] one (test: good.test.mjs)\n- [ ] hand (owner reads)\n');
  assert.equal(p.node('tools/spec.mjs', ['s.md']).code, 0);
  // A path from the root of the project also works in a subfolder.
  assert.equal(p.node('tools/spec.mjs', ['s.md'], { cwd: join(p.dir, 'test') }).code, 0);
});

test('spec --write ticks a criterion on the first line of a file with a BOM', (t) => {
  const p = make(t, '\uFEFF- [ ] one (test: good.test.mjs)\n');
  assert.equal(p.node('tools/spec.mjs', ['s.md', '--write']).code, 0);
  assert.equal(read(p, 's.md'), '\uFEFF- [x] one (test: good.test.mjs)\n');
});

test('spec exits 2 for bad usage or a file without criteria', (t) => {
  const p = make(t, '# nothing\n');
  for (const args of [[], ['s.md'], ['none.md'], ['s.md', '--x'], ['s.md', 's.md'], ['test']]) {
    assert.equal(p.node('tools/spec.mjs', args).code, 2, args.join(' '));
  }
});

test('spec changes nothing when the test runner is not there', (t) => {
  const p = project(t, { tools: ['spec.mjs'], files: { 's.md': '- [x] a (test: a.test.mjs)\n' } });
  assert.equal(p.node('tools/spec.mjs', ['s.md', '--write']).code, 2);
  assert.equal(read(p, 's.md'), '- [x] a (test: a.test.mjs)\n');
});
