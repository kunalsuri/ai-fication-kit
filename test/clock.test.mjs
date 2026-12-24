// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Run all other test files again one year ahead, in another time zone, with an empty HOME and without network. The
 * temporary folder of this run has a name with spaces, a quote and a letter that is not ASCII: a program that does not
 * quote a path fails here. See test/helpers/clock.mjs. The variable AIKIT_CLOCK stops an endless recursion.
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { exec, project, ROOT } from './helpers/repo.mjs';

const HELPER = pathToFileURL(join(ROOT, 'test', 'helpers', 'clock.mjs')).href;
const SELF = fileURLToPath(import.meta.url);
const AHEAD = { NODE_OPTIONS: `--import ${HELPER}` };
const DAY = 24 * 60 * 60 * 1000;

/** Run test files in a new Node process. */
const runTests = (files, cwd, env) =>
  exec(process.execPath, ['--test', '--test-reporter=spec', ...files], { cwd, env });

// ø has only one form in Unicode, so macOS does not change it.
const ODD = "it's ø (1)";

test('all other tests pass one year ahead, in a temporary folder with an odd name', { skip: !!process.env.AIKIT_CLOCK }, (t) => {
  const home = mkdtempSync(join(tmpdir(), 'aikit-home-'));
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const temp = join(home, ODD);
  mkdirSync(temp);
  const files = readdirSync(join(ROOT, 'test')).filter((name) => name.endsWith('.test.mjs') && name !== basename(SELF));
  assert.ok(files.length, 'no other test file');
  const zone = process.env.TZ === 'Pacific/Kiritimati' ? 'America/Adak' : 'Pacific/Kiritimati';
  // With names, the runner makes no record of a full pass.
  const args = [join(ROOT, 'tools', 'run.mjs'), '--quiet', ...files.flatMap((name) => ['-k', name])];
  const done = exec(process.execPath, args, { cwd: ROOT, env: {
    NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} ${AHEAD.NODE_OPTIONS}`.trim(),
    TZ: zone, HOME: home, USERPROFILE: home, AIKIT_CLOCK: '1', TMPDIR: temp, TEMP: temp, TMP: temp,
  } });
  assert.equal(done.code, 0, done.out + done.err);
  // On a Mac, Apple's own git and python3 can put a cache there.
  const left = readdirSync(temp).filter((name) => !name.startsWith('xcrun_db'));
  assert.deepEqual(left, [], 'a test left files in the temporary folder');
});

test('the clock helper catches a test with a date that expires', (t) => {
  const expiry = new Date(Date.now() + 30 * DAY).toISOString();
  const content = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n"
    + `test('not expired', () => assert.ok(Date.now() < Date.parse('${expiry}')));\n`
    + `test('not expired either', () => assert.ok(new Date() < new Date('${expiry}')));\n`;
  const { dir } = project(t, { files: { 'a.test.mjs': content }, git: false });
  assert.equal(runTests(['a.test.mjs'], dir, { NODE_OPTIONS: '' }).code, 0);
  const ahead = runTests(['a.test.mjs'], dir, AHEAD);
  assert.equal(ahead.code, 1, ahead.out + ahead.err);
});

test('the clock helper keeps a given date and moves only the present', (t) => {
  const script = 'const d = new Date(0); console.log(d.getTime(), d instanceof Date, d.constructor === Date,'
    + ' Math.round((Date.now() - performance.timeOrigin - performance.now()) / 864e5));';
  const { dir } = project(t, { git: false });
  const done = exec(process.execPath, ['-e', script], { cwd: dir, env: AHEAD });
  assert.equal(done.out.trim(), '0 true true 366', done.err);
});

test('the clock helper blocks other machines and allows this one', (t) => {
  // 192.0.2.1 and example.invalid are reserved: no real machine has them.
  const script = `
    import dgram from 'node:dgram';
    import http from 'node:http';
    import net from 'node:net';
    import tls from 'node:tls';
    const tries = [
      () => net.connect(80, '192.0.2.1'), () => tls.connect({ host: 'example.invalid', port: 443 }),
      () => http.get('http://example.invalid/'), () => fetch('http://192.0.2.1/'),
      () => dgram.createSocket('udp4').send('x', 53, '192.0.2.1'),
    ];
    for (const attempt of tries) {
      try {
        await attempt();
        console.log('open');
      } catch (e) {
        console.log(/network/.test(e.cause?.message ?? e.message));
      }
    }
    const server = http.createServer((request, response) => response.end('local')).listen(0, '127.0.0.1', async () => {
      const reply = await fetch('http://127.0.0.1:' + server.address().port);
      console.log(await reply.text());
      process.exit(0);
    });
  `;
  const { dir } = project(t, { files: { 'net.mjs': script }, git: false });
  const done = exec(process.execPath, ['net.mjs'], { cwd: dir, env: AHEAD });
  assert.equal(done.out.trim().replace(/\r/g, ''), 'true\ntrue\ntrue\ntrue\ntrue\nlocal', done.err);
});
