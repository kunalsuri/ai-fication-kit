#!/usr/bin/env node
// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Check a project that starter.md set up.
 *
 * WARNING: this tool runs the check command of that project, with a shell and with your rights. The command can do
 * anything that you can do. A copy of the project is not a sandbox. Use this tool only for projects that you trust.
 *
 * Usage: node tools/check-setup.mjs <project folder>
 *   files     AGENTS.md, the decisions (a file or a folder) and the spec template exist. The "Where to look" table in
 *             AGENTS.md names the two places. CLAUDE.md, if it exists, has the line @AGENTS.md.
 *   filled    No open [[FILL place outside the spec template.
 *   paths     Relative links and backticked paths in the table exist inside the project.
 *   ci        A CI file of a known host exists. If none of them has the check command, the tool gives a note.
 *   check     The check command passes in a temporary copy. The time limit is 10 minutes.
 *   rules     Each rule entry has a `Test:` line. At least one has a `Proof:` line in the form of the template.
 *   proof     Each proof text is once in its file. In a new copy, the tool replaces it. The check must then fail, and
 *             its output must name the test.
 *   gate      With .agents/tools/check.py: .githooks/pre-push calls `check.py gate`. In a copy, all files are
 *             committed. The gate must stop that commit before `check.py` and let it through after. Without the
 *             program, or without a .git folder or Python 3.9+, the tool gives a note.
 *   guard     Without .agents/tools/rules.py, the tool gives a note.
 * The tool never writes into the project. It lists the rules that are only text. Its result line counts the proven
 * rules: "GOOD" does not mean that each entry has a proof.
 *
 * Exit codes: 0 good. 1 a fault. 2 bad usage.
 *
 * Limits:
 * - `gate` calls the program itself. It does not show that Git calls the hook in your clone:
 *   `python3 .agents/tools/orient.py` says if the gate is on.
 * - A rule entry is a `## ` section (or a file in a decisions folder) with a line such as `Said by:`, `Why:`,
 *   `Where:`, `Test:` or `Proof:`. The tool lists other sections and does not check them.
 * - "Names the test" means: the name is in the output, on a line that does not report a pass. The tool knows the
 *   pass lines of common test tools only.
 * - It knows the usual CI files of common hosts (CI_FILES and CI_FOLDERS below). A file of another host, or in another
 *   place, gives a fault. It reads the files as text: it does not know if CI is on, if a script in the file runs the check,
 *   or if the file ignores a red check (`npm test || true`).
 * - An absolute symbolic link in the project still points to its old target in a copy. A `.git` file (a worktree)
 *   still points to the old Git folder. A check command that writes through one of them can change the project.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const USAGE = 'usage: node tools/check-setup.mjs <project folder>';
const LIMIT = 10 * 60 * 1000;
const KEEP = 16 * 1024 * 1024;
const FIELD = /^\s*(?:[-*]\s+)?(?:\*\*)?(Said by|Why|Where|Test|Proof)(?:\*\*)?\s*:(?:\*\*)?\s*(.*?)\s*$/;
const PROOF = /^in (`+)(.+?)\1 replace (`+)(.+?)\3 with (`+)(.*?)\5\.?$/;
const GO_LINE = /^\s*(=== (RUN|PAUSE|CONT|NAME)\b|--- (PASS|SKIP):)/;
const PASS_LINE = /^\s*(# Subtest:|ok \d|[✔✓﹣]|PASS(ED)?\b)|(\.\.\. ok|\bPASSED(\s+\[\s*\d+%\])?)\s*$/;

const CI_FILES = ['.gitlab-ci.yml', '.circleci/config.yml', '.travis.yml', 'Jenkinsfile', 'azure-pipelines.yml',
  'bitbucket-pipelines.yml', 'appveyor.yml', '.appveyor.yml', '.woodpecker.yml', '.drone.yml', '.buildkite/pipeline.yml',
  '.cirrus.yml', '.semaphore/semaphore.yml', 'cloudbuild.yml', 'cloudbuild.yaml'];
const CI_FOLDERS = ['.github/workflows', '.forgejo/workflows', '.gitea/workflows', '.woodpecker'];

const read = (path) => readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
const isFile = (path) => existsSync(path) && statSync(path).isFile();

/** True when `path` is `root` or is below it. */
function inside(root, path) {
  const rel = relative(root, path);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

/** The content of a code span. CommonMark removes one space at each end of a span with a long delimiter. */
const unpad = (mark, text) => (mark.length > 1 && /^ .* $/.test(text) ? text.slice(1, -1) : text);

/** The lines of a text. Lines in fenced code blocks become empty. */
function lines(text) {
  let fence = '';
  return text.split(/\r?\n/).map((line) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1] ?? '';
    if (fence) {
      if (mark.startsWith(fence)) fence = '';
      return '';
    }
    fence = mark;
    return mark ? '' : line;
  });
}

/** The rows of the "Where to look" table: arrays of cells, without the head and the line below it. */
export function lookTable(text) {
  const all = lines(text);
  const start = all.findIndex((line) => /^##\s+Where to look\s*$/i.test(line));
  if (start < 0) return [];
  const rows = [];
  for (const line of all.slice(start + 1)) {
    if (/^#{1,2}\s/.test(line)) break;
    if (line.trim().startsWith('|')) rows.push(line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
  }
  return rows.slice(2);
}

/** The paths that a table cell names: link targets and backticked texts. */
function cellPaths(cell) {
  const found = [];
  for (const [, mark, span, link] of cell.matchAll(/(`+)(.+?)\1|\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)) {
    if (mark) found.push(unpad(mark, span));
    else if (!/^([a-z][a-z0-9+.-]+:|#)/i.test(link)) {
      const path = link.replace(/[#?].*$/, '');
      try { found.push(decodeURIComponent(path)); } catch { found.push(path); }
    }
  }
  return found.filter(Boolean);
}

/** The `## ` sections of a decisions text: { title, lines }. */
function sections(text) {
  const found = [];
  for (const line of lines(text)) {
    const head = /^##\s+(.*?)\s*$/.exec(line);
    if (head) found.push({ title: head[1], lines: [] });
    else found.at(-1)?.lines.push(line);
  }
  return found.filter((entry) => !/^open questions\b/i.test(entry.title));
}

/** All files below `dir`, without the folders that others fill. Symbolic links are not followed. */
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return ['.git', 'node_modules', '.venv', 'venv'].includes(entry.name) ? [] : walk(path);
    return entry.isFile() ? [path] : [];
  });
}

/** Read the decisions (a file or a folder). Returns { rules, others }. */
export function decisions(path) {
  let entries;
  if (!statSync(path).isDirectory()) entries = sections(read(path));
  else {
    const files = walk(path).filter((file) => /\.md$/i.test(file) && !/template/i.test(basename(file))).sort();
    entries = files.flatMap((file) => {
      const all = lines(read(file));
      if (all.filter((line) => FIELD.exec(line)?.[1] === 'Test').length > 1) return sections(read(file));
      const head = all.map((line) => /^#+\s+(.*?)\s*$/.exec(line)).find(Boolean);
      return [{ title: head?.[1] ?? basename(file), lines: all }];
    });
  }
  const rules = [];
  const others = [];
  for (const { title, lines: body } of entries) {
    const fields = body.map((line) => FIELD.exec(line)).filter(Boolean);
    if (!fields.length) {
      others.push(title);
      continue;
    }
    const rule = { title, tests: [], proofs: [], faults: [] };
    for (const [, key, value] of fields) {
      if (key === 'Test') {
        const span = /^(`+)(.+?)\1\.?$/.exec(value);
        const name = span ? unpad(span[1], span[2]) : value;
        rule.tests.push(name);
        if (!name) rule.faults.push('the Test: line is empty');
        if (/^none\b/i.test(name) && !/\bbecause\b\s*\S/i.test(name)) rule.faults.push('write "none, because ..."');
      } else if (key === 'Proof') {
        const form = PROOF.exec(value);
        const test = rule.tests.at(-1);
        if (!form) rule.faults.push('the Proof: line is not in the form of the template');
        else if (!test || /^none\b/i.test(test)) rule.faults.push('a Proof: line needs a Test: line with a name');
        else {
          const [, a, file, b, text, c, broken] = form;
          rule.proofs.push({ test, file: unpad(a, file), text: unpad(b, text), broken: unpad(c, broken) });
        }
      }
    }
    if (!rule.tests.length) rule.faults.push('no Test: line');
    rules.push(rule);
  }
  return { rules, others };
}

/** Stop a command and all programs that it started. */
function stop(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
  else {
    try { process.kill(-child.pid, 'SIGKILL'); } catch { /* the group has ended */ }
  }
}

/** Run a command with a shell in `cwd`. Resolves to { code, late, output }. */
export function runCommand(command, cwd, limit = LIMIT) {
  return launch(command, [], { cwd, limit, shell: true });
}

/** Run a program in `cwd`, with `input` as its standard input. Resolves to { code, late, output }. */
function launch(program, args, { cwd, limit = LIMIT, shell = false, input = '', extra = {} }) {
  const env = { ...process.env, NO_COLOR: '1', ...extra };
  for (const key of ['NODE_TEST_CONTEXT', 'FORCE_COLOR', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[key];
  return new Promise((done) => {
    const chunks = [];
    let size = 0;
    let late = false;
    const child = spawn(program, args, {
      cwd, env, shell, detached: process.platform !== 'win32', stdio: ['pipe', 'pipe', 'pipe'],
    });
    child.stdin.on('error', () => { /* the program ended before it read its input */ });
    child.stdin.end(input);
    const keep = (chunk) => {
      chunks.push(chunk);
      size += chunk.length;
      while (size > KEEP && chunks.length > 1) size -= chunks.shift().length;
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    const timer = setTimeout(() => { late = true; stop(child); }, limit);
    const interrupt = () => { stop(child); process.exit(1); };
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', interrupt);
    child.on('error', (error) => keep(Buffer.from(`${error.message}\n`)));
    // A program that the command left in the background would keep the pipes open.
    child.on('exit', () => { if (process.platform !== 'win32') stop(child); });
    child.on('close', (code) => {
      clearTimeout(timer);
      process.removeListener('SIGINT', interrupt);
      process.removeListener('SIGTERM', interrupt);
      done({ code, late, output: Buffer.concat(chunks).toString('utf8') });
    });
  });
}

/** True when the output of a failed run names the test on a line that does not report a pass. */
export function names(output, test) {
  const plain = output.replace(/\u001b\[[0-9;]*m/g, '')
    .split(/\r?\n/).filter((line) => ![PASS_LINE, GO_LINE].some((form) => form.test(line)));
  const text = plain.join('\n');
  const has = (all) => {
    for (let at = all.indexOf(test); at >= 0; at = all.indexOf(test, at + 1)) {
      // test_rule is not test_rule_two: the name must not go on.
      const goesOn = (a, b) => /^[\p{L}\p{N}_]{2}$/u.test(a + b);
      if (!goesOn(all[at - 1] ?? '', test[0]) && !goesOn(test.at(-1), all[at + test.length] ?? '')) return true;
    }
    return false;
  };
  return has(text) || has(text.replace(/\\([\\#])/g, '$1')); // TAP escapes # and \
}

/** Run `work` with a new copy of the project, and remove the copy. */
async function inCopy(dir, work) {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), 'check-setup-')));
  const clean = () => rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  process.once('exit', clean);
  try {
    const copy = join(temp, basename(dir) || 'project');
    cpSync(dir, copy, { recursive: true, verbatimSymlinks: true });
    return await work(copy);
  } finally {
    process.removeListener('exit', clean);
    clean();
  }
}

/** Break one rule in a copy and run the check. Returns a fault text, or '' when the test protects the rule. */
async function prove(dir, command, { test, file, text, broken }, limit) {
  const path = resolve(dir, file);
  if (isAbsolute(file) || !inside(dir, path)) return `${file} is not inside the project`;
  if (!isFile(path)) return `${file} is not a file`;
  if (!inside(dir, realpathSync(path))) return `${file} is a link to a place outside the project`;
  const bytes = readFileSync(path);
  const find = Buffer.from(text);
  let count = 0;
  for (let at = bytes.indexOf(find); at >= 0; at = bytes.indexOf(find, at + 1)) count += 1;
  if (count !== 1) return `the text is ${count} times in ${file}, not once: ${text}`;
  if (text === broken) return 'the new text is the same as the old text';
  return inCopy(dir, async (copy) => {
    const target = realpathSync(join(copy, relative(dir, path)));
    if (!inside(copy, target)) return `${file} is a link that leaves the copy`;
    const at = bytes.indexOf(find);
    const rest = bytes.subarray(at + find.length);
    writeFileSync(target, Buffer.concat([bytes.subarray(0, at), Buffer.from(broken), rest]));
    const run = await runCommand(command, copy, limit);
    if (run.late) return 'the check did not end in the time limit';
    if (run.code === 0) return 'the check still passes, so the test does not protect the rule';
    if (!names(run.output, test)) return `the check fails, but its output does not name the test: ${test}`;
    return '';
  });
}

/** The command of a Python 3.9+ on PATH as [program, ...arguments], or null. */
function findPython() {
  return [['python3'], ['python'], ['py', '-3']].find(([name, ...rest]) => spawnSync(name,
    [...rest, '-c', 'import sys; sys.exit(sys.version_info < (3, 9))']).status === 0) ?? null;
}

/** The push gate must stop a commit before the check and let it through after. Returns { note } or { fault } or {}. */
async function proveGate(dir, limit) {
  const program = '.agents/tools/check.py';
  if (!isFile(join(dir, program))) return { note: `no ${program}, so there is no push gate` };
  const hook = join(dir, '.githooks', 'pre-push');
  const calls = (line) => !/^\s*#/.test(line) && /check\.py["']?\s+gate\b/.test(line);
  if (!isFile(hook) || !read(hook).split('\n').some(calls)) {
    return { fault: '.githooks/pre-push is missing or does not call "check.py gate"' };
  }
  const git = join(dir, '.git');
  if (!existsSync(git) || !statSync(git).isDirectory()) return { note: 'not run, the project has no .git folder' };
  const python = findPython();
  if (!python) return { note: 'not run, there is no Python 3.9 or newer on PATH' };

  return inCopy(dir, async (copy) => {
    rmSync(join(copy, '.git', 'agent-check'), { force: true });
    const who = { GIT_AUTHOR_NAME: 'check-setup', GIT_AUTHOR_EMAIL: 'check@example.com' };
    const extra = { ...who, GIT_COMMITTER_NAME: who.GIT_AUTHOR_NAME, GIT_COMMITTER_EMAIL: who.GIT_AUTHOR_EMAIL };
    const run = (name, args, input) => launch(name, args, { cwd: copy, limit, input, extra });
    const [py, ...first] = python;
    const quiet = ['-c', `core.hooksPath=${join(copy, '.git', 'no-hooks')}`, '-c', 'commit.gpgsign=false'];
    for (const args of [['add', '-A'], ['commit', '-q', '--allow-empty', '--no-verify', '-m', 'check-setup']]) {
      const done = await run('git', [...quiet, ...args]);
      if (done.code !== 0) return { fault: `git ${args[0]} failed in the copy: ${done.output.trim()}` };
    }
    const sha = (await run('git', ['rev-parse', 'HEAD'])).output.trim();
    const line = `x ${sha} refs/heads/check-setup-probe ${'0'.repeat(sha.length)}\n`;
    const gate = () => run(py, [...first, program, 'gate'], line);
    if ((await gate()).code === 0) return { fault: 'it is open before the check, so it lets untested code through' };
    const check = await run(py, [...first, program]);
    if (check.code !== 0 || check.late) return { fault: `"${python.join(' ')} ${program}" fails on the committed files` };
    const open = await gate();
    if (open.code !== 0) {
      return { fault: `it stays closed after the check. Does the check change files? ${check.output.trim().split('\n').at(-1)}` };
    }
    return {};
  });
}

/** The CI files of known hosts in the project, as paths with `/`. */
export function ciFiles(dir) {
  const inFolders = CI_FOLDERS.filter((folder) => existsSync(join(dir, folder)) && statSync(join(dir, folder)).isDirectory())
    .flatMap((folder) => readdirSync(join(dir, folder)).filter((name) => /\.ya?ml$/.test(name)).map((name) => `${folder}/${name}`));
  return [...inFolders, ...CI_FILES].filter((path) => isFile(join(dir, path)));
}

/** True when a line of a CI file has the command as whole words. Lines that are a comment do not count. */
export function runsCommand(text, command) {
  const exact = command.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const whole = new RegExp(`(?<![\\w./:-])${exact}(?![\\w./:-])`);
  return text.split(/\r?\n/).some((line) => !/^\s*(#|\/\/)/.test(line) && whole.test(line));
}

/** Check the project in `folder`. `say` gets each output line. Returns true when there is no fault. */
export async function checkSetup(folder, say = console.log, limit = LIMIT) {
  const dir = realpathSync(folder);
  let good = true;
  const ok = (name, text) => say(`ok     ${name}: ${text}`);
  const fault = (name, text) => { good = false; say(`FAULT  ${name}: ${text}`); };
  const report = (name, faults, text) => (faults.length ? fault(name, faults.join('; ')) : ok(name, text));

  const agents = isFile(join(dir, 'AGENTS.md')) ? read(join(dir, 'AGENTS.md')) : null;
  const rows = lookTable(agents ?? '');
  const place = (pattern) => {
    const row = rows.find((cells) => pattern.test(cells[0]));
    const path = row && cellPaths(row.slice(1).join(' '))[0];
    return path && inside(dir, resolve(dir, path)) ? resolve(dir, path) : null;
  };
  const record = place(/decided|decision/i);
  const specs = place(/work in progress|\bspecs?\b/i);
  const template = specs && join(specs, 'TEMPLATE.md');

  const missing = [];
  if (agents === null) missing.push('no AGENTS.md');
  else {
    if (!record) missing.push('the table in AGENTS.md has no row for the decisions');
    else if (!existsSync(record)) missing.push(`no ${relative(dir, record)}`);
    if (!template) missing.push('the table in AGENTS.md has no row for the work in progress');
    else if (!isFile(template)) missing.push(`no ${relative(dir, template)}`);
  }
  const claude = join(dir, 'CLAUDE.md');
  if (isFile(claude) && !lines(read(claude)).some((line) => line.trim() === '@AGENTS.md')) {
    missing.push('CLAUDE.md has no line @AGENTS.md');
  }
  report('files', missing, 'AGENTS.md, decisions and spec template exist');

  const open = walk(dir).filter((path) => path !== template && path !== join(dir, 'starter.md')
    && statSync(path).size < KEEP && readFileSync(path).includes('[[FILL'));
  report('filled', open.map((path) => `[[FILL in ${relative(dir, path)}`), 'no open [[FILL');

  if (agents === null) {
    for (const name of ['paths', 'ci', 'check', 'rules', 'proof']) fault(name, 'not run, there is no AGENTS.md');
    return false;
  }

  const gone = rows.flatMap((cells) => cellPaths(cells.slice(1).join(' '))).filter((path) => {
    const fixed = path.includes('*') ? path.slice(0, path.indexOf('*')).replace(/[^/]*$/, '') || '.' : path;
    const full = resolve(dir, fixed);
    return isAbsolute(path) || !inside(dir, full) || !existsSync(full);
  });
  if (!rows.length) fault('paths', 'AGENTS.md has no "Where to look" table');
  else report('paths', gone.map((path) => `not in the project: ${path}`), 'the paths in the table exist');

  const ci = ciFiles(dir);
  const line = /\*\*The check, before every commit:\*\*[ \t]*(`+)(.+?)\1/.exec(agents);
  const command = line && unpad(line[1], line[2]).trim();
  const runs = ci.filter((path) => command && runsCommand(read(join(dir, path)), command));
  if (!ci.length) fault('ci', 'no CI file of a known host. The check must run where the agent does not control it');
  else if (runs.length) ok('ci', `${runs.join(', ')} has the check command`);
  else say(`note   ci: no CI file has the check command. Look if CI runs it: ${ci.join(', ')}`);
  let passes = false;
  if (!command) fault('check', 'AGENTS.md has no line "**The check, before every commit:** `...`"');
  else {
    const run = await inCopy(dir, (copy) => runCommand(command, copy, limit));
    passes = run.code === 0 && !run.late;
    if (passes) ok('check', `passes: ${command}`);
    else {
      fault('check', run.late ? `did not end in the time limit: ${command}` : `exit code ${run.code}: ${command}`);
      say(run.output.trimEnd().split(/\r?\n/).slice(-10).map((text) => `         ${text}`).join('\n'));
    }
  }

  if (!record || !existsSync(record)) {
    fault('rules', 'not run, there are no decisions');
    fault('proof', 'not run, there are no decisions');
    return false;
  }
  const { rules, others } = decisions(record);
  const bad = rules.flatMap((rule) => rule.faults.map((text) => `"${rule.title}": ${text}`));
  const proofs = rules.flatMap((rule) => rule.proofs.map((proof) => ({ ...proof, title: rule.title })));
  if (!rules.length) bad.push('the decisions have no rule entry');
  else if (!proofs.length) bad.push('no rule has a Proof: line');
  report('rules', bad, `${rules.length} rule entries, ${proofs.length} with a proof`);
  if (others.length) say(`note   not checked as rules (no field line): ${others.join('; ')}`);

  const failed = new Set();
  if (!proofs.length) fault('proof', 'not run, there is no proof');
  for (const proof of proofs) {
    if (!passes) {
      failed.add(proof.title);
      fault('proof', `"${proof.title}": not run, the check does not pass`);
      continue;
    }
    const text = await prove(dir, command, proof, limit);
    if (text) {
      failed.add(proof.title);
      fault('proof', `"${proof.title}": ${text}`);
    }
    else ok('proof', `"${proof.title}": the check fails and names ${proof.test}`);
  }

  const gate = await proveGate(dir, limit);
  if (gate.fault) fault('gate', gate.fault);
  else if (gate.note) say(`note   gate: ${gate.note}`);
  else ok('gate', 'closed before the check, open after it');
  if (!isFile(join(dir, '.agents/tools/rules.py'))) {
    say('note   guard: no .agents/tools/rules.py, so no program sees when a branch changes a rule together with its test');
  }

  for (const rule of rules) {
    const none = rule.tests.find((test) => /^none\b/i.test(test));
    if (none) say(`note   only text: "${rule.title}" (${none})`);
    else if (rule.tests.length && !rule.proofs.length) say(`note   test not proven, no proof: "${rule.title}"`);
  }
  const text = rules.filter((rule) => rule.tests.length && rule.tests.every((test) => /^none\b/i.test(test))).length;
  const proven = rules.filter((rule) => rule.proofs.length && !failed.has(rule.title)).length;
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  say(`result: ${count(proven, 'rule', 'rules')} proven, ${rules.length - proven - text} with a test that is not proven, `
    + `${text} only text, ${count(others.length, 'entry', 'entries')} not checked`);
  return good;
}

async function main(args) {
  const folder = args.length === 1 && !args[0].startsWith('-') ? args[0] : null;
  if (!folder || !existsSync(folder) || !statSync(folder).isDirectory()) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }
  try {
    const good = await checkSetup(folder);
    console.log(good ? 'GOOD: no fault' : 'FAULT: see the lines above');
    process.exitCode = good ? 0 : 1;
  } catch (error) {
    console.log(`FAULT  the tool could not finish: ${error.message}`);
    process.exitCode = 1;
  }
}

const direct = () => {
  try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; }
};
if (direct()) await main(process.argv.slice(2));
