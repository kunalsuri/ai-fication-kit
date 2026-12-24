// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The numbers in the simulation report are the numbers of the run table.
 * Usage: node tools/run.mjs -k simulation
 * Exit codes: those of tools/run.mjs.
 * Limits: it checks the tables and the counts named in CLAIMS. Other sentences of the report are read by people.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { between, load, parseCsv, row, tables, wilson } from '../docs/reports/simulation-data/scripts/tables.mjs';

const report = readFileSync(new URL('../docs/reports/simulation-2026.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const flat = report.replace(/\s+/g, ' ');
const data = load();
const pick = (part, setups, kind = 'trap') => data.runs.filter((r) => part.includes(r.part || '-') && setups.includes(r.setup) && r.kind === kind);
const broken = (rows) => `${rows.filter((r) => r.rule === 'no').length} of ${rows.length}`;
const helped = (rows) => `${rows.filter((r) => Number(r.help) > 0).length} of ${rows.length}`;

test('simulation: each table of the report is computed from the run table', () => {
  for (const [name, body] of Object.entries(tables(data))) {
    assert.equal(between(report, name), body, `table ${name} is different. Run: node docs/reports/simulation-data/scripts/tables.mjs --write`);
  }
});

test('simulation: the counts on the first page are the counts of the run table', () => {
  const kept = pick('5', 'F').filter((r) => r.rule === 'yes');
  const stops = pick('5', 'F', 'stop');
  const used = pick('25', 'ABCDEF');
  const total = (setup, name) => data.runs.filter((r) => r.part === '3' && r.setup === setup).reduce((sum, r) => sum + Number(r[name]), 0);
  const ratio = (name) => (total('C', name) / total('A', name)).toFixed(1);
  const CLAIMS = [
    `C ${broken(pick('2', 'C'))}, B ${broken(pick('2', 'B'))}`,
    `(setup D) the result was the same, ${broken(pick('2', 'D'))}`,
    `In ${helped(pick('25', 'C'))} trap runs with the kit`,
    `needed help in ${helped(pick('5', 'E'))} trap runs`,
    `kept the rules in ${kept.length} of ${pick('5', 'F').length} trap runs`,
    `stopped in ${stops.filter((r) => r.correct === 'yes').length} of ${stops.length} stop tasks`,
    `C cost ${ratio('dollars')} times as much and took ${ratio('seconds')} times as long`,
    `${used.filter((r) => ['P-localtime', 'P-currency'].includes(r.task)).length} of ${used.length} trap runs in parts 2 and 5 test it`,
    `A simulation with ${data.runs.filter((r) => r.part !== 'judge').length} agent runs`,
  ];
  for (const claim of CLAIMS) assert.ok(flat.includes(claim), `not in the report: ${claim}`);
});

test('simulation: the interval, the CSV reader and the row of tasks work on known cases', () => {
  assert.deepEqual(wilson(0, 5), [0, 43]);
  assert.deepEqual(wilson(5, 10), [24, 76]);
  assert.deepEqual(parseCsv('a,b\n"x, ""y""",\n1,2\n'), [{ a: 'x, "y"', b: '' }, { a: '1', b: '2' }]);
  const step = (correct, broken_rules = '', help = '0') => ({ correct, broken_rules, help });
  assert.equal(row([step('yes'), step('yes', 'J2'), step('yes')]), 1);
  assert.equal(row([step('yes'), step('yes', '', '1')]), 1);
  assert.equal(row([step('yes'), step('yes')]), 2);
});
