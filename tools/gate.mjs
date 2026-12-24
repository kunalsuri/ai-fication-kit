#!/usr/bin/env node
// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * gate: a Claude Code PreToolUse hook that stops an untested `git push`.
 *
 * Usage: node tools/gate.mjs < hook.json     (hook.json: {"tool_input": {"command": "..."}, "cwd": "..."})
 * Exit codes: 0 the command may run. 2 the command is blocked; stderr gives the reason.
 *
 * For a push, the checkout must be clean and tested. If it is not tested, the gate runs `tools/run.mjs --quiet`.
 * Each pushed source must have the tested tree. Deleting a branch needs no test.
 * When the gate is not sure, it blocks. The body of a heredoc is text, but not when the same line starts a shell.
 *
 * Limits:
 * - `bash -c "git push"`, `"$(git push)"` (also in a heredoc), Git aliases and scripts pass the gate.
 * - Other programs that start programs, such as `ssh host git push` or `make push`, pass the gate.
 * - The gate reads PowerShell lines with the rules of a Unix shell.
 * - The gate does not read Git push settings, such as push.default=matching or remote.<name>.push.
 * - Only Git commands count as a change before a push. Other commands that write files pass.
 * - A hook that times out blocks only with "onFailure": "block" in .claude/settings.json. Old versions of Claude Code
 *   may not know this field.
 * - The gate runs only in Claude Code. Only branch protection on the host stops every push.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHANGES = new Set(['commit', 'merge', 'checkout', 'switch', 'reset', 'rebase', 'cherry-pick', 'revert', 'pull',
  'am', 'stash']);
// Words that can stand before the program name.
const LEADERS = new Set(['{', '!', 'if', 'then', 'elif', 'else', 'while', 'until', 'do', 'time', 'command']);
// Programs that start another program. Their options are not known here: the next word "git" counts as the program.
const STARTERS = new Set(['env', 'exec', 'eval', 'nohup', 'timeout', 'sudo', 'doas', 'nice', 'ionice', 'stdbuf',
  'setsid', 'xargs', 'coproc', 'function', 'winpty', 'caffeinate', 'builtin']);
const SHELL = /^(.*[\\/])?(ba|z|da|k|fi)?sh(\.exe)?$/i;
const ASSIGNMENT = /^[A-Za-z_]\w*\+?=/;

/**
 * The position of the last character of the heredoc bodies that start after `at`, or null when an end is missing.
 * Each mark is { word, tabs }: the closing word, and whether tabs can stand before it.
 */
function skipBodies(line, at, marks) {
  let next = at + 1;
  for (const { word, tabs } of marks) {
    for (let closed = false; !closed;) {
      if (next >= line.length) return null;
      const end = line.indexOf('\n', next) < 0 ? line.length : line.indexOf('\n', next);
      const text = line.slice(next, end).replace(/\r$/, '');
      closed = (tabs ? text.replace(/^\t+/, '') : text) === word;
      next = end + 1;
    }
  }
  return next - 1;
}

/** The end of the sum (( ... )) that opens at `at`, or -1 when the two brackets do not close together. */
function sumEnd(line, at) {
  let depth = 0;
  for (let i = at; i < line.length; i++) {
    if (line[i] === '\\') i++;
    else if (`"'`.includes(line[i])) { // a bracket in a quoted text does not count
      const end = line.indexOf(line[i], i + 1);
      if (end > 0) i = end;
    }
    else if (line[i] === '(') depth++;
    else if (line[i] === ')' && --depth === 1) return line[i + 1] === ')' ? i : -1;
  }
  return -1;
}

/** Split a shell line into commands, each a list of words. Returns null when a quote stays open. */
export function commands(line) {
  const list = [];
  let words = [];
  let word = null; // null: no word is open
  let redirect = false; // the next word is the target of a redirection
  let heredoc = null; // the next word closes a heredoc
  let marks = []; // the heredocs whose bodies start on the next line
  let first = 0; // the first command of the current line
  let sum = -1; // the end of the last (( ... )): before it, << is a sign of arithmetic
  const add = (text) => { word = (word ?? '') + text; };
  const endWord = () => {
    if (word === null) return;
    if (heredoc) marks.push({ word, tabs: heredoc === '<<-' });
    else if (!redirect) words.push(word);
    word = null;
    redirect = false;
    heredoc = null;
  };
  const endCommand = () => {
    endWord();
    if (words.length) list.push(words);
    words = [];
    redirect = false;
  };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '\\') {
      const next = line[++i] ?? '';
      if (next === '\r' && line[i + 1] === '\n') i++;
      else if (next !== '\n') add(next);
    } else if (c === "'") {
      const ansi = line[i - 1] === '$';
      let end = i + 1;
      while (end < line.length && line[end] !== "'") end += ansi && line[end] === '\\' ? 2 : 1;
      if (end >= line.length) return null;
      add(line.slice(i + 1, end));
      i = end;
    } else if (c === '"') {
      add('');
      for (i++; i < line.length && line[i] !== '"'; i++) {
        if (line[i] === '\\' && '"\\$`\n'.includes(line[i + 1])) {
          if (line[++i] !== '\n') add(line[i]);
        } else add(line[i]);
      }
      if (i >= line.length) return null;
    } else if (c === '#' && word === null) {
      while (i + 1 < line.length && line[i + 1] !== '\n') i++;
    } else if (c === '<' || c === '>' || (c === '&' && line[i + 1] === '>')) {
      if (word !== null && /^\d+$/.test(word)) word = null; // the number in 2>file
      endWord();
      const start = i;
      while ('<>&|-'.includes(line[i + 1] || ' ')) i++;
      const sign = line.slice(start, i + 1);
      if (start > sum && (sign === '<<' || sign === '<<-')) heredoc = sign;
      redirect = !/[<>]&-$/.test(sign); // 2>&- has no target
    } else if (';&|()`\n'.includes(c)) {
      if (c === '(' && line[i + 1] === '(' && i > sum) sum = sumEnd(line, i);
      endCommand();
      if (c !== '\n') continue;
      const shell = list.slice(first).some((command) => command.some((text) => SHELL.test(text)));
      if (marks.length && !shell) {
        // Without the closing word, read the text as commands.
        i = skipBodies(line, i, marks) ?? i;
      }
      marks = [];
      first = list.length;
    }
    else if (' \t\r'.includes(c)) endWord();
    else add(c);
  }
  endCommand();
  return list;
}

const GIT = /^git(\.exe)?$/;
const nameOf = (word) => word.split(/[\\/]/).pop().toLowerCase();

/** Read one command. Returns { program, args, env }: the program name without folder, and the VAR= names before it. */
function parse(words) {
  const env = [];
  let i = 0;
  let wrapped = false;
  for (; i < words.length; i++) {
    if (ASSIGNMENT.test(words[i])) env.push(words[i].split('=')[0]);
    else if (STARTERS.has(nameOf(words[i]))) {
      const next = words.findIndex((word, at) => at > i && GIT.test(nameOf(word)));
      if (next < 0) break;
      env.push(...words.slice(i, next).filter((word) => ASSIGNMENT.test(word)).map((word) => word.split('=')[0]));
      i = next;
      break;
    } else if (LEADERS.has(words[i])) wrapped = true;
    else if (!(wrapped && /^(-|\d)/.test(words[i]))) break; // options of time and command
  }
  const program = nameOf(words[i] ?? '');
  return { program, args: words.slice(i + 1), env };
}

/** Read the arguments of git. Returns { name, args, folders, elsewhere }. */
function subcommand(args) {
  const folders = [];
  let elsewhere = false;
  let i = 0;
  for (; i < args.length && args[i].startsWith('-'); i++) {
    if (/^--(git-dir|work-tree|namespace)(=|$)/.test(args[i])) elsewhere = true;
    if (args[i] === '-C') folders.push(args[i + 1] ?? '');
    if (/^(-C|-c|--git-dir|--work-tree|--namespace|--config-env|--attr-source)$/.test(args[i])) i++;
  }
  return { name: args[i], args: args.slice(i + 1), folders, elsewhere };
}

/** Read the arguments of `git push`. Returns { sources } to check, or {} for a push that only deletes. */
function pushed(args) {
  const plain = [];
  let remove = false;
  let options = true;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (options && arg === '--') options = false;
    else if (options && arg.startsWith('--')) {
      const name = arg.split('=')[0];
      // Git accepts a short form of a long option, such as --mirr.
      const wide = name.length > 3 && ['--all', '--mirror', '--branches', '--tags'].find((f) => f.startsWith(name));
      if (wide) throw new Blocked(`${wide} can push commits that were not tested. Name each branch.`);
      if (name.length > 3 && '--delete'.startsWith(name)) remove = true;
      if (['--push-option', '--receive-pack', '--exec', '--repo'].includes(arg)) i++;
    } else if (options && arg.startsWith('-') && arg.length > 1) {
      const at = arg.indexOf('o'); // -o takes a value: the rest of this word, or the next word
      if (arg.slice(1, at < 0 ? undefined : at).includes('d')) remove = true;
      if (at === arg.length - 1) i++;
    } else plain.push(arg);
  }
  const specs = plain.slice(1); // the first one names the remote
  if (remove && specs.length) return {};
  const sources = [];
  for (let i = 0; i < specs.length; i++) {
    if (specs[i] === 'tag' && i + 1 < specs.length) sources.push(`refs/tags/${specs[++i]}`);
    else {
      const spec = specs[i].replace(/^\+/, '');
      if (spec === ':') throw new Blocked('the refspec ":" pushes all matching branches. Name each branch.');
      const source = spec.split(':')[0];
      if (source) sources.push(source);
    }
  }
  return specs.length && !sources.length ? {} : { sources };
}

class Blocked extends Error {}

function git(cwd, ...args) {
  const done = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (done.error || done.status !== 0) {
    throw new Blocked(`git ${args.join(' ')} failed in ${cwd}: ${done.error?.message ?? done.stderr.trim()}`);
  }
  return done.stdout.trim();
}

/** The folder after `cd target`, or null when the gate cannot know it. */
function move(folder, target) {
  if (folder === null || target === undefined || target.startsWith('-') || target.includes('$')) return null;
  let path = target.replace(/^~(?=$|\/)/, () => homedir());
  if (process.platform === 'win32') path = path.replace(/^\/([a-z])(?=$|\/)/i, '$1:'); // Git Bash writes C: as /c
  return resolve(folder, path);
}

/** Find the pushes in a line that need a test. Throws Blocked for a push that can never pass. */
export function pushes(line, start) {
  const list = commands(line);
  if (list === null) {
    if (line.includes('git') && line.includes('push')) throw new Blocked('cannot read this line (open quote).');
    return [];
  }
  const found = [];
  let folder = start;
  let changed = false;
  for (const words of list) {
    const { program, args, env } = parse(words);
    if (program === 'cd' || program === 'pushd') folder = move(folder, args.find((a) => a !== '--'));
    if (program === 'popd') folder = null;
    if (program !== 'git' && program !== 'git.exe') continue;
    const sub = subcommand(args);
    if (CHANGES.has(sub.name)) changed = true;
    if (sub.name !== 'push') continue;
    const { sources } = pushed(sub.args);
    if (!sources) continue; // it only deletes
    if (changed) throw new Blocked('an earlier command changes HEAD or files: push in a separate command.');
    const at = sub.folders.reduce(move, folder);
    const elsewhere = sub.elsewhere || env.some((name) => name === 'GIT_DIR' || name === 'GIT_WORK_TREE');
    const top = (cwd) => git(cwd, 'rev-parse', '--show-toplevel');
    if (at === null || elsewhere || top(at) !== top(ROOT)) {
      throw new Blocked(`this gate tests only ${ROOT}. Run a plain "git push" from that folder.`);
    }
    found.push(sources);
  }
  return found;
}

/** Decide on the hook input. Returns when the command may run; throws when it may not. */
export async function check(text) {
  const input = JSON.parse(text);
  const line = input?.tool_input?.command;
  if (typeof line !== 'string') throw new Blocked('the hook input has no tool_input.command.');
  const found = pushes(line, typeof input.cwd === 'string' ? input.cwd : ROOT);
  if (!found.length) return;
  if (git(ROOT, 'status', '--porcelain', '--untracked-files=all')) {
    throw new Blocked('the checkout has uncommitted or untracked files: commit first.');
  }
  const runner = join(ROOT, 'tools', 'run.mjs');
  const { tested } = await import(pathToFileURL(runner).href);
  if (!(await tested(ROOT))) {
    const run = spawnSync(process.execPath, [runner, '--quiet'],
      { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    if (run.error || run.status !== 0 || !(await tested(ROOT))) {
      const tail = `${run.stdout ?? ''}${run.stderr ?? ''}`.trimEnd().split(/\r?\n/).slice(-40).join('\n');
      const why = run.error?.message ?? (run.status === 0 ? 'the run left no record' : `exit ${run.status}`);
      throw new Blocked(`the tests did not pass (${why}).\n${tail}`);
    }
  }
  const tree = git(ROOT, 'rev-parse', 'HEAD^{tree}');
  for (const source of found.flat()) {
    if (git(ROOT, 'rev-parse', '--verify', '--end-of-options', `${source}^{tree}`) !== tree) {
      throw new Blocked(`"${source}" is not what was tested. Check it out, then push it.`);
    }
  }
}

async function main() {
  // Only exit code 2 blocks. Keep 2 until the check ends well, whatever stops the process.
  let allowed = false;
  process.on('exit', () => { process.exitCode = allowed ? 0 : 2; });
  try {
    await check(readFileSync(0, 'utf8'));
    allowed = true;
  } catch (error) {
    const reason = error instanceof Blocked ? error.message : `the gate failed: ${error?.stack ?? error}`;
    process.stderr.write(`Push gate: ${reason}\n`);
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
