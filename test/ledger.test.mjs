// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
// The records in docs/dev/ keep the forms of docs/dev/README.md, and no other page names their IDs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { exec, ROOT } from './helpers/repo.mjs';

const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const lines = (text) => text.split(/\r?\n/);
const cellsOf = (line) => line.split(/(?<!\\)\|/).slice(1, -1).map((cell) => cell.trim());
const tableRows = (text) => lines(text).filter((line) => line.startsWith('|')).map(cellsOf)
  .filter((cells) => cells[0] !== 'ID' && !/^:?-+:?$/.test(cells[0] ?? ''));

function realDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

function decisionFaults(text) {
  const faults = [];
  const entries = text.split(/^(?=## )/m).filter((part) => part.startsWith('## ')).map((part) => {
    const [, id, title] = /^## (D-\d{2}): (.*\S)/.exec(part) ?? [];
    const field = (key) => new RegExp(`^${key}:[ \\t]*(.*?)[ \\t\\r]*$`, 'm').exec(part)?.[1];
    if (!id) faults.push(`bad heading: ${lines(part)[0]}`);
    if (!['accepted', 'superseded'].includes(field('Status'))) faults.push(`${id}: bad Status`);
    if (!realDate(field('Decided') ?? '')) faults.push(`${id}: bad Decided date`);
    if (!field('Why')) faults.push(`${id}: no Why`);
    return [id, field('Status'), title];
  });
  if (!entries.length) faults.push('no entries');
  entries.forEach(([id], i) => {
    const want = `D-${String(i + 1).padStart(2, '0')}`;
    if (id !== want) faults.push(`${id} where ${want} must be`);
  });
  const table = JSON.stringify(tableRows(text));
  if (table !== JSON.stringify(entries)) faults.push('the table is not equal to the entries');
  return faults;
}

function backlogFaults(text) {
  const faults = [];
  const next = Number(/^Next unused ID is B-(\d{2,})\./m.exec(text)?.[1]);
  if (!next) faults.push('no counter');
  const seen = new Set();
  for (const cells of tableRows(text)) {
    const [id, status, area, what, where, by, ref] = cells;
    if (cells.length !== 7 || !/^B-\d{2,}$/.test(id)) { faults.push(`bad row: ${cells.join(' | ')}`); continue; }
    if (!['open', 'doing', 'done', 'wontfix'].includes(status)) faults.push(`${id}: bad status ${status}`);
    if (!['starter', 'tools', 'docs', 'ci', 'evidence'].includes(area)) faults.push(`${id}: bad area ${area}`);
    if (!what || !where || !by) faults.push(`${id}: empty cell`);
    if (['done', 'wontfix'].includes(status) && !ref) faults.push(`${id}: closed without Ref`);
    if (seen.has(id)) faults.push(`${id}: used twice`);
    if (next && Number(id.slice(2)) >= next) faults.push(`${id}: the counter is not larger`);
    seen.add(id);
  }
  return faults;
}

function logFaults(text) {
  const faults = [];
  let last = '';
  let started = false;
  for (const line of lines(text)) {
    started ||= /^[-*] /.test(line);
    if (!started || !line.trim()) continue;
    const date = /^- \[(\d{4}-\d{2}-\d{2})\] (build|decide|repair|release|wip) \| \S/.exec(line)?.[1];
    if (!date || !realDate(date)) faults.push(`bad line: ${line}`);
    else if (date < last) faults.push(`out of order: ${line}`);
    else last = date;
  }
  if (!started) faults.push('no events');
  return faults;
}

// The records name their IDs. Tests and the skill pages (with their copies) may show the form.
const MAY_NAME = /^(docs\/dev|test|\.agents\/skills|\.claude\/skills)\//;

/** `path: ID` for each ID that a page outside the records names. `pages` is [path, text] pairs. */
const idFaults = (pages) => pages.filter(([path, text]) => !MAY_NAME.test(path) && !text.includes('\0'))
  .flatMap(([path, text]) => (text.match(/\b[DB]-\d{2,}\b/g) ?? []).map((id) => `${path}: ${id}`));

test('each decision has its form, the table equals the entries and no number is missing', () => {
  assert.deepEqual(decisionFaults(read('docs/dev/decisions.md')), []);
});

test('the decision check finds a wrong table, a gap, a bad status and a date that does not exist', () => {
  const entry = (id, status = 'accepted', date = '2020-02-01') =>
    `## ${id}: T\nStatus: ${status}\nDecided: ${date}\nWhy: w\n`;
  const table = (...ids) => `| ID | Status | Decision |\n| --- | --- | --- |\n${
    ids.map((id) => `| ${id} | accepted | T |\n`).join('')}`;
  assert.deepEqual(decisionFaults(table('D-01') + entry('D-01')), []);
  assert.deepEqual(decisionFaults((table('D-01') + entry('D-01')).replaceAll('\n', '\r\n')), []);
  assert.match(decisionFaults(table() + entry('D-01')).join(), /table/);
  assert.match(decisionFaults(table('D-02') + entry('D-02')).join(), /D-02 where D-01/);
  assert.match(decisionFaults(table('D-01') + entry('D-01', 'maybe')).join(), /bad Status/);
  assert.match(decisionFaults(table('D-01') + entry('D-01', 'accepted', '2020-02-30')).join(), /Decided/);
  assert.match(decisionFaults(table('D-01') + entry('D-01').replace('Why: w', '')).join(), /no Why/);
  assert.match(decisionFaults('').join(), /no entries/);
});

test('each backlog row has its form and the counter is larger than each ID', () => {
  assert.deepEqual(backlogFaults(read('docs/dev/backlog.md')), []);
});

test('the backlog check finds each kind of bad row', () => {
  const page = (...rows) => `Next unused ID is B-03. Advance it.\n| ID | Status |\n| --- | --- |\n${rows.join('\n')}\n`;
  const row = (id, status = 'open', area = 'ci', ref = '') => `| ${id} | ${status} | ${area} | w | p | me | ${ref} |`;
  assert.deepEqual(backlogFaults(page(row('B-01'), row('B-02', 'done', 'ci', 'pr'))), []);
  assert.match(backlogFaults(page(row('B-01', 'later'))).join(), /bad status/);
  assert.match(backlogFaults(page(row('B-01', 'open', 'tax'))).join(), /bad area/);
  assert.match(backlogFaults(page(row('B-01', 'wontfix'))).join(), /without Ref/);
  assert.match(backlogFaults(page(row('B-01', 'done'))).join(), /without Ref/);
  assert.match(backlogFaults(page(row('B-01'), row('B-01'))).join(), /twice/);
  assert.match(backlogFaults(page(row('B-03'))).join(), /counter/);
  assert.match(backlogFaults(page('| B-01 | open |')).join(), /bad row/);
  assert.match(backlogFaults(row('B-01')).join(), /no counter/);
});

test('each log line has its form, a real date and its place in time', () => {
  assert.deepEqual(logFaults(read('docs/dev/log.md')), []);
});

test('the log check finds a bad kind, a date that does not exist and a wrong order', () => {
  const line = (date, kind = 'build') => `- [${date}] ${kind} | x\n`;
  assert.deepEqual(logFaults(`# Log\n\nText.\n\n${line('2020-01-01')}${line('2020-01-01')}`), []);
  assert.match(logFaults(line('2020-01-01', 'chat')).join(), /bad line/);
  assert.match(logFaults(line('2021-02-29')).join(), /bad line/);
  assert.match(logFaults(line('2020-01-02') + line('2020-01-01')).join(), /out of order/);
  assert.match(logFaults(`${line('2020-01-01')}more words\n`).join(), /bad line/);
  assert.match(logFaults('# Log\n').join(), /no events/);
});

// New files that Git does not ignore count too, so the check sees them before the commit.
test('no decision or backlog ID appears outside docs/dev', () => {
  const listed = exec('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT });
  assert.equal(listed.code, 0, listed.err);
  const paths = listed.out.split('\0').filter((path) => {
    const full = join(ROOT, path);
    return path && existsSync(full) && statSync(full).isFile();
  });
  assert.ok(paths.includes('AGENTS.md'));
  assert.deepEqual(idFaults(paths.map((path) => [path, read(path)])), []);
});

test('the ID check finds an ID in a page and skips records, tests, skills and binary files', () => {
  const pages = ['README.md', 'tools/a.mjs', 'docs/dev/backlog.md', 'test/a.test.mjs', '.agents/skills/a/SKILL.md',
    '.claude/skills/a/SKILL.md'].map((path) => [path, 'see B-01 and D-02, not XB-01 or D-nn']);
  assert.deepEqual(idFaults([...pages, ['logo.png', '\0 B-01']]),
    ['README.md: B-01', 'README.md: D-02', 'tools/a.mjs: B-01', 'tools/a.mjs: D-02']);
});
