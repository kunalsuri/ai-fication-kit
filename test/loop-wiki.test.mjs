// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * `lint`, `stale`, `graph` and `about` of `.agents/tools/wiki.py`, in starter.md: the wiki, the plans, the roadmap,
 * the features, the file map and the log. Each kind of problem is made on its own in a project that passes.
 *
 * Usage: node tools/run.mjs -k loop-wiki
 * Exit codes: those of the test runner.
 * Limits: needs Git and Python 3.9+ on PATH. No network.
 */
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { programs, python, settings } from './helpers/python.mjs';
import { exec, project } from './helpers/repo.mjs';

const page = (lines) => `---\n${lines.join('\n')}\n---\n\n# Billing\n`;
const PAGE = ['sources: [src/billing.js]', 'tests: [test/billing.test.js]', 'decisions: [D-01]', 'checked_at: abc1234'];
const row = (status) => `| Feature | What the user gets | Status | Plan |\n| --- | --- | --- | --- |\n| Export | a file | ${status} | - |\n`;
const RECORDS = ['decisions', 'roadmap', 'features', 'layout', 'log'].map((n) => `[${n}](${n}.md)`).join(' ');
const INDEX = `# Index\n\n${RECORDS}\n- [Billing](wiki/billing.md)\n- Plan: specs/export.md\n`;

const GOOD = {
  ...programs(true), '.agents/project.json': settings(),
  'src/billing.js': 'x\n', 'test/billing.test.js': 'x\n',
  'docs/dev/index.md': INDEX,
  'docs/dev/wiki/billing.md': page(PAGE),
  'docs/dev/decisions.md': '# Decisions\n\n## D-01: Tax is added last\n\nBecause.\n',
  'docs/dev/specs/export.md': '# Spec\n\nStatus: approved\n\n- [ ] x (test: x)\n',
  'docs/dev/specs/old.md': '# Spec\n\nStatus: done, not listed\n\nReview: passed\n\n- [x] a (test: a)\n- [ ] b (owner reads)\n',
  'docs/dev/specs/TEMPLATE.md': '# Spec\n\nStatus: draft | approved\n',
  'docs/dev/roadmap.md': row('approved'),
  'docs/dev/features.md': '| Feature | Code | Test |\n| --- | --- | --- |\n| Bill | `src/billing.js`, `total()` | `no/such/test` |\n',
  'docs/dev/layout.md': '# Files\n\n- `src/`: the program\n- `test/billing.test.js`: its test\n',
  'docs/dev/log.md': '# Log\n\n- [2001-02-03] setup | the wiki is made\n',
};

const PY = python();

function setup(t, eol = '\n', files = GOOD) {
  const p = project(t, { files: Object.fromEntries(Object.entries(files)
    .map(([name, text]) => [name, name.endsWith('.py') ? text : text.replaceAll('\n', eol)])) });
  const run = (...args) => exec(PY[0], [...PY.slice(1), '.agents/tools/wiki.py', ...args], { cwd: p.dir });
  return { ...p, run };
}

test('lint passes a true wiki, also with Windows line ends', (t) => {
  for (const eol of ['\n', '\r\n']) {
    const d = setup(t, eol).run('lint');
    assert.equal(d.out, 'The wiki has no problem.\n', d.out + d.err);
    assert.equal(d.code, 0);
  }
});

test('lint fails for each kind of problem and says which one', (t) => {
  const p = setup(t);
  const wiki = 'docs/dev/wiki/billing.md';
  const change = (at, text) => page(PAGE.map((l, i) => (i === at ? text : l)).filter(Boolean));
  const bad = [
    [{ [wiki]: change(0, 'sources: [src/billing.js, src/gone.js]') }, /billing\.md: sources names src\/gone\.js, which is not/],
    [{ [wiki]: change(0, 'sources: []') }, /billing\.md: `sources` names no file/],
    [{ [wiki]: change(0, '') }, /billing\.md: no `sources` in the front matter/],
    [{ [wiki]: change(1, 'tests: [test/gone.js]') }, /billing\.md: tests names test\/gone\.js, which is not/],
    [{ [wiki]: change(1, '') }, /billing\.md: no `tests` in the front matter/],
    [{ [wiki]: change(2, 'decisions: [D-02]') }, /billing\.md: decision D-02 is not in docs\/dev\/decisions\.md/],
    [{ [wiki]: change(2, 'decisions: [D-01, D-09]') }, /billing\.md: decision D-09 is not in/],
    [{ [wiki]: change(2, '') }, /billing\.md: no `decisions` in the front matter/],
    [{ [wiki]: change(3, '') }, /billing\.md: no `checked_at` in the front matter/],
    [{ [wiki]: change(3, 'checked_at: yesterday') }, /billing\.md: checked_at is not a commit id/],
    [{ 'docs/dev/index.md': `${RECORDS} [Old](wiki/old.md) billing.md\n` }, /billing\.md is not linked from docs\/dev\/index\.md/],
    [{ 'docs/dev/index.md': INDEX.replace('[log](log.md)', 'log') }, /dev\/log\.md is not linked from docs\/dev\/index\.md/],
    [{ 'docs/dev/specs/export.md': 'Status: ready\n' }, /export\.md: unknown Status/],
    [{ 'docs/dev/specs/old.md': 'Status: done\nReview: passed\n- [ ] a (test: a)\n' }, /old\.md: Status is done, but a test is not ticked/],
    [{ 'docs/dev/specs/old.md': 'Status: done\n- [x] a (test: a)\n' }, /old\.md: Status is done, but there is no "Review: passed"/],
    [{ 'docs/dev/specs/export.md': '# Spec\n\nStatus: approved\n\n- [ ] no name\n' }, /export\.md: the criterion "no name" has no/],
    [{ 'docs/dev/roadmap.md': row('soon') }, /roadmap\.md: row Export: use the status/],
    [{ 'docs/dev/features.md': '| F | Code |\n| --- | --- |\n| B | `src/gone.js` |\n' }, /features\.md: the path src\/gone\.js does not exist/],
    [{ 'docs/dev/layout.md': '- `src/`: x\n- `test/`: y\n- `gone.md`: z\n' }, /layout\.md: the path gone\.md does not exist/],
    [{ 'docs/dev/log.md': '- [2001-02-03] setup | ok\n- yesterday I fixed it\n' }, /log\.md line 2: write/],
  ];
  // `next` finds the plans, so the index need not name them.
  p.write({ 'docs/dev/index.md': `${RECORDS} [B](wiki/billing.md)\n` });
  assert.equal(p.run('lint').code, 0, p.run('lint').out);
  p.write({ 'docs/dev/index.md': GOOD['docs/dev/index.md'] });
  for (const [files, problem] of bad) {
    p.write(files);
    const d = p.run('lint');
    assert.equal(d.code, 1, `${problem}\n${d.out}${d.err}`);
    assert.match(d.out, problem);
    assert.equal(d.out.split('\n').filter((l) => l && !l.startsWith('note: ')).length, 1, d.out);
    p.write(Object.fromEntries(Object.keys(files).map((name) => [name, GOOD[name]])));
  }
  p.write({ [wiki]: '# Billing\n' });
  assert.match(p.run('lint').out, /billing\.md: no `checked_at`/, 'a page without front matter');
  p.write({ [wiki]: GOOD[wiki] });
  for (const name of ['index', 'features', 'layout', 'log', 'decisions', 'roadmap'].map((n) => `docs/dev/${n}.md`)) {
    rmSync(join(p.dir, name));
    const d = p.run('lint');
    assert.equal(d.code, 1, d.out);
    assert.match(d.out, new RegExp(`${name}: the file is missing`));
    p.write({ [name]: GOOD[name] });
  }
  rmSync(join(p.dir, 'docs/dev/wiki'), { recursive: true });
  assert.match(p.run('lint').out, /docs\/dev\/wiki: the folder is missing/);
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
  assert.doesNotMatch(d.out, /src\/|notes\.txt|\.agents/);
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
  p.write({ 'other.js': 'y\n' });
  p.commit('another file');
  assert.equal(stale(), 'No wiki page is older than its sources.\n');
  p.write({ 'src/billing.js': 'y\n' });
  p.commit('the source');
  assert.match(stale(), new RegExp(`billing\\.md: 1 commit\\(s\\) since checked_at, newest: ${p.git('rev-parse', '--short', 'HEAD')} the source`));
});

test('lint of a Small project checks only the forms of decisions, backlog and plans', (t) => {
  const head = '| ID | Status | Area | What | Where | Found by |\n| --- | --- | --- | --- | --- | --- |\n';
  const files = { ...programs(), '.agents/project.json': settings(),
    'docs/dev/decisions.md': '# D\n\n## D-01: a\n\n## A rule without an id\n',
    'docs/dev/backlog.md': `${head}| B-01 | open | a | b | c | d |\n`, 'docs/dev/specs/a.md': 'Status: draft\n' };
  const p = setup(t, '\n', files);
  assert.equal(p.run('lint').out, 'The wiki has no problem.\n');
  for (const [name, text, problem] of [
    ['docs/dev/decisions.md', '## D-01: a\n## D-01: b\n', /D-01 is used two times/],
    ['docs/dev/backlog.md', `${head}| B-01 | waiting | a | b | c | d |\n`, /B-01: use the status open, doing or done/],
    ['docs/dev/backlog.md', `${head}| B-01 | open |\n| B-01 | done |\n`, /B-01 is used two times/],
    ['docs/dev/specs/a.md', '# no status\n', /a\.md: unknown Status/],
  ]) {
    p.write({ [name]: text });
    const d = p.run('lint');
    assert.equal(d.code, 1, d.out);
    assert.match(d.out, problem);
    p.write({ [name]: files[name] });
  }
});

test('graph and about connect a page with its files and decisions', (t) => {
  const p = setup(t);
  const graph = JSON.parse(p.run('graph').out);
  for (const [to, kind] of [['src/billing.js', 'source'], ['test/billing.test.js', 'test'], ['D-01', 'decision']]) {
    assert.ok(graph.edges.some((e) => e[0] === 'docs/dev/wiki/billing.md' && e[1] === to && e[2] === kind), to);
  }
  for (const target of ['src/billing.js', 'billing']) {
    const out = p.run('about', target).out;
    assert.match(out, /^ +page +docs\/dev\/wiki\/billing\.md \(Billing\)$/m, out);
    assert.match(out, /^ +decision +D-01 Tax is added last$/m, out);
  }
});

test('lint reads only the known records, in the folder that "records" names', (t) => {
  const p = setup(t);
  p.write({ 'docs/dev/notes.md': 'x\n', 'docs/dev/adr/0001.md': 'x\n' });
  assert.equal(p.run('lint').code, 0, p.run('lint').out);
  // Plans and decisions in other places: "records" says where the wiki and the other records are.
  const files = Object.fromEntries(Object.entries(GOOD).filter(([name]) => name !== 'docs/dev/specs/TEMPLATE.md')
    .map(([name, text]) => [name.replace(/^docs\/dev\/(specs\/)/, '$1').replace('docs/dev/decisions.md', 'DECISIONS.md'), text]));
  const made = JSON.parse(settings());
  files['.agents/project.json'] = JSON.stringify({ ...made, specs: 'specs', decisions: 'DECISIONS.md', records: 'docs/dev' });
  files['docs/dev/index.md'] = INDEX.replace('[decisions](decisions.md)', '');
  files['README.md'] = 'x\n';
  const other = setup(t, '\n', files);
  assert.equal(other.run('lint').out, 'The wiki has no problem.\n');
});

test('a Small project with an index file is not Full', (t) => {
  const p = setup(t, '\n', { ...programs(), '.agents/project.json': settings(), 'docs/dev/index.md': '# Mine\n',
    'docs/dev/specs/a.md': 'Status: done\n' });
  assert.equal(p.run('lint').out, 'The wiki has no problem.\n');
});

test('about finds a file by its path, its bare name and its folder, and no file with a like name', (t) => {
  const p = setup(t);
  const script = `import json, sys
sys.dont_write_bytecode = True
sys.path.insert(0, ".agents/tools")
import wiki
print(json.dumps([wiki.covers(a, b) for a, b in json.load(sys.stdin)]))`;
  const yes = [['src/a.js', 'src/a.js'], ['a.js', 'src/a.js'], ['src/a.js', 'a.js'], ['src', 'src/a.js'], ['src/', 'src/a.js'],
    ['src/a.js', 'src/']];
  const no = [['b.js', 'src/a.js'], ['a.js', 'src/ba.js'], ['src/ba.js', 'a.js'], ['lib/a.js', 'src/a.js'], ['x/src/a.js', 'src/a.js'],
    ['src/a.js', 'x/src/a.js'], ['sr', 'src/a.js'], ['', 'src/a.js'], ['src/a.js', '/']];
  const done = exec(PY[0], [...PY.slice(1), '-c', script], { cwd: p.dir, input: JSON.stringify([...yes, ...no]) });
  assert.deepEqual(JSON.parse(done.out || '[]'), [...yes.map(() => true), ...no.map(() => false)], done.err);
  const { out } = p.run('about', 'billing.js');
  assert.match(out, /^ {2}page +docs\/dev\/wiki\/billing\.md \(Billing\)$/m, out);
  assert.match(out, /^ {2}decision +D-01 Tax is added last$/m, 'the decision that the page names');
});
