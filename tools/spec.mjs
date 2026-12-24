#!/usr/bin/env node
// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Run the test that each criterion of a spec names. A criterion is one line:
 * `- [ ] text (test: a.test.mjs)`. A criterion without a test is "by hand" and is never changed.
 *
 * Usage: node tools/spec.mjs <spec> [--write]
 *   --write  Tick each criterion whose test passes. Untick each one whose test fails or does not exist.
 *            Only the character in the box changes.
 * Exit codes: 0 all named tests pass; 1 a test fails or does not exist; 2 bad usage, no criteria, or no runner.
 * Limits: the tool runs `tools/run.mjs --quiet -k <name>`, once for each name. A pass shows that the test passed,
 *   not that the test checks what the criterion says. Lines in fenced code blocks are not criteria.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const BOX = /^((?:\uFEFF)?\s*[-*] \[)([ xX])(\] )(.*)$/;

/** The criteria of a spec text: { line (from 0), text, tests }. */
export function criteria(text) {
  const found = [];
  let fence = ''; // the mark that opened the current code block
  text.split('\n').forEach((raw, line) => {
    const clean = raw.replace(/\r$/, '');
    const [, mark, after] = /^\s*(`{3,}(?=[^`]*$)|~{3,})(.*)$/.exec(clean) ?? [];
    if (mark && !fence) fence = mark;
    else if (mark?.startsWith(fence) && !after.trim()) fence = '';
    const box = !fence && BOX.exec(clean);
    if (!box) return;
    const marker = /\(test: ([^)]+)\)\s*$/.exec(box[4]);
    const tests = marker ? marker[1].split(',').map((name) => name.trim().replaceAll('`', '')).filter(Boolean) : [];
    found.push({ line, text: box[4].trim(), tests });
  });
  return found;
}

/** Run one test name. Returns { result: 'pass' | 'FAIL' | 'no such test', output }. */
function runTest(root, name) {
  if (!existsSync(join(root, 'test', name.replace(/^test\//, '')))) return { result: 'no such test', output: '' };
  const done = spawnSync(process.execPath, [join(root, 'tools', 'run.mjs'), '--quiet', '-k', name],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { result: done.status === 0 ? 'pass' : 'FAIL', output: `${done.stdout ?? ''}${done.stderr ?? ''}` };
}

/** Set the boxes. `marks` maps a line number to true (tick) or false. All other bytes stay. */
export function tick(path, marks) {
  // latin1 keeps each byte as it is, also bytes that are not valid UTF-8.
  const lines = readFileSync(path, 'latin1').split('\n');
  for (const [line, passed] of marks) {
    const bom = line === 0 && lines[0].startsWith('\u00ef\u00bb\u00bf') ? 3 : 0;
    const match = /^(\s*[-*] \[)([ xX])\]/.exec(lines[line].slice(bom));
    if (!match || (match[2] !== ' ') === passed) continue;
    const at = bom + match[1].length;
    lines[line] = `${lines[line].slice(0, at)}${passed ? 'x' : ' '}${lines[line].slice(at + 1)}`;
  }
  writeFileSync(path, lines.join('\n'), 'latin1');
}

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exitCode = 2;
}

function main(args) {
  const write = args.includes('--write');
  const rest = args.filter((arg) => arg !== '--write');
  if (rest.length !== 1 || rest[0].startsWith('-')) return fail('usage: node tools/spec.mjs <spec> [--write]');
  let path = resolve(rest[0]);
  if (!existsSync(path)) path = resolve(ROOT, rest[0]);
  if (!existsSync(path) || !statSync(path).isFile()) return fail(`spec: no such file: ${rest[0]}`);
  const list = criteria(readFileSync(path, 'utf8'));
  if (!list.length) return fail(`spec: no criteria in ${rest[0]}`);
  if (list.some((c) => c.tests.length) && !existsSync(join(ROOT, 'tools', 'run.mjs'))) {
    return fail('spec: tools/run.mjs is not there, so no test can run');
  }
  const runs = new Map();
  const marks = new Map();
  let passed = 0;
  let byHand = 0;
  for (const { line, text, tests } of list) {
    if (!tests.length) {
      byHand += 1;
      process.stdout.write(`by hand       ${text}\n`);
      continue;
    }
    const results = tests.map((name) => {
      if (!runs.has(name)) {
        const run = runTest(ROOT, name);
        runs.set(name, run.result);
        if (run.result === 'FAIL') {
          process.stdout.write(`--- ${name}\n${run.output.trimEnd().split('\n').slice(-20).join('\n')}\n---\n`);
        }
      }
      return runs.get(name);
    });
    const result = ['no such test', 'FAIL'].find((r) => results.includes(r)) ?? 'pass';
    if (result === 'pass') passed += 1;
    marks.set(line, result === 'pass');
    process.stdout.write(`${result.padEnd(14)}${text}\n`);
  }
  if (write) tick(path, marks);
  process.stdout.write(`${passed}/${marks.size} named criteria pass, ${byHand} by hand\n`);
  process.exitCode = passed === marks.size ? 0 : 1;
}

const direct = () => {
  try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; }
};
if (direct()) main(process.argv.slice(2));
