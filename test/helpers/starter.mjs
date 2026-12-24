// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Read starter.md for the tests: its parts, its templates and the filling of the templates.
 *
 * Usage: parseTemplates(read('starter.md')) gives one entry for each "### `path`" under "## Templates".
 * parseFullTemplates does the same for the "#### `path`" headings under "## Full size", "### Full templates".
 * fill(template, [[name, value], ...]) replaces each "[[FILL: name]]" with the next value of that name.
 * Exit codes: none, this is a module. A missing or unused fill throws.
 * Limits: a code block starts and ends with three backticks at the start of a line. No other fences.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './repo.mjs';

/** A file of this project, with LF line ends. */
export const read = (path) => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');

/** The lines of a text, each with `code`: true for the lines of a code block and its two fences. */
export function lines(text) {
  let open = false;
  return text.split('\n').map((line) => {
    const fence = open ? line.trimEnd() === '```' : line.startsWith('```');
    const code = open || fence;
    if (fence) open = !open;
    return { line, code };
  });
}

/** The parts under the headings of one level ("##" or "###"), as [title, body]. Headings in code do not count. */
export function parts(text, mark) {
  const found = [];
  let body = null;
  for (const { line, code } of lines(text)) {
    const level = code ? null : /^(#+) (.*)$/.exec(line);
    if (level && level[1].length <= mark.length) body = null;
    if (level && level[1] === mark) found.push([level[2], body = []]);
    else body?.push(line);
  }
  return found.map(([title, rows]) => [title, rows.join('\n')]);
}

/** The body of the first part whose title starts with `start`. Empty when there is none. */
export const part = (text, mark, start) => parts(text, mark).find(([title]) => title.startsWith(start))?.[1] ?? '';

/** The code blocks of a text as { lang, body, closed }. */
export function blocks(text) {
  const found = [];
  let open = null;
  for (const line of text.split('\n')) {
    if (open && line.trimEnd() === '```') {
      open.closed = true;
      open = null;
    } else if (open) open.body += `${line}\n`;
    else if (line.startsWith('```')) found.push(open = { lang: line.slice(3).trim(), body: '', closed: false });
  }
  return found;
}

/** Map of path to the last code block under its heading, or null when there is no code block. */
export function parseTemplates(starter) {
  const found = new Map();
  for (const [title, body] of parts(part(starter, '##', 'Templates'), '###')) {
    const path = /^`(.+)`$/.exec(title)?.[1];
    if (path) found.set(path, blocks(body).at(-1) ?? null);
  }
  return found;
}

/** Fill a template. Each pair of `values` fills one place, in the order of the places with that name. */
export function fill(template, values) {
  const left = [...values];
  const text = template.replace(/\[\[FILL: ([\s\S]*?)\]\]/g, (place, name) => {
    const at = left.findIndex(([key]) => key === name);
    if (at < 0) throw new Error(`no fill for ${place}`);
    return left.splice(at, 1)[0][1];
  });
  if (left.length) throw new Error(`unused fill: ${left.map(([name]) => name).join(', ')}`);
  return text;
}

/** As parseTemplates, for the "#### `path`" headings under "## Full size", "### Full templates". */
export function parseFullTemplates(starter) {
  const found = new Map();
  for (const [title, body] of parts(part(part(starter, '##', 'Full size'), '###', 'Full templates'), '####')) {
    const path = /^`(.+)`$/.exec(title)?.[1];
    if (path) found.set(path, blocks(body).at(-1) ?? null);
  }
  return found;
}
