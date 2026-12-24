#!/usr/bin/env node
// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Run the tests of this project. This is the only way to run them. It runs test/*.test.mjs (top folder only).
 *
 * Usage: node tools/run.mjs [-k <text>]... [--quiet] [--list] [--repeat <n>] [--cov]
 *   -k <text>   Select tests. Give it more than once to select more. If the text is part of a file name, the whole
 *               file runs, and a complete file name selects only that file. If not, the tests whose name contains
 *               the text run.
 *   --quiet     Print only the failures and one summary line.
 *   --list      Print files and test names. Run nothing.
 *   --repeat n  Run the selection n times.
 *   --cov       Print the coverage of tools/.
 *
 * Exit codes: 0 passed. 1 a test failed, a file did not load, or a selected file ran no test.
 *             2 nothing ran, or bad usage.
 *
 * A full pass (no -k, no --list) on a clean checkout writes a record in the Git folder. See tested().
 * A full run that fails removes the record.
 *
 * Limits: --list reads the source text, so it shows only test('literal name') calls at the start of a line.
 * --cov needs a Node version whose run() can measure coverage. It counts only the code that the test processes and
 * their children run from tools/. It does not count copies of a tool in a temporary project.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { run } from 'node:test';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const ROOT = dirname(dirname(SELF));
const RECORD = 'aikit-tested.json';
const USAGE = 'Usage: node tools/run.mjs [-k <text>]... [--quiet] [--list] [--repeat <n>] [--cov]';

/** Run Git in `root`. Returns the output, or null when Git fails. */
function git(root, ...args) {
  const env = { ...process.env };
  for (const key of ['NODE_TEST_CONTEXT', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[key];
  const done = spawnSync('git', args, { cwd: root, env, encoding: 'utf8' });
  return done.status === 0 ? done.stdout.trim() : null;
}

/** The tree of HEAD when the checkout has no uncommitted and no untracked files. If not, null. */
export function treeState(root) {
  if (git(root, 'status', '--porcelain', '--untracked-files=all') !== '') return null;
  return git(root, 'rev-parse', '--verify', '-q', 'HEAD^{tree}');
}

function recordPath(root) {
  const path = git(root, 'rev-parse', '--git-path', RECORD);
  return path === null ? null : resolve(root, path);
}

/** The record of the last full pass, if it is for the current clean tree. If not, or if it is damaged, null. */
export function tested(root) {
  const tree = treeState(root);
  if (!tree) return null;
  try {
    const record = JSON.parse(readFileSync(recordPath(root), 'utf8'));
    const whole = typeof record?.node === 'string' && typeof record.when === 'string';
    return whole && record.tree === tree ? record : null;
  } catch {
    return null;
  }
}

/** Read the command line. Returns null for bad usage. */
export function parseArgs(args) {
  const options = { texts: [], quiet: false, list: false, cov: false, repeat: 1 };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--quiet') options.quiet = true;
    else if (arg === '--list') options.list = true;
    else if (arg === '--cov') options.cov = true;
    else if (arg === '-k' && args[i + 1]) options.texts.push(args[++i]);
    else if (arg === '--repeat' && /^[1-9]\d*$/.test(args[i + 1] ?? '')) options.repeat = Number(args[++i]);
    else return null;
  }
  return options;
}

export function testFiles(root) {
  const folder = join(root, 'test');
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => !entry.isDirectory() && entry.name.endsWith('.test.mjs'))
    .map((entry) => join(folder, entry.name))
    .sort();
}

/** Split the files: `whole` files run all tests; `rest` files run only the tests whose name contains a `names` text. */
export function select(files, texts) {
  if (!texts.length) return { whole: files, rest: [], names: [] };
  const inName = (text) => {
    const exact = files.filter((file) => basename(file) === text);
    return exact.length ? exact : files.filter((file) => basename(file).includes(text));
  };
  const whole = files.filter((file) => texts.some((text) => inName(text).includes(file)));
  const names = texts.filter((text) => !inName(text).length);
  return { whole, rest: names.length ? files.filter((file) => !whole.includes(file)) : [], names };
}

/** The test names in a source text. A static scan: it does not run the code. */
export function scanNames(source) {
  const call = /^[ \t]*test(?:\.\w+)?\(\s*(['"`])((?:\\.|(?!\1)[^\\\r\n])*)\1/gm;
  return [...source.matchAll(call)].map((found) => found[2].replace(/\\(.)/g, '$1'));
}

function list(root, { whole, rest, names }) {
  let count = 0;
  for (const file of [...whole, ...rest].sort()) {
    let found = scanNames(readFileSync(file, 'utf8'));
    if (rest.includes(file)) found = found.filter((name) => names.some((text) => name.includes(text)));
    if (!found.length) continue;
    count += found.length;
    console.log(relative(root, file));
    for (const name of found) console.log(`  ${name}`);
  }
  if (!count) console.error('No test found.');
  return count ? 0 : 2;
}

const indent = (text) => String(text).trimEnd().replace(/^/gm, '  ');

/** How many test files run at the same time. The tests mostly wait for other programs (Git, Python, Bash), so more
 *  processes than cores are faster. Measured on 4 cores, 3 runs each: 3 files 35.4 s, 8 files 33.8 s, 12 files 31.8 s. */
const PROCESSES = 3 * availableParallelism();

/** The order to start the files: clock.test.mjs, which runs all others again, then the largest first. A large file mostly
 *  takes long, and a long file that starts last delays the end. */
export function startOrder(files) {
  const weight = (file) => (basename(file) === 'clock.test.mjs' ? Infinity : statSync(file).size);
  return files.map((file) => [weight(file), file]).sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : 1) : b - a))
    .map(([, file]) => file);
}

/** Run one group of files and add the results to `total`. */
async function runGroup(root, files, patterns, options, total) {
  const ran = new Set();
  const errors = new Map();
  const fail = (name, message, file) => {
    total.failed++;
    console.log(`FAIL ${name} (${relative(root, file)})\n${indent(message)}`);
  };
  const stream = run({
    files: startOrder(files), concurrency: PROCESSES, testNamePatterns: patterns,
    ...(options.cov && { coverage: true, coverageIncludeGlobs: ['tools/**'] }),
  });
  for await (const { type, data } of stream) {
    const file = data.file && resolve(data.file);
    if (type === 'test:stderr' || type === 'test:stdout') {
      if (type === 'test:stderr') errors.set(file, (errors.get(file) ?? '') + data.message);
      if (!options.quiet) process.stdout.write(data.message);
    } else if (type === 'test:coverage') {
      total.coverage = data.summary.files;
    } else if (type === 'test:pass' || type === 'test:fail') {
      // Node reports each file as a test too. That entry is not a test: an empty file "passes".
      const isFile = data.nesting === 0 && file !== undefined && resolve(data.name) === file;
      const isTest = !isFile && data.details.type !== 'suite';
      const skipped = data.skip !== undefined || data.todo !== undefined;
      if (isTest && !skipped) ran.add(file);
      if (type === 'test:fail' && data.todo === undefined) {
        const error = data.details.error;
        if (isFile) {
          const lines = (errors.get(file) ?? '').split(/\r?\n/);
          const reason = lines.find((line) => /^\w*(Error|Exception)\b/.test(line));
          fail('the file did not load or did not end cleanly', reason ?? error.message, file);
        } else if (error.failureType !== 'subtestsFailed') {
          fail(data.name, error.cause?.message ?? error.cause ?? error.message, file ?? root);
        }
      } else if (isTest) {
        total[skipped ? 'skipped' : 'passed']++;
        if (!options.quiet) console.log(`${skipped ? 'skip' : 'ok  '} ${data.name}`);
      }
    }
  }
  // With a name filter, a file without a matching test is normal. Without one, it is a fault.
  if (!patterns) for (const file of files) if (!ran.has(resolve(file))) total.idle.add(file);
}

function printCoverage(root, files) {
  if (!files) return console.log('No coverage: this Node version cannot measure it here.');
  if (!files.length) return console.log('Coverage: no file in tools/ ran in a test process.');
  console.log('lines % | branches % | functions % | file');
  for (const file of files) {
    const cells = [file.coveredLinePercent, file.coveredBranchPercent, file.coveredFunctionPercent];
    console.log(`${cells.map((value) => value.toFixed(1).padStart(7)).join(' | ')} | ${relative(root, file.path)}`);
  }
}

/** Run the command line in `root`. Returns the exit code. */
export async function main(args, root = ROOT) {
  const options = parseArgs(args);
  if (!options) {
    console.error(USAGE);
    return 2;
  }
  const selection = select(testFiles(root), options.texts);
  if (options.list) return list(root, selection);

  delete process.env.NODE_TEST_CONTEXT; // With it, a nested run() does nothing.
  process.chdir(root);
  const full = !options.texts.length;
  const before = full ? treeState(root) : null;
  const total = { passed: 0, failed: 0, skipped: 0, idle: new Set(), coverage: undefined };
  const escaped = selection.names.map((text) => new RegExp(text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')));
  for (let round = 0; round < options.repeat; round++) {
    // Never give run() an empty list: it would then search for files itself.
    if (selection.whole.length) await runGroup(root, selection.whole, undefined, options, total);
    if (selection.rest.length) await runGroup(root, selection.rest, escaped, options, total);
  }
  if (options.cov) printCoverage(root, total.coverage);

  for (const file of total.idle) console.log(`FAIL no test ran in ${relative(root, file)} (empty or all skipped)`);
  const counts = `${total.passed} passed, ${total.failed} failed, ${total.skipped} skipped`;
  let code = 0;
  if (total.failed) code = 1;
  else if (!total.passed) code = 2;
  else if (total.idle.size) code = 1;
  console.log(`${['PASS', 'FAIL', 'NOTHING RAN'][code]}: ${counts}`);
  if (code === 0 && before && treeState(root) === before) {
    const record = { tree: before, node: process.version, when: new Date().toISOString() };
    writeFileSync(recordPath(root), `${JSON.stringify(record)}\n`);
  } else if (code !== 0 && before) {
    rmSync(recordPath(root), { force: true }); // the same tree passed before and fails now: do not trust it
  }
  return code;
}

if (process.argv[1] && realpathSync(process.argv[1]) === SELF) process.exitCode = await main(process.argv.slice(2));
