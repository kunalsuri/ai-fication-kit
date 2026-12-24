// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The setup asks "Small or Full?" first and shows both. Each check is a function over text that returns the faults. Each
 * check is also run on a bad copy of the text, to show that it can fail.
 *
 * Usage: node tools/run.mjs -k size-choice.test.mjs
 * Exit codes: those of the test runner.
 * Limits: the checks read structure, order and a few key words. They do not judge the sentences or the pictures.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocks, part, parts, read } from './helpers/starter.mjs';

/** A bad copy: `from` must be in the text, so that a change of the page cannot make the copy equal to it. */
function bad(text, from, to) {
  const copy = text.replace(from, to);
  assert.notEqual(copy, text, `not in the text: ${from}`);
  return copy;
}

const flat = (text) => text.replace(/\s+/g, ' ');

/** From rows of [what, text, pattern], the `what` of each row whose text does not have the pattern. */
const missing = (wanted) => wanted.filter(([, text, pattern]) => !pattern.test(flat(text))).map(([what]) => what);

const step = (text, number) => part(part(text, '##', 'For the agent'), '###', `Step ${number}.`);

function questionFaults(text) {
  const two = step(text, 2);
  const size = two.indexOf('The first question is the size of the setup');
  return [
    ...(size >= 0 && size < two.search(/^1\. \*\*/m) ? [] : ['the size is not the first question']),
    ...missing([
      ['no table of both', two, /\| \| Small \| Full \|/],
      ['no row: good for', two, /\| Good for \|/], ['no row: how it works', two, /\| How it works \|/],
      ['no row: you are needed', two, /\| You are needed \|/], ['no row: files', two, /\| Files \|.*wiki.*roadmap/],
      ['no row: cost', two, /\| Cost \|.*Many sessions/],
      ['no recommendation', two, /Recommend one size and give the reason/], ['the owner does not decide', two, /The owner decides/],
      ['step 1 does not look at the size', step(text, 1), /\*\*The size:\*\*/],
    ]),
  ];
}

function readingFaults(text) {
  const titles = parts(text, '##').map(([title]) => title);
  return [
    ...(titles.at(-1) === 'Full size' ? [] : ['Full size is not the last part']),
    ...missing([
      ['Full is not read after the choice', step(text, 2), /If the owner chooses Full,\*\* read the part "Full size"/],
      ['Small reads it too', step(text, 2), /For Small, do not read that part/],
      ['no way from Small to Full', part(text, '##', 'Full size'), /From Small to Full/],
    ]),
  ];
}

function pageFaults(page) {
  const body = (start) => part(page, '##', start);
  const wish = body('The same wish in both sizes');
  return [
    ...(blocks(wish).filter((block) => block.lang === 'mermaid' && block.closed).length === 2 ? [] : ['not a picture for each size']),
    ...missing([
      ['no comparison', body('In ten seconds'), /\| \*\*Small\*\* \| \*\*Full\*\* \|/],
      ['the picture has not each step', wish, /PLAN.*BUILD.*REVIEW.*FINISH.*OWNER.*DELIVER/],
      ['the example is not marked', wish, /invented example/],
      ['no file trees', body('What is in the folder'), /Small.*Full.*harness\.sh.*loop\.sh|Small.*Full.*loop\.sh.*harness\.sh/],
      ['no stops', body('What stops the loop'), /never merges/],
      ['no cost', body('Before you start a loop'), /costs money/],
      ['no limits of the evidence', body('What is not proven'), /Nobody measured/],
    ]),
  ];
}

function failsOn(faults, text, changes) {
  for (const [from, to] of changes) assert.notDeepEqual(faults(bad(text, from, to)), [], `${from}`);
}

test('the first question of the setup is Small or Full, with both side by side', () => {
  const starter = read('starter.md');
  assert.deepEqual(questionFaults(starter), []);
  failsOn(questionFaults, starter, [
    ['The first question is the size of the setup', 'Ask'], ['| You are needed |', '| Other |'], ['| Cost |', '| Other |'],
    ['Recommend one size and give the reason', 'Take one'], ['- **The size:**', '- **Other:**'],
    ['a wiki, a roadmap,', 'more,'],
  ]);
});

test('the part for Full is the last one and is read only after the choice', () => {
  const starter = read('starter.md');
  assert.deepEqual(readingFaults(starter), []);
  failsOn(readingFaults, starter, [
    ['\n## Full size\n', '\n## More\n'], ['do not read that part', 'read that part'], [/From Small to Full/g, 'Other'],
    ['read the part "Full size"', 'go on'],
  ]);
});

test('one page shows the same wish in both sizes, and the other pages link to it', () => {
  const page = read('docs/small-or-full.md');
  assert.deepEqual(pageFaults(page), []);
  failsOn(pageFaults, page, [
    ['```mermaid', '```text'], ['N -->|REVIEW|', 'N -->|LOOK|'], ['an invented example', 'an example'], ['it never merges', 'it merges'],
    ['It costs money', 'It is cheap'], ['Nobody measured', 'We know'], ['| **Small** |', '| Small |'],
  ]);
  for (const other of ['README.md', 'docs/README.md', 'docs/getting-started.md', 'docs/student-guide.md']) {
    assert.match(read(other), /\]\((docs\/)?small-or-full\.md\)/, other);
  }
});
