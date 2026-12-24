// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/** Tests for tools/mutate.mjs, each with a tiny project of one tool and one test. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { parseDiff, places, TESTS } from '../tools/mutate.mjs';
import { programs, python } from './helpers/python.mjs';
import { cleanEnv, project, ROOT } from './helpers/repo.mjs';

const BIG = '// tiny\nexport const isBig = (n) => n > 10;\n';
const testOf = (body, tool = 'tiny') => "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n"
  + `import * as m from '../tools/${tool}.mjs';\ntest('t', () => {\n${body}\n});\n`;
const WEAK = testOf('assert.equal(m.isBig(100), true);');
const STRONG = testOf('assert.equal(m.isBig(11), true); assert.equal(m.isBig(10), false);');

/** A tiny project and a temp folder of its own, so that a test can see what the tool leaves behind. */
function make(t, files, options = {}) {
  const p = project(t, { tools: ['mutate.mjs'], files, ...options });
  const tmp = project(t, { git: false }).dir;
  const env = cleanEnv({ TMPDIR: tmp, TMP: tmp, TEMP: tmp });
  const start = (args, extra = {}) => spawn(process.execPath, [join(p.dir, 'tools', 'mutate.mjs'), ...args],
    { cwd: p.dir, env: { ...env, ...extra } });
  const run = (args, extra) => new Promise((done) => {
    const child = start(args, extra);
    let out = '';
    let err = '';
    child.stdout.on('data', (data) => { out += data; });
    child.stderr.on('data', (data) => { err += data; });
    child.on('close', (code) => done({ code, out, err }));
  });
  return { ...p, tmp, start, run };
}
const tiny = (t, check, tool = BIG) => make(t, { 'tools/tiny.mjs': tool, 'test/tiny.test.mjs': check });

test('places leaves out strings, comments and regular expressions', () => {
  const js = ['#!/usr/bin/env node', '// a > b', '/* a && b */', "const s = 'a > b' + \"c && d\" + `e ${f > 1} g`;",
    'const r = /a > b/.test(s);', 'const q = () => { return /x || y/; };', 'const z = a < b;'].join('\n');
  assert.deepEqual(places(js, 'js').map((p) => [p.line, p.old.trim()]), [[6, 'return /x || y/;'], [7, '<']]);
  const py = '# a == b\ns = "x and y"\nd = """\nif a or b\n"""\nok = a or b\n';
  assert.deepEqual(places(py, 'py').map((p) => [p.line, p.old, p.new]), [[6, ' or ', ' and ']]);
});

test('places leaves out lines that give noise', () => {
  const js = ['if (realpathSync(process.argv[1]) === SELF) main();', "return null;", "return [];", "return '';",
    "console.log('usage: x', 1);", 'return a;'].join('\n');
  assert.deepEqual(places(js, 'js').map((p) => p.line), [6]);
  const py = 'if __name__ == "__main__":\n    return None\n    return ""\n    return {}\n';
  assert.deepEqual(places(py, 'py'), []);
});

test('parseDiff gives the added and changed lines of each file', () => {
  const diff = ['diff --git a/tools/a.mjs b/tools/a.mjs', '--- a/tools/a.mjs', '+++ b/tools/a.mjs', '@@ -1 +1,2 @@',
    '-x', '+y', '+++ z', '@@ -9,2 +8,0 @@ f', 'diff --git a/starter.md b/starter.md', '--- a/starter.md',
    '+++ b/starter.md', '@@ -5,0 +6 @@'].join('\n');
  const found = [...parseDiff(diff)].map(([file, set]) => [file, [...set]]);
  assert.deepEqual(found, [['tools/a.mjs', [1, 2]], ['starter.md', [6]]]);
});

test('each program of the kit has its tests in the table', () => {
  const tools = readdirSync(join(ROOT, 'tools')).filter((n) => n.endsWith('.mjs')).map((n) => `tools/${n}`);
  assert.deepEqual(Object.keys(TESTS).sort(), [...tools, ...Object.keys(programs(true))].sort());
  for (const [program, files] of Object.entries(TESTS)) {
    assert.ok(files.some((name) => existsSync(join(ROOT, 'test', name))), `no test file for ${program}`);
  }
});

describe('the tool', { concurrency: true }, () => {
  test('a weak test misses a fault; the project and the temp folder stay as they were', async (t) => {
    const p = tiny(t, WEAK);
    const { code, out, err } = await p.run(['tools/tiny.mjs']);
    assert.equal(code, 1, out + err);
    assert.match(out, /^missed {2}tools\/tiny\.mjs:2 {2}«>» -> «>=» {2}\| export const isBig = \(n\) => n > 10;$/m);
    assert.match(out, /^tools\/tiny\.mjs: 0 caught, 1 missed, 0 not valid, 1 of 1 places tried$/m);
    assert.equal(readFileSync(join(p.dir, 'tools', 'tiny.mjs'), 'utf8'), BIG);
    assert.equal(p.git('status', '--porcelain', '--untracked-files=all'), '');
    assert.deepEqual(readdirSync(p.tmp), []);
  });

  test('a strong test sees the fault; the same seed gives the same places', async (t) => {
    const p = tiny(t, STRONG);
    const strong = await p.run(['tools/tiny.mjs']);
    assert.equal(strong.code, 0, strong.out + strong.err);
    assert.match(strong.out, /1 caught, 0 missed/);
    const many = ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => `export const ${n} = (x) => x > 5;`).join('\n');
    const q = tiny(t, testOf(''), many);
    const args = ['tools/tiny.mjs', '--max', '2', '--seed', '7'];
    const [first, second] = [await q.run(args), await q.run(args)];
    assert.match(first.out, /0 caught, 2 missed, 0 not valid, 2 of 6 places tried/);
    assert.equal(second.out, first.out);
  });

  test('tests that are red without a fault, bad usage and no place give exit code 2', async (t) => {
    const red = tiny(t, testOf("assert.fail('always red here');"));
    const done = await red.run(['tools/tiny.mjs']);
    assert.equal(done.code, 2, done.out);
    assert.match(done.err, /red without a fault/);
    assert.match(done.err, /always red here/);
    assert.deepEqual(readdirSync(red.tmp), []);
    const p = make(t, { 'tools/tiny.mjs': 'export const x = "a";\n', 'test/tiny.test.mjs': testOf(''),
      'tools/alone.mjs': BIG });
    const one = 'tools/tiny.mjs';
    const bad = [[], ['--max', '0', one], ['--max', 'x', one], ['--seed', 'x', one], ['--what'],
      ['tools/none.mjs'], ['.agents/tools/none.py'], ['../x.mjs'], ['tools/alone.mjs'],
      ['--changed', 'no-such-ref'], ['tools/tiny.mjs']];
    const results = await Promise.all(bad.map((args) => p.run(args)));
    results.forEach((result, i) => assert.equal(result.code, 2, `${bad[i].join(' ')}: ${result.out}${result.err}`));
    const mixed = tiny(t, testOf('assert.equal(m.f(1), 1);'), 'export const f = (a, b, c) => a ?? b ?? c;\n');
    const invalid = await mixed.run([one]); // JavaScript does not mix && and ?? without brackets
    assert.match(invalid.out, /0 caught, 0 missed, 2 not valid/);
    assert.equal(invalid.code, 2, invalid.err);
  });

  test('--changed takes only the changed lines, also of new tools', async (t) => {
    const two = `${BIG}export const isSmall = (n) => n < 3;\n`;
    const check = testOf('assert.equal(m.isBig(100), true); assert.equal(m.isSmall(0), true);');
    const p = tiny(t, check, two);
    const none = await p.run(['--changed']);
    assert.equal(none.code, 2, none.out + none.err);
    assert.match(none.err, /nothing ran/);
    p.git('checkout', '-q', '-b', 'work');
    p.write({ 'tools/tiny.mjs': two.replace('n < 3', 'n < 4') });
    p.commit();
    p.git('checkout', '-q', 'main'); // main goes on: its change of line 2 is not a change of this branch
    p.write({ 'tools/tiny.mjs': two.replace('n > 10', 'n > 12') });
    p.commit();
    p.git('checkout', '-q', 'work');
    p.write({ 'tools/extra.mjs': 'export const f = (n) => n > 2;\n',
      'test/extra.test.mjs': testOf('assert.equal(m.f(9), true);', 'extra') });
    utimesSync(join(p.dir, 'tools', 'mutate.mjs'), 1e9, 1e9); // git would write the new time into its index
    const index = () => readFileSync(join(p.dir, '.git', 'index'));
    const before = index();
    const { code, out, err } = await p.run(['--changed', 'main']);
    assert.deepEqual(index(), before);
    assert.equal(code, 1, out + err);
    assert.deepEqual(out.match(/^missed {2}\S+/gm), ['missed  tools/extra.mjs:1', 'missed  tools/tiny.mjs:3']);
  });

  test('a fault that makes a loop without end stops at the time limit and counts as caught', async (t) => {
    const loop = 'export function count(n) {\n  let i = 2;\n  while (i !== n) i = i + 1;\n  return i;\n}\n';
    const p = tiny(t, testOf('assert.equal(m.count(5), 5);'), loop);
    const { code, out, err } = await p.run(['tools/tiny.mjs'], { AIKIT_MUTATE_LIMIT_MS: '1500' });
    assert.match(out, /^tools\/tiny\.mjs: 4 caught \([1-4] at the time limit\), 0 missed, /m, out + err);
    assert.equal(code, 0);
  });

  test('a signal stops the tool and removes the copies', { skip: process.platform === 'win32' }, async (t) => {
    const slow = "test('slow', () => new Promise((r) => setTimeout(r, 60000)));\n";
    const p = tiny(t, `import { test } from 'node:test';\n${slow}`);
    const child = p.start(['tools/tiny.mjs']);
    const ended = new Promise((done) => child.on('close', done));
    while (!readdirSync(p.tmp).length) await new Promise((r) => setTimeout(r, 20));
    child.kill('SIGTERM');
    assert.equal(await ended, 130);
    assert.deepEqual(readdirSync(p.tmp), []);
  });

  test('a Python program inside starter.md is changed too, with the line of starter.md', async (t) => {
    const starter = ['# x', '', '### `.agents/tools/loop.py`', '', 'Text a > b.', '', '```python', 'import sys',
      'print(int(sys.argv[1]) > 10)', '```', ''].join('\n');
    const check = [
      "import { test } from 'node:test';", "import assert from 'node:assert/strict';",
      "import { spawnSync } from 'node:child_process';", "import { readFileSync } from 'node:fs';",
      "const code = readFileSync('starter.md', 'utf8').split('```python\\n')[1].split('```')[0];",
      "test('t', () => {",
      `  const [name, ...rest] = ${JSON.stringify(python())};`,
      "  const done = spawnSync(name, [...rest, '-c', code, '100'], { encoding: 'utf8' });",
      "  assert.equal(done.stdout.trim(), 'True');", '});', ''].join('\n');
    const p = make(t, { 'starter.md': starter, 'test/loop.test.mjs': check });
    const { code, out, err } = await p.run(['.agents/tools/loop.py']);
    assert.equal(code, 1, out + err);
    assert.match(out, /^missed {2}\.agents\/tools\/loop\.py:9 {2}«>» -> «>=»/m);
    assert.match(out, /1 missed/);
    assert.equal(readFileSync(join(p.dir, 'starter.md'), 'utf8'), starter);
  });
});
