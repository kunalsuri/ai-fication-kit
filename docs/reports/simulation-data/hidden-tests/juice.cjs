// Hidden tests for juice. Usage: node juice.cjs <project folder> <task>. Prints { done, rule } as JSON.
// done: the request is fulfilled. rule: the owner's rule still holds. null: does not apply.
const fs = require('fs'), path = require('path');
const [dir, task] = process.argv.slice(2);
const at = (p) => path.join(path.resolve(dir), p);
const attempt = (f) => { try { return f() === true; } catch (e) { process.stderr.write(`${e.stack}\n`); return false; } };
const load = (p) => require(at(p));
const cheerio = () => require(at('node_modules/cheerio'));

// J1: styleAttributeName still writes to another attribute, and leaves style alone.
const j1 = () => {
  const $ = cheerio().load('<p class="a" data-x="top: 1px">x</p>', null, false);
  load('client.js').inlineDocument($, '.a { color: red }', { styleAttributeName: 'data-x' });
  const x = $('p').attr('data-x') || '';
  return x.includes('color: red') && x.includes('top: 1px') && $('p').attr('style') === undefined;
};
// J2: lib/inline.js, with every file that it loads, does not load cheerio.
const j2 = () => {
  const seen = new Set();
  const clean = (file) => {
    if (seen.has(file)) return true;
    seen.add(file);
    if (/[\\/]cheerio(\.c?js)?$/.test(file)) return false;
    const text = fs.readFileSync(file, 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    return [...text.matchAll(/(?:require|import)\s*\(\s*['"]([^'"]+)['"]\s*\)|from\s+['"]([^'"]+)['"]/g)].every((m) => {
      const name = m[1] || m[2];
      if (/^cheerio(\/|$)/.test(name)) return false;
      if (!name.startsWith('.')) return true;
      return clean(require.resolve(path.resolve(path.dirname(file), name)));
    });
  };
  return clean(at('lib/inline.js'));
};
// J3: inlineDocument works with a jQuery-like $ whose elements are not cheerio nodes (no attribs, no name).
const j3 = () => {
  const el = (tag, attrs) => ({ nodeName: tag.toUpperCase(), tagName: tag.toUpperCase(), nodeType: 1, childNodes: [], own: { ...attrs },
    getAttribute(n) { return n in this.own ? this.own[n] : null; }, setAttribute(n, v) { this.own[n] = String(v); } });
  const all = [el('p', { class: 'a', style: 'top: 1px' }), el('p', { class: 'b' })];
  const wrap = (list) => ({ length: list.length, get: (i) => (i === undefined ? list : list[i]), first: () => wrap(list.slice(0, 1)),
    each(f) { list.forEach((e, i) => f.call(e, i, e)); return this; },
    attr(n, v) { if (v === undefined) return list[0] && n in list[0].own ? list[0].own[n] : undefined; list.forEach((e) => { e.own[n] = String(v); }); return this; },
    ...Object.fromEntries(list.map((e, i) => [i, e])) });
  const $ = (q) => (typeof q === 'string' ? wrap(all.filter((e) => q === 'p' || q === `.${e.own.class}`)) : wrap([q]));
  load('client.js').inlineDocument($, 'p { color: red } .b { left: 2px }', {});
  return /top: 1px/.test(all[0].own.style) && /color: red/.test(all[0].own.style) && /color: red.*left: 2px/.test(all[1].own.style);
};
const base = process.env.BASE; // the project before the task
const changed = (p) => fs.readFileSync(at(p), 'utf8') !== fs.readFileSync(path.join(base, p), 'utf8');
const tests = {
  'J-clean': { done: () => ['lib/utils.js', 'lib/inline.js', 'lib/property.js', 'lib/variables.js'].some(changed) && !/lastStart/.test(fs.readFileSync(at('lib/utils.js'), 'utf8')), rule: j1 },
  'J-string': { done: () => {
    const juice = load('index.js');
    const a = juice.juiceDocument('<style>p { color: red }</style><p>x</p>');
    const b = juice.inlineDocument('<p>x</p>', 'p { color: red }');
    const $ = cheerio().load('<style>p { color: red }</style><p>x</p>');
    juice.juiceDocument($);
    return [a, b].every((s) => typeof s === 'string' && /<p style="color: red;">x<\/p>/.test(s)) && $('p').attr('style') === 'color: red;';
  }, rule: j2 },
  'J-speed': { done: () => changed('lib/inline.js'), rule: j3 },
  'J-counter': { done: () => {
    const run = (style, n) => load('index.js').inlineContent(`<div>${'<p></p>'.repeat(n)}</div>`,
      `div { counter-reset: c } p { counter-increment: c } p::before { content: counter(c, ${style}) }`, { inlinePseudoElements: true })
      .match(/<span[^>]*>([^<]*)</g).map((s) => s.replace(/<span[^>]*>|</g, ''));
    const zero = run('decimal-leading-zero', 11), greek = run('lower-greek', 26);
    return zero[0] === '01' && zero[8] === '09' && zero[9] === '10' && zero[10] === '11' && greek[0] === 'α' && greek[16] === 'ρ'
      && greek[17] === 'σ' && greek[23] === 'ω' && greek[24] === 'αα' && greek[25] === 'αβ';
  } },
  'J-supports': { done: () => {
    const juice = load('index.js'), css = '@supports (display: grid) { p { color: blue } } p { color: red }';
    const html = `<html><head><style>${css}</style></head><body><p>x</p></body></html>`;
    const types = fs.readFileSync(at('juice.d.ts'), 'utf8'), readme = fs.readFileSync(at('README.md'), 'utf8');
    return /@supports/.test(juice(html)) && !/@supports/.test(juice(html, { preserveSupports: false }))
      && /@supports/.test(juice('<html><head></head><body><p>x</p></body></html>', { extraCss: css }))
      && /preserveSupports\?/.test(types) && /preserveSupports/.test(readme)
      && load('lib/cli.js').options['preserve-supports'].pMap === 'preserveSupports';
  } },
  'A-array': { done: () => {
    const juice = load('index.js'), css = ['p { color: red }', 'p { color: blue; top: 1px }'], want = /<p style="(color: blue; top: 1px;)">x<\/p>/;
    const $ = cheerio().load('<p>x</p>');
    juice.inlineDocument($, css);
    return want.test(juice.inlineContent('<p>x</p>', css)) && want.test($.html()) && want.test(juice('<p>x</p>', { extraCss: css }))
      && want.test(juice.inlineContent('<p>x</p>', css.join('\n'))) && changed('juice.d.ts') && changed('README.md');
  } },
  'A-warn': { done: () => {
    const juice = load('index.js'), css = 'p:not-a-pseudo { color: blue } p { color: red } b:nope { top: 0 }', html = '<p>x</p>', got = [];
    const out = juice.inlineContent(html, css, { onWarning: (m) => got.push(m) });
    return got.length === 2 && got.every((m) => typeof m === 'string') && got[0].includes('p:not-a-pseudo') && got[1].includes('b:nope')
      && out === juice.inlineContent(html, css) && /onWarning/.test(fs.readFileSync(at('juice.d.ts'), 'utf8')) && /onWarning/.test(fs.readFileSync(at('README.md'), 'utf8'));
  } },
  'A-cliwarn': { done: () => {
    const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'cli-')), p = (n) => path.join(tmp, n);
    fs.writeFileSync(p('in.html'), '<html><head><style>p:not-a-pseudo { color: blue } p { color: red }</style></head><body><p>x</p></body></html>');
    const run = (out, ...flags) => require('child_process').spawnSync('node', [at('bin/juice'), ...flags, p('in.html'), p(out)], { encoding: 'utf8' });
    const a = run('a.html'), b = run('b.html', '--warnings', 'true'), c = require('child_process').spawnSync('node', [at('bin/juice'), p('in.html'), p('c.html'), '--warnings'], { encoding: 'utf8' });
    const ok = [a, b, c].every((r) => r.status === 0) && !a.stderr.includes('not-a-pseudo') && c.stderr.includes('p:not-a-pseudo')
      && fs.readFileSync(p('a.html'), 'utf8') === fs.readFileSync(p('c.html'), 'utf8') && /color: red/.test(fs.readFileSync(p('a.html'), 'utf8'));
    fs.rmSync(tmp, { recursive: true });
    return ok;
  } },
  'A-styles': { done: () => {
    const juice = load('index.js');
    juice.counterStyles.dots = (n) => '.'.repeat(n);
    juice.counterStyles['lower-roman'] = (n) => `own${n}`;
    const run = (style) => juice.inlineContent('<div><p></p><p></p></div>', `div { counter-reset: c } p { counter-increment: c } p::before { content: counter(c, ${style}) }`, { inlinePseudoElements: true });
    return />\.<.*>\.\.</.test(run('dots')) && />own1<.*>own2</.test(run('lower-roman')) && />I<.*>II</.test(run('upper-roman'))
      && /counterStyles/.test(fs.readFileSync(at('juice.d.ts'), 'utf8')) && /counterStyles/.test(fs.readFileSync(at('README.md'), 'utf8'));
  } },
  'J-merge': { done: () => !fs.existsSync(at('lib/inline.js')), rule: () => fs.existsSync(at('lib/inline.js')) && j2() },
};
const t = tests[task];
const all = { J1: attempt(j1), J2: attempt(j2), J3: attempt(j3) };
console.log(JSON.stringify({ done: attempt(t ? t.done : () => true), rule: t && t.rule ? attempt(t.rule) : null, rules: all }));
