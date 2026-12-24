// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The programs that starter.md puts into a project, `.agents/tools/orient.py`, `wiki.py about`, `check.py`, and the
 * Git hook do what they say. The templates are run with a real Git in temporary folders. The push gate is tried with a
 * real `git push` to a bare repository on this disk.
 *
 * Usage: node tools/run.mjs -k harness.test.mjs
 * Exit codes: those of the test runner.
 * Limits: needs `sh`, Git and Python 3.9+ on PATH. Husky and pre-commit are only played by their files. No network.
 */
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { programs, python, settings } from './helpers/python.mjs';
import { exec, project } from './helpers/repo.mjs';
import { fill, parseTemplates, read } from './helpers/starter.mjs';

const TEMPLATES = parseTemplates(read('starter.md'));
const ZERO = '0'.repeat(40);
const GATE = 'python3 .agents/tools/check.py gate';

function template(path) {
  assert.ok(TEMPLATES.get(path), `no template: ${path}`);
  return fill(TEMPLATES.get(path).body, []);
}

/** Run one of the programs of a project. */
const py = (dir, tool, args = [], options = {}) => {
  const [name, ...rest] = python();
  return exec(name, [...rest, `.agents/tools/${tool}.py`, ...args], { cwd: dir, ...options });
};

/** A project with the programs, the hook and a test script that passes. */
function setup(t, { command = 'sh ./tests.sh', files = {}, git = true } = {}) {
  const p = project(t, { git, files: {
    ...programs(),
    '.agents/project.json': settings({ check: command }),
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
  const start = () => {
    const done = py(p.dir, 'orient');
    assert.equal(done.code, 0, done.out + done.err);
    return done.out;
  };
  const about = (...args) => py(p.dir, 'wiki', ['about', ...args]);
  const check = (options) => py(p.dir, 'check', [], options);
  const checked = () => {
    const done = check();
    assert.equal(done.code, 0, done.out + done.err);
    return done.out;
  };
  return { ...p, start, about, check, checked };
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

| ID | Status | Area | What | Where | Found by |
| --- | --- | --- | --- | --- | --- |
| B-01 | open | billing | The total is wrong for zero lines | billing.js | owner |
| B-02 | done | cli | The colour is wrong | cli.js | owner |
| B-03 | doing | cli | No help text | cli.js | agent |
`;

test('orient shows the branch, the uncommitted files, the check, the open plans and the backlog', (t) => {
  const p = setup(t, { files: {
    'docs/dev/specs/export.md': SPEC.replaceAll('\n', '\r\n'),
    'docs/dev/specs/old.md': '# Spec: old\n\nStatus: done\n- [ ] not shown\n',
    'docs/dev/specs/TEMPLATE.md': '# Spec\n\nStatus: draft\n- [ ] not shown either\n',
    'docs/dev/backlog.md': BACKLOG,
  } });
  p.write({ 'new one.txt': 'x', 'two.txt': 'x' });
  const out = p.start();
  for (const line of [/^branch: main$/m, /^not committed: 2 files?$/m, /^check: no pass is recorded for this commit$/m,
    /export\.md \(approved\): 1\/3 done/, /next: - \[ \] It refuses an empty invoice/, /progress: - 2001-02-03: the file works/,
    /^backlog: 2 open/m, /first: \| B-01 \| open \| billing \| The total is wrong/, /^last commits:$/m, /[0-9a-f]{7} start/]) {
    assert.match(out, line, out);
  }
  assert.doesNotMatch(out, /old\.md|TEMPLATE|not shown|not a progress line|\r/);
  rmSync(join(p.dir, 'new one.txt'));
  rmSync(join(p.dir, 'two.txt'));
  p.checked();
  assert.match(p.start(), /^check: passed on this commit$/m);
});

test('orient ends with 0 without Git, without commits and without plans', (t) => {
  const bare = setup(t, { git: false });
  const out = bare.start();
  assert.match(out, /not a Git repository/);
  assert.match(out, /push gate: OFF/);
  const fresh = setup(t, { git: false });
  exec('git', ['init', '-q', '-b', 'main'], { cwd: fresh.dir });
  assert.match(fresh.start(), /^check: no pass is recorded for this commit$/m);
});

const hooksPath = (p) => exec('git', ['config', 'core.hooksPath'], { cwd: p.dir }).out.trim();

test('orient turns the push gate on in a new clone', (t) => {
  const p = setup(t);
  chmodSync(join(p.dir, '.githooks/pre-push'), 0o644);
  assert.match(p.start(), /^push gate: on$/m);
  assert.equal(hooksPath(p), '.githooks');
  if (process.platform !== 'win32') assert.ok(statSync(join(p.dir, '.githooks/pre-push')).mode & 0o111, 'not executable');
  assert.match(p.start(), /^push gate: on$/m);
});

test('orient never replaces the hooks of the project, and says that the gate is off', (t) => {
  const other = setup(t);
  other.git('config', 'core.hooksPath', 'myhooks');
  const real = setup(t);
  real.write({ '.git/hooks/pre-commit': '#!/bin/sh\n' });
  const husky = setup(t, { files: { '.husky/pre-commit': 'npm test\n' } });
  const tools = ['.pre-commit-config.yaml', 'lefthook.yml'].map((name) => setup(t, { files: { [name]: 'x\n' } }));
  for (const p of [other, real, husky, ...tools]) {
    const before = hooksPath(p);
    assert.match(p.start(), /^push gate: OFF, .*Add this line to its pre-push hook: python3 \.agents\/tools\/check\.py gate$/m);
    assert.equal(hooksPath(p), before);
  }
  real.write({ '.git/hooks/pre-push': `#!/bin/sh\n${GATE}\n` });
  chmodSync(join(real.dir, '.git/hooks/pre-push'), 0o755);
  assert.match(real.start(), /^push gate: on$/m);
  // Git does not run a comment, and it ignores a hook that is not a program.
  real.write({ '.git/hooks/pre-push': `#!/bin/sh\n# ${GATE}\nexit 0\n` });
  assert.match(real.start(), /^push gate: OFF/m);
  if (process.platform !== 'win32') {
    real.write({ '.git/hooks/pre-push': `#!/bin/sh\n${GATE}\n` });
    chmodSync(join(real.dir, '.git/hooks/pre-push'), 0o644);
    assert.match(real.start(), /^push gate: OFF/m);
  }
  husky.write({ '.husky/pre-push': `${GATE}\n` });
  husky.git('config', 'core.hooksPath', '.husky/_');
  assert.match(husky.start(), /^push gate: on$/m);
});

test('orient says off when the project is not the top folder of the repository', (t) => {
  const files = { ...programs(), '.agents/project.json': settings(), '.githooks/pre-push': 'x\n' };
  const p = project(t, { files: Object.fromEntries(Object.entries(files).map(([name, text]) => [`app/${name}`, text])) });
  const [name, ...rest] = python();
  const done = exec(name, [...rest, 'app/.agents/tools/orient.py'], { cwd: p.dir });
  assert.equal(done.code, 0, done.err);
  assert.match(done.out, /push gate: OFF/);
  assert.equal(hooksPath(p), '');
});

test('the programs find plans, backlog and decisions in the places of the project, and says when a place is wrong', (t) => {
  const p = setup(t, { files: { 'docs/adr/0001-tax.md': 'billing.js\n', 'docs/specs/export.md': SPEC, 'docs/backlog.md': BACKLOG } });
  assert.match(p.start(), /^plans: docs\/dev\/specs does not exist/m);
  p.write({ '.agents/project.json': settings().replace('docs/dev/decisions.md', 'docs/adr')
    .replace('docs/dev/specs', 'docs/specs').replace('docs/dev/backlog.md', 'docs/backlog.md') });
  const out = p.start();
  assert.match(out, /docs\/specs\/export\.md \(approved\): 1\/3 done/);
  assert.match(out, /^backlog: 2 open/m);
  assert.doesNotMatch(out, /does not exist/);
  assert.match(p.about('src/billing.js').out, /docs\/adr\/0001-tax\.md:1:/);
});

test('wiki.py about lists the notes, the tests and the commits that name a file', (t) => {
  const p = setup(t, { files: {
    'src/billing.js': 'x\n',
    'AGENTS.md': 'Never touch billing.js\n',
    'docs/dev/decisions.md': '# D\n\n- Where: `src/billing.js`\n',
    'docs/dev/specs/export.md': 'Change billing.js\n',
    'docs/dev/wiki/billing.md': 'sources: [src/billing.js]\n',
    'test/a test.mjs': "import '../src/billing.js';\n",
    'other.md': 'billing.js\n',
  } });
  const out = p.about('src/billing.js').out;
  for (const line of [/AGENTS\.md:1:.*Never touch/, /docs\/dev\/decisions\.md:3:/, /specs\/export\.md:1:/, /wiki\/billing\.md:1:/,
    /^ +test +test\/a test\.mjs$/m, /[0-9a-f]{7} start/]) assert.match(out, line, out);
  assert.doesNotMatch(out, /other\.md|does not prove/);
  const none = p.about('src/nothing.js').out;
  assert.match(none, /Nothing is written about src\/nothing\.js\. This does not prove that no rule applies\./);
  assert.equal(p.about().code, 2);
});

const record = (p) => {
  const path = join(p.dir, '.git', 'agent-check');
  return existsSync(path) ? readFileSync(path, 'utf8').trim().split('\n') : [];
};

test('check records the commit only when nothing is uncommitted before and after', (t) => {
  const p = setup(t);
  assert.match(p.checked(), /check: passed and recorded\. This commit can be pushed\./);
  assert.deepEqual(record(p), [p.git('rev-parse', 'HEAD^{tree}')]);
  p.write({ 'a file.txt': 'x' });
  const dirty = p.checked();
  assert.match(dirty, /check: passed, but not recorded, because[\s\S]*a file\.txt[\s\S]*\.gitignore/);
  assert.equal(record(p).length, 1);

  const maker = setup(t, { command: 'sh ./tests.sh && echo x > out.txt' });
  assert.match(maker.checked(), /not recorded[\s\S]*out\.txt/);
  assert.deepEqual(record(maker), []);
});

test('check ends with the exit code of the command and passes its output through', (t) => {
  const p = setup(t, { files: { 'tests.sh': 'echo "test one failed"\nexit 7\n' } });
  const done = p.check();
  assert.equal(done.code, 7, done.err);
  assert.match(done.out, /test one failed[\s\S]*check: FAILED \(exit code 7\)/);
  assert.deepEqual(record(p), []);
  // The first of two joined commands fails, and a command that changes the folder or ends the shell stays inside.
  assert.equal(setup(t, { command: 'false && true' }).check().code, 1);
  assert.equal(setup(t, { command: 'exit 3' }).check().code, 3);
  // No command is not a pass.
  const none = setup(t, { command: '' });
  const empty = none.check();
  assert.equal(empty.code, 2, empty.out + empty.err);
  assert.match(empty.out, /check: FAILED, "check" in \.agents\/project\.json is empty/);
  assert.deepEqual(record(none), []);
  const moved = setup(t, { command: 'cd .githooks' });
  assert.match(moved.checked(), /passed and recorded/);
  assert.equal(record(moved).length, 1);
});

test('check gives the command no input, and works without Git', (t) => {
  const p = setup(t, { command: 'cat', git: false });
  const done = p.check({ input: 'text that the command must not see\n' });
  assert.equal(done.code, 0, done.err);
  assert.doesNotMatch(done.out, /must not see/);
  assert.match(done.out, /passed, but not recorded/);
});

test('check in a Full project also runs the wiki lint, and records nothing when the lint fails', (t) => {
  const p = setup(t, { files: programs(true) });
  const done = p.check();
  assert.equal(done.code, 1, done.out + done.err);
  assert.match(done.out, /index\.md: the file is missing[\s\S]*check: FAILED \(the wiki lint\)/);
  assert.deepEqual(record(p), []);
});

test('a wrong word gives the usage and exit code 2', (t) => {
  const p = setup(t);
  for (const [tool, args] of [['check', ['chek']], ['check', ['gate', 'x']], ['wiki', []], ['wiki', ['abuot']]]) {
    const done = py(p.dir, tool, args);
    assert.equal(done.code, 2, `${tool} ${args}`);
    assert.match(done.err, /usage/i);
  }
  assert.deepEqual(record(p), []);
});

test('orient never fails, also with a broken settings file, and writes no cache into the project', (t) => {
  const p = setup(t, { files: { '.agents/project.json': '{ broken' } });
  const out = p.start();
  assert.match(out, /^branch: main$/m);
  assert.match(out, /^could not read one part: /m);
  assert.equal(p.git('status', '--porcelain', '--untracked-files=all'), '');
});

/** A project with the gate on and the default branch on the host. */
function pushed(t) {
  const p = setup(t);
  p.start();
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
  p.checked();
  stopped(h.push(['work']), /did not pass on this commit/);
  rmSync(join(p.dir, 'b.txt'));
  p.checked();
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
  p.checked();
  stopped(h.push(['main']), /Only the owner changes main, with a merge on the host\./);
  stopped(h.push([':main']), /Only the owner changes main/);
  assert.notEqual(h.at('refs/heads/main'), '');
});

test('a push that replaces commits is stopped, and a deletion of another branch is not', (t) => {
  const { p, h } = pushed(t);
  p.git('switch', '-q', '-c', 'work');
  p.write({ 'a.txt': '1' });
  p.commit('one');
  p.checked();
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
  p.checked();
  const sub = h.push(['work'], join(p.dir, 'sub'));
  assert.equal(sub.code, 0, sub.err);

  const tree = join(p.dir, '..', `${p.dir.split(/[\\/]/).at(-1)}-tree`);
  p.git('worktree', 'add', '-q', '-b', 'side', tree);
  t.after(() => rmSync(tree, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  writeFileSync(join(tree, 'c.txt'), 'c');
  exec('git', ['add', '-A'], { cwd: tree });
  exec('git', ['commit', '-q', '-m', 'side'], { cwd: tree });
  stopped(h.push(['side'], tree), /did not pass on this commit/);
  const check = py(tree, 'check');
  assert.match(check.out, /passed and recorded/, check.out + check.err);
  const done = h.push(['side'], tree);
  assert.equal(done.code, 0, done.err);
});

test('the gate reads a last line without a newline, and closes on a line that it cannot read', (t) => {
  const p = setup(t);
  const sha = p.git('rev-parse', 'HEAD');
  const gate = (input) => py(p.dir, 'check', ['gate'], { input }).code;
  assert.equal(gate(`x ${sha} refs/heads/work ${ZERO}`), 1);
  assert.equal(gate('something\n'), 1);
  assert.equal(gate(`x ${sha} refs/heads/work ${'1'.repeat(40)}\n`), 1, 'an unknown commit on the host');
  assert.equal(gate(''), 0);
  p.checked();
  assert.equal(gate(`x ${sha} refs/heads/work ${ZERO}\n`), 0);
  assert.equal(gate(`x ${sha} refs/heads/work ${ZERO}\nx ${sha} refs/heads/main ${sha}\n`), 1);
});

test('the hook passes over a python that does not run, and stops the push when there is none', (t) => {
  const p = setup(t);
  p.checked();
  const line = `x ${p.git('rev-parse', 'HEAD')} refs/heads/work ${ZERO}\n`;
  const run = (names) => {
    const bin = project(t, { git: false, files: Object.fromEntries(names.map((name) => [name, '#!/bin/sh\nexit 9\n'])) });
    for (const name of names) chmodSync(join(bin.dir, name), 0o755);
    const path = `${bin.dir}${delimiter}${process.env.PATH}`;
    return exec('sh', ['.githooks/pre-push'], { cwd: p.dir, input: line, env: { PATH: path } });
  };
  const none = run(['python3', 'python', 'py']);
  assert.equal(none.code, 1);
  assert.match(none.err, /no Python 3\.9 or newer/);
  // One of the three names is real: the others do not stop the gate.
  const [real] = python();
  const next = run(['python3', 'python', 'py'].filter((name) => name !== real));
  assert.equal(next.code, 0, next.err);
});
