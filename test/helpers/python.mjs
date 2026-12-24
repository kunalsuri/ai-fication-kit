// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * For the tests of the programs that starter.md puts into a project: find Python, and make those files.
 *
 * Usage: python() gives the command as a list, for example ['python3']. programs(true) gives { path: text } of all
 * programs. settings({ check: '...' }) gives a filled .agents/project.json.
 * Exit codes: none, this is a module. python() throws when there is no Python 3.9 or newer: a test then fails.
 * Limits: looks for python3, python and py -3 on PATH, as the push hook does.
 */
import { spawnSync } from 'node:child_process';
import { fill, parseFullTemplates, parseTemplates, read } from './starter.mjs';

let found;

export function python() {
  found ??= [['python3'], ['python'], ['py', '-3']].find(([name, ...rest]) => spawnSync(name,
    [...rest, '-c', 'import sys; sys.exit(sys.version_info < (3, 9))']).status === 0);
  if (!found) throw new Error('no Python 3.9 or newer on PATH (python3, python, py -3). Install it: the tests need it.');
  return found;
}

/** The programs of starter.md: Small has three, Full has one more. */
export function programs(full = false) {
  const starter = read('starter.md');
  const all = [...parseTemplates(starter), ...(full ? parseFullTemplates(starter) : [])];
  return Object.fromEntries(all.filter(([path]) => path.startsWith('.agents/tools/')).map(([path, block]) => [path, block.body]));
}

export const PLACES = {
  main: 'default branch',
  check: "the project's own command for all tests and lint; join more than one with &&",
  one_test: 'the command that runs one test, as JSON texts with commas, one of them with {name}; nothing if there is none',
  agent: 'the command that starts one agent session, as JSON texts with commas, one of them with {prompt}; nothing for Small',
};

/** A filled .agents/project.json. check is a text, one_test and agent are lists. */
export function settings({ main = 'main', check = 'node --test', one_test = [], agent = [] } = {}) {
  const inner = (value) => JSON.stringify(value).slice(1, -1);
  const template = parseTemplates(read('starter.md')).get('.agents/project.json');
  if (!template) throw new Error('no template: .agents/project.json');
  return fill(template.body, [[PLACES.main, main], [PLACES.check, inner(check)],
    [PLACES.one_test, inner(one_test)], [PLACES.agent, inner(agent)]]);
}
