// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Read the pages of a project for tests: the file list of Git, and the links, anchors, code and paths of Markdown.
 * Every function takes the project folder, so a test can run the same check on a temporary project.
 * Limits: this is not a full Markdown parser. It does not read code blocks that only an indent marks.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { exec } from './repo.mjs';

/** The files that Git tracks or would add, without the files that are deleted on disk. */
export function listFiles(root) {
  const done = exec('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root });
  if (done.code !== 0) throw new Error(`git ls-files: ${done.err}`);
  return [...new Set(done.out.split('\0'))].filter((path) => path && existsSync(join(root, path))).sort();
}

export function read(root, path) {
  return readFileSync(join(root, path), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
}

const HISTORY = ['docs/dev/lessons-learnt/', 'docs/reports/', 'docs/dev/specs/', 'docs/dev/general-prompts/'];
const HISTORY_FILES = ['docs/dev/log.md', 'docs/dev/decisions.md', 'docs/guides/from-v0.3.md', 'CHANGELOG.md'];

/** True for a page that records the past. It may name things that are gone. */
export const isHistory = (path) => path !== 'docs/dev/specs/README.md'
  && (HISTORY_FILES.includes(path) || HISTORY.some((folder) => path.startsWith(folder)));

/** Each file and each folder of the list, with the exact case. '' is the project folder. */
function entries(files) {
  const all = new Set(['']);
  for (const file of files) for (let path = file; path !== '.'; path = posix.dirname(path)) all.add(path);
  return all;
}

/** Split a page into prose (code blocks blanked, line numbers kept) and the lines of its code blocks. */
function fences(text) {
  const prose = [];
  const code = [];
  let open = null;
  for (const line of text.replace(/^---\n[^]*?\n---(?=\n|$)/, (head) => head.replace(/[^\n]/g, '')).split('\n')) {
    const mark = /^[\s>]*(`{3,}|~{3,})(.*)$/.exec(line);
    if (open) {
      if (mark && mark[1][0] === open[0] && mark[1].length >= open.length && !mark[2].trim()) open = null;
      else code.push(line);
      prose.push('');
    } else if (mark && !(mark[1][0] === '`' && mark[2].includes('`'))) {
      open = mark[1];
      prose.push('');
    } else prose.push(line);
  }
  return { prose: prose.join('\n'), code };
}

// An HTML comment or a code span, whichever starts first. A code span does not go over an empty line.
const HIDDEN = /<!--[^]*?-->|(?<!`)(`+)(?!`)((?:(?!\n[ \t]*\n)[^])*?)(?<!`)\1(?!`)/g;

/** The targets of all links and images of a page, also reference links and HTML href and src. */
export function links(text) {
  const prose = fences(text).prose.replace(HIDDEN, (all) => (all.startsWith('<!--') ? '' : 'code'));
  const forms = [
    /\]\(\s*(<[^>\n]*>|(?:[^()\s]|\((?:[^()\s]|\([^()\s]*\))*\))*)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g,
    /^ {0,3}\[(?!\^)[^\]\n]+\]:[ \t]*(<[^>\n]*>|\S+)/gm,
    /<[a-z][^>]*?\s(?:href|src|srcset)\s*=\s*["']([^"'\s]*)/gi,
  ];
  return forms.flatMap((form) => [...prose.matchAll(form)].map((found) => found[1].replace(/^<|>$/g, '')));
}

export const isExternal = (target) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(target);

/** GitHub's anchor for the text of a heading, before the number for a repeated heading. */
function slug(heading) {
  const kept = [];
  const text = heading
    .replace(/(`+)(.*?)\1/g, (all, ticks, code) => `\0${kept.push(code) - 1}\0`)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\](\([^)]*\)|\[[^\]]*\])/g, '$1')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/(?<![\p{L}\p{N}])(_{1,3})(?=\S)(.*?\S)\1(?![\p{L}\p{N}])/gu, '$2')
    .replace(/&(amp|lt|gt);/g, (all, name) => ({ amp: '&', lt: '<', gt: '>' })[name])
    .replace(/\0(\d+)\0/g, (all, at) => kept[at]);
  return text.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').replace(/ /g, '-');
}

/** All anchors of a page: one for each heading, and each HTML id or name. */
export function anchors(text) {
  const prose = fences(text).prose.replace(HIDDEN, (all) => (all.startsWith('<!--') ? '' : all));
  const lines = prose.split('\n');
  const found = new Set([...prose.matchAll(/<[a-z][^>]*?\s(?:id|name)\s*=\s*["']([^"']+)/gi)].map((m) => m[1]));
  const seen = new Map();
  lines.forEach((line, at) => {
    let heading = /^ {0,3}#{1,6}(?:[ \t]+(.*?))??(?:[ \t]+#+)?[ \t]*$/.exec(line)?.[1];
    if (heading === undefined && /^ {0,3}(=+|-+)[ \t]*$/.test(lines[at + 1] ?? '')
      && line.trim() && !/^\s*([#>|]|[-*+] |\d+[.)] |(-{3,}|\*{3,}|_{3,})\s*$)/.test(line)) heading = line;
    if (heading === undefined) return;
    const base = slug(heading);
    let name = base;
    while (seen.has(name)) {
      seen.set(base, seen.get(base) + 1);
      name = `${base}-${seen.get(base)}`;
    }
    seen.set(name, 0);
    found.add(name);
  });
  return found;
}

const decode = (text) => { try { return decodeURIComponent(text); } catch { return text; } };

/** Check a: each relative link of each page points to something that exists, and each #anchor exists. */
export function brokenLinks(root) {
  const files = listFiles(root);
  const all = entries(files);
  const problems = [];
  for (const page of files.filter((file) => file.endsWith('.md') && file !== 'starter.md')) {
    for (const link of links(read(root, page))) {
      if (!link || isExternal(link)) continue;
      const [, path, anchor] = /^([^#?]*)(?:\?[^#]*)?(?:#(.*))?$/.exec(link);
      let target = page;
      if (path) {
        const from = path.startsWith('/') ? '.' : posix.dirname(page);
        target = posix.join(from, decode(path)).replace(/\/$/, '').replace(/^\.$/, '');
      }
      if (!all.has(target)) {
        problems.push(`${page}: ${link} does not exist (the case of each letter counts)`);
        continue;
      }
      if (!anchor) continue;
      const file = target.endsWith('.md') ? target : posix.join(target, 'README.md');
      if (files.includes(file) && !anchors(read(root, file)).has(decode(anchor))) {
        problems.push(`${page}: ${link} has no such heading in ${file}`);
      }
    }
  }
  return problems;
}

/** starter.md is copied alone, so it must not link to another file. Returns the relative links. */
export function starterLinks(root) {
  if (!listFiles(root).includes('starter.md')) return [];
  return links(read(root, 'starter.md')).filter((link) => link && !link.startsWith('#') && !isExternal(link));
}

const IGNORED = /(?<!`)<!--\s*verify-ignore:start\s*-->[^]*?<!--\s*verify-ignore:end\s*-->/g;

/** The page without the parts between the verify-ignore markers. The line numbers stay. */
export const checkedText = (text) => text.replace(IGNORED, (part) => part.replace(/[^\n]/g, ''));

/** Each code span and each line of a code block. A line that ends with a backslash joins the next one. */
function codeOf(text) {
  const { prose, code } = fences(text);
  const spans = [...prose.matchAll(HIDDEN)].filter((found) => found[2] !== undefined);
  return [...spans.map((found) => found[2].replace(/\n/g, ' ')), ...code.join('\n').replace(/\\\n/g, ' ').split('\n')];
}

const inScope = (page) => !isHistory(page) && page.endsWith('.md')
  && (['AGENTS.md', 'README.md', 'CONTRIBUTING.md', 'SECURITY.md'].includes(page) || /^(\.agents|docs)\//.test(page));

/** The files and folders that starter.md makes in a user's project: the headings of its templates. The pages for users name them. */
function made(root, files) {
  if (!files.includes('starter.md')) return new Set();
  const paths = [...read(root, 'starter.md').matchAll(/^####? `([^`]+)`$/gm)].map((found) => found[1].split('/'));
  return new Set(paths.flatMap((names) => names.map((_, at) => names.slice(0, at + 1).join('/'))));
}

/** Check b: the paths, tool calls and test names that the current pages write as code are real. */
export function brokenClaims(root) {
  const files = listFiles(root);
  const templates = made(root, files);
  const all = entries(files);
  const tops = new Set(files.map((file) => file.split('/')[0]));
  const problems = new Set();
  for (const page of files.filter(inScope)) {
    for (const code of codeOf(checkedText(read(root, page)))) {
      for (const word of code.split(/\s+/)) {
        if (/[<>*]|\[\[/.test(word)) continue;
        const token = word.replace(/^[("'`[{]+/, '').replace(/[)"'`\]}.,;:!?]+$/, '');
        const path = token.replace(/^\.\//, '').replace(/(#.*|(:\d+)+(-\d+)?)$/, '').replace(/\/+$/, '');
        if (/^[\w.-]+\.test\.mjs$/.test(path)) {
          if (!all.has(`test/${path}`)) problems.add(`${page}: ${path} is not in test/`);
        } else if (path.includes('/') && tops.has(path.split('/')[0]) && !all.has(posix.normalize(path))
          && !(templates.has(path) && (page === 'README.md' || page.startsWith('docs/')))) {
          problems.add(`${page}: ${path} does not exist`);
        }
      }
      for (const [, tool, rest] of code.matchAll(/\bnode\s+(?:\.\/)?(tools\/[^\s"'`;|&)]+\.mjs)([^;|&#`\n]*)/g)) {
        if (/[<>*]|\[\[/.test(tool)) continue;
        if (!all.has(tool)) {
          problems.add(`${page}: node ${tool} names no tool`);
          continue;
        }
        const doc = /\/\*\*[^]*?\*\//.exec(read(root, tool))?.[0] ?? '';
        for (const [flag] of rest.matchAll(/(?<![\w-])--[a-z][\w-]*/gi)) {
          if (!new RegExp(`(?<![\\w-])${flag}(?![\\w-])`).test(doc)) {
            problems.add(`${page}: ${flag} is not in the docstring of ${tool}`);
          }
        }
      }
    }
  }
  return [...problems];
}
