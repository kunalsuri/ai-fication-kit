// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
// Small projects in a temporary folder, for tests. A tool finds its project from its own place, so a test copies the
// real tool into the small project and runs it there as a user would. No test reads this machine's Git settings.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The environment for child processes: no Git settings of this machine, and no trace of the outer test run. */
export function cleanEnv(extra = {}) {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (!key.startsWith('GIT_') && key !== 'NODE_TEST_CONTEXT' && !key.startsWith('NODE_V8_')) env[key] = value;
  }
  return {
    ...env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(ROOT, 'test', 'helpers', 'empty.gitconfig'),
    GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.com', ...extra,
  };
}

/** Run a program and wait. Returns { code, out, err }. Options: cwd, input (text for stdin), env (extra variables). */
export function exec(program, args, { cwd, input = '', env = {} } = {}) {
  const done = spawnSync(program, args, { cwd, input, env: cleanEnv(env), encoding: 'utf8' });
  if (done.error) throw done.error;
  return { code: done.status, out: done.stdout, err: done.stderr };
}

/**
 * Make a small project and remove it when the test `t` ends.
 * files: { 'path/in/project': 'content' }. tools: names in tools/ to copy, such as 'run.mjs'. git: false for no Git.
 * Returns { dir, write(files), git(...args), commit(message), node(script, args, options) }.
 */
export function project(t, { files = {}, tools = [], git = true } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'aikit-')));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const write = (entries) => {
    for (const [name, content] of Object.entries(entries)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), content);
    }
  };
  write(files);
  for (const name of tools) {
    mkdirSync(join(dir, 'tools'), { recursive: true });
    copyFileSync(join(ROOT, 'tools', name), join(dir, 'tools', name));
  }
  const runGit = (...args) => {
    const done = exec('git', args, { cwd: dir });
    if (done.code !== 0) throw new Error(`git ${args.join(' ')}: ${done.err}`);
    return done.out.trim();
  };
  const commit = (message = 'change') => { runGit('add', '-A'); runGit('commit', '-q', '--allow-empty', '-m', message); };
  if (git) { runGit('init', '-q', '-b', 'main'); commit('start'); }
  return { dir, write, git: runGit, commit, node: (script, args = [], options = {}) =>
    exec(process.execPath, [join(dir, script), ...args], { cwd: dir, ...options }) };
}
