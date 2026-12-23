// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The parts of v0.3 are gone, and no kept file sends a reader to one of them.
 * Usage: node tools/run.mjs -k removed
 * Exit codes: those of tools/run.mjs.
 * Limits: a mention is a text match in pages, workflows, package.json and tools. History pages may name old parts.
 * In another page, put a mention that is needed between the verify-ignore markers.
 * starter.md works in the user's project, so its paths are the user's paths. Only the words of the old kit count there.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkedText, isHistory, listFiles, read } from './helpers/pages.mjs';
import { project, ROOT } from './helpers/repo.mjs';

const FOLDERS = ['lib', 'templates', 'ai'];
const WORKFLOWS = ['ai-check', 'release', 'release-check', 'test'].map((name) => `.github/workflows/${name}.yml`);
const GONE = [
  'install.mjs', ...FOLDERS, '.cursor', '.github/prompts', '.github/chatmodes', '.github/copilot-instructions.md',
  '.agents/workflows', 'examples/legacy-calculator', 'examples/value-demo', 'START-HERE.html', 'CHECKSUMS.txt',
  'make-checksums.sh', ...WORKFLOWS, 'test/run-tests.mjs', 'test/run-deep-test.mjs', 'test/release-check.mjs',
  '.claude/rules',
];

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A path of this project starts a word, also after ./ or ../ . So src/lib/ and https://x/ai/ do not count.
// A folder name alone can be a common word, so it needs the slash.
const PATH_START = '(?<![\\w./-])(?:\\.{1,2}/)*';
const asPath = (path) => new RegExp(PATH_START + escape(path) + (FOLDERS.includes(path) ? '/' : '(?![\\w-])'));

const asWord = (word) => [word, new RegExp(escape(word))];
// The words of the old kit. No project of a user has these by chance.
const KIT_SIGNS = [
  ...['install.mjs', 'shazam', 'cold-start', 'make-checksums'].map(asWord),
  ['npx ai-fication-kit', /\bnpx\s+(?:--?[\w-]+\s+)*ai-fication-kit/],
];
// The paths of this repository, and file names that are enough without a folder.
const SIGNS = [
  ...KIT_SIGNS,
  ...GONE.map((path) => [path, asPath(path)]),
  ...['run-tests.mjs', 'run-deep-test.mjs', 'release-check.mjs', 'START-HERE.html', 'CHECKSUMS.txt'].map(asWord),
];

const isGone = (file) => GONE.find((path) => file === path || file.startsWith(`${path}/`));

const stillThere = (root) => [...new Set(listFiles(root).map(isGone).filter(Boolean))];

const isRead = (file) => file.endsWith('.md') || /^\.github\/.*\.ya?ml$/.test(file)
  || file === 'package.json' || file.startsWith('tools/');

function mentions(root) {
  const kept = listFiles(root).filter((file) => isRead(file) && !isGone(file) && !isHistory(file));
  return kept.flatMap((file) => checkedText(read(root, file)).split('\n').flatMap((line, at) => {
    const signs = file === 'starter.md' ? KIT_SIGNS : SIGNS;
    const names = signs.filter(([, sign]) => sign.test(line)).map(([name]) => name);
    return names.length ? [`${file}:${at + 1} names ${[...new Set(names)].join(', ')}`] : [];
  }));
}

const none = (problems) => assert.equal(problems.length, 0, `${problems.length} problems:\n${problems.join('\n')}`);

test('the files and folders of v0.3 do not exist', () => {
  none(stillThere(ROOT));
});

test('no kept page, workflow, package.json or tool sends a reader to a removed part', () => {
  none(mentions(ROOT));
});

test('a removed file or folder that is still there is reported', (t) => {
  const small = project(t, { files: {
    'install.mjs': '', 'lib/a.mjs': '', '.claude/rules/a.md': '', '.github/workflows/test.yml': '',
    'src/lib/a.mjs': '', 'docs/ai/a.md': '', '.github/workflows/check.yml': '',
  } });
  assert.deepEqual(stillThere(small.dir).sort(), ['.claude/rules', '.github/workflows/test.yml', 'install.mjs', 'lib']);
});

test('a kept file that names a removed part is reported, also a workflow, package.json and a tool', (t) => {
  const small = project(t, { files: {
    'README.md': 'Run `npx --yes ai-fication-kit`.\nOpen ../ai/guide/x.md\nSee [map](ai/INDEX.md)\n',
    'package.json': '{ "scripts": { "test": "node test/run-tests.mjs" } }\n',
    '.github/workflows/check.yml': 'run: ./make-checksums.sh\n', 'tools/go.mjs': '// then /cold-start\n',
  } });
  const places = mentions(small.dir).map((line) => line.split(' ')[0]).sort();
  assert.deepEqual(places, ['.github/workflows/check.yml:1', 'README.md:1', 'README.md:2', 'README.md:3',
    'package.json:1', 'tools/go.mjs:1']);
});

test('history pages, ignored parts and like names elsewhere are not reported', (t) => {
  const small = project(t, { files: {
    'CHANGELOG.md': 'install.mjs\n', 'docs/guides/from-v0.3.md': 'shazam\n', 'docs/dev/log.md': 'ai/guide\n',
    'README.md': 'AI/ML, src/lib/a.js, https://example.com/ai/x, the templates.\n'
      + '<!-- verify-ignore:start -->\ninstall.mjs\n<!-- verify-ignore:end -->\n',
  } });
  assert.deepEqual(mentions(small.dir), []);
});

test('starter.md may name paths of the project of the user, but not the words of the old kit', (t) => {
  const paths = 'Read .cursor, ai/guide/MODULE_MAP.md and .github/copilot-instructions.md.\n';
  const small = project(t, { files: {
    'starter.md': `${paths}Run install.mjs, shazam, cold-start, make-checksums or npx ai-fication-kit.\n`,
    'docs/a.md': paths,
  } });
  assert.deepEqual(mentions(small.dir).sort(), [
    'docs/a.md:1 names ai, .cursor, .github/copilot-instructions.md',
    'starter.md:2 names install.mjs, shazam, cold-start, make-checksums, npx ai-fication-kit',
  ]);
});
