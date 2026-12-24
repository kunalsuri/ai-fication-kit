// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
// The copies in .claude/ follow their sources in .agents/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { exec, project, ROOT } from './helpers/repo.mjs';
import { compare, relink } from '../tools/sync.mjs';

const SKILL = '.agents/skills/finish/SKILL.md';
const COPY = '.claude/skills/finish/SKILL.md';
const front = '---\nname: finish\ndescription: Done.\n---\n';
const note = (source) => `<!-- Copy of ${source}. Do not edit: change the source and run node tools/sync.mjs -->\n`;

const make = (t, files) => project(t, { files, tools: ['sync.mjs'], git: false });
const sync = (p, ...args) => p.node('tools/sync.mjs', args);
const read = (p, name) => readFileSync(join(p.dir, name), 'utf8');

test('sync copies skills and agents and marks each page after its front matter', (t) => {
  const p = make(t, {
    [SKILL]: `${front}\n# Finish\n`,
    '.agents/skills/finish/reference/list.md': '# List\n',
    '.agents/skills/finish/run.sh': 'echo hi\n',
    '.agents/skills/finish/.DS_Store': 'of the Mac',
    '.agents/agents/coder.md': '---\nname: coder\n---\nText.\n',
  });
  assert.equal(sync(p).code, 0);
  assert.equal(read(p, COPY), `${front}${note(SKILL)}\n# Finish\n`);
  assert.equal(read(p, '.claude/skills/finish/reference/list.md'),
    `${note('.agents/skills/finish/reference/list.md')}# List\n`);
  assert.equal(read(p, '.claude/skills/finish/run.sh'), 'echo hi\n');
  assert.equal(existsSync(join(p.dir, '.claude/skills/finish/.DS_Store')), false);
  assert.equal(read(p, '.claude/agents/coder.md'),
    `---\nname: coder\n---\n${note('.agents/agents/coder.md')}Text.\n`);
  const again = sync(p, '--check');
  assert.equal(again.code, 0);
  assert.equal(again.out.trim(), 'sync: no difference in 4 files');
});

test('sync keeps links between copies and points links that leave them to the original', (t) => {
  const body = [
    '[stays](../review/SKILL.md) [agent](../../agents/coder.md#x) [top](#here) [web](https://example.com/a.md)',
    '[ci](../../reference/ci.md#red "CI") [`code`](<../../reference/ci.md>) [out](../../../docs/a.md)',
    '[def]: ../../reference/ci.md',
    'Text `[no](../../reference/ci.md)` stays.',
    '```', '[no](../../reference/ci.md)', '```', '',
  ].join('\n');
  const p = make(t, { [SKILL]: front + body, '.agents/agents/coder.md': '[readme](../README.md)\n' });
  assert.equal(sync(p).code, 0);
  const copy = read(p, COPY);
  assert.ok(copy.includes('[stays](../review/SKILL.md) [agent](../../agents/coder.md#x) [top](#here)'));
  assert.ok(copy.includes('[web](https://example.com/a.md)'));
  assert.ok(copy.includes('[ci](../../../.agents/reference/ci.md#red "CI")'));
  assert.ok(copy.includes('[`code`](<../../../.agents/reference/ci.md>) [out](../../../docs/a.md)'));
  assert.ok(copy.includes('[def]: ../../../.agents/reference/ci.md\n'));
  assert.ok(copy.includes('Text `[no](../../reference/ci.md)` stays.\n```\n[no](../../reference/ci.md)\n```'));
  assert.ok(read(p, '.claude/agents/coder.md').includes('[readme](../../.agents/README.md)'));
});

test('sync removes files without a source and touches nothing else in .claude', (t) => {
  const p = make(t, {
    [SKILL]: front,
    '.claude/skills/old/reference/x.md': 'old\n',
    '.claude/agents/old.md': 'old\n',
    '.claude/settings.json': '{}\n',
    '.claude/rules/mine.md': 'mine\n',
  });
  assert.equal(sync(p).code, 0);
  assert.equal(existsSync(join(p.dir, '.claude/skills/old')), false);
  assert.equal(existsSync(join(p.dir, '.claude/agents/old.md')), false);
  assert.equal(read(p, '.claude/settings.json'), '{}\n');
  assert.equal(read(p, '.claude/rules/mine.md'), 'mine\n');
});

test('sync --check prints each difference, exits 1 and writes nothing', (t) => {
  const p = make(t, {
    [SKILL]: front,
    '.agents/agents/coder.md': 'new\n',
    '.claude/agents/coder.md': 'edited\n',
    '.claude/agents/old.md': 'old\n',
  });
  const done = sync(p, '--check');
  assert.equal(done.code, 1);
  assert.match(done.out, /^missing: \.claude\/skills\/finish\/SKILL\.md$/m);
  assert.match(done.out, /^differs: \.claude\/agents\/coder\.md$/m);
  assert.match(done.out, /^no source: \.claude\/agents\/old\.md$/m);
  assert.equal(existsSync(join(p.dir, COPY)), false);
  assert.equal(read(p, '.claude/agents/coder.md'), 'edited\n');
  assert.equal(read(p, '.claude/agents/old.md'), 'old\n');
});

test('line endings are not a difference', (t) => {
  const p = make(t, { [SKILL]: `${front}Text.\n` });
  assert.equal(sync(p).code, 0);
  p.write({ [COPY]: read(p, COPY).replaceAll('\n', '\r\n') });
  assert.equal(sync(p, '--check').code, 0);
  p.write({ [SKILL]: `${front}Text.\n`.replaceAll('\n', '\r\n') });
  assert.equal(sync(p, '--check').code, 0);
});

test('a file with a zero byte is compared byte by byte', (t) => {
  // As text, the two bytes 0xfe and 0xff look the same.
  const p = make(t, { '.agents/skills/a/one.bin': Buffer.from([0, 0xfe]), '.agents/skills/a/two.bin': '\0\n',
    '.claude/skills/a/one.bin': Buffer.from([0, 0xff]), '.claude/skills/a/two.bin': '\0\r\n' });
  assert.deepEqual(compare(p.dir).differs.map(([path]) => path),
    ['.claude/skills/a/one.bin', '.claude/skills/a/two.bin']);
});

test('relink keeps a link that leaves the project and a code block until its own mark', () => {
  const link = '[no](../../reference/ci.md)';
  const kept = ['[far](../../../../x.md) [up](../../../..)',
    '````', '```', link, '````', '```', '~~~', link, '```js', link, '```'].join('\n');
  assert.equal(relink(kept, SKILL, COPY), kept);
});

test('sync exits 2 for bad usage or without sources, and removes nothing', (t) => {
  const p = make(t, { '.claude/agents/mine.md': 'mine\n' });
  assert.equal(sync(p).code, 2);
  assert.equal(sync(p, '--check').code, 2);
  p.write({ [SKILL]: front });
  assert.equal(sync(p, '--chek').code, 2);
  assert.equal(sync(p, '--check', 'x').code, 2);
  assert.equal(read(p, '.claude/agents/mine.md'), 'mine\n');
});

test('sync refuses a target folder that is a link, so it cannot change a source', (t) => {
  const p = make(t, { [SKILL]: front, '.claude/settings.json': '{}\n' });
  symlinkSync(join(p.dir, '.agents', 'skills'), join(p.dir, '.claude', 'skills'), 'junction');
  assert.equal(sync(p).code, 2);
  assert.equal(read(p, SKILL), front);
});

test('the copies in this repository are equal to their sources', () => {
  const done = exec(process.execPath, [join(ROOT, 'tools', 'sync.mjs'), '--check'], { cwd: ROOT });
  assert.equal(done.code, 0, done.out + done.err);
});
