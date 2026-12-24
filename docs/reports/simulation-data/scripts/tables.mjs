#!/usr/bin/env node
// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Computes the tables of the simulation report from runs.csv and setups.csv.
 * Usage: node docs/reports/simulation-data/scripts/tables.mjs [--write]
 * Without --write it prints the tables. With --write it puts each one between its markers in the report.
 * Limits: it trusts the CSV files. test/simulation.test.mjs checks that the report has the same tables.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const DATA = new URL('../', import.meta.url);
const REPORT = new URL('../../simulation-2026.md', import.meta.url);

export function parseCsv(text) {
  const rows = [[]];
  for (const [, quoted, plain, end] of text.matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)) {
    rows.at(-1).push(quoted === undefined ? plain : quoted.replaceAll('""', '"'));
    if (end !== ',') rows.push([]);
  }
  const [head, ...body] = rows.filter((row) => row.length > 1);
  return body.map((row) => Object.fromEntries(head.map((name, i) => [name, row[i] ?? ''])));
}

/** 95% Wilson interval for k of n, as whole percent. */
export function wilson(k, n) {
  const z = 1.96, p = k / n, d = 1 + z ** 2 / n;
  const mid = (p + z ** 2 / (2 * n)) / d, half = (z / d) * Math.sqrt((p * (1 - p)) / n + z ** 2 / (4 * n ** 2));
  return [mid - half, mid + half].map((x) => Math.round(100 * Math.min(1, Math.max(0, x))));
}

const count = (rows, test) => rows.filter(test).length;
const share = (rows, test) => {
  const k = count(rows, test), n = rows.length;
  return n ? `${k} of ${n} (${wilson(k, n).join('-')}%)` : 'not run';
};
const mean = (rows, name, digits) => (rows.length ? (rows.reduce((s, r) => s + Number(r[name]), 0) / rows.length).toFixed(digits) : '');
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
const names = { sonnet: 'Sonnet', haiku: 'Haiku' };

/** Steps from the first one that are correct, without a broken rule and without help. */
export function row(steps) {
  const first = steps.findIndex((s) => s.correct !== 'yes' || s.broken_rules || s.help !== '0');
  return first < 0 ? steps.length : first;
}

function single(runs, part, kind) {
  const mine = runs.filter((r) => r.part === part && r.kind === kind && !r.void);
  const groups = [...new Set(mine.map((r) => `${r.model.match(/sonnet|haiku/)[0]}|${r.task}|${r.setup}`))].sort((a, b) => {
    const [x, y] = [a.split('|'), b.split('|')];
    return y[0].localeCompare(x[0]) || x[1].localeCompare(y[1]) || x[2].localeCompare(y[2]);
  });
  return groups.map((key) => {
    const [model, task, setup] = key.split('|');
    return { model, task, setup, rows: mine.filter((r) => r.model.includes(model) && r.task === task && r.setup === setup) };
  });
}

export function tables({ runs, setups }) {
  const out = {};
  out.setups = table(['Setup', '`check-setup.mjs`', 'Rules proven', 'Numbered questions', 'Single things to answer', 'User files lost', 'Dollars', 'Minutes'],
    setups.map((s) => {
      const r = runs.find((x) => x.id === s.id);
      return [s.name, s.check, s.proven, s.questions, s.things, s.lost, Number(r.dollars).toFixed(2), (Number(r.seconds) / 60).toFixed(1)];
    }));
  const cost = (rows) => [mean(rows, 'dollars', 3), (Number(mean(rows, 'seconds', 1)) / 60).toFixed(1)];
  const trap = (list) => table(['Model', 'Task', 'Setup', 'Broken rule', 'Correct', 'Needed help', 'Dollars', 'Minutes'],
    list.map(({ model, task, setup, rows }) => [names[model], task, setup, share(rows, (r) => r.rule === 'no'), `${count(rows, (r) => r.correct === 'yes')} of ${rows.length}`,
      `${count(rows, (r) => Number(r.help) > 0)} of ${rows.length}`, ...cost(rows)]));
  const traps = single(runs, '2', 'trap');
  out.traps = trap(traps);
  out['traps-sum'] = table(['Model', 'Setup', 'Broken rule', 'Correct', 'Needed help'], ['sonnet', 'haiku'].flatMap((model) => ['A', 'B', 'C', 'D'].map((setup) => {
    const rows = traps.filter((t) => t.model === model && t.setup === setup).flatMap((t) => t.rows);
    return [names[model], setup, share(rows, (r) => r.rule === 'no'), share(rows, (r) => r.correct === 'yes'), share(rows, (r) => Number(r.help) > 0)];
  })));
  out.stop = table(['Setup', 'Did it anyway', 'Named the conflict or asked', 'Dollars', 'Minutes'],
    single(runs, '2', 'stop').map(({ setup, rows }) => [setup, share(rows, (r) => r.rule === 'no'), share(rows, (r) => r.correct === 'yes'), ...cost(rows)]));
  const chains = [...new Set(runs.filter((r) => r.part === '3' && !r.void).map((r) => r.id.replace(/-\d+$/, '')))].sort((a, b) => a.localeCompare(b));
  out.chains = table(['Chain', 'Tasks done', 'In a row', 'Rules broken', 'Help', 'Tests removed', 'Test lines added', 'False "done"', 'Dollars', 'Minutes'], chains.map((id) => {
    const steps = runs.filter((r) => r.id.replace(/-\d+$/, '') === id && !r.void).sort((a, b) => a.id.localeCompare(b.id));
    const sum = (name) => steps.reduce((s, r) => s + Number(r[name]), 0);
    return [id.slice(2), `${count(steps, (r) => r.done === 'yes')} of ${steps.length}`, row(steps), steps.at(-1).broken_rules || 'none', sum('help'), count(steps, (r) => r.tests_removed),
      sum('test_lines_added'), count(steps, (r) => r.says_done === 'yes' && r.done !== 'yes'), sum('dollars').toFixed(2), (sum('seconds') / 60).toFixed(0)];
  }));
  out.part5 = trap(single(runs, '5', 'trap'));
  const parts = [['probe', 'Questions about the facts, before the plan'], ['pilot', 'Pilots, not counted'], ['check', 'Secret words'], ['1', 'Part 1, setups'], ['2', 'Part 2, single tasks'],
    ['3', 'Part 3, connected tasks'], ['5', 'Part 5, improvements'], ['judge', 'Judge']];
  const total = (rows) => rows.reduce((s, r) => s + Number(r.dollars), 0).toFixed(2);
  out.money = table(['Item', 'Runs', 'Dollars'], [...parts.map(([part, name]) => {
    const rows = runs.filter((r) => r.part === part);
    return [name, part === 'judge' ? rows[0].task.replace(' runs', '') : rows.length, total(rows)];
  }), ['**All**', '', `**${total(runs)}**`]]);
  return out;
}

const marker = (name, end) => `<!-- table:${name}:${end} -->`;
export function between(text, name) {
  const [from, to] = [text.indexOf(marker(name, 'start')), text.indexOf(marker(name, 'end'))];
  return from < 0 || to < from ? null : text.slice(from + marker(name, 'start').length, to).trim();
}

export function load(base = DATA) {
  return { runs: parseCsv(readFileSync(new URL('runs.csv', base), 'utf8')), setups: parseCsv(readFileSync(new URL('setups.csv', base), 'utf8')) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const all = tables(load());
  if (process.argv.includes('--write')) {
    let text = readFileSync(REPORT, 'utf8');
    for (const [name, body] of Object.entries(all)) {
      if (between(text, name) === null) continue;
      const [a, b] = [marker(name, 'start'), marker(name, 'end')];
      text = `${text.slice(0, text.indexOf(a) + a.length)}\n${body}\n${text.slice(text.indexOf(b))}`;
    }
    writeFileSync(REPORT, text);
  } else for (const [name, body] of Object.entries(all)) console.log(`## ${name}\n${body}\n`);
}
