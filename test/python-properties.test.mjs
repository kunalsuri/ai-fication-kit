// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Random cases for the programs of starter.md, with a fixed seed: `spec --write` changes only boxes, the push gate
 * decides as a second program of its rules does, and the loop comes to an end.
 *
 * Usage: node tools/run.mjs -k python-properties
 *        AIKIT_SEED=7 AIKIT_CASES=20000 node tools/run.mjs -k python-properties    a longer search
 * Exit codes: those of the test runner. A failure prints its seed, its case number and the case.
 * Limits: needs Git and Python 3.9+ on PATH. The cases are in test/helpers/properties.py.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { programs, python, settings } from './helpers/python.mjs';
import { exec, project, ROOT } from './helpers/repo.mjs';

const PY = python();

function holds(t, name, count) {
  const p = project(t, { git: false, files: { ...programs(true), '.agents/project.json': settings() } });
  const d = exec(PY[0], [...PY.slice(1), join(ROOT, 'test', 'helpers', 'properties.py'), name,
    process.env.AIKIT_SEED || '1', process.env.AIKIT_CASES || String(count)], { cwd: p.dir });
  assert.equal(d.code, 0, d.out + d.err);
}

test('random plans: spec --write changes only boxes, never in a code block, and a second run changes nothing',
  (t) => holds(t, 'plans', 600));

test('random pushes: the gate of a project decides as a simple model of its rules does', (t) => holds(t, 'gate', 1000));

test('random plans and roadmaps: next gives one step, never the same one twice, and good work ends', (t) => holds(t, 'loop', 300));
