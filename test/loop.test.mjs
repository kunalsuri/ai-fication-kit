// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The loop of a Full project, `.agents/tools/loop.py` of starter.md, does what it says: next, run and delivered. The
 * ticks of a plan are `wiki.py spec --write`. The templates are run in temporary folders with a real Git. The agent is
 * a small shell script.
 *
 * Usage: node tools/run.mjs -k loop.test.mjs
 * Exit codes: those of the test runner.
 * Limits: needs `sh`, Git and Python 3.9+ on PATH. No real agent and no network. The signal test does not run on Windows.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { programs, python, settings } from './helpers/python.mjs';
import { exec, project } from './helpers/repo.mjs';

const PY = python();
const run1 = (dir, tool, args, options = {}) =>
  exec(PY[0], [...PY.slice(1), `.agents/tools/${tool}.py`, ...args], { cwd: dir, ...options });
/** An agent command that runs a shell script with the prompt as "$1". */
const shell = (script) => ['sh', '-c', script, 'agent', '{prompt}'];

/** The fake test tool: the test "x" passes when the file built/x exists. */
const TESTS = `if [ -f "built/$1" ]; then echo "ok 1 - $1"; else echo "not ok 1 - $1"; exit 1; fi\n`;

const HEAD = '| Feature | What the user gets | Status | Plan |\n| --- | --- | --- | --- |\n';
const roadmap = (...rows) => `# Roadmap\n\n${HEAD}${rows.map((r) => `| ${r} |\n`).join('')}`;
const plan = (status, ...rows) => `# Spec\n\nStatus: ${status}\n\n## Criteria\n\n${rows.map((r) => `${r}\n`).join('')}`;
const open = (name, text = 'It works') => `- [ ] ${text} (test: ${name})`;
const done = (name) => `- [x] It works (test: ${name})`;

function setup(t, { files = {}, oneTest = ['sh', './tests.sh', '{name}'], agent = shell('true'), branch = 'work/a' } = {}) {
  const p = project(t, { files: {
    ...programs(true), '.agents/project.json': settings({ check: 'true', one_test: oneTest, agent }), 'tests.sh': TESTS,
    'docs/dev/specs/TEMPLATE.md': plan('approved', open('never')), 'docs/dev/specs/README.md': '# Specs\n', ...files,
  } });
  if (branch !== 'main') p.git('switch', '-q', '-c', branch);
  const run = (...args) => run1(p.dir, 'loop', args);
  const tick = (name, ...more) => run1(p.dir, 'wiki', ['spec', name, ...(more.length ? more : ['--write'])]);
  const next = () => {
    const d = run('next');
    assert.equal(d.code, 0, d.out + d.err);
    assert.equal(d.out.split('\n').length, 2, `not exactly one line: ${d.out}`);
    return d.out.trimEnd();
  };
  return { ...p, run, tick, next };
}

const last = (d) => d.out.trimEnd().split('\n').at(-1);
const P = 'docs/dev/specs';

test('next prints the line of the first state that matches, also with Windows line ends', (t) => {
  for (const eol of ['\n', '\r\n']) {
    const p = setup(t);
    const state = (files) => {
      rmSync(join(p.dir, 'docs'), { recursive: true, force: true });
      p.write(Object.fromEntries(Object.entries({ [`${P}/TEMPLATE.md`]: plan('approved', open('never')), ...files })
        .map(([name, text]) => [name, text.replaceAll('\n', eol)])));
      return p.next();
    };
    const map = 'docs/dev/roadmap.md';
    assert.equal(state({
      [`${P}/a.md`]: plan('approved', done('x')), [`${P}/b.md`]: plan('approved', open('y', 'First')),
      [`${P}/c.md`]: plan('blocked: which tax?', open('z')),
    }), `BUILD ${P}/b.md: First (test: y)`);
    // A plan in work comes first, then the order of the names.
    assert.equal(state({ [`${P}/a.md`]: plan('approved', open('a', 'A')), [`${P}/b.md`]: plan('approved', done('x'), open('b', 'B')) }),
      `BUILD ${P}/b.md: B (test: b)`);
    assert.equal(state({ [`${P}/b.md`]: plan('approved', open('b', 'B')), [`${P}/a.md`]: plan('approved', open('a', 'A')) }),
      `BUILD ${P}/a.md: A (test: a)`);
    // A criterion that the owner reads is not a step, and does not block the review.
    const reads = plan('approved, 2001-02-03', done('x'), '- [ ] The page is clear (owner reads)');
    assert.equal(state({ [`${P}/a.md`]: reads }), `REVIEW ${P}/a.md`);
    assert.equal(state({ [`${P}/a.md`]: `${reads}\nReview: not run\n` }), `REVIEW ${P}/a.md`);
    assert.equal(state({ [`${P}/a.md`]: `${reads}\nReview: passed\n` }), `FINISH ${P}/a.md`);
    const rows = roadmap('One | a | done | `old.md` ', 'Two | b | approved | `two.md` ', 'Three | c | approved | - ', 'Four | d | idea | - ');
    assert.equal(state({ [map]: rows, [`${P}/two.md`]: plan('done', done('x')) }), 'PLAN Three');
    assert.equal(state({ [map]: roadmap('Two | b | approved | two.md') }), 'PLAN Two');
    // Work goes before a question.
    assert.equal(state({ [map]: rows, [`${P}/a.md`]: plan('blocked: which tax?'), [`${P}/two.md`]: plan('done') }), 'PLAN Three');
    assert.equal(state({ [`${P}/a.md`]: plan('blocked: which tax?', open('x')) }), `OWNER ${P}/a.md: which tax?`);
    assert.match(state({ [`${P}/a.md`]: plan('draft', open('x')) }), /^OWNER .*a\.md.*draft/);
    assert.equal(state({ [`${P}/a.md`]: plan('approved') }), `OWNER ${P}/a.md has no criteria`);
    assert.match(state({ [map]: roadmap('Four | d | idea | - ') }), /^OWNER .*Four/);
    assert.equal(state({ [`${P}/a.md`]: plan('done', open('x')), [map]: roadmap('One | a | done | - ') }), 'DONE');
    assert.equal(state({ [map]: roadmap('Two | b | approved | two.md'), [`${P}/two.md`]: plan('done') }), 'DONE');
  }
});

test('next says DELIVER for commits that the default branch does not have, one time', (t) => {
  const p = setup(t, { files: { 'docs/dev/roadmap.md': roadmap('Four | d | idea | - ') } });
  assert.match(p.next(), /^OWNER/);
  p.write({ 'a.txt': '1' });
  p.commit('one');
  assert.equal(p.next(), 'DELIVER');
  const early = p.run('delivered');
  assert.notEqual(early.code, 0, 'delivered without a passed check');
  assert.match(early.out + early.err, /check\.py/);
  assert.equal(p.next(), 'DELIVER');
  assert.equal(run1(p.dir, 'check', []).code, 0);
  assert.equal(p.run('delivered').code, 0);
  assert.match(p.next(), /^OWNER/);
  rmSync(join(p.dir, 'docs/dev/roadmap.md'));
  p.commit('two');
  assert.equal(p.next(), 'DELIVER', 'a new commit is not delivered');
  p.git('switch', '-q', 'main');
  assert.match(p.next(), /^OWNER/, 'never DELIVER on the default branch without other commits');
});

const AGENT = `line=\${1##*then stop: }
printf '%s\\n' "$1" >>.git/prompts
spec=docs/dev/specs/export.md
case $line in
  'PLAN Export')
    printf '# Spec\\n\\nStatus: approved\\n\\n- [ ] One (test: one)\\n- [ ] Two (test: two)\\n' >$spec
    sed 's/| - |$/| export.md |/' docs/dev/roadmap.md >r && mv r docs/dev/roadmap.md ;;
  'BUILD '*)
    name=\${line##*test: }; name=\${name%)}
    mkdir -p built && echo x >"built/$name" && ${PY.join(' ')} .agents/tools/wiki.py spec export --write >/dev/null ;;
  'REVIEW '*) echo 'Review: passed' >>$spec ;;
  'FINISH '*)
    sed 's/^Status: approved/Status: done/' $spec >s && mv s $spec
    sed 's/| approved |/| done |/' docs/dev/roadmap.md >r && mv r docs/dev/roadmap.md ;;
  DELIVER) ${PY.join(' ')} .agents/tools/check.py >/dev/null && ${PY.join(' ')} .agents/tools/loop.py delivered; exit ;;
  *) exit 9 ;;
esac
git add -A && git commit -q -m "$line"
`;

test('run goes from an approved roadmap row to DONE, one session for each step', (t) => {
  const p = setup(t, { agent: ['sh', './agent.sh', '{prompt}'], files: {
    'agent.sh': AGENT, 'docs/dev/roadmap.md': roadmap('Export | a file | approved | - '),
  } });
  const d = p.run('run');
  assert.equal(d.code, 0, d.out + d.err);
  assert.match(last(d), /DONE.*Rounds run: 6$/);
  const steps = [`PLAN Export`, `BUILD ${P}/export.md: One (test: one)`, `BUILD ${P}/export.md: Two (test: two)`,
    `REVIEW ${P}/export.md`, `FINISH ${P}/export.md`, 'DELIVER'];
  const prompts = readFileSync(join(p.dir, '.git/prompts'), 'utf8').trim().split('\n');
  assert.deepEqual(prompts, steps.map((s) => 'Read AGENTS.md. You are one round of a loop, and no person is there. '
    + `Use the skill .agents/skills/loop/SKILL.md. Do only this step, then stop: ${s}`));
  const log = readFileSync(join(p.dir, '.git/agent-loop.log'), 'utf8').trim().split('\n');
  assert.equal(log.length, 6);
  assert.match(log[0], /^1\tPLAN Export\t0\t[0-9a-f]{7,}\t\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.ok(!existsSync(join(p.dir, '.git/agent-loop.lock')), 'the lock is left over');
});

const WORK = { [`${P}/a.md`]: plan('approved', open('x')) };
const gone = (p) => assert.ok(!existsSync(join(p.dir, '.git/agent-loop.lock')), 'the lock is left over');

test('run stops for each reason, says the reason and the number of rounds', (t) => {
  const stops = (options, code, text, ...args) => {
    const p = setup(t, { files: WORK, ...options });
    const d = p.run('run', ...args);
    assert.equal(d.code, code, d.out + d.err);
    assert.match(last(d), text, d.out);
    gone(p);
    return d;
  };
  const asks = stops({ files: { [`${P}/a.md`]: plan('blocked: which tax?') } }, 3, /OWNER.*Rounds run: 0$/);
  assert.match(asks.out, /which tax\?/);
  stops({ files: {} }, 0, /DONE.*Rounds run: 0$/);
  stops({ agent: shell('echo x >>more.txt && git add -A && git commit -q -m more') }, 4, /limit.*Rounds run: 2$/, '2');
  stops({}, 5, /no change.*Rounds run: 2$/);
  stops({ agent: shell('false') }, 6, /fail.*Rounds run: 2$/);
  stops({ agent: shell('echo x >>more.txt && git add -A && git commit -q -m more && exit 1') }, 6, /fail.*Rounds run: 2$/);
  stops({ agent: shell('exit 1') }, 6, /fail.*Rounds run: 2$/);
  stops({ files: { ...WORK, '.agents/STOP': '' } }, 7, /STOP.*Rounds run: 0$/);
  stops({ agent: shell('echo >.agents/STOP') }, 7, /STOP.*Rounds run: 1$/);
  // The agent gets no input.
  const p = setup(t, { files: WORK, agent: shell('cat >>taken.txt') });
  run1(p.dir, 'loop', ['run'], { input: 'text that the agent must not see\n' });
  assert.equal(readFileSync(join(p.dir, 'taken.txt'), 'utf8'), '');
});

test('run never runs on the default branch, and needs an agent, a right number and no other loop', (t) => {
  const refuses = (p, text, ...args) => {
    const d = p.run('run', ...args);
    assert.equal(d.code, 2, d.out + d.err);
    assert.match(d.out + d.err, text);
    assert.match(last(d), /Rounds run: 0$/);
    assert.ok(!existsSync(join(p.dir, '.git/agent-loop.log')), 'a session started');
  };
  refuses(setup(t, { files: WORK, branch: 'main' }), /git switch -c work\//);
  refuses(setup(t, { files: WORK, agent: [] }), /no "agent" command/);
  for (const rounds of ['0', 'x', '-1', '1.5']) refuses(setup(t, { files: WORK }), /rounds/, rounds);
  const busy = setup(t, { files: WORK });
  mkdirSync(join(busy.dir, '.git/agent-loop.lock'));
  refuses(busy, /delete.*agent-loop\.lock/);
  assert.ok(existsSync(join(busy.dir, '.git/agent-loop.lock')), 'the lock of the other loop is gone');
});

test('an agent program that does not exist counts as a failed round', (t) => {
  const p = setup(t, { files: WORK, agent: ['no-such-agent-program', '{prompt}'] });
  const d = p.run('run');
  assert.equal(d.code, 6, d.out + d.err);
  assert.match(d.out, /cannot start the agent/);
  assert.match(last(d), /Rounds run: 2$/);
  gone(p);
});

test('a stop signal ends the loop and removes the lock', { skip: process.platform === 'win32' && 'no signals' }, (t) => {
  for (const stop of ['kill -INT $PPID; sleep 1', 'kill -TERM $PPID; sleep 1', 'exit 130']) {
    const p = setup(t, { files: WORK, agent: shell(`echo x >>.git/count; ${stop}`) });
    const d = p.run('run');
    assert.equal(d.code, 130, d.out + d.err);
    assert.match(last(d), /stopped.*Rounds run/);
    assert.equal(readFileSync(join(p.dir, '.git/count'), 'utf8'), 'x\n');
    gone(p);
  }
});

test('a wrong word gives the usage and exit code 2', (t) => {
  const p = setup(t);
  for (const args of [[], ['nxt'], ['tick', 'a'], ['run', '1', '2']]) {
    const d = p.run(...args);
    assert.equal(d.code, 2, `${args}`);
    assert.match(d.err, /usage/i);
  }
  const none = p.tick('nothing');
  assert.equal(none.code, 2);
  assert.match(none.err, /no such plan/);
});

test('spec --write ticks only a criterion whose test ran and passed, and unticks one that does not', (t) => {
  // The fake tool prints the lines of the file out/<first word of the name>, and fails for the name "bad".
  const tool = 'case $1 in bad) echo "not ok - bad"; exit 1 ;; esac\ncat "out/${1%% *}" 2>/dev/null; true\n';
  const outputs = {
    good: 'ok 1 - good', gone: '1..0', skipped: '# Subtest: skipped x\nok 1 - skipped x # SKIP', later: 'ok 1 - later # TODO',
    py: 'tests/test_todo.py::py PASSED', part: 'ok 1 - apart\nok 2 - x_part\nok 3 - partial', echo: '> node --test echo\n$ run echo',
    skips: 'ok 1 - skips empty rows', color: '\u001b[32mok\u001b[39m \u001b[1mcolor\u001b[0m',
  };
  const names = ['good', 'bad', 'gone', 'skipped x', 'later', 'py', 'part', 'echo', 'skips empty rows', 'color'];
  for (const eol of ['\n', '\r\n']) {
    const text = plan('approved', ...names.map((n) => open(n)), '- [ ] No name', '- [x] Old (test: gone)',
      '- [x] Broke (test: bad)', '- [x] Kept (test: good)', '- [x] By hand (owner reads)');
    const p = setup(t, { files: {
      'tests.sh': tool, [`${P}/a.md`]: text.replaceAll('\n', eol),
      ...Object.fromEntries(Object.entries(outputs).map(([k, v]) => [`out/${k}`, `${v}\n`])),
    } });
    const look = p.tick(`${P}/a.md`, '--');
    assert.equal(look.code, 1, look.out + look.err);
    assert.equal(readFileSync(join(p.dir, P, 'a.md'), 'utf8'), text.replaceAll('\n', eol), 'changed without --write');
    const d = p.tick(`${P}/a.md`);
    assert.equal(d.code, 1, d.out + d.err);
    for (const line of [/^pass  good$/m, /^FAIL  bad$/m, /^did not run  gone$/m, /^did not run  skipped x$/m,
      /^did not run  later$/m, /^pass  py$/m, /^did not run  part$/m, /^did not run  echo$/m, /^pass  skips empty rows$/m,
      /^pass  color$/m, /^no test named  No name$/m]) assert.match(d.out, line);
    let want = text.replace('[x] Old', '[ ] Old').replace('[x] Broke', '[ ] Broke');
    for (const name of ['good', 'py', 'skips empty rows', 'color']) want = want.replace(`[ ] It works (test: ${name})`, `[x] It works (test: ${name})`);
    assert.equal(readFileSync(join(p.dir, P, 'a.md'), 'utf8'), want.replaceAll('\n', eol));
  }
});

test('spec --write takes a name with spaces, quotes and signs as plain text', (t) => {
  const names = ['adds "two" and \'one\'', 'a/b [c] & d\\n e', 'f (g) *', 'sum is $HOME; `id`', 'hash # one'];
  const p = setup(t, { oneTest: ['sh', '-c', `printf 'ok 1 - %s\\n' "$1" | sed 's/#/\\\\#/'`, 't', '{name}'], files: {
    [`${P}/a.md`]: plan('approved', ...names.map((n) => open(n))),
  } });
  const d = p.tick('a.md');
  assert.equal(d.code, 0, d.out + d.err);
  assert.equal(d.out.split('\n').filter((l) => l.startsWith('pass  ')).length, names.length, d.out);
  assert.equal(readFileSync(join(p.dir, P, 'a.md'), 'utf8'), plan('approved', ...names.map((n) => `- [x] It works (test: ${n})`)));
});

test('spec --write runs a real test tool: node runs the named test, and a run of nothing is no pass', (t) => {
  const p = setup(t, { oneTest: ['node', '--test', '--test-name-pattern={name}'], files: {
    'a.test.mjs': "import { test } from 'node:test';\ntest('adds two numbers', () => {});\n"
      + "test('not ready', { skip: true }, () => {});\ntest('wrong sum', () => { throw new Error('x'); });\n",
    [`${P}/a.md`]: plan('approved', open('adds two numbers'), open('not ready'), open('wrong sum'), open('no such test')),
  } });
  const d = p.tick('a');
  assert.equal(d.code, 1, d.out + d.err);
  assert.equal(d.out, 'pass  adds two numbers\ndid not run  not ready\nFAIL  wrong sum\ndid not run  no such test\n');
});
