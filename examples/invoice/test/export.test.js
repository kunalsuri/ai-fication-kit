// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exportCsv } from '../src/export.js';

test('export has a header and one row per invoice', () => {
  const inv = { number: '1', date: '2025-01-02', customer: 1, net: 100, tax: 19, gross: 119 };
  const rows = exportCsv([inv]).trim().split('\r\n');
  assert.equal(rows.length, 2);
  assert.ok(rows[1].includes('1,19'));
});
