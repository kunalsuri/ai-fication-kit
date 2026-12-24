// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Properties that must hold for random input with a fixed seed. See test/helpers/random.mjs for a longer search.
 * Usage: node --test test/properties.test.mjs
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, join, posix } from 'node:path';
import test from 'node:test';
import { criteria, tick } from '../tools/spec.mjs';
import { relink } from '../tools/sync.mjs';
import { seen } from './helpers/gate.mjs';
import { cases, checkCases, makeCases } from './helpers/random.mjs';
import { exec, project } from './helpers/repo.mjs';

// --- Shell lines: a real bash against the push gate ---

// A stand-in for git. It writes a mark when its command is push.
const STUB = `#!/bin/sh
while [ $# -gt 0 ]; do
  case $1 in
    push) echo x >> "$PUSHLOG"; exit 0 ;;
    log|status) exit 0 ;;
    -c|-C) shift ;;
  esac
  shift
done
exit 0
`;

/** A random shell line. `push` says that a push command stands in it, outside quotes, comments and heredocs. */
function shellLine(r) {
  let push = false;
  const word = () => r.pick(['a', 'b c', 'push', 'git', 'x;y', "it's", '"q"', '#h', '$HOME', 'a#b', 'EOF', '\\', '(p)',
    '&&', '((', '))']);
  const quoted = (text) => r.pick([
    () => `'${text.replace(/'/g, `'\\''`)}'`,
    () => `"${text.replace(/[\\"$`]/g, '\\$&')}"`,
    () => text.replace(/[^\w\n]/g, '\\$&'),
  ])();
  const git = () => r.pick(['git', 'git', '"git"', 'g\\it', "'git'", 'gi"t"', 'git -C .', 'git -c a=b',
    'git --no-pager']);
  const pushing = (before) => {
    push = true;
    return `${before}${git()} ${r.pick(['push', 'push', '"push"', "pu'sh'", 'push origin main',
      'push -u origin main'])}`;
  };
  const simple = () => r.pick([
    () => pushing(''), () => pushing('A=1 '), () => pushing('env '), () => pushing('command '),
    () => `echo ${quoted(word())} ${quoted(word())}`, () => 'echo git push', () => `${git()} status`,
    () => `${git()} log ${quoted('push')}`, () => 'true', () => 'false', () => `A=${quoted(word())} ${git()} status`,
    () => `echo ${quoted('x\ngit push')}`, () => "cat <<EOF\nit's git push\ngit push\nEOF\n",
    () => `cat <<'E F' | cat\n"git push\nE F\n`, () => 'cat <<-EOF >/dev/null\n\tgit push\n\tEOF\n',
    () => `echo ${quoted(word())} # ${word()} git push\n`, () => `cat <<< ${quoted(word())}`,
  ])();
  // A piece that ends with a new line takes nothing after it on the same line.
  const then = (text, more) => (text.endsWith('\n') ? text : `${text}${more}`);
  const command = () => then(simple(), r.pick(['', '', '', '', '', ' >/dev/null', ' 2>&1', ' 2>/dev/null',
    ' </dev/null', ' &>/dev/null', ' >&2']));
  const line = (depth) => (depth <= 0 ? command() : r.pick([
    command,
    () => {
      const first = line(depth - 1);
      const sign = r.pick([' && ', ' || ', '; ', ' | ', '\n', '&\n', ';', ' \\\n && ']);
      return then(first, sign) + line(depth - 1);
    },
    () => `( ${then(line(depth - 1), ' ')})`,
    () => `{ ${then(line(depth - 1), '; ')}}`,
    () => `if ${then(line(depth - 1), '; ')}then ${command()}\nfi`,
    () => `echo $(${then(line(depth - 1), ' ')})`,
    () => `for i in 1; do ${command()}\ndone`,
    () => `! ${command()}`,
    () => `time ${command()}`,
    () => `f() { ${command()}\n}; f`,
    () => `case x in x) ${command()}\n;; esac`,
  ])());
  const text = line(2);
  return { line: text, push };
}

/** Run all lines with one bash script. Returns for each line: null when bash rejects it, or whether it pushed. */
function runInBash(t, lines) {
  const files = { 'bin/git': STUB };
  lines.forEach((line, i) => { files[`${i}.sh`] = `${line}\n`; });
  files.all = `for ((i = 0; i < ${lines.length}; i++)); do
  bash -n $i.sh 2>/dev/null || { : > $i.bad; continue; }
  PUSHLOG="$PWD/$i.log" bash $i.sh >/dev/null 2>&1 </dev/null
done
wait
`;
  const { dir } = project(t, { files, git: false });
  chmodSync(join(dir, 'bin', 'git'), 0o755);
  const env = { PATH: `${join(dir, 'bin')}${delimiter}${process.env.PATH}`, BASH_ENV: '' };
  assert.equal(exec('bash', ['all'], { cwd: dir, env }).code, 0);
  return lines.map((_, i) => (existsSync(join(dir, `${i}.bad`)) ? null : existsSync(join(dir, `${i}.log`))));
}

const noBash = process.platform === 'win32' ? 'Windows has no bash of its own'
  : spawnSync('bash', ['-c', 'exit 0']).status !== 0 && 'there is no bash';

test('each random shell line that pushes in a real bash is seen by the push gate', { skip: noBash }, (t) => {
  const made = makeCases(300, shellLine);
  const did = runInBash(t, made.map(({ value }) => value.line));
  checkCases('push gate', made, ({ line, push }, i) => {
    if (did[i] === null) return;
    if (did[i]) assert.ok(seen(line), 'bash pushed and the gate saw no push');
    else if (!push) assert.ok(!seen(line), 'there is no push command and the gate saw a push');
  });
  // The property is empty when almost no line pushes, or almost each line does.
  const share = (value) => did.filter((one) => one === value).length / did.length;
  if (made.length >= 100) {
    assert.ok(share(true) >= 0.2, `lines that push: ${share(true)}`);
    assert.ok(share(false) >= 0.2, `lines that do not push: ${share(false)}`);
  }
});

// --- Links: a synced copy against its source ---

const GOALS = ['README.md', 'docs/a.md', 'docs/dev/b.md', 'tools/c.mjs', 'docs/', '.', '.agents/README.md',
  '.agents/reference/r.md', '.agents/skills/s/SKILL.md', '.agents/skills/t/more/d.md', '.agents/agents/e.md',
  '.agents/skills', '.agents/agents/', '../outside.md'];

/** A random page. `parts` holds text that must stay, and links: { target, goal }. goal null: the target stays. */
function page(r) {
  const under = Array.from({ length: r.int(4) }, () => r.pick(['s', 't', 'more']));
  const source = posix.join(r.pick(['.agents/skills', '.agents/agents']), ...under, 'p.md');
  const parts = [];
  const add = (...more) => parts.push(...more);
  const link = () => {
    if (r.chance(0.2)) {
      return { target: r.pick(['https://x.org/a.md', 'mailto:a@x.org', '#top', '/abs/a.md', '?q=1']), goal: null };
    }
    const goal = r.pick(GOALS);
    let path = posix.relative(posix.dirname(source), goal) || '.';
    if (r.chance(0.2) && !path.startsWith('.')) path = `./${path}`;
    if (goal.endsWith('/')) path += '/';
    return { target: `${path}${r.pick(['', '', '#part', '?v=1#part'])}`, goal: posix.normalize(goal) };
  };
  const inCode = () => `[c](${link().target})`;
  const inline = () => r.pick([
    () => add('See [a](', link(), ')'),
    () => add('[`b`](<', link(), '>) '),
    () => add('![i](', link(), ' "title")'),
    () => add(`\`${inCode()}\` `),
    () => add(`\`\` a \` ${inCode()} \`\` `),
    () => add(`\`x\` ${r.pick(['and', 'or'])} \``, 'y` '),
    () => add('plain (text) <here> '),
  ])();
  const block = () => r.pick([
    () => { for (let n = 1 + r.int(3); n; n -= 1) inline(); add('\n'); },
    () => add('[d]: ', link(), '\n'),
    () => add('   [e e]: <', link(), '> "title"\n'),
    () => add(`\`\`\`md\n${inCode()}\n\`\`\`\n`),
    () => add(`~~~\n\`\`\`\n${inCode()}\n~~~\n`),
    () => add(`\`\`\`\`\n\`\`\`\n[d]: ${link().target}\n\`\`\`\n\`\`\`\`\n`),
    () => add(`  \`\`\`\n\`\`\`js\n${inCode()}\n  \`\`\`\n`),
  ])();
  for (let n = 1 + r.int(8); n; n -= 1) block();
  return { source, parts };
}

const literal = (text) => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');

test('a synced copy links to the same files as its source', () => {
  cases('relink', 500, page, ({ source, parts }) => {
    const copy = source.replace(/^\.agents\//, '.claude/');
    const links = parts.filter((part) => typeof part !== 'string');
    const text = parts.map((part) => (typeof part === 'string' ? part : part.target)).join('');
    const shape = parts.map((part) => (typeof part === 'string' ? literal(part) : '([^<>()\\s]+)')).join('');
    const result = relink(text, source, copy);
    const found = new RegExp(`^${shape}$`).exec(result);
    assert.ok(found, `text outside link targets changed:\n${result}`);
    links.forEach(({ target, goal }, i) => {
      const next = found[i + 1];
      if (goal === null) return assert.equal(next, target);
      const at = (from, to) => posix.join(posix.dirname(from), to.split(/[#?]/)[0]).replace(/\/$/, '');
      const inside = /^\.agents\/(skills|agents)(\/|$)/.test(goal);
      const wanted = inside ? goal.replace(/^\.agents\//, '.claude/') : goal;
      assert.equal(at(copy, next), wanted.replace(/\/$/, ''), `${target} became ${next}`);
      assert.equal(next.replace(/^[^#?]*/, ''), target.replace(/^[^#?]*/, ''), 'the anchor changed');
    });
  });
});

// --- Specs: tick() changes only boxes ---

const BOM = '\u00ef\u00bb\u00bf'; // the three bytes of the mark, as latin1 reads them

/** A random spec, one latin1 character for each byte. `boxes` holds [line, column of the box] of each criterion. */
function spec(r) {
  const lines = [];
  const boxes = [];
  const item = () => {
    const before = `${r.pick(['', '  ', '\t'])}${r.pick(['-', '*'])} [`;
    const text = r.pick(['works', 'caf\u00e9 \u00ff', 'a [b] c', '\u00c3\u00a9t\u00c3\u00a9', 'ends \u00c3']);
    const marker = r.pick(['', ' (test: a.test.mjs)', ' (test: a.test.mjs, b.test.mjs)']);
    return { before, line: `${before}${r.pick([' ', 'x', 'X'])}] ${text}${marker}` };
  };
  const criterion = () => {
    const { before, line } = item();
    boxes.push([lines.length, before.length]);
    lines.push(line);
  };
  const block = () => {
    const [open, inner, close] = r.pick([['```', null, '```'], ['```md', '~~~', '````'], ['~~~', '```', '~~~'],
      ['````', '```', '````'], ['  ~~~~', '~~~', '~~~~~'], ['```', '```js', '```']]);
    lines.push(open);
    if (inner) lines.push(inner, item().line, ...(r.chance(0.5) ? [inner, item().line] : []));
    else lines.push(item().line);
    lines.push(close);
  };
  const other = () => lines.push(r.pick(['', '# Spec', 'text [ ] \u00e9', '- no box']));
  for (let n = 1 + r.int(8); n; n -= 1) r.pick([criterion, criterion, block, other])();
  const bom = r.chance(0.3) ? BOM : '';
  const end = r.pick(['\n', '\r\n']);
  return { bytes: bom + lines.join(end) + r.pick([end, '']), boxes, marks: boxes.map(() => r.chance(0.5)) };
}

test('spec changes only boxes', (t) => {
  const { dir } = project(t, { git: false });
  const path = join(dir, 'spec.md');
  cases('spec boxes', 300, spec, ({ bytes, boxes, marks }) => {
    writeFileSync(path, bytes, 'latin1');
    const list = criteria(readFileSync(path, 'utf8'));
    assert.deepEqual(list.map(({ line }) => line), boxes.map(([line]) => line), 'the lines that are criteria');
    const wanted = new Map(list.map(({ line }, i) => [line, marks[i]]));
    tick(path, wanted);
    const after = readFileSync(path, 'latin1');
    assert.equal(after.length, bytes.length);
    const starts = [0, ...[...bytes.matchAll(/\n/g)].map((found) => found.index + 1)];
    const expected = [...bytes];
    boxes.forEach(([line, column], i) => {
      const at = starts[line] + column + (line === 0 && bytes.startsWith(BOM) ? BOM.length : 0);
      if ((expected[at] !== ' ') !== marks[i]) expected[at] = marks[i] ? 'x' : ' ';
    });
    assert.equal(after, expected.join(''));
    tick(path, wanted);
    assert.equal(readFileSync(path, 'latin1'), after, 'a second tick changed the file');
  });
});

test('a block of four backticks holds a line of three backticks', () => {
  const text = '````md\n```\n- [ ] an example (test: a.test.mjs)\n```\n````\n- [ ] real (test: b.test.mjs)\n';
  assert.deepEqual(criteria(text).map(({ line }) => line), [5]);
});

test('a line that begins with code in three backticks opens no block', () => {
  assert.equal(criteria('```npm test``` runs all.\n- [ ] real (test: a.test.mjs)\n').length, 1);
});
