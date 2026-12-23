// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
// The start page, the pages in .agents/ and the golden rules agree with each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, sep } from 'node:path';
import { ROOT } from './helpers/repo.mjs';

const read = (path) => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const files = (folder) => readdirSync(join(ROOT, folder), { recursive: true })
  .map((name) => `${folder}/${name.split(sep).join('/')}`).sort();

/** The files that the relative links of one page name, as paths from the project root. */
function linked(text, page) {
  return [...text.matchAll(/\]\(([^)#\s]+)[^)]*\)/g)].map(([, target]) => target)
    .filter((target) => !/^[a-z][a-z0-9+.-]*:/i.test(target))
    .map((target) => posix.normalize(posix.join(posix.dirname(page), target)));
}

const unlinked = (pages, indexes) => {
  const found = new Set(Object.entries(indexes).flatMap(([page, text]) => linked(text, page)));
  return pages.filter((page) => !found.has(page));
};

/** The faults of the front matter of a skill or an agent whose name must be `name`. */
function frontFaults(text, name) {
  const front = /^---\n([\s\S]*?)\n---(\n|$)/.exec(text)?.[1];
  if (front === undefined) return ['no front matter'];
  const field = (key) => new RegExp(`^${key}:[ \\t]*(.*)$`, 'm').exec(front)?.[1].trim();
  const faults = [];
  if (field('name') !== name) faults.push(`name is ${field('name')}, not ${name}`);
  if (!field('description')) faults.push('no description');
  return faults;
}

/** The numbered rules of a text as [number, bold title without the last mark]. */
const rules = (text) => [...text.matchAll(/^(\d+)\. \*\*(.+?)\*\*/gm)]
  .map(([, number, title]) => [Number(number), title.replace(/[.,;:]$/, '')]);

/** The part of the start page under its golden rules heading. */
const section = (text) => /^## Golden rules$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(text)?.[1] ?? '';

/** The start page may end a bold title early and go on in plain words, so its title begins the long one. */
function ruleFaults(start, reasons) {
  const short = rules(start);
  const long = rules(reasons);
  const faults = [];
  if (!short.length || short.length !== long.length) faults.push(`${short.length} rules, ${long.length} reasons`);
  short.forEach(([number, title], i) => {
    const [other, full] = long[i] ?? [];
    if (number !== i + 1 || other !== number) faults.push(`rule ${i + 1}: numbers ${number} and ${other}`);
    else if (!`${full} `.startsWith(`${title} `)) faults.push(`rule ${number}: "${title}" and "${full}"`);
  });
  return faults;
}

test('CLAUDE.md is only the import of AGENTS.md', () => {
  assert.equal(read('CLAUDE.md').trim(), '@AGENTS.md');
});

test('AGENTS.md has at most 110 lines', () => {
  const lines = read('AGENTS.md').replace(/\n$/, '').split('\n').length;
  assert.ok(lines <= 110, `${lines} lines`);
});

test('each page in .agents is linked from AGENTS.md or .agents/README.md', () => {
  const indexes = ['AGENTS.md', '.agents/README.md'];
  const pages = files('.agents').filter((path) => path.endsWith('.md') && !indexes.includes(path));
  assert.ok(pages.length > 0);
  assert.deepEqual(unlinked(pages, Object.fromEntries(indexes.map((page) => [page, read(page)]))), []);
});

test('the link check finds a page that nothing links', () => {
  const index = { '.agents/README.md': '[a](a.md#top) [web](https://example.com/b.md) b.md' };
  assert.deepEqual(unlinked(['.agents/a.md', '.agents/b.md'], index), ['.agents/b.md']);
});

test('each skill is named as its folder and has a description', () => {
  const folders = readdirSync(join(ROOT, '.agents', 'skills')).filter((name) => name !== '.DS_Store');
  assert.ok(folders.length > 0);
  for (const name of folders) {
    assert.deepEqual(frontFaults(read(`.agents/skills/${name}/SKILL.md`), name), [], name);
  }
});

test('each agent is named as its file and has a description', () => {
  const agents = readdirSync(join(ROOT, '.agents', 'agents')).filter((name) => name.endsWith('.md'));
  assert.ok(agents.length > 0);
  for (const file of agents) {
    assert.deepEqual(frontFaults(read(`.agents/agents/${file}`), file.slice(0, -3)), [], file);
  }
});

test('the front matter check finds a wrong name and no description', () => {
  assert.deepEqual(frontFaults('# Page\n', 'a'), ['no front matter']);
  assert.deepEqual(frontFaults('---\nname: b\ndescription:\n---\n', 'a'), ['name is b, not a', 'no description']);
  assert.deepEqual(frontFaults('---\nname: a\ndescription: Yes.\n---\n', 'a'), []);
});

test('the golden rules on the start page and their reasons agree in number, order and title', () => {
  assert.deepEqual(ruleFaults(section(read('AGENTS.md')), read('.agents/reference/golden-rules.md')), []);
});

test('the golden rule check finds a missing, a moved and a renamed rule', () => {
  const two = '1. **One.** x\n2. **Two,** y\n';
  assert.deepEqual(ruleFaults(two, '1. **One.**\n2. **Two that goes on.**\n'), []);
  assert.equal(ruleFaults(two, '1. **One.**\n').length, 2);
  assert.equal(ruleFaults(two, '1. **Two.**\n2. **One.**\n').length, 2);
  assert.equal(ruleFaults(two, '1. **One.**\n3. **Two.**\n').length, 1);
  assert.equal(ruleFaults(two, '1. **One.**\n2. **Twofold.**\n').length, 1);
  assert.equal(ruleFaults('', '').length, 1);
  assert.equal(section('1. **Step.**\n## Golden rules\n1. **One.**\n## Next\n'), '\n1. **One.**\n');
});
