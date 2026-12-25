// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The programs inside starter.md: the command of Step 4 takes them out byte for byte, and they are plain Python of the
 * standard library.
 *
 * Usage: node tools/run.mjs -k programs
 * Exit codes: those of the test runner.
 * Limits: needs `sh` and Python 3.9+ on PATH. PowerShell is not run: the test only checks that the command has no sign
 * that PowerShell reads in another way.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { programs, python } from './helpers/python.mjs';
import { exec, project } from './helpers/repo.mjs';
import { blocks, part, read } from './helpers/starter.mjs';

const STARTER = read('starter.md');
const NAMES = ['check', 'orient', 'rules', 'wiki'].map((n) => `.agents/tools/${n}.py`);

function command() {
  const step = part(part(STARTER, '##', 'For the agent'), '###', 'Step 4.');
  const found = blocks(step).find((block) => block.body.includes('starter.md'))?.body;
  assert.ok(found, 'no command in step 4');
  return found.trim();
}

test('the command of step 4 takes the programs out of starter.md byte for byte', (t) => {
  assert.deepEqual(Object.keys(programs()).sort(), NAMES);
  assert.deepEqual(Object.keys(programs(true)).sort(), [...NAMES, '.agents/tools/loop.py'].sort());
  const py = python().join(' ');
  for (const text of [STARTER, STARTER.replaceAll('\n', '\r\n')]) {
    for (const full of [false, true]) {
      const { dir } = project(t, { git: false, files: { 'starter.md': text } });
      const line = command().replace(/^python3\b/, py) + (full ? ' full' : '');
      const done = exec('sh', ['-c', line], { cwd: dir });
      assert.equal(done.code, 0, done.err);
      const want = programs(full);
      assert.deepEqual(done.out.trim().split(/\r?\n/).sort(), Object.keys(want).sort());
      for (const [path, body] of Object.entries(want)) assert.equal(readFileSync(join(dir, path), 'utf8'), body, path);
      assert.equal(existsSync(join(dir, '.agents/tools/loop.py')), full);
    }
  }
});

test('the command of step 4 keeps a file that exists', (t) => {
  const { dir } = project(t, { git: false, files: { 'starter.md': STARTER, '.agents/tools/wiki.py': 'mine\n' } });
  const done = exec('sh', ['-c', command().replace(/^python3\b/, python().join(' '))], { cwd: dir });
  assert.equal(done.code, 0, done.err);
  assert.match(done.out, /kept, exists already: \.agents\/tools\/wiki\.py/);
  assert.equal(readFileSync(join(dir, '.agents/tools/wiki.py'), 'utf8'), 'mine\n');
});

test('the command of step 4 has one form for sh and PowerShell', () => {
  const inside = /^python3 -c "\n([^"]*)\n"$/.exec(command())?.[1];
  assert.ok(inside, 'not one python3 -c with double quotes');
  assert.doesNotMatch(inside, /[$`\\!]/);
});

test('the programs use only the standard library, have no place to fill and compile as Python 3.9', (t) => {
  const STANDARD = ['__future__', 'argparse', 'datetime', 'hashlib', 'json', 'os', 'pathlib', 'posixpath', 're', 'shutil', 'signal',
    'stat', 'subprocess', 'sys', 'tempfile', 'time'];
  const own = ['check', 'loop', 'rules', 'wiki'];
  const all = programs(true);
  for (const [path, body] of Object.entries(all)) {
    const imports = [...body.matchAll(/^\s*(?:from|import)\s+(\w+)/gm)].map((m) => m[1]);
    assert.deepEqual(imports.filter((name) => !STANDARD.includes(name) && !own.includes(name)), [], path);
    assert.match(body, /^from __future__ import annotations$/m, path);
    assert.doesNotMatch(body, /\[\[FILL/, path);
  }
  const [name, ...rest] = python();
  const { dir } = project(t, { git: false, files: all });
  const code = 'import ast, sys\nfor p in sys.argv[1:]:\n    compile(ast.parse(open(p, encoding="utf-8").read(), p, "exec", '
    + 'feature_version=(3, 9)), p, "exec")';
  const done = exec(name, [...rest, '-c', code, ...Object.keys(all)], { cwd: dir });
  assert.equal(done.code, 0, done.err);
});
