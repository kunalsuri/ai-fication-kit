// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * For the tests of the loop of a Full project: a project with the programs and the records, plans and roadmaps as text, and
 * agents that are small shell scripts.
 *
 * Usage: setup(t, { files, oneTest, agent, branch, config }) gives { dir, git, commit, write, run, tick, next }.
 * Exit codes: none, this is a module.
 * Limits: needs `sh`, Git and Python 3.9+ on PATH.
 */
import assert from 'node:assert/strict';
import { programs, python, settings } from './python.mjs';
import { exec, project } from './repo.mjs';

export const PY = python();
export const run1 = (dir, tool, args, options = {}) =>
  exec(PY[0], [...PY.slice(1), `.agents/tools/${tool}.py`, ...args], { cwd: dir, ...options });
/** Every fake agent answers the first short test of the loop: can it run commands? */
export const READY = `case $1 in *'loop.py ready'*) ${PY.join(' ')} .agents/tools/loop.py ready; exit ;; esac\n`;
/** An agent command that runs a shell script with the prompt as "$1". */
export const shell = (script) => ['sh', '-c', READY + script, 'agent', '{prompt}'];

/** The fake test tool: the test "x" passes when the file built/x exists. */
export const TESTS = `if [ -f "built/$1" ]; then echo "ok 1 - $1"; else echo "not ok 1 - $1"; exit 1; fi\n`;

export const HEAD = '| Feature | What the user gets | Status | Plan |\n| --- | --- | --- | --- |\n';
export const roadmap = (...rows) => `# Roadmap\n\n${HEAD}${rows.map((r) => `| ${r} |\n`).join('')}`;
export const plan = (status, ...rows) => `# Spec\n\nStatus: ${status}\n\n## Criteria\n\n${rows.map((r) => `${r}\n`).join('')}`;
export const open = (name, text = 'It works') => `- [ ] ${text} (test: ${name})`;
export const done = (name) => `- [x] It works (test: ${name})`;

/** The records of a Full project, so that its lint passes. */
export const RECORDS = {
  'docs/dev/index.md': ['decisions', 'roadmap', 'features', 'layout', 'log'].map((n) => `[${n}](${n}.md)\n`).join(''),
  'docs/dev/decisions.md': '# Decisions\n', 'docs/dev/roadmap.md': roadmap(), 'docs/dev/features.md': '# Features\n',
  'docs/dev/layout.md': '# Layout\n', 'docs/dev/log.md': '# Log\n', 'docs/dev/wiki/README.md': '# Wiki\n',
};
export const finished = `${plan('done', done('x'))}\nReview: passed\n`;

export function setup(t, { files = {}, oneTest = ['sh', './tests.sh', '{name}'], agent = shell('true'), branch = 'work/a', config = {} } = {}) {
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

export const last = (d) => d.out.trimEnd().split('\n').at(-1);
export const P = 'docs/dev/specs';
