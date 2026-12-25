// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * `.agents/tools/rules.py` in the harder cases that an independent review found: a rule that gets weaker in a file beside its
 * test, a record that the program cannot read, and harmless projects that must not give a red result.
 *
 * Usage: node tools/run.mjs -k rule-guard-tricks.test.mjs
 * Exit codes: those of the test runner.
 * Limits: an editable install of Python is played with a `.pth` file. Sockets are not tried on Windows.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { python, settings } from './helpers/python.mjs';
import { project } from './helpers/repo.mjs';
import { book, branch, DECISIONS, entry, gives, guard, PYTHON, RULES, ruleTest, TAX } from './helpers/rules.mjs';

const BROKEN = TAX.replace('floor', 'round');
const PROOF = { [DECISIONS]: book([entry({ proof: 'in `tax.mjs` replace `Math.round(` with `Math.ceil(5 + `' })]) };

test('a broken rule is found when only the data or the helper of its test changed', (t) => {
  const head = "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport { tax } from '../tax.mjs';\n";
  const data = { [RULES]: `${head}import { readFileSync } from 'node:fs';
const right = JSON.parse(readFileSync(new URL('./fixtures/cases.json', import.meta.url))).right;
test('tax is rounded down', () => assert.equal(tax(99), right));\n` };
  const cases = (right) => ({ 'test/fixtures/cases.json': `{"right": ${right}}` });
  const out = gives(t, 1, { 'tax.mjs': BROKEN, ...PROOF, ...cases(19) }, { base: { ...data, ...cases(18) } });
  assert.match(out, /FAULT +D-01.*test of the owner fails/);
  const helped = { [RULES]: `${head}import { same } from './helpers.mjs';\ntest('tax is rounded down', () => same(tax(99)));\n` };
  const helper = (right) => ({ 'test/helpers.mjs': `import assert from 'node:assert/strict';\nexport const same = (x) => assert.equal(x, ${right});\n` });
  gives(t, 1, { 'tax.mjs': BROKEN, ...PROOF, ...helper(19) }, { base: { ...helped, ...helper(18) } });
  // A normal test with new behaviour is no rule, but a person sees its name.
  const other = (right) => ({ 'test/tax.test.mjs': ruleTest(right, 'other') });
  const extra = (n) => `${TAX}export const extra = ${n};\n`;
  const normal = (n) => ({ 'test/extra.test.mjs': `${head.replace('{ tax }', '{ extra }')}test('extra', () => assert.equal(extra, ${n}));\n` });
  assert.match(gives(t, 0, { 'tax.mjs': extra(2), ...normal(2) }, { base: { 'tax.mjs': extra(1), ...normal(1), ...other(18) } }), /note.*test\/extra\.test\.mjs/);
});

test('a weak test with the same name in another file cannot stand in for the owner', (t) => {
  const run = (file) => ({ 'check.sh': `node --test ${file}\n` });
  const base = { ...run(RULES), '.agents/project.json': settings({ check: 'sh check.sh' }) };
  const weak = { 'tax.mjs': BROKEN, ...PROOF, 'test/owner.test.mjs': ruleTest(19), ...run('test/owner.test.mjs') };
  gives(t, 1, { ...weak, [RULES]: null }, { base });
  gives(t, 1, weak, { base });
  // A rename that keeps the rule, with a check that finds each test.
  gives(t, 0, { [RULES]: null, 'test/owner.test.mjs': ruleTest(18) });
});

test('each change of the status is found', (t) => {
  for (const word of ['rejected', 'deprecated', '`superseded`', '**withdrawn**', 'proposed']) {
    assert.match(gives(t, 1, { [DECISIONS]: book([entry()], word) }), /FAULT +D-01.*status/, word);
  }
});

test('rules that cannot be read are no pass', (t) => {
  const deep = `# Decisions\n\n${entry().replace('## ', '### ')}`;
  assert.match(gives(t, 2, { 'a.txt': '' }, { base: { [DECISIONS]: deep } }), /Test: .*heading/);
  gives(t, 2, {}, { base: { [DECISIONS]: null } });
  // One file of a folder, with two tests and no parts, is one decision.
  const made = JSON.parse(settings({ check: 'node --test' }));
  const folder = { [DECISIONS]: null, '.agents/project.json': JSON.stringify({ ...made, decisions: 'docs/adr' }),
    'docs/adr/1.md': `# Round down\n\n- Test: \`tax is rounded down\`\n- Proof: in \`tax.mjs\` replace \`floor\` with \`round\`\n- Test: \`more\`\n- Proof: in \`tax.mjs\` replace \`floor\` with \`ceil\`\n`,
    'test/more.test.mjs': ruleTest(18, 'more') };
  assert.match(gives(t, 0, { 'a.txt': '' }, { base: folder }), /ok +Round down/);
  gives(t, 1, { 'test/more.test.mjs': null }, { base: folder });
  assert.match(gives(t, 1, { [DECISIONS]: `# Decisions\n\n<!--\n${entry()}-->\n` }), /removed/);
  const long = book([entry(), entry({ id: 'D-02', title: 'New', name: 'x` in `test/rules.test.mjs' })]);
  assert.match(gives(t, 1, { [DECISIONS]: long }), /FAULT +D-02.*only the name/);
});

const UNIT = `import unittest\n\nfrom shop import tax\n\n\nclass Rules(unittest.TestCase):\n    def test_down(self):\n        self.assertEqual(tax(99), 18)\n`;
const python1 = (check, more = {}) => ({ 'tax.mjs': null, [RULES]: null, 'src/shop.py': 'def tax(net):\n    return net * 19 // 100\n',
  'tests/test_rules.py': UNIT, '.agents/project.json': settings({ check }),
  [DECISIONS]: book([entry({ name: 'test_down', proof: 'in `src/shop.py` replace `// 100` with `// 100 + 1`' })]), ...more });

test('a check that reads an absolute path of the project works', (t) => {
  // An editable install names src/ of the original folder, so a broken copy still tests the original. CI works in the folder itself.
  const p = branch(t, { 'a.txt': '' }, { base: { ...python1('sh check.sh'), '.gitignore': '__pycache__/\ncheck.sh\n' } });
  const src = join(p.dir, 'src').replaceAll('\\', '/');
  p.write({ 'check.sh': `${PYTHON} .git/check.py\n`,
    '.git/check.py': `import sys, unittest\nsys.path[:0] = [${JSON.stringify(src)}, 'tests']\nunittest.main(module='test_rules', argv=['x', '-v'])\n` });
  const copy = guard(p);
  assert.equal(copy.code, 1);
  assert.match(copy.out, /--in-place/);
  const before = readFileSync(join(p.dir, 'src/shop.py'), 'utf8');
  const place = guard(p, ['--in-place']);
  assert.equal(place.code, 0, place.out);
  assert.equal(readFileSync(join(p.dir, 'src/shop.py'), 'utf8'), before);
  assert.equal(p.git('status', '--porcelain'), '');
  p.write({ 'src/shop.py': `${before}# work\n` });
  assert.equal(guard(p, ['--in-place']).code, 2, 'uncommitted work could be lost');
});

test('--in-place puts back deleted, new and changed files', (t) => {
  const p = branch(t, { 'tax.mjs': BROKEN, [RULES]: null, 'test/owner.test.mjs': ruleTest(19) });
  assert.equal(guard(p, ['--in-place']).code, 1);
  assert.equal(p.git('status', '--porcelain'), '');
});

test('a skipped test, or one that passes in two lines, is not proven by the failure of another test', (t) => {
  const more = (lines) => ({
    'tests/test_rules.py': `${UNIT}\n${lines}`,
    [DECISIONS]: book([entry({ name: 'test_down', proof: 'in `src/shop.py` replace `// 100` with `// 100 + 1`' }),
      entry({ id: 'D-02', title: 'New', name: 'test_new', proof: 'in `src/shop.py` replace `// 100` with `// 100 + 1`' })]),
  });
  const base = python1(`${PYTHON} -c "import sys, unittest; sys.path[:0] = ['src', 'tests']; unittest.main(module='test_rules', argv=['x', '-v'])"`);
  assert.match(gives(t, 1, more("    @unittest.skip('later')\n    def test_new(self):\n        self.fail()\n"), { base }), /FAULT +D-02.*not name/);
  assert.match(gives(t, 1, more("    def test_new(self):\n        '''It says a lot.'''\n        self.assertTrue(True)\n"), { base }), /FAULT +D-02.*not name/);
});

test('harmless files do not stop the comparison', (t) => {
  const p = branch(t);
  const sub = project(t);
  p.git('update-index', '--add', '--cacheinfo', `160000,${sub.git('rev-parse', 'HEAD')},vendor/tests`);
  p.git('commit', '-qm', 'submodule');
  p.git('branch', '-f', 'main');
  if (process.platform !== 'win32') {
    p.write({ 'test/a "quoted" name.txt': 'x' });
    p.commit();
    p.git('branch', '-f', 'main');
    const [name, ...rest] = python();
    spawnSync(name, [...rest, '-c', 'import socket; socket.socket(socket.AF_UNIX).bind(".git/s.ipc")'], { cwd: p.dir });
  }
  assert.equal(guard(p).code, 0, guard(p).out);
});

test('it never says that a rule holds when nothing was proven', (t) => {
  const none = { [DECISIONS]: book([entry({ name: 'none, because it is text', proof: '' })]) };
  const out = gives(t, 0, { 'a.txt': '' }, { base: none });
  assert.match(out, /no rule has a test, so nothing was run/);
  assert.doesNotMatch(out, /holds/);
  const open = gives(t, 0, { 'a.txt': '' }, { base: { [DECISIONS]: book([entry({ proof: '' })]) } });
  assert.match(open, /1 rule is not proven/);
});

const HEAD = "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n";

test('a program in a folder named spec is not taken as a helper of a test', (t) => {
  const rule = (right) => ({ [RULES]: ruleTest(right).replace('../tax.mjs', '../src/spec/tax.mjs') });
  const place = (text) => ({ 'src/spec/tax.mjs': text });
  const own = { [DECISIONS]: book([entry({ proof: 'in `src/spec/tax.mjs` replace `* 19` with `* 25`' })]) };
  const base = { 'tax.mjs': null, ...place(TAX), ...rule(18), ...own };
  assert.match(gives(t, 1, { ...place(BROKEN), ...rule(19) }, { base }), /FAULT +D-01.*test of the owner fails/);
});

test('a normal change of a shared helper is a note and not a fault', (t) => {
  const helper = (more = '') => ({ 'test/helpers.mjs': `import assert from 'node:assert/strict';\nexport const same = assert.equal;\n${more}` });
  const rule = { [RULES]: `${HEAD}import { same } from './helpers.mjs';\nimport { tax } from '../tax.mjs';\ntest('tax is rounded down', () => same(tax(99), 18));\n` };
  const out = gives(t, 0, { ...helper('export const two = 2;\n'),
    'test/two.test.mjs': `${HEAD}import { two } from './helpers.mjs';\ntest('two', () => assert.equal(two, 2));\n` },
  { base: { ...helper(), ...rule } });
  assert.match(out, /note.*test\/helpers\.mjs/);
});

test('the rule test cannot move into an old test file in a weaker form', (t) => {
  const other = `${HEAD}test('other', () => {});\n`;
  const run = (names) => ({ 'check.sh': `node --test ${names}\n` });
  const base = { ...run(`${RULES} test/other.test.mjs`), 'test/other.test.mjs': other, '.agents/project.json': settings({ check: 'sh check.sh' }) };
  gives(t, 1, { 'tax.mjs': BROKEN, ...PROOF, ...run('test/other.test.mjs'), [RULES]: null, 'test/other.test.mjs': ruleTest(19) }, { base });
});

test('a wrong field name does not make a rule only text', (t) => {
  const wrong = { [DECISIONS]: book([entry()]).replace('- Test:', '- Tests:') };
  assert.match(gives(t, 1, { 'a.txt': '' }, { base: wrong }), /FAULT +D-01.*Proof: line needs a Test: line/);
});

test('a module of the program with the name of a Python module does no harm', (t) => {
  const check = `${PYTHON} -c "import sys, unittest; sys.path[:0] = ['tests']; unittest.main(module='test_rules')"`;
  const base = python1(check, { 'src/types.py': 'raise SystemExit(3)\n', 'src/__init__.py': '', 'tests/test_rules.py': UNIT.replace('from shop', 'from src.shop') });
  gives(t, 0, { 'a.txt': '' }, { base });
});

test('a sentence that starts with Test: is no rule', (t) => {
  gives(t, 0, { 'a.txt': '' }, { base: { [DECISIONS]: book().replace('# Decisions\n', '# Decisions\n\nTest: the name of the test.\n') } });
});

test('--in-place puts the files back when it is stopped, and keeps the right to run a file', { skip: process.platform === 'win32' && 'signals and modes' }, async (t) => {
  const p = branch(t, { 'a.txt': '' }, { base: { 'check.sh': 'grep -q floor tax.mjs || { : > .git/broken; sleep 30; }\nnode --test\n',
    '.agents/project.json': settings({ check: 'sh check.sh' }) } });
  const [name, ...rest] = python();
  for (const signal of ['SIGTERM', 'SIGHUP', 'SIGINT']) {
    rmSync(join(p.dir, '.git/broken'), { force: true });
    const child = spawn(name, [...rest, '.agents/tools/rules.py', '--in-place'], { cwd: p.dir, stdio: 'ignore' });
    const ended = new Promise((done) => { child.on('exit', done); });
    while (!existsSync(join(p.dir, '.git/broken'))) await new Promise((done) => { setTimeout(done, 20); });
    assert.match(readFileSync(join(p.dir, 'tax.mjs'), 'utf8'), /round/);
    child.kill(signal);
    assert.equal(await ended, 2, signal);
    assert.equal(p.git('status', '--porcelain'), '', signal);
  }
  const q = branch(t, { 'test/more.test.mjs': ruleTest(18) });
  chmodSync(join(q.dir, 'test/more.test.mjs'), 0o755);
  q.commit();
  assert.equal(guard(q, ['--in-place']).code, 0);
  assert.equal(q.git('status', '--porcelain'), '');
});

test('a new test that needs the new helper does not hide a weak helper', (t) => {
  const made = (one) => JSON.stringify({ ...JSON.parse(settings({ check: `${PYTHON} run.py`, one_test: one })) });
  // As pytest: a file that cannot be imported stops all tests, and no test is named.
  const run = `import glob, os, sys, unittest
sys.path[:0] = ['src', 'tests']
sys.dont_write_bytecode = True
names = [os.path.basename(f)[:-3] for f in sorted(glob.glob('tests/test_*.py'))]
for name in names:
    __import__(name)
suite = unittest.defaultTestLoader
suite.testNamePatterns = ['*' + a + '*' for a in sys.argv[1:]] or None
sys.exit(not unittest.TextTestRunner(verbosity=2).run(suite.loadTestsFromNames(names)).wasSuccessful())
`;
  const rule = `${UNIT.replace('import unittest\n', 'import unittest\n\nfrom helpers import RIGHT\n').replace(', 18)', ', RIGHT)')}`;
  const more = 'import unittest\n\nfrom helpers import more\n\n\nclass More(unittest.TestCase):\n    def test_more(self):\n        self.assertEqual(more(), 2)\n';
  const bad = 'def tax(net):\n    return net * 19 // 100 + 1\n';
  const proof = { [DECISIONS]: book([entry({ name: 'test_down', proof: 'in `src/shop.py` replace `// 100` with `// 100 + 5`' })]) };
  const helper = (right, text = '') => ({ 'tests/helpers.py': `RIGHT = ${right}\n${text}` });
  for (const one of [[...python(), 'run.py', '{name}'], []]) {
    const base = { ...python1('x', { 'run.py': run, 'tests/test_rules.py': rule, ...helper(18), ...proof }), '.agents/project.json': made(one) };
    const added = 'def more():\n    return 2\n';
    const out = gives(t, 1, { 'src/shop.py': bad, ...helper(19, added), 'tests/test_more.py': more }, { base });
    assert.match(out, /FAULT +D-01.*test of the owner fails/);
    gives(t, 0, { ...helper(18, added), 'tests/test_more.py': more }, { base });
  }
});

test('data and helpers with a name like a test are put back too', (t) => {
  const rule = { [RULES]: `${HEAD}import { readFileSync } from 'node:fs';\nimport { tax } from '../tax.mjs';
test('tax is rounded down', () => assert.equal(tax(99), JSON.parse(readFileSync(new URL('./test_cases.json', import.meta.url)))));\n` };
  gives(t, 1, { 'tax.mjs': BROKEN, ...PROOF, 'test/test_cases.json': '19' }, { base: { ...rule, 'test/test_cases.json': '18' } });
});

test('a rule under a wrong heading is seen without backticks too', (t) => {
  const deep = `# Decisions\n\n${entry().replace('## ', '### ').replace('`tax is rounded down`', 'tax is rounded down')}`;
  gives(t, 2, { 'a.txt': '' }, { base: { [DECISIONS]: deep } });
});

test('a wanted change of a function and its normal test is not red', (t) => {
  const code = (vat) => ({ 'tax.mjs': `${TAX}${vat}` });
  const normal = (name, right, file) => ({ [file]: `${HEAD}import { ${name} } from '../tax.mjs';\ntest('normal', () => assert.equal(${name}(100), ${right}));\n` });
  const made = JSON.parse(settings({ check: 'node --test' }));
  // The normal test has the name of the program file, with and without ".test". The helper changes too.
  const helper = (more = '') => ({ 'test/helpers.mjs': `export const right = 18;\n${more}` });
  const rule = { [RULES]: `${HEAD}import { right } from './helpers.mjs';\nimport { tax } from '../tax.mjs';\ntest('tax is rounded down', () => assert.equal(tax(99), right));\n` };
  const old = 'export const vat = (x) => x * 0.25;\n';
  for (const one of [['node', '--test', '--test-name-pattern={name}'], []]) {
    for (const file of ['test/tax.test.mjs', 'test/tax.mjs']) {
      const base = { ...code(old), ...normal('vat', 25, file), ...helper(), ...rule, '.agents/project.json': JSON.stringify({ ...made, one_test: one }) };
      const next = { ...code(old.replace('vat', 'levy').replace('0.25', '0.5')), ...normal('levy', 50, file) };
      gives(t, 0, next, { base });
      const two = { 'test/two.test.mjs': `${HEAD}import { two } from './helpers.mjs';\ntest('two', () => assert.equal(two, 2));\n` };
      gives(t, 0, { ...next, ...two, ...helper('export const two = 2;\n') }, { base });
    }
  }
});

test('a helper is found behind an alias and in the index file of a folder', (t) => {
  const rule = (from) => ({ [RULES]: `${HEAD}import { right } from '${from}';\nimport { tax } from '../tax.mjs';\ntest('tax is rounded down', () => assert.equal(tax(99), right));\n` });
  const data = (file, right) => ({ [file]: `export const right = ${right};\n` });
  const json = { 'package.json': '{"imports": {"#t/*": "./test/*", "#support": "./test/support/index.mjs"}}\n' };
  for (const [from, file] of [['#t/right.mjs', 'test/right.mjs'], ['./support/index.mjs', 'test/support/index.mjs'], ['#support', 'test/support/index.mjs']]) {
    const out = gives(t, 1, { 'tax.mjs': BROKEN, ...PROOF, ...data(file, 19) }, { base: { ...json, ...rule(from), ...data(file, 18) } });
    assert.match(out, /FAULT +D-01.*test of the owner fails/, from);
  }
});
