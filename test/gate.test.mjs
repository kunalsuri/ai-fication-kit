// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/** Tests for tools/gate.mjs, the push gate. Usage: node --test test/gate.test.mjs */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { commands, pushes } from '../tools/gate.mjs';
import { seen } from './helpers/gate.mjs';
import { project, ROOT } from './helpers/repo.mjs';

// A stand-in for tools/run.mjs. It passes when result.txt says "pass", and counts its runs in .git/runs.
const RUN = `import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = join(dirname(fileURLToPath(import.meta.url)), '..');
const git = (root, ...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const path = (root) => resolve(root, git(root, 'rev-parse', '--git-path', 'aikit-tested.json'));
export function treeState(root) {
  return { clean: !git(root, 'status', '--porcelain'), tree: git(root, 'rev-parse', 'HEAD^{tree}') };
}
export function tested(root) {
  if (!existsSync(path(root))) return null;
  const record = JSON.parse(readFileSync(path(root), 'utf8'));
  return treeState(root).clean && treeState(root).tree === record.tree ? record : null;
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  appendFileSync(join(HERE, '.git', 'runs'), process.argv.slice(2).join(' ') + '\\n');
  const result = readFileSync(join(HERE, 'result.txt'), 'utf8').trim();
  if (result === 'fail') { for (let i = 1; i <= 60; i++) console.log('line ' + i); process.exitCode = 1; }
  if (result === 'pass') writeFileSync(path(HERE), JSON.stringify({ tree: treeState(HERE).tree }));
}
`;

function setup(t, { result = 'pass', run = RUN } = {}) {
  const files = { 'result.txt': result };
  if (run !== null) files['tools/run.mjs'] = run;
  const p = project(t, { files, tools: ['gate.mjs'] });
  p.hook = (command, extra = {}) =>
    p.node('tools/gate.mjs', [], { input: JSON.stringify({ tool_input: { command }, ...extra }) });
  p.ran = () => existsSync(join(p.dir, '.git', 'runs'));
  return p;
}

test('the splitter finds the words of each command in a shell line', () => {
  const found = (line) => commands(line);
  assert.deepEqual(found('a "b c" d\\ e && f \'g;h\' || i; j | k & l\nm (n)'),
    [['a', 'b c', 'd e'], ['f', 'g;h'], ['i'], ['j'], ['k'], ['l'], ['m'], ['n']]);
  assert.deepEqual(found('git push origin main 2>&1 >log.txt | tail # don\'t'),
    [['git', 'push', 'origin', 'main'], ['tail']]);
  assert.equal(found('echo "open'), null);
});

test('a command that is not a push runs without a test', (t) => {
  const p = setup(t, { result: 'fail' });
  assert.equal(p.hook('git commit -m "then git push"').code, 0);
  assert.equal(p.ran(), false);
  for (const line of ['ls -l', 'git commit -m "then git push"', 'echo git push', 'git log --grep push', 'echo "open',
    'ls # git push', "echo 'it''s' '\\' git push", 'echo "a\\"; git push"', '']) {
    assert.equal(seen(line), false, line);
  }
});

test('every way to write a push is seen as a push', () => {
  const lines = ['git push', 'git -C . -c a=b push', 'git.exe push', '/usr/bin/git push',
    '"C:\\Git\\bin\\git.exe" push',
    'A=1 B="x y" git push', 'true && git push', 'false || git push', 'true; git push', 'true | git push',
    'true & git push',
    'true\ngit push', '(git push)', 'echo $(git push)', 'g"it" pu\\sh', 'if true; then git push; fi', 'git \\\n push',
    'timeout 60 git push', 'sh <<EOF\ngit push\nEOF', '# a comment\ngit push', "echo $'it\\'s'; git push",
    'echo "a\\"b"; git push', "echo ''; git push", 'echo a&git push', 'echo a#b; git push'];
  for (const line of lines) assert.equal(seen(line), true, line);
});

test('a line that cannot be read and names git push is blocked', (t) => {
  assert.equal(setup(t).hook('git push "origin').code, 2);
});

test('input that cannot be read is blocked', (t) => {
  const p = setup(t);
  for (const input of ['', 'not json', '{}', 'null', '{"tool_input":{"command":3}}']) {
    assert.equal(p.node('tools/gate.mjs', [], { input }).code, 2, input);
  }
});

test('a tested checkout is pushed and is not tested twice', (t) => {
  const p = setup(t);
  assert.equal(p.hook('git push -u origin main').code, 0);
  assert.equal(p.hook('git push').code, 0);
  assert.equal(readFileSync(join(p.dir, '.git', 'runs'), 'utf8'), '--quiet\n');
});

test('a failed test blocks the push and shows the last 40 lines', (t) => {
  const done = setup(t, { result: 'fail' }).hook('git push');
  assert.equal(done.code, 2);
  assert.match(done.err, /line 21\n/);
  assert.match(done.err, /line 60/);
  assert.doesNotMatch(done.err, /line 20\n/);
});

test('a test run that leaves no record blocks the push', (t) => {
  assert.equal(setup(t, { result: 'silent' }).hook('git push').code, 2);
});

test('a push after a command that changes HEAD must be run separately', (t) => {
  const names = ['commit', 'merge', 'checkout', 'switch', 'reset', 'rebase', 'cherry-pick', 'revert', 'pull', 'am',
    'stash'];
  for (const name of names) {
    assert.throws(() => pushes(`git -C . ${name} x && git push`, ROOT), /push in a separate command/, name);
  }
  const p = setup(t);
  assert.match(p.hook('git commit -m x && git push').err, /push in a separate command/);
  assert.equal(p.hook('git push && git checkout main').code, 0);
});

test('uncommitted or untracked files block the push', (t) => {
  const p = setup(t);
  p.write({ 'new.txt': 'x' });
  assert.match(p.hook('git push').err, /commit first/);
  p.commit();
  p.write({ 'new.txt': 'y' });
  const done = p.hook('git push');
  assert.equal(done.code, 2);
  assert.match(done.err, /commit first/);
});

test('each pushed source must have the tested tree', (t) => {
  const p = setup(t);
  p.git('branch', 'old');
  p.git('tag', 'v0');
  p.write({ 'new.txt': 'x' });
  p.commit();
  p.git('branch', 'same');
  for (const spec of ['main', 'HEAD:other', '+same:main', 'main same:x', '-o ci.skip main', '']) {
    assert.equal(p.hook(`git push origin ${spec}`).code, 0, spec);
  }
  for (const spec of ['old', 'old:main', '+old:main', 'main old', 'tag v0', 'nothing', ':', '--tags']) {
    assert.equal(p.hook(`git push origin ${spec}`).code, 2, spec);
  }
});

test('deleting a branch needs no test', (t) => {
  const p = setup(t, { result: 'fail' });
  p.write({ 'new.txt': 'x' });
  for (const line of ['git push origin :b', 'git push --delete origin b', 'git push -d origin b c', 'git push --del origin b']) {
    assert.equal(p.hook(line).code, 0, line);
  }
  assert.equal(p.ran(), false);
});

test('pushing all branches or a mirror is blocked', (t) => {
  for (const flag of ['--all', '--mirror', '--mirr', '--branches']) {
    assert.throws(() => pushes(`git push ${flag} origin`, ROOT), /Name each branch/, flag);
  }
  assert.equal(setup(t).hook('git push --all origin').code, 2);
});

test('a push of another repository is blocked', (t) => {
  const p = setup(t);
  const other = project(t);
  const there = other.dir.replaceAll('\\', '/');
  for (const line of [`git -C "${there}" push`, `cd "${there}" && git push`, 'GIT_DIR=x git push', 'cd $X; git push',
    'env GIT_WORK_TREE=x git push', 'git --git-dir=x push', 'git --work-tree x push', 'popd; git push',
    'cd - && git push', 'cd; git push']) {
    assert.equal(p.hook(line).code, 2, line);
  }
  assert.equal(p.hook('git push', { cwd: other.dir }).code, 2);
  assert.equal(p.hook('cd tools && git push').code, 0);
  assert.equal(p.hook('cd tools && git -C .. push').code, 0);
});

test('a missing run.mjs blocks a push and no other command', (t) => {
  const p = setup(t, { run: null });
  assert.equal(p.hook('ls').code, 0);
  assert.equal(p.hook('git push').code, 2);
});

test('a run.mjs that throws or ends the process blocks the push', (t) => {
  for (const run of ['throw new Error("broken");', 'process.exit(0);', 'await new Promise(() => {});', 'syntax (']) {
    assert.equal(setup(t, { run }).hook('git push').code, 2, run);
  }
});

test('the body of a heredoc is text, and the commands around it still count', () => {
  const body = "Don't run git push here\ngit push\n";
  for (const line of [`cat > a.md <<'EOF'\n${body}EOF\nls`, `cat <<-"E O" > a.md && ls\n${body}\tE O\n`,
    `cat <<A <<\\B\n${body}A\n${body}B\n`]) {
    assert.equal(seen(line), false, line);
  }
  for (const line of [`cat <<EOF\ntext\nEOF\ngit push`, `cat <<EOF && git push\n${body}EOF\n`,
    `bash <<EOF\ngit push\nEOF\n`, `cat <<EOF | /bin/sh\ngit push\nEOF\n`, 'cat <<EOF\ngit push\n',
    `cat <<< "x"\ngit push`, `echo $((1<<2))\ngit push\n2`]) {
    assert.equal(seen(line), true, line);
  }
});

test('only an open sum makes << a sign of arithmetic, not a (( in a text or a comment', () => {
  const quote = "cat <<A\nit's\nA\n"; // read as commands, the quote opens a text that hides what follows
  for (const line of [`echo '(('\n${quote}git push\n${quote}`, `echo "((" ; ${quote}git push\n${quote}`,
    `# ((\n${quote}git push\n${quote}`, `((${quote}); git push)\n${quote}`, 'echo $((1<<2)) && git push',
    'x=$((1 <<\n2)); git push', 'echo $(( (1<<2) + 3 ))\ngit push\n2',
    `echo $(( $(echo ")" | wc -c) << 2 ))\ngit push\n2`, `echo $(( $(echo '((' | wc -c) << 2 ))\ngit push\n2`,
    'echo $(( $(echo \\) | wc -c) << 2 ))\ngit push\n2']) {
    assert.equal(seen(line), true, line);
  }
  const body = 'cat <<E\ngit push\nE\n';
  for (const line of [`echo '(('\n${body}`, `echo $(( ${body}) )`, `echo $((1+2))\n${body}`]) {
    assert.equal(seen(line), false, line);
  }
});

test('a push behind another program is seen as a push', () => {
  for (const line of ['env -u FOO git push', 'timeout -s KILL 60 git push', 'exec -a n git push', 'sudo git push',
    'sudo -u me git push', 'nice -n 5 git push', 'stdbuf -oL git push', 'eval git push', 'xargs git push',
    'coproc git push', 'time -p git push', 'command -p git push', 'function f { git push; }; f', 'git 2>&- push', 'winpty git push']) {
    assert.equal(seen(line), true, line);
  }
  for (const line of ['sudo ls', 'env A=1 git status', 'xargs git log', 'nice -n 5 npm test']) {
    assert.equal(seen(line), false, line);
  }
});

test('the hook covers both shell tools of Claude Code and blocks when it fails', () => {
  const settings = JSON.parse(readFileSync(join(ROOT, '.claude', 'settings.json'), 'utf8'));
  const entry = settings.hooks.PreToolUse.find(({ hooks }) => hooks.some((hook) => hook.command.includes('gate.mjs')));
  assert.deepEqual(entry.matcher.split('|').sort(), ['Bash', 'PowerShell']);
  assert.equal(entry.hooks[0].onFailure, 'block');
});
