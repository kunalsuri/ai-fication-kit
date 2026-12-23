#!/usr/bin/env node
// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Show each record that names a file or a folder: decisions, open and doing backlog rows, specs and tests.
 *
 * Usage: node tools/about.mjs <file or folder>
 * Exit codes: 0 answered; 2 bad usage, or the path does not exist and no record names it.
 * Limits: the search is for the written path. A file name alone also counts, unless it is a common name such as
 *   README.md. A path with spaces is not found. A record that describes a file without its name is not found.
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
// Names that many folders have: the name alone does not say which file.
const STEMS = 'readme|license|skill|agents|claude|makefile|dockerfile|__init__|index|main|mod';
const COMMON = new RegExp(`^(${STEMS})(\\.[a-z]+)?$|^(package|settings)\\.json$|^\\.git[a-z]+$`, 'i');
const DECISIONS = 'docs/dev/decisions.md';
const BACKLOG = 'docs/dev/backlog.md';
const SPECS = 'docs/dev/specs';

const read = (path) => { try { return readFileSync(path, 'utf8'); } catch { return null; } };
const list = (path, options) => { try { return readdirSync(path, options).sort(); } catch { return []; } };

/** The path inside the project with forward slashes, or null when it is outside or is the project itself. */
export function locate(root, arg, cwd = process.cwd()) {
  let full = resolve(cwd, arg);
  if (!existsSync(full)) full = resolve(root, arg);
  if (existsSync(full)) full = realpathSync(full);
  const rel = relative(root, full);
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return null;
  const exists = existsSync(full);
  return { rel: rel.split(sep).join('/'), exists, folder: exists ? statSync(full).isDirectory() : /[/\\]$/.test(arg) };
}

/** True when the text names the target. `from` is the folder of the record, for relative links. */
export function names(text, target, from) {
  const name = basename(target.rel);
  const alone = !target.folder && !COMMON.test(name);
  for (const found of text.replaceAll('\\', '/').match(/[\p{L}\p{N}_.@/-]+/gu) ?? []) {
    const token = found.replace(/\.+$/, '');
    const forms = [token.replace(/^(\.{1,2}\/)+|^\//, '')];
    if (/^\.{1,2}\//.test(token)) forms.push(posix.normalize(posix.join(from, token)));
    for (const form of forms) {
      const plain = form.replace(/\/+$/, '');
      if (target.folder) {
        // A top folder such as test/ needs its slash: the bare word is ordinary text.
        if (form.startsWith(`${target.rel}/`) || (target.rel.includes('/') && plain === target.rel)) return true;
      } else if (plain === target.rel || (alone && plain === name)) return true;
      else if (alone && !target.exists && !target.rel.includes('/') && plain.endsWith(`/${name}`)) return true;
    }
  }
  return false;
}

/** The numbers of the first lines that name the target, as text, or ''. */
function where(text, target, from) {
  const hits = [];
  text.split(/\r?\n/).forEach((line, i) => { if (names(line, target, from)) hits.push(i + 1); });
  const more = hits.length > 5 ? ', …' : '';
  return hits.length ? `line ${hits.slice(0, 5).join(', ')}${more}` : '';
}

function decisionHits(text, target) {
  const entries = text.split(/^(?=## )/m).filter((part) => /^## D-\d+:/.test(part));
  return entries.filter((part) => names(part, target, 'docs/dev')).map((part) => {
    const title = part.split(/\r?\n/)[0].slice(3).trim();
    const status = /^Status:(.*)$/m.exec(part)?.[1].trim();
    return status ? `${title} (${status})` : title;
  });
}

function backlogHits(text, target) {
  const hits = [];
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split(/(?<!\\)\|/).map((cell) => cell.trim());
    if (!/^B-\d+$/.test(cells[1] ?? '') || !['open', 'doing'].includes(cells[2])) continue;
    if (names(line, target, 'docs/dev')) hits.push(`${cells[1]} (${cells[2]}): ${cells[4] ?? ''}`);
  }
  return hits;
}

function fileHits(root, paths, target) {
  const hits = [];
  for (const path of paths) {
    if (path === target.rel) continue;
    const found = where(read(join(root, path)) ?? '', target, posix.dirname(path));
    if (found) hits.push(`${path}: ${found}`);
  }
  return hits;
}

/** The four kinds of record. Each has its hits and the place that was searched. */
export function about(root, target) {
  const one = (label, path, search, place) => {
    const text = read(join(root, path));
    if (text === null) return { label, hits: [], looked: `${path} is not there` };
    return { label, hits: search(text, target), looked: `looked in ${place}` };
  };
  const specs = list(join(root, SPECS)).filter((n) => n.endsWith('.md') && n !== 'README.md');
  const tests = list(join(root, 'test'), { recursive: true }).filter((n) => n.endsWith('.test.mjs'));
  return [
    one('decisions', DECISIONS, decisionHits, DECISIONS),
    one('backlog', BACKLOG, backlogHits, `open and doing rows of ${BACKLOG}`),
    { label: 'specs', looked: `looked in ${SPECS}/*.md`,
      hits: fileHits(root, specs.map((n) => `${SPECS}/${n}`), target) },
    { label: 'tests', hits: fileHits(root, tests.map((n) => `test/${n.split(sep).join('/')}`), target),
      looked: 'looked in test/**/*.test.mjs' },
  ];
}

function main(args) {
  const target = args.length === 1 && !args[0].startsWith('-') ? locate(ROOT, args[0]) : null;
  if (!target) {
    process.stderr.write('usage: node tools/about.mjs <file or folder in this project>\n');
    process.exitCode = 2;
    return;
  }
  const kinds = about(ROOT, target);
  const lines = [`about ${target.rel}${target.exists ? '' : ' (does not exist)'}`];
  for (const { label, hits, looked } of kinds) {
    if (!hits.length) lines.push(`${label}: none (${looked})`);
    else lines.push(`${label}:`, ...hits.map((hit) => `  ${hit}`));
  }
  process.stdout.write(`${lines.join('\n')}\n`);
  process.exitCode = target.exists || kinds.some((kind) => kind.hits.length) ? 0 : 2;
}

const direct = () => {
  try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; }
};
if (direct()) main(process.argv.slice(2));
