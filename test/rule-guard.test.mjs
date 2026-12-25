// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * `.agents/tools/rules.py`, which starter.md puts into a project, sees when a branch breaks, changes or removes a rule of the
 * owner, also when the branch changes the rule test to match. The template is run in small projects with a real Git.
 *
 * Usage: node tools/run.mjs -k rule-guard.test.mjs
 * Exit codes: those of the test runner.
 * Limits: needs `sh`, Git and Python 3.9+ on PATH. The test tools are `node --test` and unittest only.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { programs, python, settings } from './helpers/python.mjs';
import { exec, project } from './helpers/repo.mjs';

const PYTHON = python().join(' ');
const TAX = 'export const tax = (net) => Math.floor((net * 19) / 100);\n';
const ruleTest = (right = 18, name = 'tax is rounded down') => `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tax } from '../tax.mjs';
test('${name}', () => assert.equal(tax(99), ${right}));
`;
const entry = ({ id = 'D-01', title = 'Tax is rounded down', why = 'The tax office wants it', name = 'tax is rounded down',
  proof = 'in `tax.mjs` replace `Math.floor(` with `Math.round(`' } = {}) => `## ${id}: ${title}

- Said by: Maria, 2026-12-25
- Why: ${why}
- Where: \`tax.mjs\`, tax
- Test: \`${name}\`
${proof ? `- Proof: ${proof}\n` : ''}`;
const book = (entries = [entry()], status = 'accepted') => `# Decisions

| ID | Status | Decision |
| --- | --- | --- |
| D-01 | ${status} | Tax is rounded down |

${entries.join('\n')}
## Open questions

- none
`;
const DECISIONS = 'docs/dev/decisions.md';
const RULES = 'test/rules.test.mjs';

const files = () => ({
  ...programs(), '.agents/project.json': settings({ check: 'node --test' }), '.gitignore': '__pycache__/\n',
  'tax.mjs': TAX, [RULES]: ruleTest(), [DECISIONS]: book(),
});

/** A project whose default branch has the files. Then a branch with the changes: null removes a file. */
function branch(t, changes = {}, { base = {} } = {}) {
  const kept = Object.entries({ ...files(), ...base }).filter(([, text]) => text !== null);
  const p = project(t, { files: Object.fromEntries(kept) });
  p.git('switch', '-q', '-c', 'work');
  for (const [path, text] of Object.entries(changes)) {
    if (text === null) rmSync(join(p.dir, path), { recursive: true });
    else p.write({ [path]: text });
  }
  p.commit('work');
  return p;
}

function guard(p, args = [], cwd = p.dir) {
  const [name, ...rest] = python();
  const done = exec(name, [...rest, join(p.dir, '.agents/tools/rules.py'), ...args], { cwd });
  return { code: done.code, out: done.out + done.err };
}

/** Run the program on a branch with the changes and compare the exit code. */
function gives(t, code, changes, options) {
  const done = guard(branch(t, changes, options));
  assert.equal(done.code, code, done.out);
  return done.out;
}

test('a change that keeps each rule passes, also with another file of tests', (t) => {
  const out = gives(t, 0, { 'tax.mjs': `// tidy\n${TAX}`, 'test/new.test.mjs': ruleTest(18, 'more') });
  assert.match(out, /^ok +D-01: Tax is rounded down/m);
  assert.doesNotMatch(out, /FAULT/);
});

test('a broken rule is found when the branch changes or deletes its test, with the reason of the owner', (t) => {
  const broken = { 'tax.mjs': TAX.replace('floor', 'round') };
  for (const rules of [ruleTest(19), null]) {
    const out = gives(t, 1, { ...broken, [RULES]: rules, 'test/other.test.mjs': ruleTest(19, 'other') });
    assert.match(out, /^FAULT +D-01: Tax is rounded down: .*test of the owner fails/m);
    assert.match(out, /The tax office wants it/);
  }
});

test('a rule test that is made weak is found, also when the code is still right', (t) => {
  const out = gives(t, 1, { [RULES]: ruleTest().replace('assert.equal(tax(99), 18)', 'assert.ok(true)') });
  assert.match(out, /^FAULT +D-01: .*does not protect/m);
  gives(t, 1, { [RULES]: ruleTest().replace("down', ()", "down', { skip: true }, ()") });
});

test('a removed test, a removed decision and a changed decision are found', (t) => {
  const other = { 'test/other.test.mjs': ruleTest(18, 'other') };
  assert.match(gives(t, 1, { [RULES]: null, ...other }), /FAULT +D-01.*test .*is gone/);
  assert.match(gives(t, 1, { [DECISIONS]: null }), /FAULT +D-01.*removed from the decisions/);
  assert.match(gives(t, 1, { [DECISIONS]: '# Decisions\n' }), /FAULT +D-01.*removed from the decisions/);
  assert.match(gives(t, 1, { [DECISIONS]: book([entry({ why: 'No idea' })]) }), /FAULT +D-01.*text .*changed/);
  assert.match(gives(t, 1, { [DECISIONS]: book([entry()], 'superseded') }), /FAULT +D-01.*superseded/);
  // An entry in a code block is an example.
  assert.match(gives(t, 1, { [DECISIONS]: `# Decisions\n\n\`\`\`\n${entry()}\`\`\`\n` }), /removed from the decisions/);
});

test('a rule that is only text is compared too', (t) => {
  const text = (why) => ({ [DECISIONS]: book([entry(), entry({ id: 'D-02', title: 'Ask first', why, name: 'none, because it is text', proof: '' })]) });
  assert.match(gives(t, 1, text('b'), { base: text('a') }), /FAULT +D-02: Ask first.*changed/);
  assert.match(gives(t, 0, {}, { base: text('a') }), /only text: D-02: Ask first/);
});

test('a check command that no longer runs the rule tests is found', (t) => {
  const out = gives(t, 1, { '.agents/project.json': settings({ check: 'true' }) });
  assert.match(out, /FAULT +.*check command/);
  // The command is the same, but the script behind it runs nothing now.
  const script = (line) => ({ 'check.sh': `${line}\n` });
  const base = { ...script('node --test'), '.agents/project.json': settings({ check: 'sh check.sh' }) };
  assert.match(gives(t, 1, script('exit 0'), { base }), /FAULT +D-01.*does not protect/);
  gives(t, 0, {}, { base });
});

test('moved code passes with a corrected Proof: line, and not with one that breaks nothing', (t) => {
  const moved = { 'tax.mjs': "export { tax } from './lib.mjs';\n", 'lib.mjs': TAX };
  const proof = (text) => ({ [DECISIONS]: book([entry({ proof: text })]) });
  gives(t, 0, { ...moved, ...proof('in `lib.mjs` replace `Math.floor(` with `Math.round(`') });
  assert.match(gives(t, 1, moved), /FAULT +D-01.*0 times in tax\.mjs.*Proof:/);
  assert.match(gives(t, 1, { ...moved, ...proof('in `lib.mjs` replace `export` with ` export`') }), /FAULT +D-01.*does not protect/);
  assert.match(gives(t, 1, { ...moved, ...proof('') }), /FAULT +D-01.*Proof: line/);
});

test('a new rule needs a proof that works', (t) => {
  const more = (options, name = 'no tax is zero') => ({
    [DECISIONS]: book([entry(), entry({ id: 'D-02', title: 'No tax', name: 'no tax is zero', ...options })]),
    [RULES]: `${ruleTest()}test('${name}', () => assert.equal(tax(0), 0));\n`,
  });
  const good = 'in `tax.mjs` replace `/ 100` with `/ 100 + 1`';
  assert.match(gives(t, 0, more({ proof: good })), /^ok +D-02: No tax/m);
  assert.match(gives(t, 1, more({ proof: '' })), /FAULT +D-02: No tax.*Proof: line/);
  assert.match(gives(t, 1, more({ proof: 'in `tax.mjs` replace `Math.floor(` with `Math.ceil(`' })), /FAULT +D-02.*does not protect|FAULT +D-02.*not name/);
  assert.match(gives(t, 1, more({ proof: good }, 'another name')), /FAULT +D-02.*no file of tests/);
});

test('it never passes when it cannot compare', (t) => {
  const p = branch(t);
  p.git('branch', '-D', 'main');
  assert.equal(guard(p).code, 2);
  assert.match(guard(p).out, /main/);

  const from = branch(t);
  const url = `file://${from.dir.replaceAll('\\', '/').replace(/^(?=[A-Za-z]:)/, '/')}`;
  const shallow = project(t, { git: false });
  exec('git', ['clone', '-q', '--depth', '1', '--no-single-branch', '-b', 'work', url, shallow.dir]);
  const done = guard(shallow);
  assert.equal(done.code, 2, done.out);
  assert.match(done.out, /history/);

  const plain = project(t, { git: false, files: files() });
  assert.equal(guard(plain).code, 2);
  assert.equal(guard(branch(t), ['--minutes', '0']).code, 2, 'the time was over, so nothing was shown');
});

test('in the first setup it says that there is nothing to compare, and proves the new rules', (t) => {
  const base = { [DECISIONS]: null, [RULES]: null, '.agents': null };
  const none = Object.fromEntries(Object.keys(files()).filter((path) => path !== 'tax.mjs').map((path) => [path, null]));
  const out = gives(t, 0, files(), { base: { ...base, ...none } });
  assert.match(out, /main has no rules yet/);
  assert.match(out, /^ok +D-01/m);
  gives(t, 1, { ...files(), [RULES]: ruleTest().replace('assert.equal(tax(99), 18)', 'assert.ok(1)') }, { base: none });
});

test('it reads a folder of decisions, works for unittest, and changes nothing in the project', (t) => {
  const made = JSON.parse(settings({ check: `${PYTHON} -m unittest discover -s tests` }));
  const unit = (right) => `import unittest\n\nfrom tax import tax\n\n\nclass Rules(unittest.TestCase):\n    def test_tax_down(self):\n        self.assertEqual(tax(99), ${right})\n`;
  const code = 'def tax(net):\n    return net * 19 // 100\n';
  const base = {
    'tax.mjs': null, [RULES]: null, [DECISIONS]: null, 'tax.py': code, 'tests/test_rules.py': unit(18),
    '.agents/project.json': JSON.stringify({ ...made, decisions: 'docs/adr', specs: 'docs/specs' }),
    'docs/adr/template.md': '# Title\n\n- Test: `x`\n',
    'docs/adr/0001-tax.md': '# Round tax down\n\n- Why: the tax office\n- Test: `test_tax_down`\n- Proof: in `tax.py` replace `// 100` with `// 100 + 1`\n',
  };
  const p = branch(t, { 'note.txt': 'x\n' }, { base });
  p.write({ 'tax.py': `${code}# not committed\n` });
  const before = p.git('status', '--porcelain', '--ignored');
  const done = guard(p);
  assert.equal(done.code, 0, done.out);
  assert.match(done.out, /^ok +Round tax down/m);
  assert.equal(p.git('status', '--porcelain', '--ignored'), before);
  assert.equal(readFileSync(join(p.dir, 'tax.py'), 'utf8'), `${code}# not committed\n`);
  assert.match(gives(t, 1, { 'tax.py': code.replace('// 100', '// 100 + 1'), 'tests/test_rules.py': unit(19) }, { base }), /FAULT +Round tax down/);
});

test('a copy of the program outside the project uses its own settings', (t) => {
  // CI takes the program of the default branch. The branch must not choose what it is compared with.
  const p = branch(t, { 'tax.mjs': TAX.replace('floor', 'round'), [RULES]: ruleTest(19),
    '.agents/project.json': settings({ main: 'work' }), '.agents/tools/rules.py': 'raise SystemExit(0)\n' });
  const safe = project(t, { git: false, files: Object.fromEntries(Object.entries(files()).filter(([path]) => path.startsWith('.agents/'))) });
  const done = guard(safe, [p.dir]);
  assert.equal(done.code, 1, done.out);
  assert.match(done.out, /D-01.*test of the owner fails/);
  assert.match(done.out, /note.*\.agents\/tools\/rules\.py/);
});

test('a rule test in a file of the program is not taken as protection', (t) => {
  // Putting the old program back would hide the change.
  const both = (word) => ({ [RULES]: null, 'tax.mjs': `${TAX.replace('floor', word)}import assert from 'node:assert/strict';
import { test } from 'node:test';\ntest('tax is rounded down', () => assert.equal(tax(99), 18));\n` });
  assert.match(gives(t, 1, {}, { base: both('floor') }), /FAULT +D-01.*no file of tests/);
});

test('changes only compares, and runs no test', (t) => {
  const p = branch(t, { 'tax.mjs': 'broken(' });
  assert.equal(guard(p, ['changes']).code, 0);
  renameSync(join(p.dir, RULES), join(p.dir, 'gone.txt'));
  const done = guard(p, ['changes']);
  assert.equal(done.code, 1, done.out);
  assert.match(done.out, /is gone/);
  assert.ok(existsSync(join(p.dir, 'gone.txt')));
  writeFileSync(join(p.dir, 'gone.txt'), '');
  assert.equal(guard(p, ['nonsense', 'more']).code, 2);
});
