// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * `lint` and `stale` of `.agents/loop.sh`, the loop of a Full project in starter.md: the wiki, the plans, the roadmap,
 * the features, the file map and the log. Each kind of problem is made on its own in a project that passes.
 *
 * Usage: node tools/run.mjs -k loop-wiki
 * Exit codes: those of the test runner.
 * Limits: needs `sh`, `awk` and Git on PATH. No network.
 */
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { exec, project } from './helpers/repo.mjs';
import { fill, parseFullTemplates, read } from './helpers/starter.mjs';

const LOOP = fill(parseFullTemplates(read('starter.md')).get('.agents/loop.sh').body, [
  ['the command that runs one test by name, with the name as "$1"', 'true'],
  ['the command that starts one new agent session with the text "$1", for example claude -p "$1" --permission-mode acceptEdits', 'true'],
  ['default branch', 'main'],
]);

const page = (lines) => `---\n${lines.join('\n')}\n---\n\n# Billing\n`;
const PAGE = ['sources: [src/billing.js]', 'tests: [test/billing.test.js]', 'decisions: [Tax is added last]', 'checked_at: abc1234'];
const row = (status) => `| Feature | What the user gets | Status | Plan |\n| --- | --- | --- | --- |\n| Export | a file | ${status} | - |\n`;
const INDEX = '# Index\n\n- [Billing](wiki/billing.md)\n- Plan: specs/export.md\n';

const GOOD = {
  '.agents/loop.sh': LOOP,
  'src/billing.js': 'x\n', 'test/billing.test.js': 'x\n',
  'docs/dev/index.md': INDEX,
  'docs/dev/wiki/billing.md': page(PAGE),
  'docs/dev/decisions.md': '# Decisions\n\n## Tax is added last\n\nBecause.\n',
  'docs/dev/specs/export.md': '# Spec\n\nStatus: approved\n\n- [ ] x (test: x)\n',
  'docs/dev/specs/old.md': '# Spec\n\nStatus: done, not listed\n',
  'docs/dev/specs/TEMPLATE.md': '# Spec\n\nStatus: draft | approved\n',
  'docs/dev/roadmap.md': row('approved'),
  'docs/dev/features.md': '| Feature | Code | Test |\n| --- | --- | --- |\n| Bill | `src/billing.js`, `total()` | `no/such/test` |\n',
  'docs/dev/layout.md': '# Files\n\n- `src/`: the program\n- `test/billing.test.js`: its test\n',
  'docs/dev/log.md': '# Log\n\n- [2001-02-03] setup | the wiki is made\n',
};

function setup(t, eol = '\n') {
  const p = project(t, { files: Object.fromEntries(Object.entries(GOOD)
    .map(([name, text]) => [name, name.endsWith('.sh') ? text : text.replaceAll('\n', eol)])) });
  const run = (word) => exec('sh', ['.agents/loop.sh', word], { cwd: p.dir });
  return { ...p, run };
}

test('lint passes a true wiki, also with Windows line ends', (t) => {
  for (const eol of ['\n', '\r\n']) {
    const d = setup(t, eol).run('lint');
    assert.equal(d.out, 'lint: no problem\n', d.out + d.err);
    assert.equal(d.code, 0);
  }
});

test('lint fails for each kind of problem and says which one', (t) => {
  const p = setup(t);
  const wiki = 'docs/dev/wiki/billing.md';
  const change = (at, text) => page(PAGE.map((l, i) => (i === at ? text : l)).filter(Boolean));
  const bad = [
    [{ [wiki]: change(0, 'sources: [src/billing.js, src/gone.js]') }, /billing\.md: sources: src\/gone\.js does not exist/],
    [{ [wiki]: change(0, 'sources: []') }, /billing\.md: sources is empty/],
    [{ [wiki]: change(0, '') }, /billing\.md: no sources in the front matter/],
    [{ [wiki]: change(1, 'tests: [test/gone.js]') }, /billing\.md: tests: test\/gone\.js does not exist/],
    [{ [wiki]: change(1, '') }, /billing\.md: no tests in the front matter/],
    [{ [wiki]: change(2, 'decisions: [Tax is added first]') }, /billing\.md: no decision has the title Tax is added first/],
    [{ [wiki]: change(2, 'decisions: [Tax is added last; Down, never up]') }, /billing\.md: no decision has the title Down, never up/],
    [{ [wiki]: change(3, '') }, /billing\.md: no checked_at in the front matter/],
    [{ 'docs/dev/index.md': '- [Old](wiki/old-billing.md)\nbilling.md specs/export.md\n' }, /billing\.md: no link to it in docs\/dev\/index\.md/],
    [{ 'docs/dev/specs/export.md': 'Status: ready\n' }, /export\.md: unknown Status/],
    [{ 'docs/dev/roadmap.md': row('soon') }, /roadmap\.md: row Export: use the status/],
    [{ 'docs/dev/features.md': '| F | Code |\n| --- | --- |\n| B | `src/gone.js` |\n' }, /features\.md: the path src\/gone\.js does not exist/],
    [{ 'docs/dev/layout.md': '- `src/`: x\n- `test/`: y\n- `gone.md`: z\n' }, /layout\.md: the path gone\.md does not exist/],
    [{ 'docs/dev/log.md': '- [2001-02-03] setup | ok\n- yesterday I fixed it\n' }, /log\.md: write it as.*yesterday/],
  ];
  // `next` finds the plans, so the index need not name them.
  p.write({ 'docs/dev/index.md': '[B](wiki/billing.md)\n' });
  assert.equal(p.run('lint').code, 0, p.run('lint').out);
  p.write({ 'docs/dev/index.md': GOOD['docs/dev/index.md'] });
  for (const [files, problem] of bad) {
    p.write(files);
    const d = p.run('lint');
    assert.equal(d.code, 1, `${problem}\n${d.out}${d.err}`);
    assert.match(d.out, problem);
    assert.equal(d.out.split('\n').filter((l) => l.startsWith('lint: ')).length, 1, d.out);
    p.write(Object.fromEntries(Object.keys(files).map((name) => [name, GOOD[name]])));
  }
  p.write({ [wiki]: '# Billing\n' });
  assert.match(p.run('lint').out, /billing\.md: no checked_at/, 'a page without front matter');
  p.write({ [wiki]: GOOD[wiki] });
  for (const name of ['index', 'features', 'layout', 'log', 'decisions', 'roadmap'].map((n) => `docs/dev/${n}.md`)) {
    rmSync(join(p.dir, name));
    const d = p.run('lint');
    assert.equal(d.code, 1, d.out);
    assert.match(d.out, new RegExp(`${name}: the file does not exist`));
    p.write({ [name]: GOOD[name] });
  }
  rmSync(join(p.dir, 'docs/dev/wiki'), { recursive: true });
  assert.match(p.run('lint').out, /docs\/dev\/wiki: the folder does not exist/);
});

test('lint only warns about source files that the file map does not name, at most 10', (t) => {
  const p = setup(t);
  p.write(Object.fromEntries([...Array(12).keys()].map((n) => [`more/f${n}.py`, 'x\n'])));
  p.write({ 'src/deep/a.js': 'x\n', 'notes.txt': 'x\n' });
  p.git('add', '-A');
  const d = p.run('lint');
  assert.equal(d.code, 0, d.out);
  const notes = d.out.split('\n').filter((l) => l.startsWith('note: '));
  assert.equal(notes.length, 10, d.out);
  assert.match(notes[0], /layout\.md does not name more\/f0\.py/);
  assert.doesNotMatch(d.out, /src\/|notes\.txt|loop\.sh/);
});

test('stale names a page whose source changed after checked_at, and only warns', (t) => {
  const p = setup(t);
  const check = (commit) => p.write({ 'docs/dev/wiki/billing.md': page([...PAGE.slice(0, 3), `checked_at: ${commit}`]) });
  const stale = () => {
    const d = p.run('stale');
    assert.equal(d.code, 0, d.out + d.err);
    return d.out;
  };
  assert.match(stale(), /billing\.md: unknown/);
  check(p.git('rev-parse', '--short', 'HEAD'));
  p.write({ 'test/billing.test.js': 'y\n' });
  p.commit('another file');
  assert.equal(stale(), '');
  p.write({ 'src/billing.js': 'y\n' });
  p.commit('the source');
  assert.match(stale(), new RegExp(`billing\\.md \\(1 commits: ${p.git('rev-parse', '--short', 'HEAD')}\\)`));
});
