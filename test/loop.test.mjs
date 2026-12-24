// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The loop of a Full project, `.agents/tools/loop.py` of starter.md, does what it says: next, run and delivered. The
 * ticks of a plan are `wiki.py spec --write`. The templates are run in temporary folders with a real Git. The agent is
 * a small shell script.
 *
 * Usage: node tools/run.mjs -k loop.test.mjs
 * Exit codes: those of the test runner.
 * Limits: needs `sh`, Git and Python 3.9+ on PATH. No real agent and no network. The signal and time limit tests do not
 * run on Windows.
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
/** Every fake agent answers the first short test of the loop: can it run commands? */
const READY = `case $1 in *'loop.py ready'*) ${PY.join(' ')} .agents/tools/loop.py ready; exit ;; esac\n`;
/** An agent command that runs a shell script with the prompt as "$1". */
const shell = (script) => ['sh', '-c', READY + script, 'agent', '{prompt}'];

/** The fake test tool: the test "x" passes when the file built/x exists. */
const TESTS = `if [ -f "built/$1" ]; then echo "ok 1 - $1"; else echo "not ok 1 - $1"; exit 1; fi\n`;

const HEAD = '| Feature | What the user gets | Status | Plan |\n| --- | --- | --- | --- |\n';
const roadmap = (...rows) => `# Roadmap\n\n${HEAD}${rows.map((r) => `| ${r} |\n`).join('')}`;
const plan = (status, ...rows) => `# Spec\n\nStatus: ${status}\n\n## Criteria\n\n${rows.map((r) => `${r}\n`).join('')}`;
const open = (name, text = 'It works') => `- [ ] ${text} (test: ${name})`;
const done = (name) => `- [x] It works (test: ${name})`;

/** The records of a Full project, so that its lint passes. */
const RECORDS = {
  'docs/dev/index.md': ['decisions', 'roadmap', 'features', 'layout', 'log'].map((n) => `[${n}](${n}.md)\n`).join(''),
  'docs/dev/decisions.md': '# Decisions\n', 'docs/dev/roadmap.md': roadmap(), 'docs/dev/features.md': '# Features\n',
  'docs/dev/layout.md': '# Layout\n', 'docs/dev/log.md': '# Log\n', 'docs/dev/wiki/README.md': '# Wiki\n',
};
const finished = `${plan('done', done('x'))}\nReview: passed\n`;

function setup(t, { files = {}, oneTest = ['sh', './tests.sh', '{name}'], agent = shell('true'), branch = 'work/a', config = {} } = {}) {
  const made = JSON.parse(settings({ check: 'true', one_test: oneTest, agent }));
  const p = project(t, { files: {
    ...programs(true), '.agents/project.json': JSON.stringify({ ...made, ...config }), 'tests.sh': TESTS, ...RECORDS,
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
      p.commit('state');
      p.git('branch', '-f', 'main', 'HEAD');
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
    assert.equal(state({ [map]: rows, [`${P}/two.md`]: finished }), 'PLAN Three');
    assert.equal(state({ [map]: roadmap('Two | b | approved | two.md') }), 'PLAN Two');
    // Work goes before a question.
    assert.equal(state({ [map]: rows, [`${P}/a.md`]: plan('blocked: which tax?'), [`${P}/two.md`]: finished }), 'PLAN Three');
    assert.equal(state({ [`${P}/a.md`]: plan('blocked: which tax?', open('x')) }), `OWNER ${P}/a.md: which tax?`);
    assert.match(state({ [`${P}/a.md`]: plan('draft', open('x')) }), /^OWNER .*a\.md.*draft/);
    assert.equal(state({ [`${P}/a.md`]: plan('approved') }), `OWNER ${P}/a.md has no criteria`);
    assert.match(state({ [map]: roadmap('Four | d | idea | - ') }), /^OWNER .*Four/);
    // "done" is only done with each named test ticked and a passed review.
    assert.equal(state({ [`${P}/a.md`]: plan('done', open('x')) }), `BUILD ${P}/a.md: It works (test: x)`);
    assert.equal(state({ [`${P}/a.md`]: plan('done', done('x')) }), `REVIEW ${P}/a.md`);
    assert.equal(state({ [`${P}/a.md`]: finished, [map]: roadmap('One | a | done | - ') }), 'DONE');
    assert.equal(state({ [map]: roadmap('Two | b | approved | two.md'), [`${P}/two.md`]: finished }), 'DONE');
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

const AGENT = `${READY}line=\${1##*then stop: }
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
  assert.equal(log.length, 7);
  assert.match(log[0], /^0\tPREFLIGHT\t0\t/);
  assert.match(log[1], /^1\tPLAN Export\t0\t[0-9a-f]{7,}\t\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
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
  assert.equal(d.code, 9, d.out + d.err);
  assert.match(d.out, /cannot start the agent/);
  assert.match(last(d), /Rounds run: 0$/);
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
    for (const line of [/^pass  good$/m, /^FAIL  bad$/m, /^did not run  gone \(exit 0, but its name/m, /^did not run  skipped x$/m,
      /^did not run  later$/m, /^pass  py$/m, /^did not run  part \(exit 0/m, /^did not run  echo \(exit 0/m, /^pass  skips empty rows$/m,
      /^pass  color$/m, /^no test named  No name$/m]) assert.match(d.out, line);
    let want = text.replace('[x] Old', '[ ] Old').replace('[x] Broke', '[ ] Broke');
    for (const name of ['good', 'py', 'skips empty rows', 'color']) want = want.replace(`[ ] It works (test: ${name})`, `[x] It works (test: ${name})`);
    assert.equal(readFileSync(join(p.dir, P, 'a.md'), 'utf8'), want.replaceAll('\n', eol));
  }
});

test('spec --write takes no line of a code block for a criterion', (t) => {
  // The test "never" does not exist: a box that is taken for a criterion would be unticked.
  const example = (mark, inner = []) => [mark, ...inner, '- [x] An example (test: never)', mark];
  const lines = [...example('```'), ...example('~~~~', ['~~~', '```']), ...example('````', ['```', '````js']),
    '  ```markdown', '  - [ ] An example (test: x)', '  ```', '``` not a block `x` ```', '- [ ] Real (test: x)',
    '  ```', '  (test: never)', '  ```'];
  const p = setup(t, { files: { [`${P}/a.md`]: plan('approved', ...lines), 'built/x': '1' } });
  const d = p.tick('a');
  assert.equal(d.out, 'pass  x\n', d.out + d.err);
  assert.equal(readFileSync(join(p.dir, `${P}/a.md`), 'utf8'),
    plan('approved', ...lines.map((l) => (l === '- [ ] Real (test: x)' ? '- [x] Real (test: x)' : l))));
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
  assert.equal(d.out, 'pass  adds two numbers\ndid not run  not ready\nFAIL  wrong sum\n'
    + 'did not run  no such test (exit 0, but its name is not in the output: does one_test print names, for example with -v?)\n');
});

test('uncommitted files are work that is not finished: COMMIT, and nothing is delivered', (t) => {
  const p = setup(t, { files: { [`${P}/a.md`]: finished } });
  assert.equal(p.next(), 'DONE');
  p.write({ '.agents/STOP': '' });
  assert.equal(p.next(), 'DONE', 'the STOP file is not work');
  p.write({ 'new.txt': 'x' });
  assert.equal(p.next(), 'COMMIT the files that are not committed');
  p.write({ 'docs/dev/roadmap.md': roadmap('Two | b | approved | - ') });
  assert.equal(p.next(), 'PLAN Two', 'a plan comes first');
  p.commit('one');
  p.write({ 'new.txt': 'y' });
  p.write({ 'docs/dev/roadmap.md': roadmap() });
  assert.match(p.next(), /^COMMIT/, 'before DELIVER');
  p.commit('two');
  assert.equal(run1(p.dir, 'check', []).code, 0);
  p.write({ 'new.txt': 'z' });
  const early = p.run('delivered');
  assert.notEqual(early.code, 0);
  assert.match(early.err, /not committed/);
});

test('a plan that the roadmap does not name by file is found by its title', (t) => {
  const p = setup(t);
  const state = (files) => {
    p.write(files);
    p.commit('state');
    p.git('branch', '-f', 'main', 'HEAD');
    return p.next();
  };
  const map = { 'docs/dev/roadmap.md': roadmap('Export to CSV! | a file | approved | - ') };
  const titled = (status) => plan(status, open('x')).replace('# Spec', '# Spec: export to CSV');
  assert.equal(state({ ...map, [`${P}/a.md`]: titled('blocked: which columns?') }), `OWNER ${P}/a.md: which columns?`);
  assert.match(state({ [`${P}/a.md`]: titled('draft') }), /^OWNER/);
  assert.equal(state({ [`${P}/a.md`]: titled('approved') }), `BUILD ${P}/a.md: It works (test: x)`);
  assert.equal(state({ [`${P}/a.md`]: finished.replace('# Spec', '# Spec: Export to CSV') }), 'DONE');
});

test('small differences of form are read: links, backticks, wrapped lines, the review line', (t) => {
  const p = setup(t);
  const state = (files) => {
    p.write(files);
    p.commit('state');
    p.git('branch', '-f', 'main', 'HEAD');
    return p.next();
  };
  for (const cell of ['[the plan](specs/two.md)', '`two.md`', 'two', '`specs/two`']) {
    assert.equal(state({ 'docs/dev/roadmap.md': roadmap(`Two | b | approved | ${cell} `), [`${P}/two.md`]: finished }), 'DONE', cell);
  }
  const wrapped = '- [ ] A long sentence\n  that goes on\n      (test: `x`)';
  assert.equal(state({ [`${P}/a.md`]: plan('approved', wrapped) }), `BUILD ${P}/a.md: A long sentence that goes on (test: x)`);
  const by = plan('approved', done('x'), '- [ ] The page is clear\n  (owner reads)');
  for (const review of ['Review: passed by a second session', 'Review: Passed, 2001-02-03', 'Review: PASSED - two findings']) {
    assert.equal(state({ [`${P}/a.md`]: `${by}\n${review}\n` }), `FINISH ${P}/a.md`, review);
  }
  for (const review of ['Review: not passed', 'Review: passed? no, not passed', 'Review: not yet']) {
    assert.equal(state({ [`${P}/a.md`]: `${by}\n${review}\n` }), `REVIEW ${P}/a.md`, review);
  }
  p.write({ [`${P}/a.md`]: plan('approved', wrapped) });
  p.write({ 'built/x': 'x' });
  assert.equal(p.tick('a').code, 0);
  assert.equal(readFileSync(join(p.dir, P, 'a.md'), 'utf8'), plan('approved', wrapped.replace('[ ]', '[x]')));
});

test('DELIVER names the plans that are not finished, and run lists what the owner reads', (t) => {
  const p = setup(t, { files: {
    [`${P}/a.md`]: finished.replace('Review', '- [ ] The page is clear (owner reads)\n\nReview'),
  } });
  p.write({ [`${P}/b.md`]: plan('blocked: which tax?', open('y')), [`${P}/c.md`]: plan('draft', open('z')) });
  p.commit('two plans');
  assert.equal(p.next(), `DELIVER (not finished: ${P}/b.md, ${P}/c.md)`);
  const d = p.run('run', '1');
  assert.match(d.out, /^for you to check: docs\/dev\/specs\/a\.md: The page is clear/m, d.out);
  p.git('branch', '-f', 'main', 'HEAD');
  rmSync(join(p.dir, P, 'b.md'));
  rmSync(join(p.dir, P, 'c.md'));
  p.commit('done');
  p.git('branch', '-f', 'main', 'HEAD');
  const end = p.run('run');
  assert.equal(end.code, 0, end.out + end.err);
  assert.match(end.out, /^for you to check: docs\/dev\/specs\/a\.md: The page is clear/m);
});

test('a default branch that does not exist stops next and run, and lint says it', (t) => {
  const p = setup(t, { files: WORK, config: { main: 'trunk' } });
  for (const args of [['next'], ['run']]) {
    const d = p.run(...args);
    assert.equal(d.code, 2, d.out + d.err);
    assert.match(d.out + d.err, /no branch "trunk"/);
  }
  const lint = run1(p.dir, 'wiki', ['lint']);
  assert.equal(lint.code, 1);
  assert.match(lint.out, /no branch "trunk"/);
});

test('commits that origin already has are not delivered again', (t) => {
  const p = setup(t, { files: { [`${P}/a.md`]: finished } });
  p.write({ 'a.txt': '1' });
  p.commit('one');
  assert.equal(p.next(), 'DELIVER');
  p.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  assert.equal(p.next(), 'DONE');
});

test('run stops when an agent leaves the branch, and when the same step comes three times', (t) => {
  for (const leave of ['git switch -q main', 'git switch -q --detach']) {
    const p = setup(t, { files: WORK, agent: shell(leave) });
    const d = p.run('run');
    assert.equal(d.code, 2, d.out + d.err);
    assert.match(last(d), /never runs on main.*Rounds run: 1$/);
    gone(p);
  }
  const p = setup(t, { files: WORK, agent: shell('echo x >>more.txt && git add -A && git commit -q -m more') });
  const d = p.run('run');
  assert.equal(d.code, 8, d.out + d.err);
  assert.match(last(d), /no progress: BUILD .* came 3 times\. Rounds run: 2$/);
});

test('run first tests that the agent can run commands, one time for each agent command', (t) => {
  const p = setup(t, { files: WORK, agent: ['sh', '-c', 'echo x >>.git/sessions', 'agent', '{prompt}'] });
  const d = p.run('run');
  assert.equal(d.code, 9, d.out + d.err);
  assert.match(d.out, /^loop: first a short test: can the agent run commands\?$/m);
  assert.match(last(d), /cannot run commands here.*"agent" in \.agents\/project\.json.*Rounds run: 0$/);
  assert.equal(readFileSync(join(p.dir, '.git/sessions'), 'utf8'), 'x\n');
  assert.match(readFileSync(join(p.dir, '.git/agent-loop.log'), 'utf8'), /^0\tPREFLIGHT\t/);
  gone(p);

  const good = setup(t, { files: WORK });
  assert.match(good.run('run', '1').out, /first a short test/);
  assert.doesNotMatch(good.run('run', '1').out, /first a short test/);
  const made = JSON.parse(readFileSync(join(good.dir, '.agents/project.json'), 'utf8'));
  good.write({ '.agents/project.json': JSON.stringify({ ...made, agent: shell('true  # changed') }) });
  good.commit('another agent command');
  assert.match(good.run('run', '1').out, /first a short test/);
});

test('one agent session has a time limit, and its programs end with it', { skip: process.platform === 'win32' && 'POSIX test' }, (t) => {
  const p = setup(t, { files: WORK, config: { minutes: 0.01 },
    agent: shell('sleep 30 & echo $! >>.git/children; wait') });
  const d = p.run('run');
  assert.equal(d.code, 6, d.out + d.err);
  assert.match(d.out, /time limit of 0\.01 minutes/);
  assert.match(last(d), /Rounds run: 2$/);
  for (const pid of readFileSync(join(p.dir, '.git/children'), 'utf8').trim().split('\n')) {
    assert.notEqual(exec('sh', ['-c', `ps -o stat= -p ${pid} | grep -v Z`]).code, 0, `program ${pid} still runs`);
  }
});

test('spec --write reads the result word of each test tool, and not words in the name of a test', (t) => {
  // [the name in the plan, the lines that the tool prints, the right result]
  const cases = [
    ['node pass', '✔ todo list > node pass (0.5ms)', 'pass'],
    ['node skip', '﹣ node skip (0.1ms) # SKIP', 'did not run'],
    ['node todo', 'ok 1 - node todo # TODO', 'did not run'],
    ['skip the tax', 'ok 1 - skip the tax', 'pass'],
    ['test_unit', 'test_unit (test_x.T) ... ok', 'pass'],
    ['test_unit_skip', 'test_unit_skip (test_x.T) ... skipped \'no\'', 'did not run'],
    ['test_unit_doc', 'test_unit_doc (test_x.T)\nIt adds. ... skipped \'no\'', 'did not run'],
    ['test_unit_x', 'test_unit_x (test_x.T) ... expected failure', 'did not run'],
    ['test_py', 'tests/test_todo.py::test_py PASSED [ 50%]', 'pass'],
    ['test_py_skip', 'tests/test_a.py::test_py_skip SKIPPED (no) [ 50%]', 'did not run'],
    ['test_py_xfail', 'tests/test_a.py::test_py_xfail XFAIL (bug) [ 50%]', 'did not run'],
    ['test_py_xpass', 'tests/test_a.py::test_py_xpass XPASS [100%]', 'did not run'],
    ['vite pass', ' ✓ todo list > vite pass 2ms', 'pass'],
    ['vite skip', ' ↓ src/a.test.js > vite skip [skipped]', 'did not run'],
    ['vite todo', ' □ vite todo', 'did not run'],
    ['jest skip', '  ○ skipped jest skip', 'did not run'],
    ['TestGo', '=== RUN   TestGo\n--- PASS: TestGo (0.00s)', 'pass'],
    ['TestGoSkip', '=== RUN   TestGoSkip\n--- SKIP: TestGoSkip (0.00s)', 'did not run'],
    ['cargo_ok', 'test tests::cargo_ok ... ok', 'pass'],
    ['cargo_ignored', 'test tests::cargo_ignored ... ignored', 'did not run'],
    ['mocha_ok', '    ✔ mocha_ok', 'pass'],
    ['mocha_skip', '  - mocha_skip', 'did not run'],
    ['rspec_ok', '  rspec_ok', 'pass'],
    ['rspec_pend', '  rspec_pend (PENDING: Not yet implemented)', 'did not run'],
    ['ctest_ok', '3/3 Test #3: ctest_ok ..........................   Passed    0.00 sec', 'pass'],
    ['ctest_skip', '1/1 Test #1: ctest_skip .......................***Skipped   0.00 sec', 'did not run'],
    ['ctest_off', '2/3 Test #2: ctest_off ......................***Not Run (Disabled)   0.00 sec', 'did not run'],
    ['tap_ok', 'ok 1 - tap_ok', 'pass'],
  ];
  const p = setup(t, { oneTest: ['sh', '-c', 'cat "out/$1"', 't', '{name}'], files: {
    [`${P}/a.md`]: plan('approved', ...cases.map(([name]) => open(name))),
    ...Object.fromEntries(cases.map(([name, out]) => [`out/${name}`, `${out}\n`])),
  } });
  const got = p.tick('a').out.split('\n');
  assert.deepEqual(got.slice(0, cases.length), cases.map(([name, , result]) => `${result}  ${name}`));
});

test('spec --write with a real unittest: a skip with a docstring and an expected failure do not tick', (t) => {
  const code = 'import unittest\n\n\nclass T(unittest.TestCase):\n    def test_good(self):\n        "It adds."\n\n'
    + '    @unittest.skip("later")\n    def test_later(self):\n        "It takes away."\n\n'
    + '    @unittest.expectedFailure\n    def test_known(self):\n        self.fail()\n';
  const p = setup(t, { oneTest: [...PY, '-m', 'unittest', '-v', 'test_x', '-k', '{name}'], files: {
    'test_x.py': code, [`${P}/a.md`]: plan('approved', open('test_good'), open('test_later'), open('test_known')),
  } });
  const d = p.tick('a');
  assert.equal(d.out, 'pass  test_good\ndid not run  test_later\ndid not run  test_known\n', d.out + d.err);
});
