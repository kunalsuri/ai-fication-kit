// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The rounds of the loop of a Full project, `loop.py run` of starter.md: when it goes on, when it stops, and why.
 * The templates are run in temporary folders with a real Git. The agent is a small shell script.
 *
 * Usage: node tools/run.mjs -k loop-run.test.mjs
 * Exit codes: those of the test runner.
 * Limits: needs `sh`, Git and Python 3.9+ on PATH. No real agent and no network. The signal and time limit tests do not
 * run on Windows.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { PY, run1, READY, shell, roadmap, plan, open, done, setup, last, P } from './helpers/loop.mjs';
import { programs } from './helpers/python.mjs';
import { exec, project } from './helpers/repo.mjs';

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

const WORK = { [`${P}/a.md`]: plan('approved', open('x')) };
const gone = (p) => assert.ok(!existsSync(join(p.dir, '.git/agent-loop.lock')), 'the lock is left over');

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
  // The clock of the loop jumps one hour each time the agent has started its program. So nothing waits, and a slow
  // computer changes nothing.
  const clock = `import pathlib, sys
sys.path.insert(0, ".agents/tools")
import loop
started = pathlib.Path(".git/children")
loop.time.monotonic = lambda: 3600.0 * (len(started.read_text().splitlines()) if started.exists() else 0)
sys.exit(loop.main(["run"]))
`;
  // Without output, a program that is left cannot keep this test waiting: the test fails.
  const p = setup(t, { files: WORK, config: { minutes: 59 },
    agent: shell('exec >/dev/null 2>&1; sleep 30 & echo $! >>.git/children; wait') });
  const d = exec(PY[0], [...PY.slice(1), '-c', clock], { cwd: p.dir });
  assert.equal(d.code, 6, d.out + d.err);
  assert.match(d.out, /time limit of 59 minutes/);
  assert.match(last(d), /Rounds run: 2$/);
  for (const pid of readFileSync(join(p.dir, '.git/children'), 'utf8').trim().split('\n')) {
    assert.notEqual(exec('sh', ['-c', `ps -o stat= -p ${pid} | grep -v Z`]).code, 0, `program ${pid} still runs`);
  }
});

test('a good round between two bad ones starts the count again', (t) => {
  // Rounds 1 and 3 fail, or change nothing. Rounds 2 and 4 make one test pass.
  const plans = { [`${P}/a.md`]: plan('approved', open('x', 'One'), open('y', 'Two')) };
  const rounds = (bad) => `echo x >>.git/n; n=$(wc -l <.git/n)
case $((n)) in
  2) mkdir -p built; echo x >built/x ;;
  4) echo x >built/y ;;
  *) ${bad} ;;
esac
${PY.join(' ')} .agents/tools/wiki.py spec a --write >/dev/null; exit 0`;
  for (const bad of ['exit 9', 'exit 0']) {
    const p = setup(t, { files: plans, agent: shell(rounds(bad)) });
    const d = p.run('run', '4');
    assert.equal(d.code, 4, d.out + d.err);
    assert.match(last(d), /the limit of 4 rounds/);
    assert.equal(p.next(), `REVIEW ${P}/a.md`);
  }
});
