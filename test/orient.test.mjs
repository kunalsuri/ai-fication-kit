// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/** Tests for tools/orient.mjs: the short start report of a project. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { project } from './helpers/repo.mjs';
import { orient as report, specLines } from '../tools/orient.mjs';

const orient = (p) => {
  const done = p.node('tools/orient.mjs');
  assert.equal(done.code, 0, done.err);
  return done.out.split(/\r?\n/).filter(Boolean);
};

const SPEC = [
  '# Spec', '- [x] first (test: a.test.mjs)', '- [ ] by eye (owner reads)',
  '- [ ] second is open (test: b.test.mjs)', '```', '- [ ] an example', '```',
  '````', '```', '- [ ] an example in a longer block', '```', '````', '```x``` is code in a text',
  '- [ ] third (test: c.test.mjs)', '',
].join('\r\n');

test('orient shows branch, commit, changed files, spec progress and the last three log lines', (t) => {
  const p = project(t, {
    tools: ['orient.mjs'],
    files: {
      'docs/dev/specs/s.md': SPEC,
      'docs/dev/specs/README.md': '- [ ] not a spec (test: z.test.mjs)\n',
      'docs/dev/log.md': ['# Log', '- [2020-01-01] a | one', '- [2020-01-02] a | two',
        '- [2020-01-03] a | three', `- [2020-01-04] a | ${'x'.repeat(300)}`, ''].join('\r\n'),
    },
  });
  p.commit();
  p.write({ 'n1': '', 'n2': '', 'n3': '', 'n4': '', 'n5': '', 'n6': '', 'n7': '' });
  const lines = orient(p);
  const text = lines.join('\n');
  assert.match(lines[0], new RegExp(`^branch: main @ ${p.git('rev-parse', '--short', 'HEAD')}$`));
  assert.match(text, /^changed: 7 files: n1, n2, n3, n4, n5, and 2 more$/m);
  assert.match(text, /^spec docs\/dev\/specs\/s\.md: 1\/4 done; next: second is open \(test: b\.test\.mjs\)$/m);
  assert.ok(!text.includes('README.md'));
  assert.ok(!text.includes('| one'));
  assert.match(text, /\| two[^]*\| three[^]*\| xxx/);
  assert.ok(lines.every((line) => line.length <= 160));
});

test('orient names a renamed file once, by its new name', (t) => {
  const p = project(t, { tools: ['orient.mjs'], files: { 'a-old': 'text\n', 'z-after': '' } });
  p.commit();
  p.git('mv', 'a-old', 'a-new');
  p.write({ 'z-after': 'changed' });
  assert.ok(orient(p).includes('changed: 2 files: a-new, z-after'));
  p.write({ n1: '', n2: '', n3: '' });
  assert.ok(orient(p).includes('changed: 5 files: a-new, z-after, n1, n2, n3'));
});

test('orient puts open specs first, leaves out a spec without criteria and shows all that fit', async (t) => {
  const p = project(t, { git: false, files: {
    'docs/dev/specs/a.md': '- [x] done\n', 'docs/dev/specs/b.md': '- [ ] open\n', 'docs/dev/specs/c.md': '# idea\n',
  } });
  assert.deepEqual(specLines(p.dir), ['spec docs/dev/specs/b.md: 0/1 done', 'spec docs/dev/specs/a.md: 1/1 done']);
  // Two lines for branch and tests leave room for 18 specs.
  for (let i = 0; i < 16; i += 1) p.write({ [`docs/dev/specs/s${i}.md`]: '- [ ] open\n' });
  const lines = await report(p.dir);
  assert.equal(lines.length, 20);
  assert.ok(!lines.join('\n').includes('more specs'));
});

test('orient says whether this tree passed the tests', (t) => {
  const p = project(t, { tools: ['orient.mjs'] });
  assert.match(orient(p).join('\n'), /^tests: unknown$/m);
  p.write({ 'tools/run.mjs': 'export const tested = () => null;\n' });
  assert.match(orient(p).join('\n'), /^tests: not passed on this tree$/m);
  p.write({ 'tools/run.mjs': 'export const tested = (root) => ({ root });\n' });
  assert.match(orient(p).join('\n'), /^tests: passed on this tree$/m);
  p.write({ 'tools/run.mjs': 'this is not JavaScript (\n' });
  assert.match(orient(p).join('\n'), /^tests: unknown$/m);
});

test('orient keeps the test name when it shortens a long criterion', (t) => {
  const files = { 'docs/dev/specs/s.md': `- [ ] ${'long '.repeat(60)}(test: a.test.mjs)\n` };
  const p = project(t, { tools: ['orient.mjs'], files });
  assert.match(orient(p).join('\n'), /next: long [^\n]*… \(test: a\.test\.mjs\)$/m);
});

test('orient exits 0 without Git and without files', (t) => {
  const p = project(t, { tools: ['orient.mjs'], git: false });
  const text = orient(p).join('\n');
  assert.match(text, /^branch: unknown/m);
  assert.match(text, /^tests: unknown$/m);
});

test('orient exits 0 with damaged files and prints at most 20 lines', (t) => {
  const files = { 'docs/dev/log.md': '\0\x1b[2J\r\r- [bad\n', 'docs/dev/specs/dir.md/x': '' };
  for (let i = 0; i < 30; i += 1) files[`docs/dev/specs/s${i}.md`] = '- [ ] open (test: a.test.mjs)\n';
  files['docs/dev/specs/bad.md'] = '\0\xff\n- [ ]\n';
  const p = project(t, { tools: ['orient.mjs'], files });
  p.write({ 'docs/dev/log.md': '- [2020-01-01] a | one\n- [2020-01-02] a | two\n- [2020-01-03] a | t\x1b[2J\n' });
  const lines = orient(p);
  assert.equal(lines.length, 20);
  assert.ok(lines.includes('… and 17 more specs'), lines.join('\n'));
  assert.ok(!lines.join('\n').includes('\x1b'));
});
