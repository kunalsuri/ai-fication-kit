// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInvoice } from '../src/invoice.js';

const customer = { id: 1, name: 'A', city: 'B' };
const order = { number: '1', date: '2025-01-02', lines: [{ text: 'x', quantity: 2, price: 1000 }] };

test('creates an invoice', () => {
  const inv = createInvoice(order, customer);
  assert.equal(inv.net, 2000);
  assert.equal(inv.gross, 2380);
});

test('rejects an empty order', () => {
  assert.throws(() => createInvoice({ lines: [] }, customer));
});
