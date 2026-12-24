// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The loop of a Full project, `.agents/tools/loop.py` of starter.md: next and delivered say the right step. The ticks of a
 * plan are `wiki.py spec --write`. The rounds are in loop-run.test.mjs.
 * The templates are run in temporary folders with a real Git. The agent is a small shell script.
 *
 * Usage: node tools/run.mjs -k loop.test.mjs
 * Exit codes: those of the test runner.
 * Limits: needs `sh`, Git and Python 3.9+ on PATH. No real agent and no network.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { PY, run1, HEAD, roadmap, plan, open, done, finished, setup, P } from './helpers/loop.mjs';

const WORK = { [`${P}/a.md`]: plan('approved', open('x')) };
const gone = (p) => assert.ok(!existsSync(join(p.dir, '.git/agent-loop.lock')), 'the lock is left over');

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

test('an example of an approval or a review never counts, and no work is lost without a question', (t) => {
  const p = setup(t);
  const file = `${P}/a.md`;
  const map = 'docs/dev/roadmap.md';
  const next = (body, rows = roadmap()) => {
    p.write({ [file]: body, [map]: rows });
    p.commit('state');
    p.git('branch', '-f', 'main', 'HEAD');
    return p.next();
  };
  const work = plan('approved', done('x'));
  const draft = plan('draft', open('x'));
  const hidden = [(x) => `\`\`\`\n${x}\n\`\`\`\n`, (x) => `~~~md\n${x}\n~~~\n`, (x) => `<!--\n${x}\n-->\n`,
    (x) => `The plan. <!-- old:\n${x}\nend -->\n`, (x) => `<!-- a --> <!-- b\n${x}\n-->\n`, (x) => `one\u2028${x}\n`];
  // No simple rule sees that these are examples, but the lines then differ from the real one.
  const odd = [(x) => `- \`\`\`sh\n  x\n  \`\`\`\n\n\`\`\`\n${x}\n\`\`\`\n\n\`\`\`sh\nnpm test\n\`\`\`\n`,
    (x) => `\`\`\`md\n1. Step:\n    \`\`\`sh\n    x\n    \`\`\`\n${x}\n\`\`\`\n\n\`\`\`sh\nnpm test\n\`\`\`\n`,
    (x) => `Use \`a\nb\` <!-- see \`x\`\n${x}\n-->\n`, (x) => `<pre>\n${x}\n</pre>\n`];
  for (const hide of [...hidden, ...odd]) {
    assert.match(next(`${hide('Status: approved')}\n${draft}`), /^OWNER .*a\.md/, hide('Status: approved'));
  }
  for (const hide of hidden) {
    assert.match(next(`${hide('Status: approved')}\n${open('x')}\n`), /^OWNER .*a\.md has no Status/, hide('only an example'));
    assert.equal(next(`${work}\n${hide('Review: passed')}`), `REVIEW ${file}`, hide('only an example'));
    assert.equal(next(`${work}\nReview: not yet\n\n${hide('Review: passed')}`), `REVIEW ${file}`, hide('Review: passed'));
    assert.equal(next(`${work}\n${hide('old')}Review: passed\n`), `FINISH ${file}`, hide('what comes after it counts'));
  }
  assert.equal(next(`${work}\nWrite \`<!--\` first.\nReview: passed\n`), `FINISH ${file}`);
  assert.match(next(plan('blocked: is `<!-- a -->` a comment?')), /: is `<!-- a -->` a comment\?$/);
  assert.equal(next(`${work}\nReview: not yet <!-- later:\nReview: passed`), `REVIEW ${file}`);
  assert.equal(next(`${work}\nReview: not run\nReview: passed\n`), `FINISH ${file}`); // the last one counts
  assert.equal(next(`${work}\nReview: passed\nReview: not passed\n`), `REVIEW ${file}`);
  assert.equal(next(`${work}\nReview: passed <!-- not passed yet -->\n`), `REVIEW ${file}`);
  assert.match(next(plan('<!-- not yet --> approved', open('x'))), /^OWNER .*a\.md has no Status/);
  assert.match(next(`${plan('approved', open('x'))}\n\`\`\`http\nStatus: 200 OK\n\`\`\`\n`), /^BUILD /); // not a status of a plan
  // The roadmap: a hidden approved row is a question. It starts nothing, and it is not lost.
  const row = roadmap('New | b | approved | - ');
  assert.equal(next(finished, `<!--\n${roadmap('Old | a | approved | - ')}-->\n\n${row}`), 'PLAN New');
  for (const above of ['<!-- forgot\n', '```\nno end\n', '- ```sh\n  x\n  ```\n']) {
    assert.match(next(finished, `${above}\n${row}`), /^OWNER the approved roadmap row New has a comment, or is in a comment or a code block/, above);
  }
  // Criteria: a comment inside one, or one without an end, hides no work.
  for (const rest of ['- [ ] It works\n  <!-- note -->\n  (test: y)\n', `<!-- forgot\n${open('y')}\nA --> B\n`]) {
    assert.match(next(`${finished}\n${rest}`), /^BUILD .*\(test: y\)$/, rest);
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
    ['jest gone', 'Tests:       3 skipped, 3 total\nRan all test suites with tests matching "jest gone".', 'absent'],
    ['jest ok', '  ✓ jest ok (2 ms)\nRan all test suites with tests matching "jest ok".', 'pass'],
    ['TestGo', '=== RUN   TestGo\n--- PASS: TestGo (0.00s)', 'pass'],
    ['TestGoSkip', '=== RUN   TestGoSkip\n--- SKIP: TestGoSkip (0.00s)', 'did not run'],
    ['cargo_ok', 'test tests::cargo_ok ... ok', 'pass'],
    ['cargo_ignored', 'test tests::cargo_ignored ... ignored', 'did not run'],
    ['mocha_ok', '    ✔ mocha_ok', 'pass'],
    ['mocha_skip', '  - mocha_skip', 'did not run'],
    ['rspec_ok', 'Run options: include {:full_description=>/rspec_ok/}\n\nCalc\n  rspec_ok', 'pass'],
    ['rspec_gone', 'Run options: include {:full_description=>/rspec_gone/}\n\n0 examples, 0 failures', 'absent'],
    ['rspec_dots', '*\n\nPending: (Failures listed here are expected)\n\n  1) Calc rspec_dots\n     # no', 'did not run'],
    ['rspec_pend', '  rspec_pend (PENDING: Not yet implemented)', 'did not run'],
    ['ctest_ok', '3/3 Test #3: ctest_ok ..........................   Passed    0.00 sec', 'pass'],
    ['ctest_skip', '1/1 Test #1: ctest_skip .......................***Skipped   0.00 sec', 'did not run'],
    ['ctest_off', '2/3 Test #2: ctest_off ......................***Not Run (Disabled)   0.00 sec', 'did not run'],
    ['tap_ok', 'ok 1 - tap_ok', 'pass'],
    ['net_gone', 'No test matches the given testcase filter `Name=net_gone` in a.dll', 'absent'],
  ];
  const p = setup(t, { oneTest: ['sh', '-c', 'cat "out/$1"', 't', '{name}'], files: {
    [`${P}/a.md`]: plan('approved', ...cases.map(([name]) => open(name))),
    ...Object.fromEntries(cases.map(([name, out]) => [`out/${name}`, `${out}\n`])),
  } });
  const got = p.tick('a').out.split('\n');
  const absent = ' (exit 0, but its name is not in the output: does one_test print names, for example with -v?)';
  assert.deepEqual(got.slice(0, cases.length), cases.map(([name, , result]) => (
    result === 'absent' ? `did not run  ${name}${absent}` : `${result}  ${name}`)));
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

test('spec --write without a command for one test ticks nothing and says what is missing', (t) => {
  const p = setup(t, { oneTest: [], files: { [`${P}/a.md`]: plan('approved', done('x')) } });
  const d = p.tick('a');
  assert.equal(d.code, 1, d.out + d.err);
  assert.match(d.out, /^did not run {2}x \(no "one_test" in \.agents\/project\.json\)$/m);
  assert.match(readFileSync(join(p.dir, P, 'a.md'), 'utf8'), /^- \[ \] It works \(test: x\)$/m);
});
