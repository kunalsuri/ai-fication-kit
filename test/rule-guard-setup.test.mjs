// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The setup puts the rule guard to work: check.py warns, CI runs the program of the default branch, and the pages say what a
 * red result means. The script of the CI job is run here with `sh`, with a second repository as the host.
 *
 * Usage: node tools/run.mjs -k rule-guard-setup.test.mjs
 * Exit codes: those of the test runner.
 * Limits: GitHub Actions itself is not run. Needs `sh`, `tar`, Git and Python 3.9+ on PATH.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { programs, python, settings } from './helpers/python.mjs';
import { exec, project, ROOT } from './helpers/repo.mjs';
import { fill, parseFullTemplates, parseTemplates, part, read } from './helpers/starter.mjs';

const STARTER = read('starter.md');
const TEMPLATES = parseTemplates(STARTER);
const flat = (text) => text.replace(/\s+/g, ' ');
const step = (number) => flat(part(part(STARTER, '##', 'For the agent'), '###', `Step ${number}.`));
const INSTALL = 'steps that install the language and the project\'s packages, or remove this line';

const ruleTest = (right) => `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tax } from '../tax.mjs';
test('tax is rounded down', () => assert.equal(tax(99), ${right}));
`;
const files = {
  ...programs(), '.agents/project.json': settings({ check: 'node --test' }), '.gitignore': '__pycache__/\n',
  'tax.mjs': 'export const tax = (net) => Math.floor((net * 19) / 100);\n', 'test/rules.test.mjs': ruleTest(18),
  'docs/dev/decisions.md': `# Decisions\n\n## Tax is rounded down\n\n- Why: the tax office\n- Test: \`tax is rounded down\`
- Proof: in \`tax.mjs\` replace \`Math.floor(\` with \`Math.round(\`\n`,
};
const broken = { 'tax.mjs': files['tax.mjs'].replace('floor', 'round'), 'test/rules.test.mjs': ruleTest(19) };

test('check.py warns about a changed or removed rule and its exit code stays the same', (t) => {
  const p = project(t, { files });
  p.git('switch', '-q', '-c', 'work');
  const [name, ...rest] = python();
  const check = () => exec(name, [...rest, '.agents/tools/check.py'], { cwd: p.dir });
  assert.doesNotMatch(check().out, /WARNING|FAULT|not compared/);
  p.write({ 'docs/dev/decisions.md': '# Decisions\n' });
  p.commit();
  const done = check();
  assert.equal(done.code, 0, done.out);
  assert.match(done.out, /FAULT +Tax is rounded down: it is removed[\s\S]*the tax office[\s\S]*WARNING/);
  assert.match(done.out, /passed and recorded/);
  p.git('branch', '-D', 'main');
  assert.equal(check().code, 0, 'it cannot compare');
  p.write({ '.agents/tools/rules.py': 'raise ValueError("broken")\n' });
  assert.equal(check().code, 0, 'the program is broken');
  p.git('rm', '-qf', '.agents/tools/rules.py');
  assert.equal(check().code, 0, 'an older project has no such program');
});

// The job runs on Linux. Here Git Bash on Windows would read "origin/main:.agents" as a list of paths.
const slashes = (path) => path.replaceAll('\\', '/');
const NO_PATHS = { MSYS_NO_PATHCONV: '1', MSYS2_ARG_CONV_EXCL: '*' };

/** The jobs of the CI template: { name: text }. */
function jobs() {
  const text = fill(TEMPLATES.get('.github/workflows/check.yml').body, [['default branch', 'main'], ['default branch', 'main'],
    ['current release', 'v0'], ['current release', 'v0'], [INSTALL, 'x'], [INSTALL, 'x']]);
  return Object.fromEntries(text.split(/^ {2}(?=\w+:$)/m).slice(1).map((job) => [job.split(':')[0], job]));
}

test('the CI job has the history, and runs the program of the default branch on the pull request', (t) => {
  const { check, rules } = jobs();
  assert.match(check, /check\.py/);
  assert.match(rules, /if: github\.event_name == 'pull_request'/);
  assert.match(rules, /fetch-depth: 0/);
  assert.match(rules, /timeout-minutes: 60/, 'more than the 45 minutes of the program');
  const script = rules.slice(rules.indexOf('- run: |\n') + 9).replace(/^ {10}/gm, '').replaceAll('python3', python().join(' '));

  const host = project(t, { files });
  const run = (changes) => {
    const clone = project(t, { git: false });
    exec('git', ['clone', '-q', host.dir, clone.dir]);
    exec('git', ['switch', '-q', '-c', 'work'], { cwd: clone.dir });
    clone.write(changes);
    clone.commit();
    const temp = project(t, { git: false });
    const done = exec('sh', ['-ec', script], { cwd: clone.dir, env: { RUNNER_TEMP: slashes(temp.dir), GITHUB_WORKSPACE: slashes(clone.dir), ...NO_PATHS } });
    return { code: done.code, out: done.out + done.err };
  };
  const harmless = run({ 'a.txt': 'a' });
  assert.equal(harmless.code, 0, harmless.out);
  const lie = { '.agents/tools/rules.py': 'raise SystemExit(0)\n' };
  const caught = run({ ...broken, ...lie });
  assert.equal(caught.code, 1, caught.out);
  assert.match(caught.out, /test of the owner fails/);

  // The pull request of the setup: the default branch does not have the program yet.
  for (const path of Object.keys(files).filter((name) => name !== 'tax.mjs')) host.git('rm', '-q', path);
  host.commit();
  const first = run(files);
  assert.equal(first.code, 0, first.out);
  assert.match(first.out, /no rules yet/);
});

test('starter.md lists the program, runs it in step 6 and explains a red job', () => {
  assert.match(step(4), /\| `\.agents\/tools\/rules\.py` \|/);
  assert.match(step(6), /python3 \.agents\/tools\/rules\.py`.*exit code 0/);
  assert.match(step(8), /red `rules` job.*you can still merge.*new rule/);
  assert.match(step(8), /change the CI file/);
  const agents = flat(TEMPLATES.get('AGENTS.md').body);
  assert.match(part(TEMPLATES.get('AGENTS.md').body, '##', 'Stop and ask'), /rules\.py/);
  assert.match(agents, /says that a rule of the owner is broken, changed or not proven/);
  const ruleset = TEMPLATES.get('.github/rulesets/main.json').body;
  assert.equal(ruleset.match(/"context"/g).length, 1, 'the ruleset must not require the job: the owner chose a warning');
  assert.match(parseFullTemplates(STARTER).get('.agents/README.md').body, /`tools\/rules\.py`/);
});

test('check-setup gives a note and no fault for a project without the program', (t) => {
  const older = { ...files, 'AGENTS.md': `# A\n\n## Where to look\n\n| You need | Go to |\n| --- | --- |
| What the owner decided | \`docs/dev/decisions.md\` |\n| Work in progress | \`docs/dev/specs/\` |

- **The check, before every commit:** \`${python()[0]} .agents/tools/check.py\`\n`,
  'docs/dev/specs/TEMPLATE.md': '# Spec\n', '.githooks/pre-push': TEMPLATES.get('.githooks/pre-push').body,
  '.github/workflows/check.yml': `run: ${python()[0]} .agents/tools/check.py\n` };
  const run = (all) => exec(process.execPath, ['tools/check-setup.mjs', project(t, { files: all }).dir], { cwd: ROOT });
  assert.doesNotMatch(run(older).out, /rules\.py/);
  delete older['.agents/tools/rules.py'];
  const done = run(older);
  assert.equal(done.code, 0, done.out);
  assert.match(done.out, /^note +guard: no \.agents\/tools\/rules\.py/m);
});
