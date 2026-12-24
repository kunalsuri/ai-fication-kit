// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * A student gets to starter.md: AGENTS.md sends the agent there, one start message is the same on each page, and
 * starter.md says which project it sets up. Each check is a function over text that returns the faults. Each check is
 * also run on a bad copy of the text, to show that it can fail.
 *
 * Usage: node tools/run.mjs -k student-way-in.test.mjs
 * Exit codes: those of the test runner.
 * Limits: the checks read structure, order and a few key words. No agent is run and no address is opened.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ROOT } from './helpers/repo.mjs';
import { blocks, part, parts, read } from './helpers/starter.mjs';

const STARTER = read('starter.md');
const PAGES = ['README.md', 'docs/getting-started.md', 'docs/student-guide.md'];

/** A bad copy: `from` must be in the text, so that a change of the page cannot make the copy equal to it. */
function bad(text, from, to) {
  const copy = text.replace(from, to);
  assert.notEqual(copy, text, `not in the text: ${from}`);
  return copy;
}

const flat = (text) => text.replace(/\s+/g, ' ');

/** From rows of [what, text, pattern], the `what` of each row whose text does not have the pattern. */
const missing = (wanted) => wanted.filter(([, text, pattern]) => !pattern.test(flat(text))).map(([what]) => what);

/** The text blocks that a person copies, without the indent that a list gives them. */
function messages(text) {
  const plain = text.replace(/^ {1,4}/gm, '');
  return blocks(plain).filter((block) => block.lang === 'text').map((block) => block.body);
}

function agentsFaults(text) {
  const [title, body = ''] = parts(text, '##')[0] ?? [];
  if (title !== 'Which project?') return ['the first section is not "Which project?"'];
  return missing([
    ['no link to starter.md', body, /\]\((?:\.\/)?starter\.md(?:#[^)]*)?\)/],
    ['no words for another project', body, /another project/i],
    ['the other rules are not limited to this repository', body, /only for work on this repository/i],
  ]);
}

function startFaults(starter, pages) {
  const [start = ''] = messages(starter);
  if (!flat(start).startsWith('Prepare this project for coding agents')) return ['no start message'];
  return [
    ...missing([
      ['no address', start, /https:\/\/raw\.githubusercontent\.com\/kunalsuri\/ai-fication-kit\/main\/starter\.md/],
      ['not the whole file', start, /download the whole file/i],
      ['no curl', start, /\bcurl\b/i],
      ['a summary is allowed', start, /Do not use a summary/i],
      ['no first step', start, /Follow "For the agent" from step 1/i],
      ['no approval', start, /until I approve your plan in step 3/i],
    ]),
    ...Object.entries(pages).flatMap(([page, text]) => {
      if (text === null) return [`${page}: no page`];
      return messages(text).includes(start) ? [] : [`${page}: another start message`];
    }),
  ];
}

function folderFaults(starter) {
  const step = part(part(starter, '##', 'For the agent'), '###', 'Step 1.');
  const bullets = step.split(/^(?=- \*\*)/m);
  const folder = bullets.findIndex((bullet) => bullet.startsWith('- **The project folder:**'));
  if (folder < 0) return ['no bullet for the project folder'];
  const git = bullets.findIndex((bullet) => bullet.startsWith('- **Git:**'));
  return [
    ...(folder < git ? [] : ['the project folder is not before Git']),
    ...missing([
      ['the kit is not excluded', bullets[folder], /never the kit itself/i],
      ['no sign of the kit', bullets[folder], /tools\/check-setup\.mjs/],
      ['no question for the folder', bullets[folder], /ask the owner for the project folder/i],
    ]),
  ];
}

/** Each change must give a fault. A change is [from, to]; `from` is a pattern, because lines may break anywhere. */
function failsOn(faults, text, changes) {
  for (const [from, to] of changes) assert.notDeepEqual(faults(bad(text, from, to)), [], `${from}`);
}

test('the first section of AGENTS.md sends an agent with another project to starter.md', () => {
  const agents = read('AGENTS.md');
  assert.deepEqual(agentsFaults(agents), []);
  failsOn(agentsFaults, agents, [
    ['## Which project?', '## Start'],
    [/another\s+project/gi, 'a project'],
    [/only\s+for\s+work\s+on\s+this\s+repository/i, 'for each project'],
    [/## Which project\?[\s\S]*?(?=\n## )/, (section) => section.replaceAll('starter.md', 'start.md')],
  ]);
});

test('one start message downloads starter.md and is the same on each page', () => {
  const pages = Object.fromEntries(PAGES.map((page) => [page, existsSync(join(ROOT, page)) ? read(page) : null]));
  assert.deepEqual(startFaults(STARTER, pages), []);
  failsOn((copy) => startFaults(copy, pages), STARTER, [
    [/Prepare\s+this\s+project/, 'Read this project'],
    ['/main/starter.md', '/starter.md'],
    [/download\s+the\s+whole\s+file/i, 'open the page'],
    [/\bcurl\b/g, 'a browser'],
    [/Do\s+not\s+use\s+a\s+summary/i, 'A summary is enough'],
    [/from\s+step\s+1/, 'from step 2'],
    [/until\s+I\s+approve\s+your\s+plan/, 'until you have a plan'],
  ]);
  for (const page of PAGES) {
    const changed = { ...pages, [page]: bad(pages[page], /Do\s+not\s+use\s+a\s+summary/gi, 'Use a summary') };
    assert.deepEqual(startFaults(STARTER, changed), [`${page}: another start message`]);
    assert.deepEqual(startFaults(STARTER, { ...pages, [page]: null }), [`${page}: no page`]);
  }
});

test('step 1 of starter.md never sets up the kit itself and asks for the project folder', () => {
  assert.deepEqual(folderFaults(STARTER), []);
  failsOn(folderFaults, STARTER, [
    ['**The project folder:**', '**The folder:**'],
    [/never\s+the\s+kit\s+itself/i, 'the kit too'],
    [/- \*\*The project folder:\*\*[\s\S]*?(?=\n- \*\*)/, (b) => b.replaceAll('tools/check-setup.mjs', 'a file')],
    [/ask\s+the\s+owner\s+for\s+the\s+project\s+folder/i, 'go on'],
    [/(- \*\*The project folder:\*\*[\s\S]*?\n)(- \*\*Git:\*\*[\s\S]*?\n)(?=- \*\*)/, '$2$1'],
  ]);
});
