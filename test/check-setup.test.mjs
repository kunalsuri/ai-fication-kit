// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/** Tests for tools/check-setup.mjs, with small projects that look as starter.md leaves them. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { exec, project, ROOT } from './helpers/repo.mjs';
import { checkSetup, ciFiles, decisions, lookTable, names, runsCommand } from '../tools/check-setup.mjs';

const agents = ({ record = 'docs/dev/decisions.md', command = 'node --test', extra = '' } = {}) => `# AGENTS.md
## Where to look

| You need | Go to |
| --- | --- |
| The code | \`src/\` |
| What the owner decided, and why (binding) | \`${record}\` |
| Work in progress | \`docs/dev/specs/\` |
${extra}
## Commands

- **The check, before every commit:** \`${command}\`
`;

const entry = (name = 'tax is rounded down', from = 'Math.floor(', to = 'Math.round(', file = 'src/tax.mjs') => `
## The tax: ${name}

- Said by: owner
- Why: the tax office
- Test: \`${name}\`
- Proof: in \`${file}\` replace \`${from}\` with \`${to}\`
`;

const TEXT_ONLY = '\n## New packages need a yes\n\n- Said by: owner\n- Test: none, because no code can see it\n';
const OPEN = '\n## Open questions\n\n- none\n';

const files = () => ({
  'AGENTS.md': agents(),
  'CLAUDE.md': '@AGENTS.md\r\n',
  'src/tax.mjs': 'export const tax = (net) => Math.floor((net * 19) / 100);\n',
  'test/rules.test.mjs': `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tax } from '../src/tax.mjs';
test('tax is rounded down', () => assert.equal(tax(99), 18));
test('a weak test', () => assert.ok(tax(100)));
`,
  'docs/dev/decisions.md': `# Decisions\n${entry()}${TEXT_ONLY}${OPEN}`,
  'docs/dev/specs/TEMPLATE.md': '# Spec: [[FILL: name]]\n',
  '.github/workflows/check.yml': 'jobs:\n  check:\n    steps:\n      - run: |\n          node --test\n',
});

/** Make the project in a subfolder `app`, apply the changes (null removes a file), and run the tool on it. */
function check(t, changes = {}) {
  const all = Object.entries({ ...files(), ...changes }).filter(([, content]) => content !== null);
  const p = project(t, {
    tools: ['check-setup.mjs'], git: false,
    files: Object.fromEntries(all.map(([name, content]) => [`app/${name}`, content])),
  });
  return { ...p.node('tools/check-setup.mjs', ['app']), app: join(p.dir, 'app') };
}

const decided = (...entries) => ({ 'docs/dev/decisions.md': `# Decisions\n${entries.join('')}` });

test('check-setup accepts a good setup, lists text rules and changes nothing', (t) => {
  const { code, out, app } = check(t);
  assert.equal(code, 0, out);
  for (const name of ['files', 'filled', 'paths', 'ci', 'check', 'rules', 'proof']) {
    assert.match(out, new RegExp(`^ok +${name}:`, 'm'));
  }
  assert.match(out, /only text: "New packages need a yes"/);
  assert.equal(readFileSync(join(app, 'src/tax.mjs'), 'utf8'), files()['src/tax.mjs']);
  assert.deepEqual(readdirSync(app).sort(), ['.github', 'AGENTS.md', 'CLAUDE.md', 'docs', 'src', 'test']);
});

test('check-setup reports missing files and a CLAUDE.md without the import', (t) => {
  const { code, out } = check(t, { 'docs/dev/specs/TEMPLATE.md': null, 'CLAUDE.md': 'Read AGENTS.md\n' });
  assert.equal(code, 1);
  assert.match(out, /^FAULT +files: .*TEMPLATE\.md.*@AGENTS\.md/m);
  const none = check(t, { 'AGENTS.md': null });
  assert.equal(none.code, 1);
  assert.match(none.out, /^FAULT +files: no AGENTS\.md/m);
});

test('check-setup takes the decisions from the table, also a folder with a markdown link', (t) => {
  const { code, out } = check(t, {
    'AGENTS.md': agents({ record: 'docs/adr/' }).replace('`docs/adr/`', '[the records](docs/adr/)'),
    'docs/dev/decisions.md': null,
    'docs/adr/0001-old.md': '# An old record\n\n## Context\n\nText.\n',
    'docs/adr/0002-tax.md': `# Tax\n\n## Decision\n\nRound down.\n\n- Test: \`tax is rounded down\`
- Proof: in \`src/tax.mjs\` replace \`Math.floor(\` with \`Math.ceil(\`\n`,
  });
  assert.equal(code, 0, out);
  assert.match(out, /1 rule entries, 1 with a proof/);
  assert.match(out, /^ok +proof: "Tax":/m, 'one rule in a file keeps the title of the file');
  assert.match(out, /not checked as rules.*An old record/);
});

test('check-setup reports an open FILL place outside the spec template', (t) => {
  const { code, out } = check(t, { '.github/workflows/check.yml': 'run: [[FILL: command]]\n' });
  assert.equal(code, 1);
  assert.match(out, /^FAULT +filled: .*check\.yml/m);
});

test('check-setup reports a project without a CI file', (t) => {
  const { code, out } = check(t, { '.github/workflows/check.yml': null, '.github/workflows/notes.md': 'node --test\n' });
  assert.equal(code, 1);
  assert.match(out, /^FAULT +ci: no CI file of a known host/m);
  assert.match(out, /^ok +proof:/m, 'the other checks still run');
});

test('check-setup accepts the CI file of another host', (t) => {
  const app = files();
  delete app['.github/workflows/check.yml'];
  for (const file of ['.github/workflows/tests.yaml', '.forgejo/workflows/a.yml', '.gitea/workflows/a.yml', '.gitlab-ci.yml',
    '.circleci/config.yml', '.travis.yml', 'Jenkinsfile', 'azure-pipelines.yml', 'bitbucket-pipelines.yml', 'appveyor.yml',
    '.appveyor.yml', '.woodpecker.yml', '.woodpecker/a.yaml', '.drone.yml', '.buildkite/pipeline.yml', '.cirrus.yml',
    '.semaphore/semaphore.yml', 'cloudbuild.yaml']) {
    const { dir } = project(t, { git: false, files: { ...app, [file]: 'script: node --test\n' } });
    assert.deepEqual(ciFiles(dir), [file]);
  }
  const { dir } = project(t, { git: false, files: { ...app, 'lib/.travis.yml': '', '.github/workflows/a.txt': '' } });
  assert.deepEqual(ciFiles(dir), []);
});

test('check-setup finds a CI file that is a link', (t) => {
  const { dir } = project(t, { git: false, files: { 'ci/a.yml': 'script: node --test\n' } });
  try {
    symlinkSync(join(dir, 'ci', 'a.yml'), join(dir, '.gitlab-ci.yml'));
  } catch {
    return t.skip('this system cannot make symbolic links');
  }
  assert.deepEqual(ciFiles(dir), ['.gitlab-ci.yml']);
});

test('check-setup finds the check command in a CI file only as whole words outside a comment', () => {
  for (const text of ['run: npm test', 'run: npm ci && npm test\r\n', '- "npm test"', 'run: |\n  npm test\n', '(npm test)']) {
    assert.equal(runsCommand(text, 'npm test'), true, text);
  }
  for (const text of ['npm test-docs', 'npm test:unit', 'npm tests', 'pnpm test', '  # npm test', '// npm test', 'npm  test']) {
    assert.equal(runsCommand(text, 'npm test'), false, text);
  }
  assert.equal(runsCommand('run: a.b -s . -t .\n', 'a.b -s . -t .'), true);
  assert.equal(runsCommand('run: axb -s . -t .\n', 'a.b -s . -t .'), false);
});

test('check-setup gives a note when no CI file has the check command', (t) => {
  const { code, out } = check(t, { '.github/workflows/check.yml': 'run: deploy the site\n# not node  --testing\n' });
  assert.equal(code, 0, out);
  assert.match(out, /^note +ci: no CI file has the check command.*check\.yml/m);
  assert.doesNotMatch(out, /^ok +ci:/m);
});

test('check-setup reports a path or link in the table that does not exist', (t) => {
  const extra = '| More | `lib/` and [notes](docs/notes%20x.md#top), [web](https://example.com/a) |\n';
  const { code, out } = check(t, { 'AGENTS.md': agents({ extra }) });
  assert.equal(code, 1);
  assert.match(out, /^FAULT +paths: not in the project: lib\/; not in the project: docs\/notes x\.md$/m);
});

test('check-setup faults an absolute path, a path out of the project, and missing decisions', async (t) => {
  const p = project(t, { git: false, files: { 'outside.txt': '', 'app/src/a.mjs': '' } });
  const extra = `| More | \`${join(p.dir, 'app', 'src')}\` and \`../outside.txt\` |\n`;
  p.write({ 'app/AGENTS.md': agents({ extra }).replace('**The check,', 'No check,') });
  const out = [];
  assert.equal(await checkSetup(join(p.dir, 'app'), (line) => out.push(line)), false);
  const all = out.join('\n');
  assert.ok(all.includes(`not in the project: ${join(p.dir, 'app', 'src')}; not in the project: ../outside.txt`), all);
  assert.match(all, /^FAULT +rules: not run/m);
  assert.match(all, /^FAULT +proof: not run/m);
});

test('check-setup reads the table and the decisions as Markdown shows them', (t) => {
  const table = '| You need | Go to |\n| --- | --- |\n| The code | src |\n';
  assert.deepEqual(lookTable(`## Where to look\n${table}\n## Other\n\n${table}`), [['The code', 'src']]);
  assert.deepEqual(lookTable(`${table}\n## Other\n`), [], 'no "Where to look" heading');
  const rule = (name, text) => `\n## ${name}\n\n- Test: \`${name}\`\n- Proof: in \`a\` replace ${text} with \`\`\n`;
  const p = project(t, { git: false, files: {
    'adr/0001.md': `# Two rules\n${rule('one', '` x `')}${rule('two', '`` `x` ``')}`,
  } });
  const { rules } = decisions(join(p.dir, 'adr'));
  assert.deepEqual(rules.map((r) => [r.title, r.proofs[0]?.text]), [['one', ' x '], ['two', '`x`']]);
});

test('check-setup reports a red check and does not run the proofs', (t) => {
  const { code, out } = check(t, { 'AGENTS.md': agents({ command: 'node -e "process.exit(3)"' }) });
  assert.equal(code, 1);
  assert.match(out, /^FAULT +check: exit code 3/m);
  assert.match(out, /^FAULT +proof: .*not run/m);
});

test('check-setup reports a rule whose proof still passes', (t) => {
  const { code, out } = check(t, decided(entry('tax is rounded down', 'net * 19', '19 * net')));
  assert.equal(code, 1);
  assert.match(out, /^FAULT +proof: .*still passes/m);
});

test('check-setup is not satisfied when only the passing tests are named', (t) => {
  const { code, out } = check(t, decided(entry('a weak test')));
  assert.equal(code, 1);
  assert.match(out, /^FAULT +proof: .*does not name the test: a weak test/m);
});

test('check-setup reports a proof text that is not exactly once in its file', (t) => {
  const { code, out } = check(t, {
    'src/twice.txt': 'keep keep\n',
    ...decided(entry('tax is rounded down', 't', 'x'), entry('b', 'absent', 'x'), entry('c', 'keep', 'x', 'src/twice.txt'),
      entry('d', 'a', 'x', 'src/none.mjs'), entry('e', 'net * 19', 'net * 19')),
  });
  assert.equal(code, 1);
  assert.match(out, /is 2 times in src\/twice\.txt/, 'also when the text is at the start of the file');
  assert.match(out, /"The tax: d": src\/none\.mjs is not a file$/m);
  assert.match(out, /"The tax: e": the new text is the same as the old text$/m);
  assert.match(out, /times in src\/tax\.mjs, not once: t$/m);
  assert.match(out, /is 0 times in src\/tax\.mjs/);
});

test('check-setup reports rule entries with a wrong or missing line', (t) => {
  const { code, out } = check(t, decided(
    '\n## No test line\n\n- Said by: owner\n',
    '\n## Wrong form\n\n- Test: `x`\n- Proof: change the floor\n',
    '\n## No reason\n\n- Test: none\n',
  ));
  assert.equal(code, 1);
  assert.match(out, /"No test line": no Test: line/);
  assert.match(out, /"Wrong form": the Proof: line is not in the form/);
  assert.match(out, /"No reason": write "none, because/);
  const text = check(t, decided(TEXT_ONLY));
  assert.equal(text.code, 1);
  assert.match(text.out, /no rule has a Proof: line/);
});

test('check-setup refuses a proof file outside the project', (t) => {
  const p = project(t, {
    tools: ['check-setup.mjs'], git: false,
    files: {
      ...Object.fromEntries(Object.entries(files()).map(([name, content]) => [`app/${name}`, content])),
      'app/docs/dev/decisions.md': entry('tax is rounded down', 'keep', 'gone', '../outside.txt'),
      'outside.txt': 'keep\n',
    },
  });
  const { code, out } = p.node('tools/check-setup.mjs', ['app']);
  assert.equal(code, 1);
  assert.match(out, /outside\.txt is not inside the project/);
  assert.equal(readFileSync(join(p.dir, 'outside.txt'), 'utf8'), 'keep\n');
});

test('check-setup does not write through a link to a file of the project', (t) => {
  const p = project(t, {
    tools: ['check-setup.mjs'], git: false,
    files: Object.fromEntries(Object.entries(files()).map(([name, content]) => [`app/${name}`, content])),
  });
  const source = join(p.dir, 'app', 'src', 'tax.mjs');
  try {
    symlinkSync(source, join(p.dir, 'app', 'src', 'link.mjs'));
    symlinkSync('tax.mjs', join(p.dir, 'app', 'src', 'near.mjs'));
  } catch {
    return t.skip('this system cannot make symbolic links');
  }
  // A relative link stays a link in the copy, so a proof through it works.
  writeFileSync(join(p.dir, 'app', 'docs', 'dev', 'decisions.md'),
    entry('tax is rounded down', 'Math.floor(', 'Math.round(', 'src/link.mjs')
    + entry('tax is rounded down', 'Math.floor(', 'Math.ceil(', 'src/near.mjs').replace('## The tax', '## Near'));
  const { code, out } = p.node('tools/check-setup.mjs', ['app']);
  assert.equal(code, 1);
  assert.match(out, /leaves the copy/);
  assert.match(out, /^ok +proof: "Near: /m);
  assert.equal(readFileSync(source, 'utf8'), files()['src/tax.mjs']);
});

test('check-setup stops a command at the time limit', async () => {
  const { runCommand } = await import('../tools/check-setup.mjs');
  const run = await runCommand('node -e "setInterval(() => {}, 1000)"', ROOT, 200);
  assert.equal(run.late, true);
});

test('check-setup exits 2 for bad usage', (t) => {
  const p = project(t, { tools: ['check-setup.mjs'], git: false, files: { 'a.txt': '' } });
  for (const args of [[], ['none'], ['a.txt'], ['.', '.'], ['--x']]) {
    assert.equal(p.node('tools/check-setup.mjs', args).code, 2, args.join(' '));
  }
});

// The example must hide each fact from its own tests, and the setup with the answers must catch each one.
const EXAMPLE = join(ROOT, 'examples', 'invoice');
const FACTS = [
  ['tax is rounded down for each line', 'src/tax.js', 'Math.floor(', 'Math.round('],
  ['the export keeps its column order', 'src/export.js', 'BRUTTO;RENR', 'RENR;BRUTTO'],
  ['a coupon stops the customer discount', 'src/discount.js', ' && !percent', ''],
];
const RULES = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discountPercent } from '../src/discount.js';
import { exportCsv } from '../src/export.js';
import { createInvoice } from '../src/invoice.js';

test('tax is rounded down for each line', () => {
  const line = { text: 'x', quantity: 1, price: 99 };
  assert.equal(createInvoice({ lines: [line, line, line] }, { id: 1 }).tax, 54);
});
test('the export keeps its column order', () => {
  assert.equal(exportCsv([]), 'BRUTTO;RENR;STEUER;DATUM;KDNR;NETTO\\r\\n');
});
test('a coupon stops the customer discount', () => assert.equal(discountPercent({ discount: 8 }, 'SPRING10'), 10));
`;

test('the example invoice hides each owner fact from its tests, and a rule test catches it', (t) => {
  const p = project(t, { tools: ['check-setup.mjs'], git: false });
  const app = join(p.dir, 'app');
  cpSync(EXAMPLE, app, { recursive: true });
  rmSync(join(app, 'owner-answers.md'));
  assert.equal(existsSync(join(app, 'AGENTS.md')), false);
  for (const [name, file, from, to] of FACTS) {
    const source = readFileSync(join(app, file), 'utf8');
    assert.equal(source.split(from).length, 2, `${from} once in ${file}`);
    writeFileSync(join(app, file), source.replace(from, to));
    const weak = exec(process.execPath, ['--test'], { cwd: app });
    assert.equal(weak.code, 0, `the tests of the example notice: ${name}\n${weak.out}`);
    writeFileSync(join(app, file), source);
  }
  p.write({
    'app/AGENTS.md': agents(),
    'app/test/rules.test.js': RULES,
    'app/docs/dev/specs/TEMPLATE.md': '# Spec\n',
    'app/.github/workflows/check.yml': 'run: node --test\n',
    'app/docs/dev/decisions.md': FACTS.map(([name, file, from, to]) =>
      `## ${name}\n\n- Test: \`${name}\`\n`
      + `- Proof: in \`${file}\` replace \`${from}\` with \`${to || ' '}\`\n`).join('\n'),
  });
  const { code, out } = p.node('tools/check-setup.mjs', ['app']);
  assert.equal(code, 0, out);
  assert.equal(out.match(/^ok +proof:/gm).length, 3);
});

test('another test with a longer or a passing name does not count as the test of the rule', () => {
  assert.equal(names('FAIL: test_rule_two (test_rules.Rules)', 'test_rule'), false);
  assert.equal(names('=== RUN   TestRule\n--- PASS: TestRule (0.00s)\n--- FAIL: TestO (0.00s)', 'TestRule'), false);
  assert.equal(names('--- FAIL: TestRule (0.00s)', 'TestRule'), true);
  assert.equal(names('FAIL: test_rule (test_rules.Rules)', 'test_rule'), true);
  assert.equal(names('test_rule failed', 'test_rule'), true);
  assert.equal(names('not ok 1 - rule \\#2 in C:\\\\x', 'rule #2 in C:\\x'), true, 'TAP escapes');
  assert.equal(names('FAIL: test_rule_two, test_rule', 'test_rule'), true);
  assert.equal(names('FAIL: mytest_rule', 'test_rule'), false);
  assert.equal(names('FAIL: rule2', 'rule'), false);
});

test('the last line counts proven, not proven, text and unchecked entries', async (t) => {
  const { dir } = project(t, { git: false, files: {
    'AGENTS.md': '# A\n\n## Where to look\n\n| You need | Go to |\n| --- | --- |\n'
      + '| What was decided | `d.md` |\n| Work in progress | `specs/` |\n\n'
      + '- **The check, before every commit:** `node --test`\n',
    '.gitlab-ci.yml': 'script: node --test\n',
    'specs/TEMPLATE.md': '# S\n', 'a.mjs': 'export const a = 1;\n',
    'a.test.mjs': "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n"
      + "import { a } from './a.mjs';\ntest('a is one', () => assert.equal(a, 1));\n",
    'd.md': '# D\n\n## One\n\n- Test: `a is one`\n- Proof: in `a.mjs` replace `= 1` with `= 2`\n\n'
      + '## Two\n\n- Test: `no such test`\n\n## Three\n\n- Test: none, because it is a wish\n\n## Four\n\nOnly a sentence.\n',
  } });
  const out = [];
  assert.equal(await checkSetup(dir, (line) => out.push(line)), true);
  assert.equal(out.at(-1), 'result: 1 rule proven, 1 with a test that is not proven, 1 only text, '
    + '1 entry not checked');
});
