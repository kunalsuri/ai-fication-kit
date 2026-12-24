// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * starter.md gives a project the parts that let an agent work from a request to a pull request: the program, the hook,
 * the settings, two skills, the backlog and the ruleset. Its steps create, prove and explain them. Each check is a
 * function over text that returns the faults. Each check is also run on a bad copy of the text, to show that it can
 * fail.
 *
 * Usage: node tools/run.mjs -k autonomy-setup.test.mjs
 * Exit codes: those of the test runner.
 * Limits: the checks read structure and a few key words. test/harness.test.mjs runs the programs. No agent is run.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fill, parseTemplates, part, parts, read } from './helpers/starter.mjs';

const STARTER = read('starter.md');

/** A bad copy: `from` must be in the text, so that a change of starter.md cannot make the copy equal to it. */
function bad(text, from, to) {
  const copy = text.replace(from, to);
  assert.notEqual(copy, text, `not in the text: ${from}`);
  return copy;
}

const flat = (text) => text.replace(/\s+/g, ' ');
const step = (text, number) => part(part(text, '##', 'For the agent'), '###', `Step ${number}.`);
const body = (text, path) => parseTemplates(text).get(path)?.body ?? '';

/** From rows of [what, text, pattern], the `what` of each row whose text does not have the pattern. */
const missing = (wanted) => wanted.filter(([, text, pattern]) => !pattern.test(flat(text))).map(([what]) => what);

/** Each change must give a fault. A change is [from, to]; `from` is a pattern, because lines may break anywhere. */
function failsOn(faults, changes) {
  for (const [from, to] of changes) assert.notDeepEqual(faults(bad(STARTER, from, to)), [], `${from}`);
}

const PATHS = ['.agents/project.json', '.agents/tools/orient.py', '.agents/tools/wiki.py', '.agents/tools/check.py',
  '.githooks/pre-push', '.gitattributes', '.claude/settings.json',
  '.agents/skills/finish/SKILL.md', '.agents/skills/review/SKILL.md', 'docs/dev/backlog.md', '.github/rulesets/main.json'];

const ALLOWED = ['Bash(python3 .agents/tools/orient.py)', 'Bash(python3 .agents/tools/wiki.py:*)',
  'Bash(python3 .agents/tools/check.py:*)', 'Bash(git status:*)', 'Bash(git diff:*)', 'Bash(git log:*)',
  'Bash(git add:*)', 'Bash(git commit:*)', 'Bash(git switch -c:*)', 'Bash(git push -u origin HEAD)'];

function json(text) {
  try { return JSON.parse(text); } catch { return null; }
}

function templateFaults(text) {
  const templates = parseTemplates(text);
  const faults = PATHS.filter((path) => !templates.get(path)?.closed).map((path) => `no template: ${path}`);

  const settings = json(body(text, '.claude/settings.json'));
  const start = settings?.hooks?.SessionStart?.[0]?.hooks?.[0];
  if (start?.command !== 'python3 "$CLAUDE_PROJECT_DIR/.agents/tools/orient.py"' || start.timeout !== 60) {
    faults.push('settings: no start of the program at the start of a session');
  }
  if (String(settings?.permissions?.allow) !== String(ALLOWED)) faults.push('settings: other commands without a question');

  let ruleset = null;
  try {
    ruleset = json(fill(body(text, '.github/rulesets/main.json'), [['name of the CI job, for example check', 'check']]));
  } catch { /* no fill place */ }
  const rules = Object.fromEntries((ruleset?.rules ?? []).map((rule) => [rule.type, rule.parameters ?? {}]));
  const status = rules.required_status_checks?.required_status_checks?.[0];
  if (String(ruleset?.conditions?.ref_name?.include) !== '~DEFAULT_BRANCH' || !('deletion' in rules)
    || !('non_fast_forward' in rules) || rules.pull_request?.required_approving_review_count !== 0
    || status?.context !== 'check' || status.integration_id !== 15368) faults.push('ruleset: not the rules');

  for (const [path, names] of [['.agents/skills/finish/SKILL.md', 'finish'], ['.agents/skills/review/SKILL.md', 'review']]) {
    const skill = body(text, path);
    if (!new RegExp(`^---\\nname: ${names}\\ndescription: .+\\n---\\n`).test(skill)) faults.push(`${names}: no frontmatter`);
    const count = [...skill.matchAll(/^\d\. /gm)].length;
    if (count < 6 || count > 9) faults.push(`${names}: ${count} steps`);
    if (/node tools\/|ledger/i.test(skill)) faults.push(`${names}: names a part of the kit`);
  }
  return [
    ...faults,
    ...missing([
      ['finish: the order', body(text, '.agents/skills/finish/SKILL.md'),
        /git diff.*review.*Progress.*done.*backlog.*Commit.*python3 \.agents\/tools\/check\.py.*Push.*pull request.*CI.*not run/i],
      ['review: a test that can fail', body(text, '.agents/skills/review/SKILL.md'), /each ticked criterion.*can fail/i],
      ['backlog: the table', body(text, 'docs/dev/backlog.md'), /\| ID \| Status \| Area \| What \| Where \| Found by \| \| --- \|/],
      ['backlog: who decides', body(text, 'docs/dev/backlog.md'), /owner decides which/],
      ['line ends', body(text, '.gitattributes'), /\.githooks\/\* text eol=lf \.agents\/tools\/\*\.py text eol=lf/],
      ['the hook calls the gate', body(text, '.githooks/pre-push'), /tools\/check\.py" gate/],
      ['the plan has a form that start reads', body(text, 'docs/dev/specs/TEMPLATE.md'), /session, starting with `- `/],
    ]),
  ];
}

function stepFaults(text) {
  return missing([
    ['step 1: hooks', step(text, 1), /\.husky.*\.pre-commit-config\.yaml.*core\.hooksPath.*\.git\/hooks/],
    ['step 1: settings', step(text, 1), /\.claude\/settings\.json.*\.gitattributes/],
    ['step 3: the parts', step(text, 3), /summary at the start of each session.*push gate.*checklists.*backlog/],
    ['step 3: the commands without a question', step(text, 3),
      /each command that an agent may then run without a question.*\.claude\/settings\.json/],
    ['step 3: parts can be left out', step(text, 3), /leave out any part/],
    ['step 4: the program is not typed again', step(text, 4), /do not type it again from memory/i],
    ['step 4: the hook is executable', step(text, 4), /git add --chmod=\+x \.githooks\/pre-push/],
    ['step 4: the gate is on', step(text, 4), /python3 \.agents\/tools\/orient\.py/],
    ['step 4: without the program', step(text, 4), /leaves out the program.*`AGENTS\.md`.*CI/i],
    ['step 7: the setup file is not in the way', step(text, 7), /info\/exclude/],
    ['step 7: the gate is closed, then open', step(text, 7),
      /check\.py gate.*nonzero.*python3 \.agents\/tools\/check\.py.*check\.py gate.*exit code 0/],
    ['step 7: the check on the last commit', step(text, 7), /last commit.*push/],
    ['step 7: the ruleset', step(text, 7), /gh api repos\/\{owner\}\/\{repo\}\/rulesets --input \.github\/rulesets\/main\.json/],
    ['step 7: only after a yes', step(text, 7), /only after a yes/i],
    ['step 7: private repository', step(text, 7), /private repository.*not checked/],
    ['step 8: the gate proof', step(text, 8), /push gate/],
    ['step 8: each clone', step(text, 8), /once in each new clone.*orient\.py/],
    ['step 8: backlog', step(text, 8), /backlog/],
  ]);
}

/** The start page of the project. */
function pageFaults(text) {
  const page = body(text, 'AGENTS.md');
  const rules = part(page, '##', 'Rules');
  return [
    ...(page.split('\n').length < 95 ? [] : ['the page has 95 lines or more']),
    ...missing([
      ['Go on', page, /\*\*If the owner says "Go on":\*\* run `python3 \.agents\/tools\/orient\.py`, take the next open criterion/],
      ['Go on without a plan', page, /no open plan, propose one backlog row and ask/],
      ['session start', part(page, '##', 'Commands'), /`python3 \.agents\/tools\/orient\.py`/],
      ['before an edit', part(page, '##', 'Commands'), /`python3 \.agents\/tools\/wiki\.py about <file>`/],
      ['backlog row', page, /\| `docs\/dev\/backlog\.md` \|/],
      ['finish row', page, /\| `\.agents\/skills\/finish\/SKILL\.md` \|/],
      ['review row', page, /\| `\.agents\/skills\/review\/SKILL\.md` \|/],
      ['the loop uses the skills', part(page, '##', 'The loop'), /4\. \*\*Review\.\*\*.*review skill.*5\. \*\*Deliver\.\*\*.*finish skill/],
      ['never around the gate', rules, /Never go around the push gate/],
      ['never change the guards', rules, /`\.agents\/tools\/`, `\.agents\/project\.json`, the hook or the CI file to make something pass/],
    ]),
  ];
}

function personFaults(text) {
  const later = part(text, '##', 'Later');
  return [
    ...(/backlog|hook before the push/i.test(later) ? ['Later still names a part of the setup'] : []),
    ...missing([
      ['no word on Go on', part(text, '##', 'For the person'), /"Go on" continues the open plan/],
      ['no file map', later, /where is \.\.\..*file map/i],
      ['the new parts are not measured', part(text, '##', 'What is not proven'), /local-ai-launchpad.*no experiment measured/i],
    ]),
  ];
}

test('starter.md has the templates for the program, the hook, the settings, the skills, the backlog and the ruleset', () => {
  assert.deepEqual(templateFaults(STARTER), []);
  failsOn(templateFaults, [
    ['### `.githooks/pre-push`', '### the hook'],
    ['"Bash(git push -u origin HEAD)"', '"Bash(git push:*)"'],
    ['orient.py\\"', 'other.py\\"'],
    ['"non_fast_forward"', '"other"'],
    ['15368', '1'],
    ['name: review', 'name: look'],
    [/each ticked criterion/i, 'a criterion'],
    ['| ID | Status | Area |', '| ID | Area |'],
    ['.githooks/* text eol=lf', '.githooks/* text'],
    ['check.py" gate', 'check.py" run'],
    [/session, starting with `- `/, 'session'],
  ]);
});

test('the steps of starter.md create, prove and explain the new parts', () => {
  assert.deepEqual(stepFaults(STARTER), []);
  failsOn(stepFaults, [
    [/\.husky/g, 'x'],
    [/without\s+a\s+question/g, 'at once'],
    [/leave\s+out\s+any\s+part/g, 'keep each part'],
    [/do\s+not\s+type\s+it\s+again\s+from\s+memory/gi, 'type it'],
    [/--chmod=\+x/g, ''],
    [/info\/exclude/g, 'info'],
    [/nonzero(?=[^\n]*\n?[^\n]*tools\/check\.py)/, 'zero'],
    [/only\s+after\s+a\s+yes/gi, 'at once'],
    [/once\s+in\s+each\s+new\s+clone/g, 'once'],
  ]);
});

test('the start page of the project says what "Go on" means', () => {
  assert.deepEqual(pageFaults(STARTER), []);
  failsOn(pageFaults, [
    ['**If the owner says "Go on":**', '**Later:**'],
    ['| Open problems and ideas | `docs/dev/backlog.md` |', '| Ideas | the backlog |'],
    ['Never go around the push gate', 'Go around it'],
    ['## Rules\n', `## Rules\n${'\n'.repeat(60)}`],
  ]);
});

test('the person reads about "Go on", the later parts and what is not measured', () => {
  assert.deepEqual(personFaults(STARTER), []);
  failsOn(personFaults, [
    ['"Go on" continues the open plan', 'It goes on'],
    [/file\s+map/gi, 'page'],
    [/no\s+experiment\s+measured/gi, 'an experiment measured'],
    ['| Problem that you see | Add |', '| Problem that you see | Add |\n| Forgotten | A backlog file |'],
  ]);
  assert.ok(parts(STARTER, '##').length > 3);
});
