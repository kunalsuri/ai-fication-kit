// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The pages of this project point to things that exist: links, anchors, paths, tool flags and test names.
 * Usage: node tools/run.mjs -k links
 * Exit codes: those of tools/run.mjs. Limits: see test/helpers/pages.mjs. No network, so no web link is checked.
 */
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { anchors, brokenClaims, brokenLinks, starterLinks } from './helpers/pages.mjs';
import { project, ROOT } from './helpers/repo.mjs';

const none = (problems) => assert.equal(problems.length, 0, `${problems.length} problems:\n${problems.join('\n')}`);
const page = (...lines) => lines.join('\n');

test('each relative link and each anchor in the pages points to something that exists', () => {
  none(brokenLinks(ROOT));
});

test('each path, tool flag and test name in the current pages is real', () => {
  none(brokenClaims(ROOT));
});

test('starter.md has no link to another file, because users copy it alone', () => {
  none(starterLinks(ROOT));
});

test('a link to a missing file, to a wrong case or out of the project is reported', (t) => {
  const small = project(t, { files: {
    'docs/a.md': page('[ok](b.md) ![i](../img/x.svg) [d](../img/) [r](/docs/b.md) [w](https://example.com/no)',
      '[case](B.md) [gone](none.md) [out](../../x.md) <img src="../img/X.svg">', '[ref]: missing.png',
      '`[code](no.md)` <!-- [comment](no.md) -->', '```', '[block](no.md)', '```'),
    'docs/b.md': 'text\n', 'img/x.svg': '<svg/>\n',
  } });
  const found = brokenLinks(small.dir).map((line) => line.split(' ')[1]).sort();
  assert.deepEqual(found, ['../../x.md', '../img/X.svg', 'B.md', 'missing.png', 'none.md']);
});

test('an anchor follows the rule of GitHub for headings', (t) => {
  const headings = page('---', 'name: not a heading', '---', '# The `a_b` file: _why_?', '## Two  words & more',
    '## Again', '## Again', '## [Linked](x.md) heading ##', 'Under line', '---', '```', '# in code', '```');
  assert.deepEqual([...anchors(headings)],
    ['the-a_b-file-why', 'two--words--more', 'again', 'again-1', 'linked-heading', 'under-line']);
  const small = project(t, { files: {
    'a.md': '[1](b.md#again-1) [2](#here) [3](b.md#Again) [4](b.md#in-code)\r\n\r\n# Here\r\n',
    'b.md': headings, 'x.md': 'x\n',
  } });
  assert.deepEqual(brokenLinks(small.dir).map((line) => line.split(' ')[1]), ['b.md#Again', 'b.md#in-code']);
});

test('a missing path, an unknown flag and a missing test name in code are reported', (t) => {
  const small = project(t, { files: {
    'AGENTS.md': page('`tools/no.mjs` `./test/a.test.mjs` `b.test.mjs` `a.test.mjs` `docs/` `src/gone.js`',
      '`tools/<x>.mjs` `docs/*.md` `docs/[[name]]` `tools/go.mjs:12`', '```sh',
      'node tools/go.mjs --yes --no && node tools/lost.mjs --yes', 'cat docs/gone.md  # read it', '```',
      '<!-- verify-ignore:start -->', '`docs/ignored.md`', '<!-- verify-ignore:end -->'),
    'tools/go.mjs': '/**\n * Usage: node tools/go.mjs [--yes] [--no-thing]\n */\n',
    'test/a.test.mjs': '', 'docs/dev/specs/README.md': '`docs/none.md`\n',
  } });
  assert.deepEqual(brokenClaims(small.dir).sort(), [
    'AGENTS.md: --no is not in the docstring of tools/go.mjs',
    'AGENTS.md: b.test.mjs is not in test/',
    'AGENTS.md: docs/gone.md does not exist',
    'AGENTS.md: node tools/lost.mjs names no tool',
    'AGENTS.md: tools/lost.mjs does not exist',
    'AGENTS.md: tools/no.mjs does not exist',
    'docs/dev/specs/README.md: docs/none.md does not exist',
  ]);
});

test('a page for users can name a file that starter.md makes, and no other missing file', (t) => {
  const small = project(t, { files: {
    'starter.md': '## Templates\n\n### `.agents/run.sh`\n\n```sh\n```\n\n#### `.agents/full/one.sh`\n', '.agents/README.md': '`.agents/run.sh`\n',
    'README.md': '`sh .agents/run.sh start` `.agents/ran.sh`\n', 'docs/a.md': '`.agents/run.sh` `.agents/full/` `.agents/fulls/`\n',
  } });
  assert.deepEqual(brokenClaims(small.dir).sort(), [
    '.agents/README.md: .agents/run.sh does not exist', 'README.md: .agents/ran.sh does not exist',
    'docs/a.md: .agents/fulls does not exist']);
});

test('a history page is checked for links only', (t) => {
  const old = '`tools/gone.mjs` [gone](gone.md)\n';
  const small = project(t, { files: {
    'docs/dev/log.md': old, 'docs/reports/technical-report-draft.md': old, 'docs/dev/specs/one.md': old,
    'CHANGELOG.md': old, 'tools/go.mjs': '',
  } });
  assert.deepEqual(brokenClaims(small.dir), []);
  assert.equal(brokenLinks(small.dir).length, 4);
});

test('a deleted file does not count and a new file that Git does not track yet counts', (t) => {
  const small = project(t, { files: { 'a.md': '[n](new.md) [o](old.md)\n', 'old.md': '[x](none.md)\n' } });
  small.commit();
  small.write({ 'new.md': 'new\n' });
  rmSync(join(small.dir, 'old.md'));
  assert.deepEqual(brokenLinks(small.dir), ['a.md: old.md does not exist (the case of each letter counts)']);
});

test('a relative link in starter.md is reported and a web link or an anchor is not', (t) => {
  const small = project(t, { files: {
    'starter.md': '[a](docs/a.md) [b](#top) [c](https://example.com) [d](mailto:a@example.com)\n',
  } });
  assert.deepEqual(starterLinks(small.dir), ['docs/a.md']);
});
