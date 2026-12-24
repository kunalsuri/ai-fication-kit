// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * A person gives an agent only the address of this repository. README tells the agent what to do near its start, and the
 * pages for people give a short message with that address, and the long message for agents that cannot open it. Each
 * check is a function over text that returns the faults. Each check is also run on a bad copy of the text, to show that
 * it can fail.
 *
 * Usage: node tools/run.mjs -k url-way-in.test.mjs
 * Exit codes: those of the test runner.
 * Limits: the checks read structure, order and a few key words. No agent is run and no address is opened.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocks, parts, read } from './helpers/starter.mjs';

const README = read('README.md');
const PAGES = ['README.md', 'docs/getting-started.md', 'docs/student-guide.md'];
const SHORT = 'Set up this project for coding agents: https://github.com/kunalsuri/ai-fication-kit\n';
const LONG = messages(read('starter.md'))[0];
const DOWNLOAD = 'curl -fsSL -o starter.md https://raw.githubusercontent.com/kunalsuri/ai-fication-kit/main/starter.md';

/** A bad copy: `from` must be in the text, so that a change of the page cannot make the copy equal to it. */
function bad(text, from, to) {
  const copy = text.replace(from, to);
  assert.notEqual(copy, text, `not in the text: ${from}`);
  return copy;
}

const flat = (text) => text.replace(/\s+/g, ' ');

/** The text blocks that a person copies, without the indent that a list gives them. */
function messages(text) {
  const plain = text.replace(/^ {1,4}/gm, '');
  return blocks(plain).filter((block) => block.lang === 'text').map((block) => block.body);
}

function agentPartFaults(readme) {
  const sections = parts(readme, '##');
  const at = sections.findIndex(([title]) => title === 'For a coding agent');
  if (at < 0) return ['no part for a coding agent'];
  const body = sections[at][1];
  const wanted = [
    ['no words for the person who gave the address', /gave you the address of this repository/i],
    ['another message does not decide', /message says something else, the message decides/i],
    ['the person is not told', /say so in one sentence/i],
    ["not the person's project", /work in the person's project folder, never in a copy of this repository/i],
    ['files of the kit may be copied', /do not copy files of this repository/i],
    ['not the whole file', /download the whole file/i],
    ['a summary is allowed', /do not use a summary/i],
    ['no first step', /follow "For the agent" from step 1/i],
    ['no approval', /create or change no other file until the person approves the plan in step 3/i],
    ['no way to the rules of the kit', /\]\(AGENTS\.md\)/],
  ];
  return [
    ...(at <= 1 ? [] : ['the part is not near the start']),
    ...(body.split('\n').filter((line) => line.trim()).length <= 14 ? [] : ['the part is too long']),
    ...(blocks(body.replace(/^ {1,4}/gm, '')).some((block) => block.body.trim() === DOWNLOAD) ? [] : ['no command']),
    ...wanted.filter(([, pattern]) => !pattern.test(flat(body))).map(([what]) => what),
  ];
}

function messageFaults(text) {
  const found = messages(text);
  const [short, long] = [found.indexOf(SHORT), found.indexOf(LONG)];
  return [
    ...(short < 0 ? ['no short message'] : []),
    ...(long < 0 ? ['no long message'] : []),
    ...(short >= 0 && long >= 0 && short > long ? ['the long message is first'] : []),
    ...(/cannot open web pages or read only a summary/i.test(flat(text)) ? [] : ['no words on when to use the long one']),
  ];
}

test('README has a part for a coding agent near its start', () => {
  assert.deepEqual(agentPartFaults(README), []);
  const changes = [
    ['## For a coding agent', '## Agents'],
    ['## For a coding agent', '## One\n\n## Two\n\n## For a coding agent'],
    [/gave\s+you\s+the\s+address/i, 'sent you a file'],
    [/the\s+message\s+decides/i, 'set it up anyway'],
    [/in\s+one\s+sentence/i, 'later'],
    [/never\s+in\s+a\s+copy/i, 'or in a copy'],
    [/do\s+not\s+copy\s+files/i, 'copy files'],
    ['curl -fsSL -o starter.md', 'open'],
    [/(## For a coding agent[\s\S]*?)do\s+not\s+use\s+a\s+summary/i, '$1use a summary'],
    [/from\s+step\s+1/i, 'from step 2'],
    [/until\s+the\s+person\s+approves/i, 'until you have'],
    [/(## For a coding agent[\s\S]*?)\]\(AGENTS\.md\)/, '$1](OTHER.md)'],
    ['## For a coding agent\n', `## For a coding agent\n\n${'More text.\n'.repeat(14)}`],
  ];
  for (const [from, to] of changes) assert.notDeepEqual(agentPartFaults(bad(README, from, to)), [], `${from}`);
});

test('each page gives the short message first and the long message for an agent that cannot open it', () => {
  assert.match(LONG, /^Prepare this project/);
  for (const page of PAGES) {
    const text = read(page);
    assert.deepEqual(messageFaults(text), [], page);
    const noShort = bad(text, /Set up this project for coding agents/g, 'Set up');
    const noLong = bad(text, /Follow "For the agent" from step 1/g, 'Go on');
    const noWords = bad(text, /read\s+only\s+a\s+summary/gi, 'are slow');
    for (const copy of [noShort, noLong, noWords]) assert.notDeepEqual(messageFaults(copy), [], page);
    assert.ok(messageFaults(`\`\`\`text\n${LONG}\`\`\`\n${text}`).includes('the long message is first'), page);
  }
});
