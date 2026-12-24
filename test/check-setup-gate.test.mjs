// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * tools/check-setup.mjs proves the push gate of a project in a copy: closed before the check, open after it.
 *
 * Usage: node tools/run.mjs -k check-setup-gate.test.mjs
 * Exit codes: those of the test runner.
 * Limits: needs `sh`, Git and Python 3.9+ on PATH. The projects are small and use the templates of starter.md.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { programs, settings } from './helpers/python.mjs';
import { exec, project, ROOT } from './helpers/repo.mjs';
import { parseTemplates, read } from './helpers/starter.mjs';

const TEMPLATES = parseTemplates(read('starter.md'));
const COMMAND = 'python3 .agents/tools/check.py';
const CHECK_PY = programs()['.agents/tools/check.py'];

/** check.py with a fault put in: before the program looks at its arguments. */
const broken = (line) => {
  const mark = 'def main(argv: list) -> int:\n';
  assert.ok(CHECK_PY.includes(mark));
  return CHECK_PY.replace(mark, `${mark}    ${line}\n`);
};

const files = () => ({
  'AGENTS.md': `# AGENTS.md
## Where to look

| You need | Go to |
| --- | --- |
| What the owner decided | \`docs/dev/decisions.md\` |
| Work in progress | \`docs/dev/specs/\` |

## Commands

- **The check, before every commit:** \`${COMMAND}\`
`,
  ...programs(), '.agents/project.json': settings({ check: 'node --test' }),
  '.githooks/pre-push': TEMPLATES.get('.githooks/pre-push').body,
  'tax.mjs': 'export const tax = (net) => Math.floor((net * 19) / 100);\n',
  'test/rules.test.mjs': `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tax } from '../tax.mjs';
test('tax is rounded down', () => assert.equal(tax(99), 18));
`,
  'docs/dev/decisions.md': `# Decisions\n\n## Tax\n\n- Test: \`tax is rounded down\`
- Proof: in \`tax.mjs\` replace \`Math.floor(\` with \`Math.ceil(\`\n`,
  'docs/dev/specs/TEMPLATE.md': '# Spec: [[FILL: name]]\n',
  '.github/workflows/check.yml': `run: ${COMMAND}\n`,
});

/** Run the tool on a committed project with the changes (null removes a file). */
function check(t, changes = {}, { git = true } = {}) {
  const all = Object.entries({ ...files(), ...changes }).filter(([, content]) => content !== null);
  const p = project(t, { git, files: Object.fromEntries(all) });
  return { ...exec(process.execPath, [join(ROOT, 'tools', 'check-setup.mjs'), p.dir], { cwd: ROOT }), p };
}

test('check-setup proves the gate: closed before the check and open after it, and writes nothing', (t) => {
  const { code, out, p } = check(t);
  assert.equal(code, 0, out);
  assert.match(out, /^ok +gate: closed before the check, open after it$/m);
  assert.equal(p.git('status', '--porcelain'), '');
  assert.equal(p.git('log', '--format=%s'), 'start');
  assert.ok(!existsSync(join(p.dir, '.git', 'agent-check')), 'the record is in the project');
});

test('check-setup gives a note and no fault to a project without the program', (t) => {
  const command = 'node --test';
  const { code, out } = check(t, {
    ...Object.fromEntries(Object.keys(programs()).map((name) => [name, null])), '.agents/project.json': null,
    '.githooks/pre-push': null,
    'AGENTS.md': files()['AGENTS.md'].replace(COMMAND, command), '.github/workflows/check.yml': `run: ${command}\n`,
  });
  assert.equal(code, 0, out);
  assert.match(out, /^note +gate: .*no \.agents\/tools\/check\.py/m);
});

test('check-setup says that the gate is not run without a Git folder', (t) => {
  const { code, out } = check(t, {}, { git: false });
  assert.equal(code, 0, out);
  assert.match(out, /^note +gate: not run/m);
});

test('check-setup reports a gate that is always open', (t) => {
  const open = broken('if argv == ["gate"]: return 0');
  const { code, out } = check(t, { '.agents/tools/check.py': open });
  assert.equal(code, 1, out);
  assert.match(out, /^FAULT +gate: .*before the check/m);
});

test('check-setup reports a gate that stays closed after the check', (t) => {
  const shut = broken('if argv == ["gate"]: return 1');
  const { code, out } = check(t, { '.agents/tools/check.py': shut });
  assert.equal(code, 1, out);
  assert.match(out, /^FAULT +gate: .*after the check/m);
});

test('check-setup reports a missing hook and a hook that does not call the gate', (t) => {
  const hook = '#!/bin/sh\n# python3 .agents/tools/check.py gate\nexit 0\n';
  for (const changes of [{ '.githooks/pre-push': null }, { '.githooks/pre-push': hook }]) {
    const { code, out } = check(t, changes);
    assert.equal(code, 1, out);
    assert.match(out, /^FAULT +gate: .*\.githooks\/pre-push/m);
  }
});
