// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The program that starter.md puts into a project, `.agents/harness.sh`, and its Git hook do what they say. The
 * templates are filled and run with a real Git in temporary folders. The push gate is tried with a real `git push` to
 * a bare repository on this disk.
 *
 * Usage: node tools/run.mjs -k harness.test.mjs
 * Exit codes: those of the test runner.
 * Limits: needs `sh` and Git on PATH. It runs the shell that `sh` is on this machine. Husky and pre-commit are only
 * played by their files. No network.
 */
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { exec, project } from './helpers/repo.mjs';
import { blocks, fill, parseTemplates, part, read } from './helpers/starter.mjs';

const STARTER = read('starter.md');
const TEMPLATES = parseTemplates(STARTER);
const CHECK = "the project's own command for all tests and lint; join more than one with &&";
const ZERO = '0'.repeat(40);

function template(path, values = []) {
  assert.ok(TEMPLATES.get(path), `no template: ${path}`);
  return fill(TEMPLATES.get(path).body, values);
}

const harness = (command = 'sh ./tests.sh') => template('.agents/harness.sh', [[CHECK, command], ['default branch', 'main']]);

/** A project with the program, the hook and a test script that passes. */
function setup(t, { command, files = {}, git = true } = {}) {
  const p = project(t, { git, files: {
    '.agents/harness.sh': harness(command),
    '.githooks/pre-push': template('.githooks/pre-push'),
    '.gitattributes': template('.gitattributes'),
    'tests.sh': 'exit 0\n',
    ...files,
  } });
  // As the setup does: the hook is committed as a program.
  if (git) {
    chmodSync(join(p.dir, '.githooks/pre-push'), 0o755);
    p.git('update-index', '--chmod=+x', '.githooks/pre-push');
    p.git('commit', '-q', '--amend', '--no-edit');
  }
  const run = (args, options = {}) => exec('sh', ['.agents/harness.sh', ...args], { cwd: p.dir, ...options });
  const must = (...args) => {
    const done = run(args);
    assert.equal(done.code, 0, done.out + done.err);
    return done.out;
  };
  return { ...p, run, must };
}

/** A bare repository that plays the host. */
function host(t, p) {
  const bare = project(t, { git: false });
  exec('git', ['init', '-q', '--bare', '-b', 'main', bare.dir]);
  p.git('remote', 'add', 'origin', bare.dir);
  const at = (ref) => exec('git', ['--git-dir', bare.dir, 'rev-parse', '-q', '--verify', ref]).out.trim();
  return { at, push: (args, cwd = p.dir) => exec('git', ['push', 'origin', ...args], { cwd }) };
}

const SPEC = `# Spec: export

Status: approved, 2001-02-03
## Criteria
- [x] It writes a file (test: a)
- [ ] It refuses an empty invoice (test: b)
- [ ] It keeps the order (test: c)
## Progress
- first line
- 2001-02-03: the file works. Next: empty invoice.
## Tried and failed
- not a progress line
`;

const BACKLOG = `# Backlog

| Problem or idea | Where | Found on |
| --- | --- | --- |
| The total is wrong for zero lines | billing | 2001-02-03 |
| No help text | cli | 2001-02-03 |
`;

test('start shows the branch, the uncommitted files, the check, the open plans and the backlog', (t) => {
  const p = setup(t, { files: {
    'docs/dev/specs/export.md': SPEC.replaceAll('\n', '\r\n'),
    'docs/dev/specs/old.md': '# Spec: old\n\nStatus: done\n- [ ] not shown\n',
    'docs/dev/specs/TEMPLATE.md': '# Spec\n\nStatus: draft\n- [ ] not shown either\n',
    'docs/dev/backlog.md': BACKLOG,
  } });
  p.write({ 'new one.txt': 'x', 'two.txt': 'x' });
  const out = p.must('start');
  for (const line of [/^branch: main$/m, /^not committed: 2 files?$/m, /^check: no pass is recorded for this commit$/m,
    /export\.md \(approved\): 1\/3 done/, /next: - \[ \] It refuses an empty invoice/, /progress: - 2001-02-03: the file works/,
    /^backlog: 2 open/m, /first: \| The total is wrong/, /^last commits:$/m, /[0-9a-f]{7} start/]) {
    assert.match(out, line, out);
  }
  assert.doesNotMatch(out, /old\.md|TEMPLATE|not shown|not a progress line|\r/);
  rmSync(join(p.dir, 'new one.txt'));
  rmSync(join(p.dir, 'two.txt'));
  p.must('check');
  assert.match(p.must('start'), /^check: passed on this commit$/m);
});

test('start ends with 0 without Git, without commits and without plans', (t) => {
  const bare = setup(t, { git: false });
  const out = bare.must('start');
  assert.match(out, /not a Git repository/);
  assert.match(out, /push gate: OFF/);
  const fresh = setup(t, { git: false });
  exec('git', ['init', '-q', '-b', 'main'], { cwd: fresh.dir });
  assert.match(fresh.must('start'), /^check: no pass is recorded for this commit$/m);
});

const hooksPath = (p) => exec('git', ['config', 'core.hooksPath'], { cwd: p.dir }).out.trim();

test('start turns the push gate on in a new clone', (t) => {
  const p = setup(t);
  chmodSync(join(p.dir, '.githooks/pre-push'), 0o644);
  assert.match(p.must('start'), /^push gate: on$/m);
  assert.equal(hooksPath(p), '.githooks');
  if (process.platform !== 'win32') assert.ok(statSync(join(p.dir, '.githooks/pre-push')).mode & 0o111, 'not executable');
  assert.match(p.must('start'), /^push gate: on$/m);
});

test('start never replaces the hooks of the project, and says that the gate is off', (t) => {
  const other = setup(t);
  other.git('config', 'core.hooksPath', 'myhooks');
  const real = setup(t);
  real.write({ '.git/hooks/pre-commit': '#!/bin/sh\n' });
  const husky = setup(t, { files: { '.husky/pre-commit': 'npm test\n' } });
  const tools = ['.pre-commit-config.yaml', 'lefthook.yml'].map((name) => setup(t, { files: { [name]: 'x\n' } }));
  for (const p of [other, real, husky, ...tools]) {
    const before = hooksPath(p);
    assert.match(p.must('start'), /^push gate: OFF, .*Add this line to its pre-push hook: sh \.agents\/harness\.sh gate$/m);
    assert.equal(hooksPath(p), before);
  }
  real.write({ '.git/hooks/pre-push': '#!/bin/sh\nsh .agents/harness.sh gate\n' });
  chmodSync(join(real.dir, '.git/hooks/pre-push'), 0o755);
  assert.match(real.must('start'), /^push gate: on$/m);
  // Git does not run a comment, and it ignores a hook that is not a program.
  real.write({ '.git/hooks/pre-push': '#!/bin/sh\n# sh .agents/harness.sh gate\nexit 0\n' });
  assert.match(real.must('start'), /^push gate: OFF/m);
  if (process.platform !== 'win32') {
    real.write({ '.git/hooks/pre-push': '#!/bin/sh\nsh .agents/harness.sh gate\n' });
    chmodSync(join(real.dir, '.git/hooks/pre-push'), 0o644);
    assert.match(real.must('start'), /^push gate: OFF/m);
  }
  husky.write({ '.husky/pre-push': 'sh .agents/harness.sh gate\n' });
  husky.git('config', 'core.hooksPath', '.husky/_');
  assert.match(husky.must('start'), /^push gate: on$/m);
});

test('start says off when the project is not the top folder of the repository', (t) => {
  const p = project(t, { files: { 'app/.agents/harness.sh': harness(), 'app/.githooks/pre-push': 'x\n' } });
  const done = exec('sh', ['app/.agents/harness.sh', 'start'], { cwd: p.dir });
  assert.equal(done.code, 0, done.err);
  assert.match(done.out, /push gate: OFF/);
  assert.equal(hooksPath(p), '');
});

test('the program finds plans, backlog and decisions in the places of the project, and says when a place is wrong', (t) => {
  const p = setup(t, { files: { 'docs/adr/0001-tax.md': 'billing.js\n', 'docs/specs/export.md': SPEC, 'docs/backlog.md': BACKLOG } });
  assert.match(p.must('start'), /^plans: docs\/dev\/specs does not exist/m);
  p.write({ '.agents/harness.sh': harness().replace('decisions=docs/dev/decisions.md', 'decisions=docs/adr')
    .replace('specs=docs/dev/specs', 'specs=docs/specs').replace('backlog=docs/dev/backlog.md', 'backlog=docs/backlog.md') });
  const out = p.must('start');
  assert.match(out, /docs\/specs\/export\.md \(approved\): 1\/3 done/);
  assert.match(out, /^backlog: 2 open/m);
  assert.doesNotMatch(out, /does not exist/);
  assert.match(p.must('about', 'src/billing.js'), /docs\/adr\/0001-tax\.md:1:/);
});

test('about lists the notes, the tests and the commits that name a file', (t) => {
  const p = setup(t, { files: {
    'src/billing.js': 'x\n',
    'AGENTS.md': 'Never touch billing.js\n',
    'docs/dev/decisions.md': '# D\n\n- Where: `src/billing.js`\n',
    'docs/dev/specs/export.md': 'Change billing.js\n',
    'docs/dev/wiki/billing.md': 'sources: [src/billing.js]\n',
    'test/a test.mjs': "import '../src/billing.js';\n",
    'other.md': 'billing.js\n',
  } });
  const out = p.must('about', 'src/billing.js');
  for (const line of [/AGENTS\.md:1:.*Never touch/, /docs\/dev\/decisions\.md:3:/, /specs\/export\.md:1:/, /wiki\/billing\.md:1:/,
    /^ *test\/a test\.mjs$/m, /[0-9a-f]{7} start/]) assert.match(out, line, out);
  assert.doesNotMatch(out, /other\.md|does not prove/);
  const none = p.must('about', 'src/nothing.js');
  assert.match(none, /Nothing is written about src\/nothing\.js\. This does not prove that no rule applies\./);
  assert.equal(p.run(['about']).code, 2);
});

const record = (p) => {
  const path = join(p.dir, '.git', 'agent-check');
  return existsSync(path) ? readFileSync(path, 'utf8').trim().split('\n') : [];
};

test('check records the commit only when nothing is uncommitted before and after', (t) => {
  const p = setup(t);
  assert.match(p.must('check'), /check: passed and recorded\. This commit can be pushed\./);
  assert.deepEqual(record(p), [p.git('rev-parse', 'HEAD^{tree}')]);
  p.write({ 'a file.txt': 'x' });
  const dirty = p.must('check');
  assert.match(dirty, /check: passed, but not recorded, because[\s\S]*a file\.txt[\s\S]*\.gitignore/);
  assert.equal(record(p).length, 1);

  const maker = setup(t, { command: 'sh ./tests.sh && echo x > out.txt' });
  assert.match(maker.must('check'), /not recorded[\s\S]*out\.txt/);
  assert.deepEqual(record(maker), []);
});

test('check ends with the exit code of the command and passes its output through', (t) => {
  const p = setup(t, { files: { 'tests.sh': 'echo "test one failed"\nexit 7\n' } });
  const done = p.run(['check']);
  assert.equal(done.code, 7, done.err);
  assert.match(done.out, /test one failed[\s\S]*check: FAILED \(exit code 7\)/);
  assert.deepEqual(record(p), []);
  // The first of two joined commands fails, and a command that changes the folder or ends the shell stays inside.
  assert.equal(setup(t, { command: 'false && true' }).run(['check']).code, 1);
  assert.equal(setup(t, { command: 'exit 3' }).run(['check']).code, 3);
  const moved = setup(t, { command: 'cd .githooks' });
  assert.match(moved.must('check'), /passed and recorded/);
  assert.equal(record(moved).length, 1);
});

test('check gives the command no input, and works without Git', (t) => {
  const p = setup(t, { command: 'cat', git: false });
  const done = p.run(['check'], { input: 'text that the command must not see\n' });
  assert.equal(done.code, 0, done.err);
  assert.doesNotMatch(done.out, /must not see/);
  assert.match(done.out, /passed, but not recorded/);
});

test('any other word gives the usage and exit code 2', (t) => {
  const p = setup(t);
  for (const args of [[], ['chek']]) {
    const done = p.run(args);
    assert.equal(done.code, 2);
    assert.match(done.err, /usage/i);
  }
});

/** A project with the gate on and the default branch on the host. */
function pushed(t) {
  const p = setup(t);
  p.must('start');
  const h = host(t, p);
  const first = h.push(['main']);
  assert.equal(first.code, 0, `the first push of the default branch: ${first.err}`);
  return { p, h };
}

const stopped = (done, text) => {
  assert.notEqual(done.code, 0, 'the push went through');
  assert.match(done.err, text);
  assert.doesNotMatch(done.err, /no-verify/);
};

test('a push is stopped when the check did not pass on exactly this code', (t) => {
  const { p, h } = pushed(t);
  p.git('switch', '-q', '-c', 'work');
  p.write({ 'a.txt': '1' });
  p.commit('one');
  stopped(h.push(['work']), /The check did not pass on this commit/);
  p.write({ 'b.txt': 'x' });
  p.must('check');
  stopped(h.push(['work']), /did not pass on this commit/);
  rmSync(join(p.dir, 'b.txt'));
  p.must('check');
  const done = h.push(['work']);
  assert.equal(done.code, 0, done.err);
  assert.equal(h.at('refs/heads/work'), p.git('rev-parse', 'HEAD'));
  p.write({ 'a.txt': '2' });
  p.commit('two');
  stopped(h.push(['work']), /did not pass on this commit/);
  stopped(h.push(['HEAD:refs/tags/v1']), /did not pass on this commit/);
});

test('a push that changes the default branch is stopped, also with a passed check', (t) => {
  const { p, h } = pushed(t);
  p.write({ 'a.txt': '1' });
  p.commit('one');
  p.must('check');
  stopped(h.push(['main']), /Only the owner changes main, with a merge on the host\./);
  stopped(h.push([':main']), /Only the owner changes main/);
  assert.notEqual(h.at('refs/heads/main'), '');
});

test('a push that replaces commits is stopped, and a deletion of another branch is not', (t) => {
  const { p, h } = pushed(t);
  p.git('switch', '-q', '-c', 'work');
  p.write({ 'a.txt': '1' });
  p.commit('one');
  p.must('check');
  assert.equal(h.push(['work']).code, 0);
  p.git('commit', '-q', '--amend', '-m', 'other words');
  stopped(h.push(['--force', 'work']), /replaces commits on the host/);
  const gone = h.push([':work']);
  assert.equal(gone.code, 0, gone.err);
});

test('the gate works for a push from a subfolder and from a worktree', (t) => {
  const { p, h } = pushed(t);
  p.git('switch', '-q', '-c', 'work');
  p.write({ 'sub/a.txt': '1' });
  p.commit('one');
  stopped(h.push(['work'], join(p.dir, 'sub')), /did not pass on this commit/);
  p.must('check');
  const sub = h.push(['work'], join(p.dir, 'sub'));
  assert.equal(sub.code, 0, sub.err);

  const tree = join(p.dir, '..', `${p.dir.split(/[\\/]/).at(-1)}-tree`);
  p.git('worktree', 'add', '-q', '-b', 'side', tree);
  t.after(() => rmSync(tree, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  writeFileSync(join(tree, 'c.txt'), 'c');
  exec('git', ['add', '-A'], { cwd: tree });
  exec('git', ['commit', '-q', '-m', 'side'], { cwd: tree });
  stopped(h.push(['side'], tree), /did not pass on this commit/);
  const check = exec('sh', ['.agents/harness.sh', 'check'], { cwd: tree });
  assert.match(check.out, /passed and recorded/, check.out + check.err);
  const done = h.push(['side'], tree);
  assert.equal(done.code, 0, done.err);
});

test('the gate reads a last line without a newline, and closes on a line that it cannot read', (t) => {
  const p = setup(t);
  const sha = p.git('rev-parse', 'HEAD');
  const gate = (input) => p.run(['gate'], { input }).code;
  assert.equal(gate(`x ${sha} refs/heads/work ${ZERO}`), 1);
  assert.equal(gate('something\n'), 1);
  assert.equal(gate(`x ${sha} refs/heads/work ${'1'.repeat(40)}\n`), 1, 'an unknown commit on the host');
  assert.equal(gate(''), 0);
  p.must('check');
  assert.equal(gate(`x ${sha} refs/heads/work ${ZERO}\n`), 0);
  assert.equal(gate(`x ${sha} refs/heads/work ${ZERO}\nx ${sha} refs/heads/main ${sha}\n`), 1);
});

test('the command of step 4 takes the program out of starter.md', (t) => {
  const step = part(part(STARTER, '##', 'For the agent'), '###', 'Step 4.');
  const command = blocks(step.replace(/^ {1,4}/gm, '')).find((block) => block.body.includes('awk '))?.body;
  assert.ok(command, 'no command in step 4');
  for (const text of [STARTER, STARTER.replaceAll('\n', '\r\n')]) {
    const { dir } = project(t, { git: false, files: { 'starter.md': text } });
    const done = exec('sh', ['-c', command], { cwd: dir });
    assert.equal(done.code, 0, done.err);
    assert.equal(readFileSync(join(dir, '.agents/harness.sh'), 'utf8'), TEMPLATES.get('.agents/harness.sh').body);
  }
});
