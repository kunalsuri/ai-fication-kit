#!/usr/bin/env node
// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Copy the skills and agents from .agents/ to .claude/, where Claude Code loads them. .agents/ is the source.
 *
 * Usage: node tools/sync.mjs [--check]
 *   Without an option: write .claude/skills/ and .claude/agents/. Remove each file there that has no source.
 *   --check   Write nothing. Print each difference.
 * Each copied page gets one line that names its source. A relative link that leaves the copied folders points to
 *   the original file.
 * Exit codes: 0 done, or no difference; 1 --check found a difference; 2 bad usage, no sources, or a file problem.
 * Limits: a link target with a space or a parenthesis stays as it is. Only Markdown pages get the line and new
 *   links. File permissions are not copied. Line endings are not a difference.
 */
import { lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmdirSync, rmSync,
  writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PAIRS = [['.agents/skills', '.claude/skills'], ['.agents/agents', '.claude/agents']];
const IGNORED = '.DS_Store';

const stat = (path) => { try { return lstatSync(path); } catch { return null; } };

/** The files and links below a folder, as sorted paths with forward slashes. Links are not followed. */
function walk(folder, prefix = '') {
  if (!stat(folder)) return [];
  const found = [];
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.name === IGNORED) continue;
    if (entry.isDirectory()) found.push(...walk(join(folder, entry.name), `${prefix}${entry.name}/`));
    else found.push(`${prefix}${entry.name}`);
  }
  return found.sort();
}

function newTarget(target, source, copy) {
  const angle = target.startsWith('<');
  const bare = angle ? target.slice(1, -1) : target;
  if (!bare || /^([a-z][a-z0-9+.-]*:|[#/?])/i.test(bare)) return target;
  const [, path, suffix] = /^([^#?]*)(.*)$/.exec(bare);
  const goal = posix.normalize(posix.join(posix.dirname(source), path));
  const copied = PAIRS.some(([from]) => goal === from || goal.startsWith(`${from}/`));
  if (copied || goal === '..' || goal.startsWith('../')) return target;
  const next = posix.relative(posix.dirname(copy), goal) || '.';
  if (next === posix.normalize(path)) return target;
  const whole = `${next}${path.endsWith('/') ? '/' : ''}${suffix}`;
  return angle ? `<${whole}>` : whole;
}

/** The text with new relative link targets. Code blocks and code spans stay as they are. */
export function relink(text, source, copy) {
  const change = (all, before, target) => `${before}${newTarget(target, source, copy)}`;
  let fence = '';
  return text.split('\n').map((line) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (mark?.startsWith(fence) && line.trim() === mark) fence = '';
      return line;
    }
    if (mark) { fence = mark; return line; }
    const defined = line.replace(/^( {0,3}\[[^\]^][^\]]*\]:\s*)(<[^>]*>|\S+)/, change);
    // A code span ends at the next run of backticks with the same length.
    return defined.replace(/(?<!`)(`+)(?!`).*?(?<!`)\1(?!`)|(\]\(\s*)(<[^>]*>|[^)\s]+)/g,
      (all, ticks, before, target) => (ticks ? all : change(all, before, target)));
  }).join('\n');
}

const plain = (buffer) => buffer.toString('utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');

/** The content that the copy of one source file must have. */
export function render(buffer, source, copy) {
  if (!source.endsWith('.md')) return buffer;
  const text = relink(plain(buffer), source, copy);
  const front = /^---\n(?:.*\n)*?---[ \t]*(\n|$)/.exec(text)?.[0] ?? '';
  const head = front && !front.endsWith('\n') ? `${front}\n` : front;
  const note = `<!-- Copy of ${source}. Do not edit: change the source and run node tools/sync.mjs -->\n`;
  return Buffer.from(`${head}${note}${text.slice(front.length)}`);
}

// A file with a zero byte is not text: compare each byte.
const same = (a, b) => (a.includes(0) || b.includes(0) ? a.equals(b) : plain(a) === plain(b));

/** What differs: { sources, missing, differs, extra }. The first two lists hold [path, content]. */
export function compare(root) {
  const result = { sources: 0, missing: [], differs: [], extra: [] };
  for (const path of ['.claude', ...PAIRS.map(([, to]) => to)]) {
    const found = stat(join(root, path));
    if (found && !found.isDirectory()) throw new Error(`${path} is a link or a file, not a folder`);
  }
  for (const [from, to] of PAIRS) {
    let names = walk(join(root, from));
    if (from === '.agents/agents') names = names.filter((name) => /^[^/]+\.md$/.test(name));
    result.sources += names.length;
    const there = new Set(walk(join(root, to)));
    for (const name of names) {
      const copy = `${to}/${name}`;
      const content = render(readFileSync(join(root, from, name)), `${from}/${name}`, copy);
      if (!there.delete(name) || !stat(join(root, copy)).isFile()) result.missing.push([copy, content]);
      else if (!same(readFileSync(join(root, copy)), content)) result.differs.push([copy, content]);
    }
    result.extra.push(...[...there].map((name) => `${to}/${name}`));
  }
  return result;
}

function prune(folder) {
  if (!stat(folder)?.isDirectory()) return;
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) prune(join(folder, entry.name));
  }
  if (!readdirSync(folder).length) rmdirSync(folder);
}

function write(root, { missing, differs, extra }) {
  for (const path of [...extra, ...missing.map(([copy]) => copy)]) rmSync(join(root, path), { force: true });
  for (const [, to] of PAIRS) prune(join(root, to));
  for (const [copy, content] of [...missing, ...differs]) {
    mkdirSync(dirname(join(root, copy)), { recursive: true });
    writeFileSync(join(root, copy), content);
  }
}

function main(args) {
  const check = args.length === 1 && args[0] === '--check';
  if (args.length && !check) {
    process.stderr.write('usage: node tools/sync.mjs [--check]\n');
    process.exitCode = 2;
    return;
  }
  try {
    const found = compare(ROOT);
    if (!found.sources) throw new Error('no sources in .agents/skills or .agents/agents');
    if (!check) write(ROOT, found);
    const lines = [
      ...found.missing.map(([path]) => `${check ? 'missing' : 'added'}: ${path}`),
      ...found.differs.map(([path]) => `${check ? 'differs' : 'updated'}: ${path}`),
      ...found.extra.map((path) => `${check ? 'no source' : 'removed'}: ${path}`),
    ];
    const count = lines.length;
    if (!count) lines.push(`sync: no difference in ${found.sources} files`);
    process.stdout.write(`${lines.join('\n')}\n`);
    process.exitCode = check && count ? 1 : 0;
  } catch (error) {
    process.stderr.write(`sync: ${error.message}\n`);
    process.exitCode = 2;
  }
}

const direct = () => {
  try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; }
};
if (direct()) main(process.argv.slice(2));
