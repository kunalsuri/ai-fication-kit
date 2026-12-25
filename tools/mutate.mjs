#!/usr/bin/env node
// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Mutation testing: put one small fault at a time into a copy of a program and run its tests. A fault that no test
 * sees is "missed". The tool never writes into the project.
 *
 * Usage: node tools/mutate.mjs <program>... [--max <n>] [--seed <n>]
 *        node tools/mutate.mjs --changed [<base>] [--max <n>] [--seed <n>]
 *   <program>  tools/<name>.mjs, or a Python program in starter.md such as .agents/tools/loop.py. For Python, the
 *              line numbers are those of starter.md.
 *   --changed  Only lines that were added or changed since the merge base with <base> (default origin/main, or main),
 *              also uncommitted ones and new tools.
 *   --max n    At most n places for each program (default 40). --seed n picks them (default 1).
 * The tests of a program are listed in TESTS. A tool that is not there uses test/<name>.test.mjs.
 * AIKIT_MUTATE_LIMIT_MS sets the time limit of one test file (default: 3 times its run without a fault, plus 10 s).
 *
 * Exit codes: 0 no fault missed. 1 at least one fault missed. 2 bad usage, unknown program, no place for a fault
 *             (nothing ran is never a pass), or tests that are red without a fault.
 * Limits: a test file that comes to its time limit counts as red. On a busy computer that can hide a missed fault, so
 * the output gives their number. The operators work on text, not on a syntax tree. Some missed faults change nothing that a user can see.
 * The same seed gives the same places as long as the file does not change. The tests run a program with a fault in it,
 * with your rights: use the tool only for programs that work in temporary folders, as the tests here do.
 */
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync,
  writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const USAGE = 'usage: node tools/mutate.mjs (<program>... | --changed [<base>]) [--max <n>] [--seed <n>]';

/** The test files (in test/) of each program. A file that does not exist is skipped. */
export const TESTS = Object.fromEntries(Object.entries({
  'tools/about.mjs': 'about', 'tools/check-setup.mjs': 'check-setup check-setup-gate',
  'tools/gate.mjs': 'gate properties', 'tools/mutate.mjs': 'mutate', 'tools/orient.mjs': 'orient',
  'tools/run.mjs': 'run run-record', 'tools/spec.mjs': 'spec properties', 'tools/sync.mjs': 'sync properties',
  '.agents/tools/check.py': 'harness python-properties', '.agents/tools/loop.py': 'loop loop-run python-properties full-setup',
  '.agents/tools/orient.py': 'harness', '.agents/tools/rules.py': 'rule-guard rule-guard-setup',
  '.agents/tools/wiki.py': 'loop-wiki python-properties harness loop full-setup',
}).map(([program, names]) => [program, names.split(' ').map((name) => `${name}.test.mjs`)]));

// Each operator: [what to find, what to put there]. $1 is the first group.
const JS = [[/ === /g, ' !== '], [/ !== /g, ' === '], [/ && /g, ' || '], [/ \|\| /g, ' && '], [/ \?\? /g, ' && '],
  [/!(?=[a-zA-Z(])/g, ''], [/ < /g, ' <= '], [/ > /g, ' >= '], [/ <= /g, ' < '], [/ >= /g, ' > '],
  [/\btrue\b/g, 'false'], [/\bfalse\b/g, 'true'], [/ \+ 1\b/g, ' - 1'], [/ - 1\b/g, ' + 1'],
  [/\breturn (?=[^;\n]+;)([^;\n]+);/g, 'return undefined;'], [/\bcontinue;/g, ';'], [/\bbreak;/g, ';'],
  [/\bif \((.+?)\) (?=[a-z{])/g, 'if (!($1)) '], [/\b0\b/g, '1'], [/\b1\b/g, '2']];
const PY = [[/ == /g, ' != '], [/ != /g, ' == '], [/ and /g, ' or '], [/ or /g, ' and '], [/\bnot (?!in\b)/g, ''],
  [/ not in /g, ' in '], [/ < /g, ' <= '], [/ > /g, ' >= '], [/ <= /g, ' < '], [/ >= /g, ' > '],
  [/\bTrue\b/g, 'False'], [/\bFalse\b/g, 'True'], [/ \+ 1\b/g, ' - 1'], [/ - 1\b/g, ' + 1'],
  [/\breturn (?=\S)(.+)$/gm, 'return None'], [/^( +)(?:continue|break)$/gm, '$1pass'],
  [/\bif (.+):$/gm, 'if not ($1):'], [/\b0\b/g, '1'], [/\b1\b/g, '2']];
// A return of an empty value means almost the same when it is gone.
const EMPTY = /^(null|undefined|false|''|""|\[\]|\{\}|None|False)(\s*#.*)?$/;
const NOISE = new RegExp([String.raw`realpathSync\(process\.argv\[1\]\)`, '__name__ == "__main__"',
  String.raw`^\s*(print|console\.\w+|\w+\.std\w+\.write)\(.*usage:`].join('|'), 'i');
// After these, a "/" starts a regular expression and not a division.
const BEFORE_REGEX = /(^|[(,=:[!&|?{};>+*%<~^-]|\b(return|typeof|case|of|in|await|yield))$/;

/** Mark each character of comments, strings and regular expressions. */
function mask(text, language) {
  const hidden = new Uint8Array(text.length);
  let code = ''; // the last characters of code, to tell a regular expression from a division
  const quoted = (from, quote) => {
    let i = from;
    while (i < text.length && !text.startsWith(quote, i)) i += text[i] === '\\' ? 2 : 1;
    return i + quote.length;
  };
  const toLineEnd = (from) => (text.indexOf('\n', from) + 1 || text.length + 1) - 1;
  const regex = (from) => {
    let i = from;
    for (let set = false; i < text.length && text[i] !== '\n' && (set || text[i] !== '/'); i++) {
      if (text[i] === '\\') i++;
      else if (text[i] === '[') set = true;
      else if (text[i] === ']') set = false;
    }
    return i + 1;
  };
  for (let i = 0; i < text.length;) {
    const c = text[i];
    let end = 0;
    if (language === 'py') {
      if (c === '#') end = toLineEnd(i);
      else if (c === '"' || c === "'") end = quoted(i + (text.startsWith(c.repeat(3), i) ? 3 : 1),
        text.startsWith(c.repeat(3), i) ? c.repeat(3) : c);
    } else if (text.startsWith('//', i) || (i === 0 && text.startsWith('#!'))) end = toLineEnd(i);
    else if (text.startsWith('/*', i)) end = text.indexOf('*/', i + 2) + 2 || text.length;
    else if (c === '"' || c === "'" || c === '`') end = quoted(i + 1, c);
    else if (c === '/' && BEFORE_REGEX.test(code.trimEnd())) end = regex(i + 1);
    if (end) {
      hidden.fill(1, i, end);
      if (c !== '#' && !text.startsWith('//', i) && !text.startsWith('/*', i)) code = 'x';
      i = end;
    } else {
      code = (code + c).slice(-12);
      i++;
    }
  }
  return hidden;
}

/** All places for a fault in a program text, in the order of the text, as { at, old, new, line }. Lines from 1. */
export function places(text, language) {
  const hidden = mask(text, language);
  const lines = text.split('\n');
  const found = [];
  for (const [find, put] of language === 'py' ? PY : JS) {
    for (const match of text.matchAll(find)) {
      if (hidden[match.index + match[0].search(/\S/)]) continue;
      const line = text.slice(0, match.index).split('\n').length;
      if (NOISE.test(lines[line - 1])) continue;
      if (match[0].startsWith('return') && EMPTY.test(match[0].slice(7).replace(/;$/, '').trim())) continue;
      found.push({ at: match.index, old: match[0], new: put.replace('$1', () => match[1]), line });
    }
  }
  return found.sort((a, b) => a.at - b.at);
}

/** The added and changed lines in the output of `git diff -U0`, as a Map of file to a Set of line numbers. */
export function parseDiff(diff) {
  const files = new Map();
  let lines;
  let header = false;
  for (const row of diff.split('\n')) {
    if (row.startsWith('diff --git ')) header = true;
    else if (header && row.startsWith('+++ b/')) files.set(row.slice(6).trimEnd(), lines = new Set());
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(row);
    if (!hunk) continue;
    header = false;
    for (let n = 0; n < Number(hunk[2] ?? 1); n++) lines.add(Number(hunk[1]) + n);
  }
  return files;
}

/** Where the Python program `path` is in starter.md: { from, to } of its last code block, or null. */
function pythonBlock(starter, path) {
  let inside = false;
  let open = null;
  let found = null;
  let at = 0;
  for (const row of starter.split('\n')) {
    const line = row.trimEnd();
    if (open !== null && line === '```') {
      if (inside) found = { from: open, to: at };
      open = null;
    } else if (open === null && line.startsWith('```')) open = at + row.length + 1;
    else if (open === null && /^#{1,4} /.test(line)) inside = line.replace(/^#+ /, '') === `\`${path}\``;
    at += row.length + 1;
  }
  return found;
}

class Stop extends Error {}

const gitEnv = () => {
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0' };
  const drop = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'NODE_TEST_CONTEXT', 'NODE_V8_COVERAGE'];
  for (const key of drop) delete env[key];
  return env;
};

function git(cwd, ...args) {
  const done = spawnSync('git', args, { cwd, env: gitEnv(), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return done.status === 0 ? done.stdout : null;
}

/** A file of the program: its path, the part of it with the code, and the places for faults. */
function load(program) {
  const js = /^tools\/[\w.-]+\.mjs$/.test(program);
  if (!js && !/^\.agents\/tools\/[\w-]+\.py$/.test(program)) throw new Stop(`unknown program: ${program}`);
  const file = js ? program : 'starter.md';
  if (!existsSync(join(ROOT, file))) throw new Stop(`unknown program: ${program}`);
  const source = readFileSync(join(ROOT, file), 'utf8');
  const part = js ? { from: 0, to: source.length } : pythonBlock(source, program);
  if (!part) throw new Stop(`unknown program: ${program}`);
  const names = TESTS[program] ?? [`${program.replace(/^.*\/|\.\w+$/g, '')}.test.mjs`];
  const tests = names.map((name) => `test/${name}`).filter((name) => existsSync(join(ROOT, name)));
  const first = source.slice(0, part.from).split('\n').length - 1;
  const found = places(source.slice(part.from, part.to), js ? 'js' : 'py')
    .map((place) => ({ ...place, at: place.at + part.from, line: place.line + first }));
  return { program, file, source, ...part, js, tests, places: found };
}

/** Keep only the places on changed lines of each program. */
function changedTargets(base) {
  const ref = (base ? [base] : ['origin/main', 'main'])
    .find((name) => git(ROOT, 'rev-parse', '--verify', '-q', `${name}^{commit}`) !== null);
  const from = ref && git(ROOT, 'merge-base', ref, 'HEAD')?.trim();
  if (!from) throw new Stop(`no merge base with ${base ?? 'origin/main or main'}`);
  // Without this option, git diff may write file times into .git/index.
  const diff = git(ROOT, '-c', 'diff.autoRefreshIndex=false', 'diff', '-U0', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', from,
    '--', 'tools', 'starter.md');
  const untracked = git(ROOT, 'ls-files', '--others', '--exclude-standard', '--', 'tools');
  if (diff === null || untracked === null) throw new Stop('git diff failed');
  const changed = parseDiff(diff);
  const fresh = new Set(untracked.split('\n'));
  const tools = existsSync(join(ROOT, 'tools')) ? readdirSync(join(ROOT, 'tools')) : [];
  const own = tools.filter((n) => n.endsWith('.mjs')).map((n) => `tools/${n}`);
  const programs = new Set([...Object.keys(TESTS), ...own]);
  const targets = [];
  for (const program of [...programs].sort()) {
    let target;
    try { target = load(program); } catch (error) { if (error instanceof Stop) continue; throw error; }
    target.places = target.places.filter((p) => fresh.has(target.file) || changed.get(target.file)?.has(p.line));
    if (target.places.length) targets.push(target);
  }
  if (!targets.length) throw new Stop('no changed line of a program has a place for a fault: nothing ran');
  return targets;
}

/** At most `max` places, picked by the seed, in the order of the text. */
function sample(list, max, seed) {
  const picked = [...list];
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
  };
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return picked.slice(0, max).sort((a, b) => a.at - b.at);
}

const running = new Set();

/** Stop a command and all programs that it started. */
function stop(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
  else {
    try { process.kill(-child.pid, 'SIGKILL'); } catch { /* the group has ended */ }
  }
}

/** Run a program. With `early`, stop at the first failed test. Resolves to { code, red, late, output }. */
function launch(program, args, { cwd, limit, early = false, input }) {
  const env = { ...gitEnv(), AIKIT_CLOCK: '1' };
  return new Promise((done) => {
    let output = '';
    let red = false;
    let late = false;
    const child = spawn(program, args, { cwd, env, detached: process.platform !== 'win32', stdio: 'pipe' });
    running.add(child);
    const timer = setTimeout(() => { late = true; stop(child); }, limit);
    child.stdin.on('error', () => { /* the program ended before it read its input */ });
    child.stdin.end(input);
    const keep = (data) => {
      output = `${output}${data}`.slice(-20000);
      if (early && !red && /^\s*not ok\b(?![^\n]*# TODO)[^\n]*\n/m.test(output)) {
        red = true;
        stop(child);
      }
    };
    child.stdout.setEncoding('utf8').on('data', keep);
    child.stderr.setEncoding('utf8').on('data', keep);
    child.on('error', (error) => keep(`${error.message}\n`));
    // A program left in the background would keep the pipes open.
    child.on('exit', () => { if (process.platform !== 'win32') stop(child); });
    child.on('close', (code) => {
      clearTimeout(timer);
      running.delete(child);
      done({ code, red, late, output });
    });
  });
}

const runTest = (file, cwd, limit, early) =>
  launch(process.execPath, ['--test', '--test-reporter=tap', file], { cwd, limit, early });

/** A copy of the project's files in a new Git repository, because some tests ask Git. */
function copyProject(folder) {
  const listed = git(ROOT, 'ls-files', '-z', '--cached', '--others', '--exclude-standard');
  if (listed === null) throw new Stop('this folder is not a Git checkout');
  mkdirSync(folder);
  for (const name of listed.split('\0').filter(Boolean)) {
    const from = join(ROOT, name);
    if (!statSync(from, { throwIfNoEntry: false })?.isFile()) continue;
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    copyFileSync(from, join(folder, name));
  }
  const set = ['-c', 'user.name=mutate', '-c', 'user.email=mutate@localhost', '-c', 'commit.gpgsign=false',
    '-c', 'core.autocrlf=false'];
  for (const args of [['init', '-q', '-b', 'main'], ['add', '-A'], ['commit', '-q', '--no-verify', '-m', 'copy']]) {
    if (git(folder, ...set, ...args) === null) throw new Stop(`git ${args[0]} failed in the copy`);
  }
  return folder;
}

let python;

/** True when the changed program is still valid code. */
async function valid(target, folder, text, grown) {
  if (target.js) {
    const args = ['--check', join(folder, target.file)];
    return (await launch(process.execPath, args, { cwd: folder, limit: 60000 })).code === 0;
  }
  python ??= [['python3'], ['python'], ['py', '-3']]
    .find(([name, ...rest]) => spawnSync(name, [...rest, '-c', '']).status === 0);
  if (!python) throw new Stop('no Python on PATH (python3, python, py -3)');
  const [name, ...rest] = python;
  const check = 'import sys; compile(sys.stdin.buffer.read(), "program", "exec")';
  const input = text.slice(target.from, target.to + grown);
  return (await launch(name, [...rest, '-c', check], { cwd: folder, limit: 60000, input })).code === 0;
}

/** Try all jobs. Each worker has its own copy. Sets job.result to caught, missed or invalid. */
async function tryAll(jobs, base) {
  const workers = Math.min(8, Math.max(1, availableParallelism() - 1), jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: workers }, async (_, n) => {
    const folder = copyProject(join(base, `w${n}`));
    while (next < jobs.length) {
      const job = jobs[next++];
      const { target, place } = job;
      const { source } = target;
      const text = source.slice(0, place.at) + place.new + source.slice(place.at + place.old.length);
      writeFileSync(join(folder, target.file), text);
      if (!await valid(target, folder, text, place.new.length - place.old.length)) job.result = 'invalid';
      else {
        job.result = 'missed';
        for (const { file, limit } of target.order) {
          const run = await runTest(file, folder, limit, true);
          if (!run.red && !run.late && run.code === 0) continue;
          job.result = 'caught';
          job.late = run.late;
          break;
        }
      }
      writeFileSync(join(folder, target.file), source);
    }
  }));
}

/** One line of text for the output. */
const short = (text, length) => text.trim().replace(/\s+/g, ' ').slice(0, length);

async function run(targets, { max, seed }, base) {
  const jobs = targets.flatMap((target) => {
    if (!target.tests.length) throw new Stop(`${target.program}: no test file`);
    return sample(target.places, max, seed).map((place) => ({ target, place }));
  });
  if (!jobs.length) throw new Stop('no place for a fault was found: nothing ran');
  const clean = copyProject(join(base, 'clean'));
  const own = Number(process.env.AIKIT_MUTATE_LIMIT_MS) || 0;
  for (const target of targets) {
    target.order = [];
    for (const file of target.tests) {
      const start = performance.now();
      const done = await runTest(file, clean, 600000, false);
      if (done.code !== 0) {
        const last = done.output.trimEnd().split('\n').slice(-30).join('\n');
        throw new Stop(`${target.program}: the tests are red without a fault\n${last}`);
      }
      const time = performance.now() - start;
      target.order.push({ file, time, limit: own || 3 * time + 10000 });
    }
    target.order.sort((a, b) => a.time - b.time); // the first red file ends the work for a fault: cheap files first
  }
  await tryAll(jobs, base);
  for (const { target, place, result } of jobs) {
    if (result !== 'missed') continue;
    const line = target.source.split('\n')[place.line - 1];
    process.stdout.write(`missed  ${target.program}:${place.line}  `
      + `«${short(place.old, 60)}» -> «${short(place.new, 60)}»  | ${short(line, 100)}\n`);
  }
  for (const target of targets) {
    const mine = jobs.filter((job) => job.target === target);
    const count = (result) => mine.filter((job) => job.result === result).length;
    const late = mine.filter((job) => job.late).length;
    process.stdout.write(`${target.program}: ${count('caught')} caught${late ? ` (${late} at the time limit)` : ''}, `
      + `${count('missed')} missed, `
      + `${count('invalid')} not valid, ${mine.length} of ${target.places.length} places tried\n`);
  }
  if (jobs.every((job) => job.result === 'invalid')) throw new Stop('no fault was valid code: nothing ran');
  return jobs.some((job) => job.result === 'missed') ? 1 : 0;
}

/** Read the command line. Returns null for bad usage. */
function parseArgs(args) {
  const options = { programs: [], changed: false, base: null, max: 40, seed: 1 };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--changed') {
      options.changed = true;
      if (args[i + 1] && !args[i + 1].startsWith('-')) options.base = args[++i];
    } else if (arg === '--max' && /^[1-9]\d*$/.test(args[i + 1] ?? '')) options.max = Number(args[++i]);
    else if (arg === '--seed' && /^\d+$/.test(args[i + 1] ?? '')) options.seed = Number(args[++i]);
    else if (arg.startsWith('-')) return null;
    else options.programs.push(arg.replaceAll('\\', '/').replace(/^\.\//, ''));
  }
  return options.changed === !options.programs.length ? options : null;
}

async function main(args) {
  const options = parseArgs(args);
  if (!options) {
    process.stderr.write(`${USAGE}\n`);
    return 2;
  }
  let base;
  const clean = () => base && rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  const interrupt = () => {
    for (const child of running) stop(child);
    clean();
    process.exit(130);
  };
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', interrupt);
  try {
    const targets = options.changed ? changedTargets(options.base) : [...new Set(options.programs)].map(load);
    base = mkdtempSync(join(tmpdir(), 'aikit-mutate-'));
    return await run(targets, options, base);
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    process.stderr.write(`mutate: ${error.message}\n`);
    return 2;
  } finally {
    for (const child of running) stop(child);
    clean();
    process.removeListener('SIGINT', interrupt);
    process.removeListener('SIGTERM', interrupt);
  }
}

const direct = () => {
  try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; }
};
if (direct()) process.exitCode = await main(process.argv.slice(2));
