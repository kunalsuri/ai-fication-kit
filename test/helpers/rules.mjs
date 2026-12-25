// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * For the tests of `.agents/tools/rules.py`: a small project with one rule, and a branch that changes something.
 *
 * Usage: gives(t, 1, { 'tax.mjs': '...' }) commits the change on a branch, runs the program, and compares the exit code.
 * Exit codes: none, this is a module.
 * Limits: needs Git and Python 3.9+ on PATH.
 */
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { programs, python, settings } from './python.mjs';
import { exec, project } from './repo.mjs';

export const PYTHON = python().join(' ');
export const TAX = 'export const tax = (net) => Math.floor((net * 19) / 100);\n';
export const ruleTest = (right = 18, name = 'tax is rounded down') => `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tax } from '../tax.mjs';
test('${name}', () => assert.equal(tax(99), ${right}));
`;
export const entry = ({ id = 'D-01', title = 'Tax is rounded down', why = 'The tax office wants it', name = 'tax is rounded down',
  proof = 'in `tax.mjs` replace `Math.floor(` with `Math.round(`' } = {}) => `## ${id}: ${title}

- Said by: Maria, 2026-12-25
- Why: ${why}
- Where: \`tax.mjs\`, tax
- Test: \`${name}\`
${proof ? `- Proof: ${proof}\n` : ''}`;
export const book = (entries = [entry()], status = 'accepted') => `# Decisions

| ID | Status | Decision |
| --- | --- | --- |
| D-01 | ${status} | Tax is rounded down |

${entries.join('\n')}
## Open questions

- none
`;
export const DECISIONS = 'docs/dev/decisions.md';
export const RULES = 'test/rules.test.mjs';

export const files = () => ({
  ...programs(), '.agents/project.json': settings({ check: 'node --test' }), '.gitignore': '__pycache__/\n',
  'tax.mjs': TAX, [RULES]: ruleTest(), [DECISIONS]: book(),
});

/** A project whose default branch has the files. Then a branch with the changes: null removes a file. */
export function branch(t, changes = {}, { base = {} } = {}) {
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

export function guard(p, args = [], cwd = p.dir) {
  const [name, ...rest] = python();
  const done = exec(name, [...rest, join(p.dir, '.agents/tools/rules.py'), ...args], { cwd });
  return { code: done.code, out: done.out + done.err };
}

/** Run the program on a branch with the changes and compare the exit code. */
export function gives(t, code, changes, options) {
  const done = guard(branch(t, changes, options));
  assert.equal(done.code, code, done.out);
  return done.out;
}
