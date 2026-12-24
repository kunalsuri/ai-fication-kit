#!/usr/bin/env node
// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Show where the project stands, in at most 20 lines: branch and commit, changed files, whether this exact tree
 * passed the tests, progress of each spec in docs/dev/specs/, and the last lines of docs/dev/log.md.
 *
 * Usage: node tools/orient.mjs
 * Exit code: always 0.
 * Limits: a line is at most 160 characters. At most 5 changed files are named. Specs that do not fit are counted.
 *   The test state comes from tested() in tools/run.mjs. Without it the state is unknown.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const MAX_LINES = 20;
const WIDTH = 160;

/** One printable line of at most 160 characters. */
export function cut(text) {
  const plain = text.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').trim();
  return plain.length > WIDTH ? `${plain.slice(0, WIDTH - 1)}…` : plain;
}

const read = (path) => { try { return readFileSync(path, 'utf8'); } catch { return ''; } };

function git(root, ...args) {
  const done = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return done.status === 0 ? done.stdout : null;
}

/** The lines for the branch and the changed files. */
export function gitLines(root) {
  const status = git(root, 'status', '--porcelain', '-z', '--untracked-files=all');
  if (status === null) return ['branch: unknown (no Git)'];
  const branch = git(root, 'symbolic-ref', '--short', '-q', 'HEAD')?.trim() || '(detached)';
  const commit = git(root, 'rev-parse', '--short', 'HEAD')?.trim() || '(no commit)';
  const names = [];
  const parts = status.split('\0');
  for (let i = 0; i < parts.length; i += 1) {
    if (!parts[i]) continue;
    names.push(parts[i].slice(3));
    if (/^.?[RC]/.test(parts[i].slice(0, 2))) i += 1; // the next part is the old name
  }
  const more = names.length > 5 ? `, and ${names.length - 5} more` : '';
  const changed = names.length ? `${names.length} files: ${names.slice(0, 5).join(', ')}${more}` : 'none';
  return [`branch: ${branch} @ ${commit}`, `changed: ${changed}`];
}

/** The line that says whether this exact tree passed the tests. */
export async function testLine(root) {
  try {
    const run = await import(pathToFileURL(join(root, 'tools', 'run.mjs')).href);
    return (await run.tested(root)) ? 'tests: passed on this tree' : 'tests: not passed on this tree';
  } catch {
    return 'tests: unknown';
  }
}

/** One line for each spec with criteria: open specs first. */
export function specLines(root) {
  const folder = join(root, 'docs', 'dev', 'specs');
  let names = [];
  try { names = readdirSync(folder).filter((n) => n.endsWith('.md') && n !== 'README.md').sort(); } catch { /* none */ }
  const specs = [];
  for (const name of names) {
    let fence = ''; // the mark that opened the current code block, as in criteria() of tools/spec.mjs
    let done = 0;
    let total = 0;
    let next = '';
    for (const line of read(join(folder, name)).split(/\r?\n/)) {
      const [, mark, after] = /^\s*(`{3,}(?=[^`]*$)|~{3,})(.*)$/.exec(line) ?? [];
      if (mark && !fence) fence = mark;
      else if (mark?.startsWith(fence) && !after.trim()) fence = '';
      const box = !fence && /^\s*[-*] \[([ xX])\] (.*)$/.exec(line);
      if (!box) continue;
      total += 1;
      if (box[1] !== ' ') done += 1;
      else if (!next && /\(test: [^)]+\)\s*$/.test(box[2])) next = box[2];
    }
    if (!total) continue;
    let text = `spec docs/dev/specs/${name}: ${done}/${total} done`;
    if (next) {
      // Shorten the criterion, not the test name at its end.
      const test = next.slice(next.lastIndexOf('(test: '));
      const words = next.slice(0, -test.length).trim();
      const room = Math.max(1, WIDTH - `${text}; next:  ${test}`.length);
      text += `; next: ${words.length > room ? `${words.slice(0, room - 1)}…` : words} ${test}`;
    }
    specs.push({ open: done < total, text });
  }
  return specs.sort((a, b) => b.open - a.open).map((s) => s.text);
}

/** The last 3 entries of the log. */
export function logLines(root) {
  const lines = read(join(root, 'docs', 'dev', 'log.md')).split(/\r?\n/);
  return lines.filter((line) => line.startsWith('- [')).slice(-3).map((line) => `log: ${line.slice(2)}`);
}

/** The whole report as a list of at most 20 lines. */
export async function orient(root = ROOT) {
  const head = [...gitLines(root), await testLine(root)];
  const log = logLines(root);
  let specs = specLines(root);
  const room = MAX_LINES - head.length - log.length;
  if (specs.length > room) specs = [...specs.slice(0, room - 1), `… and ${specs.length - room + 1} more specs`];
  return [...head, ...specs, ...log].map(cut);
}

async function main() {
  try {
    process.stdout.write(`${(await orient()).join('\n')}\n`);
  } catch (error) {
    process.stdout.write(`${cut(`orient could not finish: ${error.message}`)}\n`);
  }
  process.exitCode = 0;
}

const direct = () => {
  try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; }
};
if (direct()) await main();
