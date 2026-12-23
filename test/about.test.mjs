// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/** Tests for tools/about.mjs: the records that name a file. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { project } from './helpers/repo.mjs';

const FILES = {
  'src/tax.mjs': '', 'src/README.md': '', 'src/other.mjs': '', 'lib/deep/x.mjs': '',
  'docs/dev/decisions.md': [
    '# Decisions', '', '## D-01: Round tax down', 'Status: accepted', 'Decided: 2020-01-01',
    'Why: `src/tax.mjs` follows the tax office.', '', '## D-02: Other', 'Status: accepted', 'Why: nothing', '',
  ].join('\r\n'),
  'docs/dev/backlog.md': ['| id | status | area | what | where | found by | ref |', '|---|---|---|---|---|---|---|',
    '| B-01 | open | tax | open row | tax.mjs | me | - |', '| B-02 | doing | tax | doing row | src/tax.mjs | me | - |',
    '| B-03 | done | tax | done row | src/tax.mjs | me | - |',
    '| B-04 | open | x | folder row | lib/deep/x.mjs | me | - |', ''].join('\n'),
  'docs/dev/specs/s.md': 'See [the code](../../../src/tax.mjs).\nAnd README.md, and templates/src/tax.mjs.\n',
  'docs/dev/specs/README.md': 'src/tax.mjs\n',
  'test/tax.test.mjs': "const tools = ['tax.mjs'];\n",
};

const about = (p, ...args) => p.node('tools/about.mjs', args);

test('about finds decisions, open and doing rows, specs and tests that name a file', (t) => {
  const p = project(t, { tools: ['about.mjs'], files: FILES });
  for (const arg of ['src/tax.mjs', './src/tax.mjs', join(p.dir, 'src', 'tax.mjs')]) {
    const { code, out } = about(p, arg);
    assert.equal(code, 0);
    assert.match(out, /D-01: Round tax down \(accepted\)/);
    assert.match(out, /B-01 \(open\): open row/);
    assert.match(out, /B-02 \(doing\): doing row/);
    assert.match(out, /docs\/dev\/specs\/s\.md: line 1$/m);
    assert.match(out, /test\/tax\.test\.mjs: line 1$/m);
    assert.doesNotMatch(out, /D-02|B-03|specs\/README/);
  }
});

test('about says where it looked when it finds nothing', (t) => {
  const p = project(t, { tools: ['about.mjs'], files: FILES });
  const { code, out } = about(p, 'src/other.mjs');
  assert.equal(code, 0);
  assert.match(out, /decisions: none \(looked in docs\/dev\/decisions\.md\)/);
  assert.match(out, /backlog: none \(looked in open and doing rows of docs\/dev\/backlog\.md\)/);
  assert.match(out, /specs: none \(looked in docs\/dev\/specs\/\*\.md\)/);
  assert.match(out, /tests: none \(looked in test\/\*\*\/\*\.test\.mjs\)/);
});

test('about does not count a common file name alone', (t) => {
  const p = project(t, { tools: ['about.mjs'], files: FILES });
  assert.match(about(p, 'src/README.md').out, /specs: none/);
});

test('about works for a folder', (t) => {
  const p = project(t, { tools: ['about.mjs'], files: FILES });
  const { code, out } = about(p, 'lib/deep/');
  assert.equal(code, 0);
  assert.match(out, /B-04 \(open\): folder row/);
  assert.match(out, /tests: none/);
});

test('about answers for a removed file that a record names', (t) => {
  const p = project(t, { tools: ['about.mjs'], files: FILES });
  const { code, out } = about(p, 'lib/gone.mjs');
  assert.equal(code, 2);
  assert.doesNotMatch(out, /B-0/);
  p.write({ 'docs/dev/specs/g.md': 'We removed lib/gone.mjs.\n' });
  assert.equal(about(p, 'lib/gone.mjs').code, 0);
});

test('about exits 2 for bad usage', (t) => {
  const p = project(t, { tools: ['about.mjs'], files: FILES });
  for (const args of [[], ['a', 'b'], ['--x'], ['.'], ['..']]) assert.equal(about(p, ...args).code, 2, args.join(' '));
});

test('about works without any records', (t) => {
  const p = project(t, { tools: ['about.mjs'], files: { 'a.mjs': '' }, git: false });
  const { code, out } = about(p, 'a.mjs');
  assert.equal(code, 0);
  assert.match(out, /decisions: none \(docs\/dev\/decisions\.md is not there\)/);
});
