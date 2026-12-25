// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * The Full size of starter.md. Its filled templates, together with those of Small, give a Node project that passes
 * `wiki.py lint`, its own check and tools/check-setup.mjs, and that the loop can start and finish. It has each part of
 * local-ai-launchpad that the spec lists, and every page is named by a start page. The steps for Full say how to make
 * the wiki, the rules for areas and the roadmap, and what the owner sees before the first loop.
 *
 * Usage: node tools/run.mjs -k full-setup
 * Exit codes: those of the test runner.
 * Limits: needs `sh`, Git and Python 3.9+ on PATH. No agent runs: the test writes what each step of the loop would write. The
 * text checks read a few key words, they do not judge the sentences.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { test } from 'node:test';
import { programs, python, settings } from './helpers/python.mjs';
import { exec, project, ROOT } from './helpers/repo.mjs';
import { blocks, fill, parseFullTemplates, parseTemplates, part, read } from './helpers/starter.mjs';

const STARTER = read('starter.md');
const SMALL = parseTemplates(STARTER);
const FULL = parseFullTemplates(STARTER);
const PY = python();

const TEST_NAME = 'the tax of a line is rounded down';
const TITLE = 'The tax of a line is rounded down, never up';
const PLAN = 'docs/dev/specs/tax-note.md';
const WIKI = 'docs/dev/wiki/billing.md';
const ROADMAP = 'docs/dev/roadmap.md';

/** A bad copy: `from` must be in the text, so that a change of starter.md cannot make the copy equal to it. */
function bad(text, from, to) {
  const copy = text.replace(from, to);
  assert.notEqual(copy, text, `not in the text: ${from}`);
  return copy;
}

/** The lines that Full adds to AGENTS.md: the table rows go on top of "Where to look", the other parts at the end. */
function mergeAgents(page, starter) {
  const full = part(part(starter, '##', 'Full size'), '###', 'Full templates');
  const added = blocks(part(full, '####', 'Lines to add to AGENTS.md'))[0]?.body ?? '';
  const at = added.indexOf('\n## ');
  assert.ok(at > 0, 'no lines to add to AGENTS.md');
  const head = '| You need | Go to |\n| --- | --- |\n';
  return `${bad(page, head, `${head}${added.slice(0, at).trim()}\n`)}\n${added.slice(at + 1)}`;
}

/** A sample Node project with all files of a Full setup, committed on main, with one wiki page read at that commit. */
function sample(t) {
  const made = new Set();
  const template = (map, path, values = []) => {
    assert.ok(map.get(path)?.closed, `no template: ${path}`);
    if (map === FULL) made.add(path);
    return fill(map.get(path).body, values);
  };
  const small = (path, values) => template(SMALL, path, values);
  const full = (path, values) => template(FULL, path, values);
  const files = {
    'billing.mjs': 'export function lineTax(cents, percent) {\n  return Math.floor((cents * percent) / 100);\n}\n',
    'test/rules.test.mjs': small('test/rules.test.mjs', [['function', 'lineTax'], ['path to the file', '../billing.mjs'],
      ['the rule in one sentence', TEST_NAME], ['call', 'lineTax(999, 19)'], ['right result', '189'],
      ['the reason, and "ask the owner before you change this"', 'The tax office wants it']]),
    ...programs(true),
    '.agents/project.json': settings({ check: 'node --test',
      one_test: ['node', '--test', '--test-name-pattern={name}'], agent: ['false', '{prompt}'] }),
    '.githooks/pre-push': small('.githooks/pre-push'),
    '.gitattributes': small('.gitattributes'),
    '.gitignore': '__pycache__/\n.agents/STOP\n',
    '.claude/settings.json': small('.claude/settings.json'),
    '.agents/skills/finish/SKILL.md': small('.agents/skills/finish/SKILL.md'),
    '.agents/skills/review/SKILL.md': small('.agents/skills/review/SKILL.md'),
    'docs/dev/backlog.md': small('docs/dev/backlog.md'),
    '.github/rulesets/main.json': small('.github/rulesets/main.json', [['name of the CI job, for example check', 'check']]),
    '.github/workflows/check.yml': small('.github/workflows/check.yml', [['default branch', 'main'],
      ['default branch', 'main'], ['current release', 'v0'], ['current release', 'v0'], ['steps that install the language and the project\'s packages, or remove this line', 'x'], 
      ['steps that install the language and the project\'s packages, or remove this line', 'x']]),
    'CLAUDE.md': small('CLAUDE.md'),
    'AGENTS.md': mergeAgents(small('AGENTS.md', [
      ['one or two sentences: what the project does and for whom', 'It computes the tax of invoices for Maria.'],
      ['folder', '.'], ['folder', 'test'], ['command, or "nothing to install"', 'nothing to install'],
      ['command', 'node --test'],
      ['each answer to "What needs your permission first?", or remove this line', 'A new package.'],
      ['each answer to "What must an agent never touch?", or "nothing named by the owner"', 'the export format']]), STARTER),
    'docs/dev/decisions.md': small('docs/dev/decisions.md', [['the rule in one sentence', TITLE], ['the rule in one sentence', TITLE],
      ['number of the decision', '01'], ['number of the decision', '01'], 
      ['name or role', 'Maria'], ["today's date", '2001-02-03'],
      ['the reason, close to the owner\'s own words, or "reason unknown"', 'The tax office wants it'],
      ['file', 'billing.mjs'], ['function or heading', 'lineTax'], ['name of the test', TEST_NAME],
      ['file', 'billing.mjs'], ['text', 'Math.floor'], ['text that breaks the rule', 'Math.round'],
      ['each question that the owner could not answer, or "none"', 'none']]),
    'docs/dev/README.md': full('docs/dev/README.md'),
    'docs/dev/index.md': full('docs/dev/index.md', [
      ['three to six lines: the parts of the program and what goes from one to the other', 'One part: billing.'],
      ['name of the part', 'Billing'], ['file name of its page', 'billing'], ['what it covers', 'the tax of a line']]),
    'docs/dev/log.md': full('docs/dev/log.md', [["today's date", '2001-02-03']]),
    'docs/dev/features.md': full('docs/dev/features.md', [['feature that works today', 'Tax of a line'],
      ['file or folder', 'billing.mjs'], ['link to its page, or "none"', 'none']]),
    'docs/dev/layout.md': full('docs/dev/layout.md', [['code file or folder', 'billing.mjs'], ['test folder', 'test/']]),
    [ROADMAP]: full(ROADMAP, [['feature name', 'Tax note'], ['what the user gets, and how to notice it', 'a note on the bill'],
      ['approved or idea', 'approved']]),
    // The form for plans keeps its open places: the agent fills a copy for each piece of work.
    'docs/dev/specs/TEMPLATE.md': FULL.get('docs/dev/specs/TEMPLATE.md')?.body ?? '',
    [WIKI]: full('docs/dev/wiki/part.md', [['source files of this part, with commas', 'billing.mjs'],
      ['test files of this part, with commas', 'test/rules.test.mjs'],
      ['IDs of the decisions about this part, or nothing', 'D-01'], ['short commit that you read', 'none'],
      ['name of the part', 'Billing'], ['a few lines. Point to files and functions; do not copy the code', 'The tax.'],
      ['rules from the decisions and the tests, or "nothing known"', 'Round down.'],
      ['what a new session would get wrong, or "none known"', 'none known'],
      ['file and function, one line each', 'billing.mjs, lineTax']]),
    '.agents/README.md': full('.agents/README.md'),
    '.agents/rules/billing.md': full('.agents/rules/area.md', [['area', 'billing'], ['folder', '.'],
      ['one rule with its reason or its test', `Round down (test: ${TEST_NAME}).`]]),
    '.agents/reference/golden-rules.md': full('.agents/reference/golden-rules.md'),
    '.agents/reference/testing.md': full('.agents/reference/testing.md', [
      ['the command that runs one test by name', 'node --test --test-name-pattern="<name>"'], ['test folder', 'test/'],
      ['file of the rule tests', 'test/rules.test.mjs']]),
    '.agents/reference/ci.md': full('.agents/reference/ci.md'),
    '.agents/skills/loop/SKILL.md': full('.agents/skills/loop/SKILL.md'),
    '.agents/skills/wiki-lint/SKILL.md': full('.agents/skills/wiki-lint/SKILL.md'),
    '.agents/skills/ledger-pass/SKILL.md': full('.agents/skills/ledger-pass/SKILL.md'),
    '.agents/reference/project.md': full('.agents/reference/project.md', [
      ['one or two sentences: what the project does, for whom, and what it must stay good at', 'Tax for Maria.'],
      ['language and version, allowed packages and platforms, or "nothing known"', 'Node 22'], ['code folder', 'billing.mjs'],
      ['test folder', 'test'], ['something of this project that has two homes, or remove this row', 'the tax rate'],
      ['the second home', 'the README'], ['a test, or "review"', 'review']]),
    '.agents/reference/method.md': full('.agents/reference/method.md'),
    '.agents/reference/golden-rules.md': full('.agents/reference/golden-rules.md'),
    '.agents/reference/testing.md': full('.agents/reference/testing.md', [
      ['the command that runs one test by name', 'node --test --test-name-pattern="name"'], ['test folder', 'test'],
      ['file of the rule tests', 'test/rules.test.mjs']]),
    '.agents/reference/ci.md': full('.agents/reference/ci.md'),
    'docs/dev/specs/README.md': full('docs/dev/specs/README.md'),
    '.github/pull_request_template.md': full('.github/pull_request_template.md'),
  };
  assert.deepEqual([...FULL.keys()].filter((path) => !made.has(path) && !path.startsWith('.agents/tools/')),
    ['docs/dev/specs/TEMPLATE.md']);
  const p = project(t, { files });
  const read1 = (path) => readFileSync(join(p.dir, path), 'utf8');
  const change = (path, from, to) => writeFileSync(join(p.dir, path), bad(read1(path), from, to));
  const tool = (name, ...args) => exec(PY[0], [...PY.slice(1), `.agents/tools/${name}.py`, ...args], { cwd: p.dir });
  change(WIKI, 'checked_at: none', `checked_at: ${p.git('rev-parse', '--short', 'HEAD')}`);
  p.commit('wiki');
  return { ...p, read: read1, change, files: Object.keys(files), wiki: (...args) => tool('wiki', ...args),
    loop: (...args) => tool('loop', ...args), check: () => tool('check') };
}

const good = (done) => assert.equal(done.code, 0, done.out + done.err);

test('a filled Full setup passes lint, its check and check-setup, and the loop has a first step', (t) => {
  const p = sample(t);
  assert.equal(p.wiki('lint').out, 'The wiki has no problem.\n');
  assert.match(p.wiki('stale').out, /^No wiki page is older/);
  good(p.check());
  const tool = exec(process.execPath, [join(ROOT, 'tools', 'check-setup.mjs'), p.dir], { cwd: ROOT });
  good(tool);
  assert.match(tool.out, /^ok +gate:/m, tool.out);
  assert.equal(p.loop('next').out, 'PLAN Tax note\n');
  const about = p.wiki('about', 'billing.mjs');
  assert.match(about.out, /docs\/dev\/wiki\/billing\.md/, about.out);
});

test('lint of the filled setup fails for a wrong source in a wiki page and for a lost link', (t) => {
  for (const [path, from, to, say] of [
    [WIKI, 'sources: [billing.mjs]', 'sources: [gone.mjs]', /gone\.mjs, which is not in the project/],
    [WIKI, 'decisions: [D-01]', 'decisions: [D-99]', /decision D-99 is not in/],
    ['docs/dev/index.md', '(wiki/billing.md)', '(wiki/other.md)', /billing\.md is not linked/],
  ]) {
    const p = sample(t);
    p.change(path, from, to);
    const done = p.wiki('lint');
    assert.equal(done.code, 1, done.out + done.err);
    assert.match(done.out, say);
    assert.notEqual(p.check().code, 0, 'the check does not run the lint');
  }
});

test('the rows that Full adds to AGENTS.md name only paths that exist', (t) => {
  const p = sample(t);
  const rows = [...p.read('AGENTS.md').matchAll(/^\|[^|\n]+\| `([^`]+)` \|$/gm)].map((found) => found[1]);
  assert.ok(rows.includes('docs/dev/index.md') && rows.includes('.agents/skills/loop/SKILL.md'), rows.join());
  assert.deepEqual(rows.filter((path) => !existsSync(join(p.dir, path))), []);
  assert.match(p.read('AGENTS.md'), /^## The loop without a person$/m);
});

test('the end state of FINISH passes lint, then gives DELIVER, and DONE after delivered', (t) => {
  const p = sample(t);
  p.git('switch', '-q', '-c', 'work/a');
  const form = bad(p.read('docs/dev/specs/TEMPLATE.md'), 'Status: draft', 'Status: approved (roadmap row, 2001-02-03)');
  p.write({ [PLAN]: fill(form, [['name', 'Tax note'], ['what the user can do afterwards, in one or two sentences', 'x'],
    ['what a reader could expect but will not get', 'x'], ['when X happens, the program does Y', 'The tax is right'],
    ['test name', TEST_NAME]]) });
  p.change(ROADMAP, '| approved | - |', '| approved | tax-note.md |');
  assert.equal(p.loop('next').out, `BUILD ${PLAN}: The tax is right (test: ${TEST_NAME})\n`);
  good(p.wiki('spec', PLAN, '--write'));
  assert.equal(p.loop('next').out, `REVIEW ${PLAN}\n`);
  p.change(PLAN, 'Review: not yet', 'Review: passed, 2001-02-03, the tax');
  assert.equal(p.loop('next').out, `FINISH ${PLAN}\n`);
  p.commit('code');
  p.change(WIKI, /checked_at: \w+/, `checked_at: ${p.git('rev-parse', '--short', 'HEAD')}`);
  p.change(PLAN, /Status: approved.*/, 'Status: done');
  p.change(ROADMAP, '| approved |', '| done |');
  p.write({ 'docs/dev/log.md': `${p.read('docs/dev/log.md')}- [2001-02-03] feature | Tax note.\n` });
  p.commit('finish');
  good(p.wiki('lint'));
  good(p.check());
  assert.equal(p.loop('next').out, 'DELIVER\n');
  good(p.loop('delivered'));
  assert.equal(p.loop('next').out, 'DONE\n');
});

/** For each row of the spec's table of parts of local-ai-launchpad, by its first words: the files that give it. */
const PARTS = {
  '`index.md`, wiki pages': ['docs/dev/index.md', WIKI],
  '`log.md`, `features.md`': ['docs/dev/log.md', 'docs/dev/features.md', 'docs/dev/layout.md', ROADMAP, 'docs/dev/backlog.md',
    'docs/dev/decisions.md', 'docs/dev/specs/TEMPLATE.md', 'docs/dev/specs/README.md'],
  '`orient.py`': ['.agents/tools/orient.py'],
  '`wiki.py`': ['.agents/tools/wiki.py'],
  'The record of a full test run': ['.agents/tools/check.py', '.githooks/pre-push'],
  '`.agents/README.md`': ['.agents/README.md', '.agents/rules/billing.md', '.agents/reference/golden-rules.md',
    '.agents/reference/project.md', '.agents/reference/testing.md', '.agents/reference/ci.md', '.agents/reference/method.md'],
  'Skills pre-push': ['finish', 'ledger-pass', 'wiki-lint', 'review', 'loop'].map((name) => `.agents/skills/${name}/SKILL.md`),
  '`D-nn` decisions': ['docs/dev/decisions.md', 'docs/dev/backlog.md'],
  'CI, ruleset': ['.github/workflows/check.yml', '.github/rulesets/main.json', '.github/pull_request_template.md'],
  'Issue queue': [ROADMAP, '.agents/tools/loop.py'],
};

/** The parts of the spec's table that have no file in `has`. */
function partFaults(spec, has) {
  const rows = [...spec.slice(spec.indexOf('| Part of local-ai-launchpad |')).split('\n\n')[0].matchAll(/^\| (.+?) \| /gm)]
    .map((found) => found[1]).slice(1).filter((row) => row !== '---');
  return rows.flatMap((row) => {
    const name = Object.keys(PARTS).find((key) => row.startsWith(key));
    if (!name) return [`no files are named for: ${row}`];
    return PARTS[name].filter((path) => !has(path)).map((path) => `missing: ${path}`);
  });
}

test('a Full setup has each part of local-ai-launchpad that the spec lists', (t) => {
  const p = sample(t);
  const spec = read('docs/dev/specs/small-or-full.md');
  assert.deepEqual(partFaults(spec, (path) => existsSync(join(p.dir, path))), []);
  assert.deepEqual(partFaults(spec, (path) => path !== WIKI), [`missing: ${WIKI}`]);
  assert.deepEqual(partFaults(bad(spec, '| `orient.py` |', '| `graph.py` |'), () => true), ['no files are named for: `graph.py`']);
});

/** The pages that a session starts from. */
const STARTS = ['AGENTS.md', 'docs/dev/index.md', '.agents/README.md'];

/** The Markdown pages that no start page names, by a link or in backticks. A folder of rules covers its files. */
function orphans(pages, page) {
  const named = STARTS.flatMap((start) => [...page(start).matchAll(/\]\(([^)#\s]+)[^)]*\)|`([^`\n]+)`/g)]
    .flatMap(([, link, code]) => [posix.join(posix.dirname(start), link ?? code), ...(code ? [code] : [])]));
  return pages.filter((path) => path.endsWith('.md') && !STARTS.includes(path) && path !== 'CLAUDE.md'
    && !named.includes(path) && !(path.startsWith('.agents/rules/') && named.includes('.agents/rules/')));
}

test('each page of a Full setup is named by a start page', (t) => {
  const p = sample(t);
  assert.deepEqual(orphans(p.files, p.read), []);
  for (const [start, from, to, lost] of [
    ['docs/dev/index.md', '(specs/README.md)', '(specs/none.md)', 'docs/dev/specs/README.md'],
    ['.agents/README.md', '`reference/method.md`', 'the method', '.agents/reference/method.md'],
  ]) {
    assert.deepEqual(orphans(p.files, (path) => (path === start ? bad(p.read(path), from, to) : p.read(path))), [lost]);
  }
});

/** The file table of the steps for Full and the headings of its templates name the same files. */
function tableFaults(starter) {
  const steps = part(part(starter, '##', 'Full size'), '###', 'Steps for Full');
  const table = [...steps.matchAll(/^\| `([^`]+)` \|/gm)].map((found) => found[1]);
  const headings = [...parseFullTemplates(starter).keys()];
  return [...table.filter((path) => !headings.includes(path)).map((path) => `no template: ${path}`),
    ...headings.filter((path) => !table.includes(path)).map((path) => `not in the table: ${path}`)];
}

test('the file table for Full names the same files as the templates for Full', () => {
  assert.deepEqual(tableFaults(STARTER), []);
  assert.deepEqual(tableFaults(bad(STARTER, '| `docs/dev/log.md` |', '| `docs/dev/diary.md` |')),
    ['no template: docs/dev/diary.md', 'not in the table: docs/dev/log.md']);
});

const flat = (text) => text.replace(/\s+/g, ' ');

/** The faults of the steps for Full: what each extra of a step must say. */
function stepFaults(starter) {
  const steps = part(part(starter, '##', 'Full size'), '###', 'Steps for Full');
  const names = ['Look', 'Ask', 'Show the plan', 'Create', 'Prove', 'Report'];
  const at = names.map((name) => steps.search(new RegExp(`^\\*\\*With Step \\d, ${name}\\.\\*\\*`, 'm')));
  if (at.some((start, i) => start < 0 || start < (at[i - 1] ?? 0))) return ['a step is missing or out of order'];
  const [look, ask, plan, create, prove, report] = at.map((start, i) => flat(steps.slice(start, at[i + 1])));
  return [
    ['wiki parts', look, /wiki page/], ['areas', look, /areas that need their own rules/],
    ['one test', look, /one test by its name/], ['agent command', look, /"Installed" is not "can run"/],
    ['roadmap', ask, /Which features go on the roadmap\?/], ['approval', ask, /Which are approved now\?/],
    ['rounds', ask, /How many rounds/],
    ['command', plan, /exact command of the loop/], ['without a person', plan, /without a person/],
    ['paid', plan, /paid agent session/], ['no cost before', plan, /nobody can say the cost before/],
    ['budget', plan, /--max-budget-usd/],
    ['own check only', create, /`check` holds only the project's own command/], ['no run', create, /Do \*\*not\*\* add `run`/],
    ['wiki from code', create, /from code that you read/], ['rules', create, /one file of rules for each area/],
    ['lines', create, /Lines to add to AGENTS\.md/],
    ['shown list', plan, /--allowedTools/], ['records', create, /"records"/], ['scratch folder', create, /\.agents\/tmp\//],
    ['pull request command', create, /gh pr create --draft.*only if the owner uses GitHub/],
    ['one tick', prove, /throwaway plan.*wiki\.py spec <plan> --write.*delete/i], ['no test session', prove, /Do not run `loop\.py ready`/],
    ['trust', report, /accept the trust question/], ['test session', report, /`loop\.py ready`.*exit code 9/],
    ['lint fails', prove, /`lint` must now fail/], ['next', prove, /loop\.py next/],
    ['start', report, /git switch -c work\/.*loop\.py run/], ['stop', report, /\.agents\/STOP/],
    ['question', report, /`OWNER` means/],
  ].filter(([, text, pattern]) => !pattern.test(text)).map(([what]) => what);
}

test('the steps for Full make the wiki, rules and roadmap and show the command, limits and cost first', () => {
  assert.deepEqual(stepFaults(STARTER), []);
  for (const [from, to] of [
    ['Each gets a wiki page', 'Each is noted'], ['Which features go on the roadmap?', 'Anything else?'],
    ['How many rounds may', 'May'], ['nobody can say the cost before', 'it is cheap'], ['--max-budget-usd', '--budget'],
    ['Do **not** add `run`', 'Add `run`'], ['**With Step 3, Show the plan.**', '**Later.**'],
    ['`lint` must now fail', '`lint` runs'], ['What `OWNER` means', 'What it means'],
  ]) assert.notDeepEqual(stepFaults(bad(STARTER, from, to)), [], from);
});

/** The step words of `next` that have no section in the loop skill. */
const wordFaults = (skill) => ['COMMIT', 'PLAN', 'BUILD', 'REVIEW', 'FINISH', 'DELIVER', 'OWNER', 'DONE']
  .filter((word) => !new RegExp(`^## (.* and )?${word}\\b`, 'm').test(skill));

test('the loop skill has a section for each word that next can print', () => {
  const skill = FULL.get('.agents/skills/loop/SKILL.md').body;
  assert.deepEqual(wordFaults(skill), []);
  assert.deepEqual(wordFaults(bad(skill, '## REVIEW', '## Look')), ['REVIEW']);
});

/** The commands that a session without a person must be allowed to run, as the example of `agent` names them. */
const NEEDED = ['wiki.py:*', 'check.py:*', 'orient.py:*', 'loop.py next', 'loop.py ready', 'loop.py delivered']
  .map((end) => `Bash(python3 .agents/tools/${end})`).concat(['status:*', 'diff:*', 'log:*', 'show:*', 'add:*', 'commit:*', 'mv:*',
  'rm:*', 'push -u origin HEAD'].map((end) => `Bash(git ${end})`), 'Bash(node --test:*)');

/** The section of the file of facts: the agent command with its own list, and the commands that run one test. */
function factFaults(starter) {
  const facts = part(part(starter, '##', 'Templates'), '###', '`.agents/project.json`');
  const example = blocks(facts).find((block) => block.body.includes('--allowedTools'))?.body;
  const agent = example ? JSON.parse(`{${example}}`).agent : [];
  const allowed = String(agent[agent.indexOf('--allowedTools') + 1]).split(',');
  return [
    ...(agent[0] === 'claude' && agent.includes('{prompt}') ? [] : ['no complete agent command']),
    ...NEEDED.filter((entry) => !allowed.includes(entry)).map((entry) => `not allowed: ${entry}`),
    ...(allowed.some((entry) => /loop\.py( run|:)|Bash\(python3 -c|git push(?! -u origin HEAD)/.test(entry)) ? ['too much'] : []),
    ...[['node', '"--test-name-pattern={name}"'], ['unittest', 'python3 -m unittest discover -s tests -v -k {name}'],
      ['pytest', 'pytest -v -k {name}'], ['name in the output', 'The output must show the name of the test'],
      ['records', '`records`'], ['minutes', '`minutes`']]
      .filter(([, text]) => !flat(facts).includes(text)).map(([what]) => `no ${what}`),
  ];
}

test('the agent command of the example carries its own list, and one test has a command for three tools', () => {
  assert.deepEqual(factFaults(STARTER), []);
  assert.deepEqual(factFaults(bad(STARTER, 'Bash(git commit:*),', '')), ['not allowed: Bash(git commit:*)']);
  assert.deepEqual(factFaults(bad(STARTER, 'Bash(git status:*),', 'Bash(git status:*),Bash(python3 .agents/tools/loop.py run),')),
    ['too much']);
  assert.deepEqual(factFaults(bad(STARTER, 'pytest -v -k {name}', 'pytest')), ['no pytest']);
});

/** What the pages of a Full project must say so that a session without a person does not get stuck or go too far. */
function pageFaults(starter) {
  const skill = (map, path) => map(starter).get(path)?.body ?? '';
  const loop = skill(parseFullTemplates, '.agents/skills/loop/SKILL.md');
  const word = (name) => flat(part(loop, '##', name));
  const full = (path) => flat(skill(parseFullTemplates, path));
  const small = (path) => flat(skill(parseTemplates, path));
  const lines = flat(part(part(part(starter, '##', 'Full size'), '###', 'Full templates'), '####', 'Lines to add'));
  const exception = /renamed or deleted file.*lint.*correct that path/;
  return [
    ['commit', word('COMMIT'), /never add a secret.*check\.py/i],
    ['plan name first', word('PLAN'), /in the same commit as the plan, before you block/],
    ['one session', word('BUILD'), /cannot be ticked in this session.*Progress line.*blocked/],
    ['review edits the plan', word('REVIEW'), /edit only the plan and the backlog/i],
    ['a small finding costs no round', word('REVIEW'), /only a blocking finding[^.]*new open criterion/i],
    ['a small finding is kept', word('REVIEW'), /each other finding[^.]*backlog/i],
    ['review skill', small('.agents/skills/review/SKILL.md'), /\.agents\/tmp\/.*In the loop you may edit the plan/],
    ['delivery lists', word('DELIVER'), /\(owner reads\).*blocked.*not run/],
    ['delivery without a tool', word('DELIVER'), /For the owner.*print the text as your last message/],
    ['finish: open row', small('.agents/skills/finish/SKILL.md'), /`open` row.*only the owner adds decisions/i],
    ['backlog: open row', small('docs/dev/backlog.md'), /may add an `open` row.*only the owner decides/i],
    ['ledger: open row', full('.agents/skills/ledger-pass/SKILL.md'), /add an `open` row.*without a question/i],
    ['records: open row', full('docs/dev/README.md'), /may add an `open` backlog row.*only the owner/i],
    ['rule for a moved file', lines, exception], ['records: moved file', full('docs/dev/README.md'), exception],
    ['source of the method', full('.agents/reference/method.md'), /gist\.github\.com\/karpathy\/442a6bf555914893e9891c11519de94f/],
  ].filter(([, text, pattern]) => !pattern.test(text)).map(([what]) => what);
}

test('the pages say how a session without a person commits, reviews, delivers and records', () => {
  assert.deepEqual(pageFaults(STARTER), []);
  for (const [from, to, what] of [
    ['## COMMIT', '## Other', 'commit'], ['In the loop you may edit the plan', 'Change no file', 'review skill'],
    ['442a6bf555914893e9891c11519de94f', 'x', 'source of the method'],
  ]) assert.deepEqual(pageFaults(bad(STARTER, from, to)), [what]);
});
